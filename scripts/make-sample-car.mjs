// 임시 차량 GLB를 만드는 스크립트입니다. 실행: npm run model:sample
//
// 실제 차량이 오기 전까지 웹 기능을 확인하는 용도이며, VANTA 디자인이 아닙니다.
// 부품을 나눈 방식과 실내, 배터리, 모터, 섀시, 서스펜션의 모양과 자리도 모두 임시입니다.
// 단위는 m, 위쪽은 +Y, 차량 앞쪽은 +Z, 좌우는 운전석에서 앞을 보는 기준(왼쪽이 +X)입니다.
import { mkdir, writeFile } from "node:fs/promises";
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries as merge } from "three/addons/utils/BufferGeometryUtils.js";

const OUTPUT = new URL("../public/models/sample-car.glb", import.meta.url);

// GLTFExporter는 브라우저의 FileReader를 쓰므로 Node에서 필요한 만큼만 채웁니다.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};

const AXLE_Z = { front: 1.48, rear: -1.42 };
const WHEEL = { x: 0.84, y: 0.36, radius: 0.36, width: 0.24, arch: 0.42 };
const SILL = 0.24;

const material = (name, options) =>
  Object.assign(new THREE.MeshStandardMaterial(options), { name });

const materials = {
  paint: material("Paint", { color: 0x2b3036, metalness: 0.6, roughness: 0.32 }),
  glass: material("Glass", {
    color: 0x05070a,
    metalness: 0.1,
    roughness: 0.06,
    transparent: true,
    opacity: 0.6,
  }),
  seat: material("Seat", { color: 0x5a5f66, metalness: 0, roughness: 0.75 }),
  metal: material("Metal", { color: 0x8b9299, metalness: 0.85, roughness: 0.42 }),
  frame: material("Frame", { color: 0x4b5259, metalness: 0.7, roughness: 0.6 }),
  battery: material("Battery", { color: 0x3b4249, metalness: 0.5, roughness: 0.5 }),
  trim: material("Trim", { color: 0x08090b, metalness: 0.1, roughness: 0.85 }),
  tire: material("Tire", { color: 0x0b0b0c, metalness: 0, roughness: 0.9 }),
  rim: material("Rim", { color: 0x9aa1a8, metalness: 0.9, roughness: 0.3 }),
  headLamp: material("Lamp_Head", {
    color: 0x20262b,
    emissive: 0xffffff,
    roughness: 0.3,
    side: THREE.DoubleSide,
  }),
  tailLamp: material("Lamp_Tail", {
    color: 0x2a0608,
    emissive: 0xff1a24,
    roughness: 0.3,
    side: THREE.DoubleSide,
  }),
};

/** [z, 값] 목록 사이를 부드럽게 잇는 함수 */
function curve(points) {
  return (z) => {
    if (z <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i += 1) {
      const [z1, v1] = points[i];
      if (z > z1) continue;
      const [z0, v0] = points[i - 1];
      return THREE.MathUtils.lerp(v0, v1, THREE.MathUtils.smoothstep(z, z0, z1));
    }
    return points.at(-1)[1];
  };
}

/** 단면(sections[i][j])을 이어 하나의 곡면으로 만들고, classify가 돌려준 이름별로 나눕니다. */
function loft(sections, classify) {
  const rows = sections[0].length;
  const whole = new THREE.BufferGeometry();
  whole.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      sections.flat().flatMap((p) => p.toArray()),
      3,
    ),
  );
  const parts = new Map();
  const all = [];
  for (let i = 0; i < sections.length - 1; i += 1) {
    for (let j = 0; j < rows - 1; j += 1) {
      const a = i * rows + j;
      const b = a + rows;
      const faces = [a, b, a + 1, b, b + 1, a + 1];
      all.push(...faces);
      const center = new THREE.Vector3()
        .add(sections[i][j])
        .add(sections[i + 1][j])
        .add(sections[i][j + 1])
        .add(sections[i + 1][j + 1])
        .divideScalar(4);
      const name = classify(center, j);
      if (!name) continue; // 구멍
      parts.set(name, [...(parts.get(name) ?? []), ...faces]);
    }
  }
  whole.setIndex(all);
  whole.computeVertexNormals(); // 나누기 전에 계산해야 이음새가 보이지 않습니다.

  const result = {};
  for (const [name, faces] of parts) {
    const used = [...new Set(faces)];
    const remap = new Map(used.map((old, index) => [old, index]));
    const geometry = new THREE.BufferGeometry();
    for (const key of ["position", "normal"]) {
      const source = whole.getAttribute(key);
      geometry.setAttribute(
        key,
        new THREE.Float32BufferAttribute(
          used.flatMap((v) => [source.getX(v), source.getY(v), source.getZ(v)]),
          3,
        ),
      );
    }
    geometry.setIndex(faces.map((v) => remap.get(v)));
    result[name] = geometry;
  }
  return { whole, parts: result };
}

