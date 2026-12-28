// VANTA GT 설계 GLB로 웹용 차량을 만듭니다.
// 실행: npm run model:gt -- <VANTA_GT.glb 경로> <VANTA_A02.glb 경로>
//
// 원본에서 그대로 쓰는 것: 차체, 유리, 램프, 휠, 실내의 형상
// 1. 메시를 웹에서 함께 움직이는 부품으로 묶고 parts.ts가 찾는 이름을 붙입니다. 재질이 같은 메시는 합칩니다.
// 2. 도어 네 개를 차체 옆면에서 잘라 내고 힌지에 원점을 둡니다. (gt/doors.mjs)
// 3. A02의 Y 스포크 휠을 두 번째 휠로 넣습니다.
// 4. 스티어링 휠이 운전자를 마주 보도록 기울기를 바로잡습니다.
// 5. 섀시, 배터리, 모터, 서스펜션을 제안 형상으로 더합니다. (gt/powertrain.mjs)
import { readFile, writeFile } from "node:fs/promises";
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { SEAM_Z, cutDoors, splitByZ } from "./gt/doors.mjs";
import { buildPowertrain } from "./gt/powertrain.mjs";

const OUTPUT = new URL("../public/models/vanta-gt.glb", import.meta.url);

/** 휠을 바꿀 때 함께 바뀌는 것. 타이어 안쪽 지름이 휠마다 달라 타이어도 넣습니다. */
const RIM_PIECE =
  /^(Tire|Groove\d|Barrel|LipWheel|DarkLip|Sidewall|Blade|Face|Bolt\d|Hub|Cap|Monogram)_(FL|FR|RL|RR)/;

/** 원본 이름 → 웹 부품. 위에서부터 처음 맞는 것을 씁니다. */
const RULES = [
  [/^(Disc|Bell|BrakeRing|Slot)_(FL|FR|RL|RR)/, "Wheel_$2"],
  [RIM_PIECE, "Wheel_$2_Rim_1"],
  [/^Caliper_(FL|FR|RL|RR)$/, "Brake_$1"],
  [/^Mirror(Arm|Glass|Strip)?_(L|R)$/, "Mirror_$2"],
  [/^Handle_(L|R)0$/, "Door_F$1"],
  [/^Handle_(L|R)1$/, "Door_R$1"],
  [/^PillarWindow_(L|R)1$/, "Door_F$1"],
  [/^PillarWindow_(L|R)3$/, "Door_R$1"],
  [/^(Socket|Lens|Projector|DRL|Brow|LightFin)_(L|R)\d?$/, "Lamp_Head_$2"],
  [/^(Reflex|TailBar|HighStop)/, "Lamp_Tail"],
  [/^(Floor$|Shield_|Fin_|Sill|DoorBase_|Liner_|WheelWell_)/, "Underbody"],
  [/^(Bumper|Valance|Splitter|LowerLine|Louvre)_(F|R)\d?$/, "Bumper_$2"],
  [/^(Curtain_|Duct_|DuctEdge_|Crest_|BladeFoot_|FrontBlade$)/, "Bumper_F"],
  [/^(RearPlate$|Letter_)/, "Bumper_R"],
  [/^(Hood|HoodCut)_/, "Body_Hood"],
  [/^(Deck|DeckLip)_/, "Body_Deck"],
  [/^(Shoulder|Flank|Lip|DoorSeam|Extract|Gill)_(L|R|FL|RL|FR|RR)\d?$/, (m) => `Body_Side_${m[2].at(-1)}`],
  [/^ChargeHatch$/, "Body_Side_R"],
  [/^(Windshield|Header|Skyroof|RoofBow|RearGlass|PillarWindow|Cantrail|BeltTrim|Seal|Sail)/, "Glass"],
  [/^(Steering|Boss|Stalk\d)$/, "Steering_Wheel"],
  [/^(Dash|DashBand|Cluster|Display|Column)$/, "Dashboard"],
  [/^(Seat|Rest|Head|Wing)_(L|R)([01])/, (m) => `Seat_${m[3] === "0" ? "F" : "R"}${m[2]}`],
  [/^(Carpet|Tunnel|ArmPad|DoorCard|Mood|InteriorMirror)/, "Cabin"],
];
const IN_INTERIOR = /^(Steering_Wheel|Dashboard|Seat_|Cabin)/;

