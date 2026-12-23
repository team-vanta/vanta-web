// 임시 차량 GLB를 만드는 스크립트입니다. 실행: npm run model:sample
//
// 실제 차량이 오기 전까지 웹 기능을 확인하는 용도이며, VANTA 디자인이 아닙니다.
// 단위는 m, 위쪽은 +Y, 차량 앞쪽은 +Z, 좌우는 운전석에서 앞을 보는 기준(왼쪽이 +X)입니다.
import { mkdir, writeFile } from "node:fs/promises";
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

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
  glass: material("Glass", { color: 0x05070a, metalness: 0.1, roughness: 0.06 }),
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
      const name = classify(center);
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

  return loft(sections, ({ x, y, z }) => {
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
  const half = curve([
    [-2.0, 0.6],
    [-0.5, 0.82],
    [0.4, 0.82],
    [1.15, 0.7],
  ]);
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
  return loft(sections, ({ y, z }) =>
    y > top(z) - 0.075 && z > -1.0 && z < 0.12 ? "Body_Roof" : "Glass",
  ).parts;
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

  const pieces = [
    new THREE.TorusGeometry(0.262, 0.014, 12, 64).rotateY(Math.PI / 2).translate(h - 0.012, 0, 0),
    new THREE.CylinderGeometry(0.06, 0.06, 0.04, 32)
      .rotateZ(Math.PI / 2)
      .translate(h - 0.045, 0, 0),
  ];
  for (let i = 0; i < 10; i += 1) {
    pieces.push(
      new THREE.BoxGeometry(0.028, 0.22, 0.026)
        .translate(h - 0.04, 0.15, 0)
        .rotateX((i / 10) * Math.PI * 2),
    );
  }
  const rim = mergeGeometries(pieces);
  const barrel = new THREE.CylinderGeometry(0.264, 0.264, 0.05, 48)
    .rotateZ(Math.PI / 2)
    .translate(-0.02, 0, 0);

  const wheel = new THREE.Group();
  wheel.name = name;
  wheel.position.set(side * WHEEL.x, WHEEL.y, z); // 원점 = 회전축 중심
  for (const [part, geometry, mat] of [
    ["Tire", tire, materials.tire],
    ["Rim", rim, materials.rim],
    ["Barrel", barrel, materials.trim],
  ]) {
    if (side < 0) geometry.rotateY(Math.PI);
    wheel.add(mesh(`${name}_${part}`, geometry, mat));
  }
  return wheel;
}

function mesh(name, geometry, mat) {
  geometry.deleteAttribute("uv");
  const object = new THREE.Mesh(geometry, mat);
  object.name = name;
  return object;
}

const car = new THREE.Group();
car.name = "Car";

const body = buildBody();
for (const [name, geometry] of Object.entries(body.parts)) {
  const part = mesh(name, geometry, materials.paint);
  if (name.startsWith("Door_")) {
    // 원점 = 힌지(도어의 앞쪽 끝)
    const hinge = new THREE.Vector3(
      name.endsWith("L") ? 0.93 : -0.93,
      0.56,
      name[5] === "F" ? 0.92 : 0,
    );
    geometry.translate(-hinge.x, -hinge.y, -hinge.z);
    part.position.copy(hinge);
  }
  car.add(part);
}

const cabin = buildCabin();
car.add(mesh("Glass", cabin.Glass, materials.glass));
car.add(mesh("Body_Roof", cabin.Body_Roof, materials.paint));
car.add(
  mesh("Underbody", new THREE.BoxGeometry(1.38, 0.44, 3.9).translate(0, 0.42, 0), materials.trim),
);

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
  car.add(
    mesh(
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
    ),
  );
}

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