/** 옆면에서 지붕을 넘어 반대쪽 옆면까지 이어지는 단면 하나 */
function section({ z, half, low, shoulder, top, bulge }) {
  const right = [];
  const side = 14;
  const over = 18;
  const xAt = (y) => half * (1 - bulge * ((y - 0.58) / 0.5) ** 2);
  for (let i = 0; i <= side; i += 1) {
    const y = THREE.MathUtils.lerp(low, shoulder, i / side);
    right.push(new THREE.Vector3(-xAt(y), y, z));
  }
  const edge = xAt(shoulder);
  for (let i = 1; i <= over; i += 1) {
    const angle = (i / over) * (Math.PI / 2);
    right.push(
      new THREE.Vector3(
        -edge * Math.cos(angle) ** 0.75,
        shoulder + (top - shoulder) * Math.sin(angle) ** 0.75,
        z,
      ),
    );
  }
  right.at(-1).x = 0;
  const left = right
    .slice(0, -1)
    .reverse()
    .map((p) => new THREE.Vector3(-p.x, p.y, p.z));
  // 아랫면. 모서리 점을 겹쳐 두어 옆면과 각이 지게 합니다.
  const width = xAt(low);
  const bottom = Array.from(
    { length: 9 },
    (_, i) => new THREE.Vector3(width * (1 - i / 4), low, z),
  );
  return [...right, ...left, ...bottom];
}

/** 앞뒤 끝을 둥글게 닫는 단면들 */
function cap(base, direction, depth, centerY) {
  const steps = 14;
  return Array.from({ length: steps }, (_, i) => {
    const angle = ((i + 1) / steps) * (Math.PI / 2);
    const scale = Math.max(Math.cos(angle), 0) ** 0.45;
    return base.map(
      (p) =>
        new THREE.Vector3(
          p.x * scale,
          centerY + (p.y - centerY) * scale,
          p.z + direction * depth * Math.sin(angle),
        ),
    );
  });
}

const cabinHalf = curve([
  [-2.0, 0.6],
  [-0.5, 0.82],
  [0.4, 0.82],
  [1.15, 0.7],
]);

