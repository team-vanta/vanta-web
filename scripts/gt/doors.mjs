// 차체 옆면과 한 면인 도어를 도어 경계선을 따라 잘라 냅니다.
// 경계선은 원본이 DoorSeam_*을 그린 식과 같습니다. 바깥 곡면의 모양은 그대로입니다.
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

/** 도어 경계 세 줄. [어깨에서의 z, 아래로 갈수록 기우는 정도, 휘는 정도] (m) */
const SEAMS = [
  [0.959, -0.097, -0.013],
  [-0.136, -0.008, -0.025],
  [-0.934, 0.087, -0.049],
];
/** 도어 아랫변이 옆면 높이에서 차지하는 자리 */
const BOTTOM = 0.056;
/** 도어 두께 */
const THICKNESS = 0.1;

export const SEAM_Z = SEAMS.map(([z]) => z);

const seamZ = ([z, lean, bow], a) => z + (1 - a) * lean + bow * Math.sin(Math.PI * a);

/** 도형을 꼭짓점 묶음(삼각형 목록)으로 풉니다. */
function toTriangles(geometry) {
  const { position, normal } = geometry.attributes;
  const order = geometry.index?.array ?? [...Array(position.count).keys()];
  const triangles = [];
  for (let i = 0; i < order.length; i += 3) {
    triangles.push(
      [0, 1, 2].map((k) => ({
        p: new THREE.Vector3().fromBufferAttribute(position, order[i + k]),
        n: new THREE.Vector3().fromBufferAttribute(normal, order[i + k]),
      })),
    );
  }
  return triangles;
}

function toGeometry(triangles) {
  const vertices = triangles.flat();
  const geometry = new THREE.BufferGeometry();
  for (const [name, key] of [
    ["position", "p"],
    ["normal", "n"],
  ]) {
    const values = vertices.flatMap((v) => v[key].toArray());
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
  }
  return mergeVertices(geometry, 1e-6);
}

const mix = (a, b, t) => ({
  p: a.p.clone().lerp(b.p, t),
  n: a.n.clone().lerp(b.n, t).normalize(),
});

/** side(p)가 0 이상인 쪽과 나머지로 자릅니다. */
function cut(triangles, side) {
  const inside = [];
  const outside = [];
  const fan = (polygon, target) => {
    for (let i = 1; i < polygon.length - 1; i += 1) {
      target.push([polygon[0], polygon[i], polygon[i + 1]]);
    }
  };
  for (const triangle of triangles) {
    const d = triangle.map((v) => side(v.p));
    if (d.every((value) => value >= 0)) inside.push(triangle);
    else if (d.every((value) => value <= 0)) outside.push(triangle);
    else {
      const kept = [];
      const rest = [];
      for (let i = 0; i < 3; i += 1) {
        const j = (i + 1) % 3;
        if (d[i] >= 0) kept.push(triangle[i]);
        if (d[i] <= 0) rest.push(triangle[i]);
        if (d[i] * d[j] < 0) {
          const middle = mix(triangle[i], triangle[j], d[i] / (d[i] - d[j]));
          kept.push(middle);
          rest.push(middle);
        }
      }
      fan(kept, inside);
      fan(rest, outside);
    }
  }
  return [inside, outside];
}

/** z 범위 안과 밖으로 나눕니다. 도어 트림, 몰딩처럼 곧게 잘라도 되는 부품에 씁니다. */
export function splitByZ(geometry, from, to) {
  const [below, above] = cut(toTriangles(geometry), (p) => from - p.z);
  const [inside, rest] = cut(below, (p) => p.z - to);
  return { inside: toGeometry(inside), outside: toGeometry([...above, ...rest]) };
}