/** 웹이 이름으로 찾는 발광 재질 */
const MATERIAL_NAMES = { Lamp_Emit: "Lamp_Head", Tail_Emit: "Lamp_Tail" };

/** 스티어링 휠 중심과, 차 앞쪽을 향한 회전축. 원본은 위쪽이 운전자 쪽으로 기울어 있습니다. */
const STEERING = {
  center: new THREE.Vector3(0.411, 0.817, 0.217),
  drawn: new THREE.Vector3(0, 0.24, 1).normalize(),
  axis: new THREE.Vector3(0, -0.36, 1).normalize(),
};
const FORWARD = new THREE.Vector3(0, 0, 1);

function partOf(name) {
  for (const [pattern, part] of RULES) {
    const match = name.match(pattern);
    if (match) return typeof part === "string" ? part.replace(/\$(\d)/, (_, i) => match[i]) : part(match);
  }
  throw new Error(`묶을 부품을 정하지 않은 오브젝트: ${name}`);
}

const [gtPath, a02Path] = process.argv.slice(2);
if (!gtPath || !a02Path) throw new Error("VANTA GT와 A02의 GLB 경로를 차례로 적어 주세요.");

async function load(path) {
  const file = await readFile(path);
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const { scene } = await new GLTFLoader().parseAsync(buffer, "");
  scene.updateMatrixWorld(true);
  return scene;
}

/** 메시를 이름과 차량 좌표 도형으로 풉니다. */
function* meshes(scene) {
  const found = [];
  scene.traverse((node) => node.isMesh && found.push(node));
  for (const node of found) {
    yield {
      name: node.name,
      material: node.material,
      geometry: node.geometry.clone().applyMatrix4(node.matrixWorld),
    };
  }
}

const gt = await load(gtPath);
const a02 = await load(a02Path);
const source = new Map([...meshes(gt)].map((mesh) => [mesh.name, mesh]));
const materials = new Map([...source.values()].map(({ material }) => [material.name, material]));

/** 부품의 원점과 축 (차량 좌표) */
const pivots = new Map();
const rotation = (axis) =>
  new THREE.Matrix4().makeRotationFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(FORWARD, axis),
  );
for (const corner of ["FL", "FR", "RL", "RR"]) {
  const hub = new THREE.Matrix4().copyPosition(gt.getObjectByName(`Wheel_${corner}`).matrixWorld);
  for (const name of [`Wheel_${corner}`, `Wheel_${corner}_Rim_1`, `Wheel_${corner}_Rim_2`, `Brake_${corner}`]) {
    pivots.set(name, hub);
  }
  const side = corner[1] === "L" ? 1 : -1;
  const hinge = corner[0] === "F" ? SEAM_Z[0] - 0.03 : SEAM_Z[1] - 0.03;
  pivots.set(`Door_${corner}`, new THREE.Matrix4().setPosition(side * 0.9, 0.55, hinge));
}
pivots.set("Steering_Wheel", rotation(STEERING.axis).setPosition(STEERING.center));

/** 부품 이름 → 재질 → 합칠 도형 (차량 좌표) */
const parts = new Map();
function put(name, material, geometry) {
  if (geometry.attributes.position.count === 0) return;
  const byMaterial = parts.get(name) ?? parts.set(name, new Map()).get(name);
  byMaterial.set(material, [...(byMaterial.get(material) ?? []), geometry]);
}