function buildBody() {
  const half = curve([
    [-2.3, 0.86],
    [-1.4, 0.98],
    [0, 0.95],
    [1.4, 0.97],
    [2.3, 0.84],
  ]);
  const shoulder = curve([
    [-2.3, 0.8],
    [-1.4, 0.88],
    [0, 0.84],
    [1.4, 0.84],
    [2.3, 0.62],
  ]);
  const top = curve([
    [-2.3, 0.94],
    [-1.2, 1.0],
    [0.6, 0.98],
    [1.5, 0.92],
    [2.3, 0.7],
  ]);

  const low = (z) => {
    const lift = curve([
      [-2.3, 0.34],
      [-1.9, SILL],
      [1.95, SILL],
      [2.3, 0.28],
    ])(z);
    for (const axle of Object.values(AXLE_Z)) {
      const d = Math.abs(z - axle);
      if (d < WHEEL.arch) return Math.max(lift, WHEEL.y + Math.sqrt(WHEEL.arch ** 2 - d ** 2));
    }
    return lift;
  };

  const stations = Array.from({ length: 185 }, (_, i) => -2.3 + (4.6 * i) / 184);
  for (const axle of Object.values(AXLE_Z)) {
    for (const edge of [-1, 1]) {
      // 휠 아치 가장자리가 톱니처럼 보이지 않도록 단면을 더 넣습니다.
      for (const inset of [-0.0005, 0.0005, 0.002, 0.006, 0.014]) {
        stations.push(axle + edge * (WHEEL.arch - inset));
      }
    }
  }
  stations.sort((a, b) => a - b);

  const middle = stations.map((z) =>
    section({
      z,
      half: half(z),
      low: low(z),
      shoulder: shoulder(z),
      top: top(z),
      bulge: 0.09,
    }),
  );
  const sections = [
    ...cap(middle[0], -1, 0.15, 0.66).reverse(),
    ...middle,
    ...cap(middle.at(-1), 1, 0.17, 0.5),
  ];

  const bottomRow = sections[0].length - 9;
  return loft(sections, ({ x, y, z }, row) => {
    if (row >= bottomRow) return "Underbody";
    // 유리 아래는 뚫어서 실내가 보이게 합니다.
    if (y > 0.8 && z > -1.55 && z < 0.98 && Math.abs(x) < cabinHalf(z) - 0.05) return null;
    const isDoorHeight = y > 0.3 && y < 0.83 && Math.abs(x) > 0.7;
    if (!isDoorHeight || z > 0.92 || z < -0.92) return "Body_Paint";
    return `Door_${z > 0 ? "F" : "R"}${x > 0 ? "L" : "R"}`;
  });
}

function buildCabin() {
  const top = curve([
    [-2.0, 0.92],
    [-0.35, 1.38],
    [1.15, 0.94],
  ]);
  const half = cabinHalf;
  const stations = Array.from({ length: 90 }, (_, i) => -2.0 + (3.15 * i) / 89);
  const sections = stations.map((z) =>
    section({
      z,
      half: half(z),
      low: 0.78,
      shoulder: 0.78 + (top(z) - 0.78) * 0.25,
      top: top(z),
      bulge: 0.12,
    }),
  );
  return loft(sections, ({ x, y, z }) => {
    if (y < 0.785) return null;
    if (y > top(z) - 0.075) return z > -1.0 && z < 0.12 ? "Body_Roof" : "Glass";
    if (z > 0.92 || z < -0.92) return "Glass";
    return `Glass_${z > 0 ? "F" : "R"}${x > 0 ? "L" : "R"}`; // 문과 함께 움직이는 옆 유리
  }).parts;
}

