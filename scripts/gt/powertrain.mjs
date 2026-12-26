// 원본에 없는 섀시, 배터리, 모터, 서스펜션입니다.
// 전기차의 구조를 보여 주려고 GT의 축거와 바닥 높이에 맞춰 만든 제안 형상이며, 실제 설계가 아닙니다.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const AXLE = { front: 1.5, rear: -1.4, y: 0.375 };

const material = (name, color, metalness, roughness) =>
  Object.assign(new THREE.MeshStandardMaterial({ color, metalness, roughness }), { name });
const MATERIALS = {
  frame: material("Frame", 0x4b5259, 0.7, 0.55),
  metal: material("Metal", 0x8b9299, 0.85, 0.42),
  casing: material("Battery", 0x3b4249, 0.5, 0.5),
  cable: material("Cable", 0x6da2ba, 0.1, 0.5),
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function block([w, h, d], [x, y, z], radius = 0.012) {
  const r = Math.min(radius, w / 2.1, h / 2.1, d / 2.1);
  return new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z);
}

function rod(from, to, radius, sides = 20) {
  const axis = to.clone().sub(from);
  return new THREE.CylinderGeometry(radius, radius, axis.length(), sides)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.normalize()))
    .translate(...from.clone().add(to).divideScalar(2));
}

function tube(points, radius, segments = 48, sides = 10) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, sides);
}

function chassis() {
  const pieces = [];
  for (const s of [-1, 1]) {
    pieces.push(
      block([0.09, 0.11, 2.05], [s * 0.735, 0.235, 0.03]),
      // 앞뒤 바퀴 사이를 지나는 세로 빔
      tube([V(s * 0.7, 0.24, 0.98), V(s * 0.46, 0.36, 1.24), V(s * 0.42, 0.42, 1.6), V(s * 0.42, 0.42, 2.12)], 0.034),
      tube([V(s * 0.7, 0.24, -0.92), V(s * 0.46, 0.36, -1.14), V(s * 0.44, 0.42, -1.5), V(s * 0.44, 0.42, -2.08)], 0.034),
      // 서스펜션이 매달리는 기둥
      rod(V(s * 0.43, 0.42, AXLE.front), V(s * 0.5, 0.7, AXLE.front), 0.03),
      rod(V(s * 0.45, 0.42, AXLE.rear), V(s * 0.5, 0.72, AXLE.rear), 0.03),
    );
  }
  pieces.push(
    block([1.5, 0.08, 0.07], [0, 0.23, 1.02]),
    block([1.5, 0.08, 0.07], [0, 0.23, -0.96]),
    block([1.24, 0.1, 0.05], [0, 0.42, 2.14]),
    block([1.24, 0.1, 0.05], [0, 0.42, -2.1]),
    block([0.86, 0.05, 0.06], [0, 0.4, 1.76]),
    block([0.9, 0.05, 0.06], [0, 0.4, -1.84]),
  );
  return [["frame", pieces]];
}

function battery() {
  const tray = [block([1.34, 0.035, 1.84], [0, 0.198, 0.03], 0.015)];
  const modules = [];
  for (const x of [-0.325, 0.325]) {
    for (let i = 0; i < 6; i += 1) {
      const z = 0.03 + (i - 2.5) * 0.298;
      modules.push(block([0.61, 0.075, 0.272], [x, 0.252, z], 0.01));
      for (let k = -2; k <= 2; k += 1) {
        tray.push(new THREE.BoxGeometry(0.56, 0.008, 0.012).translate(x, 0.292, z + k * 0.048));
      }
    }
  }
  const cable = [
    tube([V(0, 0.3, 0.86), V(0, 0.302, 0), V(0, 0.302, -0.9)], 0.011),
    block([0.2, 0.05, 0.09], [0, 0.27, -0.93]),
  ];
  return [["metal", tray], ["casing", modules], ["cable", cable]];
}

/** 뒤 차축에 놓인 모터와 감속기, 그 위의 인버터 */
function motor() {
  const z = AXLE.rear - 0.24;
  const metal = [
    rod(V(0.06, 0.35, z), V(0.38, 0.35, z), 0.125, 48),
    block([0.13, 0.27, 0.42], [-0.02, 0.35, AXLE.rear - 0.13], 0.05),
  ];
  for (let i = 0; i < 9; i += 1) {
    const x = 0.09 + i * 0.032;
    metal.push(rod(V(x, 0.35, z), V(x + 0.01, 0.35, z), 0.137, 48));
  }
  for (const s of [-1, 1]) {
    metal.push(rod(V(s * 0.04, AXLE.y, AXLE.rear), V(s * 0.68, AXLE.y, AXLE.rear), 0.019));
    for (const x of [0.14, 0.6]) {
      metal.push(rod(V(s * x, AXLE.y, AXLE.rear), V(s * (x + 0.07), AXLE.y, AXLE.rear), 0.04, 28));
    }
  }
  const inverter = [block([0.34, 0.07, 0.24], [0.2, 0.52, z], 0.02)];
  const cable = [-1, 0, 1].map((k) =>
    tube([V(0.36, 0.52, z + k * 0.05), V(0.43, 0.48, z + k * 0.05), V(0.38, 0.4, z + k * 0.05)], 0.01, 20),
  );
  return [["metal", metal], ["casing", inverter], ["cable", cable]];
}

/** 위아래 팔과 너클, 스프링이 감긴 댐퍼 */
function suspension(side, z) {
  const at = (x, y, dz) => V(side * x, y, z + dz);
  const metal = [
    rod(at(0.44, 0.27, 0.16), at(0.67, 0.25, 0), 0.017),
    rod(at(0.44, 0.27, -0.16), at(0.67, 0.25, 0), 0.017),
    rod(at(0.46, 0.54, 0.12), at(0.65, 0.53, 0), 0.014),
    rod(at(0.46, 0.54, -0.12), at(0.65, 0.53, 0), 0.014),
    rod(at(0.67, 0.24, 0), at(0.65, 0.54, 0), 0.026),
    rod(at(0.64, AXLE.y, 0), at(0.72, AXLE.y, 0), 0.065, 32),
    rod(at(0.6, 0.28, 0.04), at(0.52, 0.72, 0.04), 0.018),
  ];
  const [bottom, top] = [at(0.585, 0.36, 0.04), at(0.525, 0.69, 0.04)];
  const axis = top.clone().sub(bottom);
  const u = V(0, 0, 1);
  const w = new THREE.Vector3().crossVectors(axis, u).normalize();
  const coil = Array.from({ length: 97 }, (_, i) => {
    const angle = (i / 96) * Math.PI * 2 * 6;
    return bottom
      .clone()
      .addScaledVector(axis, i / 96)
      .addScaledVector(u, 0.045 * Math.cos(angle))
      .addScaledVector(w, 0.045 * Math.sin(angle));
  });
  return [["metal", metal], ["cable", [tube(coil, 0.007, 220, 8)]]];
}

/** 부품 이름 → [재질, 도형들] 목록 */
export function buildPowertrain() {
  const parts = {
    Chassis: chassis(),
    Battery: battery(),
    Motor: motor(),
    Suspension_FL: suspension(1, AXLE.front),
    Suspension_FR: suspension(-1, AXLE.front),
    Suspension_RL: suspension(1, AXLE.rear),
    Suspension_RR: suspension(-1, AXLE.rear),
  };
  return Object.entries(parts).map(([name, groups]) => [
    name,
    groups.map(([key, geometries]) => [MATERIALS[key], geometries]),
  ]);
}