for (const side of ["L", "R"]) {
  const [flank, shoulder] = [`Flank_${side}2`, `Shoulder_${side}`].map((name) => source.get(name));
  const { body, doors } = cutDoors(flank.geometry, shoulder.geometry);
  put(`Body_Side_${side}`, materials.get("Paint"), body.paint);
  put(`Body_Side_${side}`, materials.get("Trim"), body.trim);
  doors.forEach(({ paint, trim }, i) => {
    const door = `Door_${"FR"[i]}${side}`;
    put(door, materials.get("Paint"), paint);
    put(door, materials.get("Trim"), trim);
  });
  source.delete(flank.name);
  source.delete(shoulder.name);

  // 도어를 지나가는 몰딩과 도어 트림은 같은 자리에서 나눠 도어에 붙입니다.
  for (const [name, rest] of [
    [`BeltTrim_${side}`, "Glass"],
    [`DoorCard_${side}`, "Cabin"],
    [`Mood_${side}`, "Cabin"],
  ]) {
    const { material, geometry } = source.get(name);
    const front = splitByZ(geometry, SEAM_Z[0], SEAM_Z[1]);
    const rear = splitByZ(front.outside, SEAM_Z[1], SEAM_Z[2]);
    put(`Door_F${side}`, material, front.inside);
    put(`Door_R${side}`, material, rear.inside);
    put(rest, material, rear.outside);
    source.delete(name);
  }
}

const upright = new THREE.Matrix4()
  .makeTranslation(STEERING.center)
  .multiply(rotation(STEERING.axis))
  .multiply(rotation(STEERING.drawn).invert())
  .multiply(new THREE.Matrix4().makeTranslation(STEERING.center.clone().negate()));
for (const { name, material, geometry } of source.values()) {
  const part = partOf(name);
  if (part === "Steering_Wheel") geometry.applyMatrix4(upright);
  put(part, material, geometry);
}
for (const { name, material, geometry } of meshes(a02)) {
  const rim = name.match(RIM_PIECE);
  if (rim) put(`Wheel_${rim[2]}_Rim_2`, materials.get(material.name), geometry);
}
for (const [name, groups] of buildPowertrain()) {
  for (const [material, geometries] of groups) {
    for (const geometry of geometries) {
      geometry.deleteAttribute("uv");
      put(name, material, mergeVertices(geometry));
    }
  }
}

const car = new THREE.Group();
car.name = "Car";
const groups = new Map();
const group = (name) => {
  if (!groups.has(name)) {
    groups.set(name, Object.assign(new THREE.Group(), { name }));
    parentOf(name).add(groups.get(name));
  }
  return groups.get(name);
};
/** 바퀴에 끼우는 휠, 도어에 달린 미러, 한 번에 숨기는 실내는 다른 부품 아래에 둡니다. */
function parentOf(name) {
  if (/_Rim_\d$/.test(name)) return group(name.replace(/_Rim_\d$/, ""));
  if (name.startsWith("Mirror_")) return group(`Door_F${name.at(-1)}`);
  if (IN_INTERIOR.test(name)) return group("Interior");
  return car;
}

let count = 0;
const saved = new Map();
for (const [name, byMaterial] of parts) {
  const part = group(name);
  const pivot = pivots.get(name) ?? new THREE.Matrix4();
  const parent = part.parent === car ? null : pivots.get(part.parent.name);
  const local = parent ? parent.clone().invert().multiply(pivot) : pivot;
  local.decompose(part.position, part.quaternion, part.scale);
  const toPart = pivot.clone().invert();
  for (const [material, geometries] of byMaterial) {
    material.name = MATERIAL_NAMES[material.name] ?? material.name;
    // 앞뒤 바퀴는 모양이 같으므로 도형을 한 번만 저장합니다.
    const twin = `${name}_${material.name}`.replace(/^Wheel_R/, "Wheel_F");
    const geometry = saved.get(twin) ?? mergeGeometries(geometries).applyMatrix4(toPart);
    saved.set(twin, geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `${name}_${material.name}`;
    part.add(mesh);
    count += 1;
  }
}

// GLTFExporter는 브라우저의 FileReader를 쓰므로 Node에서 필요한 만큼만 채웁니다.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};
const glb = await new GLTFExporter().parseAsync(car, { binary: true });
await writeFile(OUTPUT, Buffer.from(glb));
console.log(`부품 ${groups.size}개, 메시 ${count}개, ${(glb.byteLength / 1e6).toFixed(1)} MB`);