/** 차체 표면에 붙는 띠 모양 램프. 표면 위치는 광선을 쏘아 찾습니다. */
function buildLamp(surface, { from, to, y, height, direction }) {
  const target = new THREE.Mesh(surface, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  const columns = 48;
  const rows = 4;
  const positions = [];
  const index = [];
  for (let i = 0; i <= columns; i += 1) {
    for (let j = 0; j <= rows; j += 1) {
      const x = THREE.MathUtils.lerp(from, to, i / columns);
      const py = y + height * (j / rows - 0.5);
      ray.set(new THREE.Vector3(x, py, direction * 5), new THREE.Vector3(0, 0, -direction));
      const [hit] = ray.intersectObject(target);
      if (!hit) throw new Error(`램프가 차체를 벗어났습니다: x=${x}, y=${py}`);
      positions.push(x, py, hit.point.z + direction * 0.008);
      if (i < columns && j < rows) {
        const a = i * (rows + 1) + j;
        const b = a + rows + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** 중심과 크기가 같은 휠 세 가지. 웹에서 바꿔 끼웁니다. */
function buildRims() {
  const h = WHEEL.width / 2;
  const build = (count, spoke) => {
    const pieces = [
      new THREE.TorusGeometry(0.262, 0.014, 12, 64).rotateY(Math.PI / 2).translate(h - 0.012, 0, 0),
      new THREE.CylinderGeometry(0.06, 0.06, 0.04, 32)
        .rotateZ(Math.PI / 2)
        .translate(h - 0.045, 0, 0),
    ];
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      pieces.push(...spoke().map((g) => g.translate(h - 0.04, 0.15, 0).rotateX(angle)));
    }
    const rim = mergeGeometries(pieces);
    rim.deleteAttribute("uv");
    return rim;
  };
  const box = (width, tilt = 0) => new THREE.BoxGeometry(0.028, 0.225, width).rotateX(tilt);
  return {
    Rim_01: build(10, () => [box(0.026)]),
    Rim_02: build(5, () => [box(0.022, 0.2).translate(0, 0, 0.03), box(0.022, -0.2).translate(0, 0, -0.03)]),
    Rim_03: build(6, () => [box(0.115)]),
  };
}

const rims = buildRims();

function buildWheel(name, side, z) {
  const { radius, width } = WHEEL;
  const h = width / 2;
  const profile = [
    [0.265, -h],
    [radius - 0.03, -h],
    [radius, -h + 0.035],
    [radius, h - 0.035],
    [radius - 0.03, h],
    [0.265, h],
    [0.265, -h],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const tire = new THREE.LatheGeometry(profile, 64).rotateZ(-Math.PI / 2);

  const barrel = new THREE.CylinderGeometry(0.264, 0.264, 0.05, 48)
    .rotateZ(Math.PI / 2)
    .translate(-0.02, 0, 0);

  const wheel = new THREE.Group();
  wheel.name = name;
  wheel.position.set(side * WHEEL.x, WHEEL.y, z); // 원점 = 회전축 중심
  for (const [part, geometry, mat] of [
    ["Tire", tire, materials.tire],
    ["Rim", rims.Rim_01, materials.rim],
    ["Barrel", barrel, materials.trim],
  ]) {
    const piece = mesh(`${name}_${part}`, geometry, mat);
    if (side < 0) piece.rotation.y = Math.PI;
    wheel.add(piece);
  }
  return wheel;
}

/** 인덱스가 없는 도형이 섞여 있어도 합칩니다. */
function mergeGeometries(geometries) {
  return merge(
    geometries.map((geometry) => {
      if (!geometry.index) {
        geometry.setIndex([...Array(geometry.getAttribute("position").count).keys()]);
      }
      return geometry;
    }),
  );
}

function mesh(name, geometry, mat) {
  geometry.deleteAttribute("uv");
  const object = new THREE.Mesh(geometry, mat);
  object.name = name;
  return object;
}

const car = new THREE.Group();
car.name = "Car";

/** 겉면을 안쪽으로 밀고 뒤집은 안쪽 면. 문을 열었을 때 비어 보이지 않게 합니다. */
function innerSkin(geometry, depth = 0.03) {
  const inner = geometry.clone();
  const position = inner.getAttribute("position");
  const normal = inner.getAttribute("normal");
  for (let i = 0; i < position.count; i += 1) {
    const n = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    position.setXYZ(
      i,
      position.getX(i) - n[0] * depth,
      position.getY(i) - n[1] * depth,
      position.getZ(i) - n[2] * depth,
    );
    normal.setXYZ(i, -n[0], -n[1], -n[2]);
  }
  const index = [...inner.index.array];
  for (let i = 0; i < index.length; i += 3) {
    [index[i], index[i + 1]] = [index[i + 1], index[i]];
  }
  inner.setIndex(index);
  return inner;
}

const body = buildBody();
const cabin = buildCabin();
const doors = {};
for (const [name, geometry] of Object.entries(body.parts)) {
  const part = mesh(name, geometry, name === "Underbody" ? materials.trim : materials.paint);
  if (name.startsWith("Door_")) {
    // 원점 = 힌지(도어의 앞쪽 끝)
    const hinge = new THREE.Vector3(
      name.endsWith("L") ? 0.93 : -0.93,
      0.56,
      name[5] === "F" ? 0.92 : 0,
    );
    geometry.translate(-hinge.x, -hinge.y, -hinge.z);
    part.position.copy(hinge);
    part.add(mesh(`${name}_Inner`, innerSkin(geometry, 0.05), materials.trim));
    const window = cabin[name.replace("Door", "Glass")];
    window.translate(-hinge.x, -hinge.y, -hinge.z);
    part.add(mesh(name.replace("Door", "Glass"), window, materials.glass));
    doors[name.at(-1) + name[5]] = part;
  }
  if (name === "Body_Paint") car.add(mesh("Body_Inner", innerSkin(geometry), materials.trim));
  car.add(part);
}

car.add(mesh("Glass", cabin.Glass, materials.glass));
car.add(mesh("Body_Roof", cabin.Body_Roof, materials.paint));
car.add(mesh("Body_Roof_Inner", innerSkin(cabin.Body_Roof, 0.02), materials.trim));

const head = { y: 0.6, height: 0.03, direction: 1 };
car.add(
  mesh("Lamp_Head_L", buildLamp(body.whole, { ...head, from: 0.4, to: 0.8 }), materials.headLamp),
);
car.add(
  mesh("Lamp_Head_R", buildLamp(body.whole, { ...head, from: -0.4, to: -0.8 }), materials.headLamp),
);
car.add(
  mesh(
    "Lamp_Tail",
    buildLamp(body.whole, {
      from: -0.78,
      to: 0.78,
      y: 0.76,
      height: 0.03,
      direction: -1,
    }),
    materials.tailLamp,
  ),
);

for (const [suffix, side] of [
  ["L", 1],
  ["R", -1],
]) {
  car.add(buildWheel(`Wheel_F${suffix}`, side, AXLE_Z.front));
  car.add(buildWheel(`Wheel_R${suffix}`, side, AXLE_Z.rear));
  const mirror = mesh(
    `Mirror_${suffix}`,
    mergeGeometries([
      new THREE.SphereGeometry(1, 32, 20)
        .scale(0.1, 0.06, 0.065)
        .translate(side * 1.0, 0.98, 0.62),
      new THREE.CapsuleGeometry(0.016, 0.16, 6, 12)
        .rotateZ(side * -1.1)
        .translate(side * 0.88, 0.93, 0.62),
    ]),
    materials.paint,
  );
  // 문을 열면 미러도 따라가도록 앞문 아래에 둡니다.
  const door = doors[`${suffix}F`];
  mirror.geometry.translate(-door.position.x, -door.position.y, -door.position.z);
  door.add(mirror);
}

const rimOptions = new THREE.Group();
rimOptions.name = "Rim_Options";
for (const name of ["Rim_02", "Rim_03"]) rimOptions.add(mesh(name, rims[name], materials.rim));
car.add(rimOptions);

// ---- 아래는 자리 표시용 단순 형상입니다 ----

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const rounded = (w, h, d, radius = 0.05) => new RoundedBoxGeometry(w, h, d, 4, radius);
const tube = (points, radius, segments = 24) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
    segments,
    radius,
    10,
  );

car.add(
  mesh(
    "Chassis",
    mergeGeometries([
      ...[1, -1].flatMap((side) => [
        box(0.09, 0.1, 1.96, side * 0.74, 0.34, 0.02),
        box(0.08, 0.09, 1.2, side * 0.4, 0.5, 1.5),
        box(0.08, 0.09, 1.1, side * 0.4, 0.5, -1.5),
        box(0.34, 0.09, 0.1, side * 0.57, 0.4, 0.96),
        box(0.34, 0.09, 0.1, side * 0.57, 0.4, -0.92),
      ]),
      ...[2.06, 0.96, -0.92, -2.0].map((z) => box(0.88, 0.08, 0.08, 0, 0.46, z)),
      box(1.4, 0.02, 1.9, 0, 0.4, 0.02),
    ]),
    materials.frame,
  ),
);

const modules = [];
for (let row = 0; row < 6; row += 1) {
  for (const x of [-0.33, 0.33]) modules.push(box(0.62, 0.035, 0.27, x, 0.365, -0.75 + row * 0.31));
}
car.add(
  mesh(
    "Battery",
    mergeGeometries([box(1.36, 0.08, 1.88, 0, 0.31, 0.02), ...modules]),
    materials.battery,
  ),
);

const motor = [
  new THREE.CylinderGeometry(0.15, 0.15, 0.34, 40).rotateZ(Math.PI / 2).translate(0.08, 0.4, -1.42),
  new THREE.CylinderGeometry(0.12, 0.17, 0.14, 32).rotateZ(Math.PI / 2).translate(-0.17, 0.39, -1.42),
  new THREE.CylinderGeometry(0.025, 0.025, 1.24, 16).rotateZ(Math.PI / 2).translate(0, 0.36, -1.42),
];
for (let i = 0; i < 7; i += 1) {
  motor.push(
    new THREE.TorusGeometry(0.152, 0.008, 8, 40)
      .rotateY(Math.PI / 2)
      .translate(-0.05 + i * 0.045, 0.4, -1.42),
  );
}
car.add(mesh("Motor", mergeGeometries(motor), materials.metal));

for (const [end, z] of [
  ["F", AXLE_Z.front],
  ["R", AXLE_Z.rear],
]) {
  for (const [suffix, side] of [
    ["L", 1],
    ["R", -1],
  ]) {
    const coil = Array.from({ length: 73 }, (_, i) => {
      const angle = (i / 72) * Math.PI * 12;
      return [
        side * 0.56 + Math.cos(angle) * 0.05,
        0.42 + (i / 72) * 0.26,
        z + 0.1 + Math.sin(angle) * 0.05,
      ];
    });
    car.add(
      mesh(
        `Suspension_${end}${suffix}`,
        mergeGeometries([
          tube(coil, 0.009, 160),
          new THREE.CylinderGeometry(0.02, 0.02, 0.36, 16).translate(side * 0.56, 0.54, z + 0.1),
          ...[-0.16, 0.16].flatMap((spread) => [
            tube([[side * 0.36, 0.3, z + spread], [side * 0.7, 0.29, z]], 0.016, 4),
            tube([[side * 0.4, 0.5, z + spread * 0.8], [side * 0.68, 0.47, z]], 0.013, 4),
          ]),
          new THREE.CylinderGeometry(0.17, 0.17, 0.02, 48)
            .rotateZ(Math.PI / 2)
            .translate(side * 0.78, WHEEL.y, z),
          box(0.05, 0.12, 0.07, side * 0.775, WHEEL.y + 0.1, z - 0.12),
        ]),
        materials.metal,
      ),
    );
  }
}

const interior = new THREE.Group();
interior.name = "Interior";
interior.add(
  mesh(
    "Dashboard",
    mergeGeometries([
      rounded(1.36, 0.16, 0.3).translate(0, 0.79, 0.78),
      rounded(0.5, 0.2, 0.025, 0.012).rotateX(-0.2).translate(0, 0.92, 0.62),
      rounded(0.22, 0.2, 0.9, 0.05).translate(0, 0.52, 0.2),
    ]),
    materials.trim,
  ),
);
const seat = (width, x, z) =>
  mergeGeometries([
    rounded(width, 0.14, 0.5, 0.06).translate(x, 0.55, z),
    rounded(width, 0.56, 0.13, 0.06).rotateX(-0.2).translate(x, 0.83, z - 0.29),
  ]);
interior.add(mesh("Seat_FL", seat(0.48, 0.38, 0.12), materials.seat));
interior.add(mesh("Seat_FR", seat(0.48, -0.38, 0.12), materials.seat));
interior.add(mesh("Seat_Rear", seat(1.24, 0, -0.68), materials.seat));

// 원점 = 회전축 중심, 로컬 Z = 회전축
const steering = mesh(
  "Steering_Wheel",
  mergeGeometries([
    new THREE.TorusGeometry(0.165, 0.014, 12, 56),
    rounded(0.12, 0.08, 0.03, 0.012),
    box(0.3, 0.022, 0.014, 0, 0, 0),
    box(0.022, 0.15, 0.014, 0, -0.08, 0),
  ]),
  materials.seat,
);
steering.position.set(0.38, 0.86, 0.5);
steering.rotation.x = 0.38;
interior.add(steering);
car.add(interior);

const scene = new THREE.Scene();
scene.add(car);
const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
await mkdir(new URL(".", OUTPUT), { recursive: true });
await writeFile(OUTPUT, Buffer.from(glb));

let triangles = 0;
car.traverse((o) => {
  if (o.isMesh) triangles += o.geometry.index.count / 3;
});
console.log(
  `sample-car.glb ${(glb.byteLength / 1024).toFixed(0)}KB, 삼각형 ${Math.round(triangles)}개`,
);