/** 옆면 높이를 0(아래)~1(어깨)로 바꾸는 함수. 어깨선은 옆면 메시에서 읽습니다. */
function heightRatio(flank) {
  const top = new Map();
  let low = Infinity;
  for (const { p } of toTriangles(flank).flat()) {
    const z = Math.round(p.z * 1e4) / 1e4;
    top.set(z, Math.max(top.get(z) ?? -Infinity, p.y));
    low = Math.min(low, p.y);
  }
  const line = [...top].sort((a, b) => a[0] - b[0]);
  return (p) => {
    const i = THREE.MathUtils.clamp(
      line.findIndex(([z]) => z >= p.z),
      1,
      line.length - 1,
    );
    const [[z0, y0], [z1, y1]] = [line[i - 1], line[i]];
    const high = THREE.MathUtils.lerp(y0, y1, THREE.MathUtils.clamp((p.z - z0) / (z1 - z0), 0, 1));
    return THREE.MathUtils.clamp((p.y - low) / (high - low), 0, 1);
  };
}

/** 잘린 가장자리를 안쪽으로 이어 두께가 보이게 합니다. */
function edgeWalls(triangles, isSeam) {
  const key = ({ p }) => p.toArray().map((v) => Math.round(v * 1e5)).join();
  const edges = new Map();
  for (const triangle of triangles) {
    triangle.forEach((a, i) => {
      const b = triangle[(i + 1) % 3];
      const id = [key(a), key(b)].sort().join("|");
      edges.set(id, edges.has(id) ? null : [a, b]);
    });
  }
  const walls = [];
  for (const edge of edges.values()) {
    if (!edge || !edge.every((v) => isSeam(v.p))) continue;
    const [a, b] = edge;
    const [c, d] = [a, b].map((v) => v.p.clone().addScaledVector(v.n, -THICKNESS));
    const n = new THREE.Vector3().crossVectors(b.p.clone().sub(a.p), c.clone().sub(a.p));
    if (n.length() < 1e-9) continue;
    n.normalize();
    const [va, vb, vc, vd] = [a.p, b.p, c, d].map((p) => ({ p, n }));
    walls.push([va, vb, vd], [va, vd, vc]);
  }
  return walls;
}

/**
 * 한쪽 옆면(flank)과 어깨면(shoulder)에서 앞뒤 도어를 잘라 냅니다.
 * paint는 바깥 면, trim은 안쪽 면과 가장자리입니다.
 */
export function cutDoors(flank, shoulder) {
  const ratio = heightRatio(flank);
  const areas = [
    { triangles: toTriangles(flank), a: ratio },
    { triangles: toTriangles(shoulder), a: () => 1 },
  ];
  const doors = [0, 1].map((i) => {
    const pieces = areas.map((area) => {
      const steps = [
        (p) => seamZ(SEAMS[i], area.a(p)) - p.z,
        (p) => p.z - seamZ(SEAMS[i + 1], area.a(p)),
        (p) => area.a(p) - BOTTOM,
      ];
      let inside = area.triangles;
      const left = [];
      for (const step of steps) {
        const [kept, rest] = cut(inside, step);
        inside = kept;
        left.push(...rest);
      }
      area.triangles = left;
      return inside;
    });
    return pieces.flat();
  });

  const near = (value) => Math.abs(value) < 2e-3;
  const isSeam = (p) => {
    const a = ratio(p);
    return SEAMS.some((seam) => near(p.z - seamZ(seam, a))) || near((a - BOTTOM) * 0.7);
  };
  const body = areas.flatMap((area) => area.triangles);
  return {
    body: { paint: toGeometry(body), trim: toGeometry(edgeWalls(body, isSeam)) },
    doors: doors.map((paint) => {
      const lining = paint.map((triangle) =>
        triangle
          .map(({ p, n }) => ({ p: p.clone().addScaledVector(n, -THICKNESS), n: n.clone().negate() }))
          .reverse(),
      );
      return {
        paint: toGeometry(paint),
        trim: toGeometry([...lining, ...edgeWalls(paint, isSeam)]),
      };
    }),
  };
}
