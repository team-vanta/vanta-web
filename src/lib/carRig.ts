import {
  Box3,
  Color,
  MathUtils,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Material,
  type Object3D,
  type Raycaster,
  Quaternion,
  Vector2,
  Vector3,
} from "three";
import { STEERING_LIMIT, type ModelSummary, type useViewerStore } from "@/store/useViewerStore";
import { addSectionLines, type LineUniforms } from "./lineMaterial";
import { INTERIOR, MATERIAL, RIM_OPTIONS, RIM_SUFFIX, findMaterials } from "./model";
import { PARTS, STAGES, type Part, type PartId } from "./parts";

type ViewerState = ReturnType<typeof useViewerStore.getState>;

const LINE = { idle: new Color("#c9ced4"), active: new Color("#6da2ba") };
const HEAD_LAMP_INTENSITY = 5;
const TAIL_LAMP_INTENSITY = 3;
/** 강조하지 않은 단면선의 밝기 */
const BRIGHTNESS = 0.8;
const DOOR_ANGLE = MathUtils.degToRad(58);
const WHEEL_TURN = MathUtils.degToRad(28);
const DRIVE_SPEED = 7; // rad/s
/** 부품 보기에서 부품이 펼쳐지는 정도 */
const PARTS_SPREAD = 0.8;

const ORIGIN = new Vector3();
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** 스크롤이 정하는 값. GSAP이 이 값을 바꾸고 CarRig가 차에 옮깁니다. */
export type ScrollPose = {
  /** 부품별 조립 정도. 0 떨어져 있음, 1 제자리 */
  seat: Record<PartId, number>;
  /** 부품별로 재질이 채워진 정도 */
  reveal: Record<PartId, number>;
  /** 부품별 강조색 정도 */
  active: Record<PartId, number>;
  lamps: number;
  studio: number;
  camera: { angle: number; tilt: number; distance: number; height: number };
};

type BoundNode = {
  node: Object3D;
  position: Vector3;
  quaternion: Quaternion;
  /** 펼쳤을 때의 이동량 (부모 좌표) */
  offset: Vector3;
};

class BoundPart {
  readonly nodes: BoundNode[] = [];
  /** 제자리에 있을 때의 중심, 펼쳤을 때의 이동량, 크기 (차량 좌표) */
  readonly center = new Vector3();
  readonly offset = new Vector3();
  size = 1;
  /** 지금 떨어져 있는 정도 */
  spread = 0;
  /** 조작으로 펼친 정도 */
  manual = 0;
  /** 부품 보기에서 단면선으로 바뀐 정도 */
  drawn = 0;
  highlight = 0;
  brightness = BRIGHTNESS;
  readonly uniforms: LineUniforms = {
    uReveal: { value: 0 },
    uLine: { value: 0 },
    uOverlay: { value: 0 },
    uLineColor: { value: LINE.idle.clone() },
    uBounds: { value: new Vector2() },
  };

  constructor(readonly spec: Part) {}
}

/** 부품 이름으로 GLB를 묶고, 화면 상태에 맞춰 움직입니다. */
export class CarRig {
  readonly scroll: ScrollPose;
  readonly model: ModelSummary;
  /** 헤드램프 빛이 시작되는 자리 (차량 좌표) */
  readonly beams: Vector3[] = [];
  readonly bounds = new Box3();
  /** 불러온 뒤 선이 서서히 나타나는 정도 */
  readonly intro = { value: 0 };
  /** 점등 다시 보기가 바꾸는 밝기 */
  readonly replay = { lamps: 1, studio: 1 };
  /** 바닥과 그림자가 보이는 정도 */
  ground = 0;
  lampLevel = 0;
  studioLevel = 0;

  private readonly parts = new Map<PartId, BoundPart>();
  private readonly paints: Color[] = [];
  private readonly paintGoal = new Color();
  private readonly glass: Material[];
  private readonly headLamps: MeshStandardMaterial[];
  private readonly tailLamps: MeshStandardMaterial[];
  private readonly rims: { mesh: Mesh; original: Mesh["geometry"] }[] = [];
  private readonly rimOptions: Mesh["geometry"][] = [];
  private readonly interior: Object3D | undefined;
  private readonly doors = new Map<string, { bound: BoundNode; side: number; angle: number }>();
  private readonly wheels: { bound: BoundNode; steers: boolean }[] = [];
  private readonly steeringWheel: BoundNode | undefined;
  private spin = 0;
  private speed = 0;
  private steering = 0;
  private head = 1;
  private tail = 1;
  private clear = 0;

  constructor(readonly car: Object3D) {
    car.updateWorldMatrix(true, true);
    const toCar = new Matrix4().copy(car.matrixWorld).invert();
    const carMatrix = (node: Object3D) => new Matrix4().multiplyMatrices(toCar, node.matrixWorld);

    // 1. 이름으로 부품을 찾습니다.
    const owner = new Map<Object3D, { part: BoundPart; offset: Vector3 }>();
    for (const spec of PARTS) {
      const part = new BoundPart(spec);
      for (const [name, offset] of Object.entries({ ...spec.nodes, ...spec.extras })) {
        const node = car.getObjectByName(name);
        if (!node) continue;
        owner.set(node, { part, offset: new Vector3(...offset) });
        if (name in spec.nodes) this.parts.set(spec.id, part);
      }
    }

    const ownerOf = (object: Object3D | null) => {
      for (let node = object; node; node = node.parent) {
        const found = owner.get(node);
        if (found) return found;
      }
      return undefined;
    };

    // 2. 제자리와 펼친 자리를 기억합니다. 부모도 움직이는 부품이면 그만큼 뺍니다.
    for (const [node, { part, offset }] of owner) {
      const parentOffset = ownerOf(node.parent)?.offset ?? ORIGIN;
      const toParent = new Matrix3()
        .setFromMatrix4(node.parent ? carMatrix(node.parent) : new Matrix4())
        .invert();
      part.nodes.push({
        node,
        position: node.position.clone(),
        quaternion: node.quaternion.clone(),
        offset: offset.clone().sub(parentOffset).applyMatrix3(toParent),
      });
    }

    // 3. 재질을 부품마다 나누고 단면선을 더합니다.
    const boxes = new Map<BoundPart, Box3>();
    const unknown = new Set<string>();
    const body = this.parts.get("body");
    const options = car.getObjectByName(RIM_OPTIONS);
    if (options) {
      options.visible = false;
      options.traverse((object) => {
        if (object instanceof Mesh) this.rimOptions.push(object.geometry);
      });
    }
    car.traverse((object) => {
      if (!(object instanceof Mesh) || (options && isInside(object, options))) return;
      const found = ownerOf(object)?.part;
      if (!found) unknown.add(object.name);
      const part = found ?? body;
      if (!part) return;
      const matrix = carMatrix(object);
      object.geometry.computeBoundingBox();
      const box = new Box3().copy(object.geometry.boundingBox!).applyMatrix4(matrix);
      this.bounds.union(box);
      if (found) boxes.set(part, (boxes.get(part) ?? new Box3()).union(box));

      const size = box.getSize(new Vector3());
      const longest = Math.max(size.x, size.y, size.z);
      const spacing = longest > 2 ? 0.1 : longest > 0.9 ? 0.06 : 0.035;
      const prepare = (material: Material) => {
        const copy = material.clone();
        addSectionLines(copy, part.uniforms, matrix, spacing);
        return copy;
      };
      object.material = Array.isArray(object.material)
        ? object.material.map(prepare)
        : prepare(object.material);
      if (object.name.endsWith(RIM_SUFFIX)) {
        this.rims.push({ mesh: object, original: object.geometry });
      }
    });
    if (unknown.size > 0) {
      console.warn(`[모델링 규칙] parts.ts에 없는 오브젝트: ${[...unknown].join(", ")}`);
    }

    for (const [part, box] of boxes) {
      part.uniforms.uBounds.value.set(box.min.z, box.max.z);
      // 도어나 바퀴처럼 여러 개인 부품은 첫 번째 것을 대표로 가리킵니다.
      const [first, offset] = Object.entries(part.spec.nodes).find(([name]) =>
        car.getObjectByName(name),
      )!;
      const one = new Box3().setFromObject(car.getObjectByName(first)!).applyMatrix4(toCar);
      const size = one.getSize(new Vector3());
      one.getCenter(part.center);
      part.size = Math.max(size.x, size.y, size.z);
      part.offset.set(...offset);
    }

    // 4. 조작할 대상을 모읍니다.
    const standard = (name: string) =>
      findMaterials(car, name).filter((m) => m instanceof MeshStandardMaterial);
    for (const material of standard(MATERIAL.paint)) this.paints.push(material.color);
    this.headLamps = standard(MATERIAL.headLamp);
    this.tailLamps = standard(MATERIAL.tailLamp);
    this.glass = findMaterials(car, MATERIAL.glass);
    for (const material of this.glass) {
      material.transparent = true;
      material.depthWrite = false;
    }
    this.interior = car.getObjectByName(INTERIOR);

    for (const bound of this.parts.get("doors")?.nodes ?? []) {
      const side = Math.sign(carMatrix(bound.node).elements[12]) || 1;
      this.doors.set(bound.node.name, { bound, side, angle: 0 });
    }
    const wheels = this.parts.get("wheels")?.nodes ?? [];
    const wheelZ = wheels.map(({ node }) => carMatrix(node).elements[14]);
    const middle = (Math.min(...wheelZ) + Math.max(...wheelZ)) / 2;
    wheels.forEach((bound, i) => this.wheels.push({ bound, steers: wheelZ[i] > middle }));
    this.steeringWheel = this.parts.get("steering")?.nodes[0];

    for (const { node } of this.parts.get("headLamps")?.nodes ?? []) {
      this.beams.push(new Box3().setFromObject(node).getCenter(new Vector3()).applyMatrix4(toCar));
    }

    const zero = () =>
      Object.fromEntries(PARTS.map((part) => [part.id, 0])) as Record<PartId, number>;
    this.scroll = {
      seat: zero(),
      reveal: zero(),
      active: zero(),
      lamps: 0,
      studio: 1.25,
      camera: { angle: 38, tilt: 74, distance: 1.55, height: 1.15 },
    };
    this.model = {
      parts: [...this.parts.keys()],
      doors: [...this.doors.keys()],
      rims: this.rims.length > 0 ? 1 + this.rimOptions.length : 1,
      hasInterior: Boolean(this.interior),
    };
  }

  /** 모델에 부품이 하나라도 있는 조립 단계 */
  get stages() {
    return STAGES.map((stage) => ({
      ...stage,
      parts: PARTS.filter((part) => part.stage === stage.id && this.parts.has(part.id)).map(
        (part) => part.id,
      ),
    })).filter((stage) => stage.parts.length > 0);
  }

  /** 지금 화면에서 부품의 가운데가 있는 자리 */
  anchor(id: PartId, target: Vector3) {
    const part = this.parts.get(id);
    if (!part) return target.set(0, 0, 0);
    return target.copy(part.center).addScaledVector(part.offset, part.spread);
  }

  sizeOf(id: PartId) {
    return this.parts.get(id)?.size ?? 1;
  }

  /** 화면에서 누른 곳에 있는 부품과 오브젝트 이름 */
  pick(raycaster: Raycaster): { part: PartId; node: string } | undefined {
    for (const hit of raycaster.intersectObject(this.car, true)) {
      let hidden = false;
      let found: { part: PartId; node: string } | undefined;
      for (let node: Object3D | null = hit.object; node; node = node.parent) {
        if (!node.visible) hidden = true;
        if (found) continue;
        for (const [id, part] of this.parts) {
          if (part.nodes.some((bound) => bound.node === node)) found = { part: id, node: node.name };
        }
      }
      if (found && !hidden) return found;
    }
    return undefined;
  }

  /**
   * 한 프레임만큼 움직입니다. 아직 움직이는 중이면 true를 돌려줍니다.
   * calm이면 중간 움직임 없이 바로 도착합니다.
   */
  update(delta: number, state: ViewerState, calm = false): boolean {
    const moving = { value: false };
    const damp = (from: number, to: number, speed: number) => {
      const next = MathUtils.damp(from, to, speed, delta);
      if (calm || Math.abs(next - to) < 1e-3) return to;
      moving.value = true;
      return next;
    };

    const ready = state.phase === "ready";
    const inspecting = ready && state.mode === "parts";
    const spreadGoal = !ready ? 0 : inspecting ? PARTS_SPREAD : state.spread;

    let seated = 1;
    let mostDrawn = 0;
    for (const [id, part] of this.parts) {
      const { uniforms } = part;
      const seat = this.scroll.seat[id];
      // 조작 중에 펼친 정도는 따로 따라가고, 스크롤로 떨어진 정도와 큰 쪽을 씁니다.
      part.manual = damp(part.manual, spreadGoal, 5);
      part.spread = Math.max(1 - seat, part.manual);
      seated = Math.min(seated, 1 - part.spread);
      for (const { node, position, offset } of part.nodes) {
        node.position.copy(position).addScaledVector(offset, part.spread);
      }

      const chosen = inspecting && state.selected === id;
      part.drawn = damp(part.drawn, inspecting && !chosen ? 1 : 0, 6);
      mostDrawn = Math.max(mostDrawn, part.drawn);
      uniforms.uReveal.value = Math.min(this.scroll.reveal[id], 1 - part.drawn);
      const highlight = Math.max(this.scroll.active[id], chosen ? 1 : 0);
      part.highlight = damp(part.highlight, highlight, 10);
      const accent = part.highlight;
      uniforms.uLineColor.value.copy(LINE.idle).lerp(LINE.active, accent);
      const dimmed = inspecting && state.selected !== null && !chosen;
      part.brightness = damp(part.brightness, dimmed ? 0.2 : BRIGHTNESS, 6);
      uniforms.uLine.value = MathUtils.lerp(part.brightness, 1, accent) * this.intro.value;
      uniforms.uOverlay.value = chosen ? accent * 0.75 : 0;
    }
    // 바닥과 그림자는 모든 부품이 제자리에 있을 때만 보입니다.
    this.ground = MathUtils.smoothstep(seated, 0.75, 1);

    // 도장과 유리
    this.paintGoal.set(state.paint);
    for (const color of this.paints) {
      color.setRGB(
        damp(color.r, this.paintGoal.r, 7),
        damp(color.g, this.paintGoal.g, 7),
        damp(color.b, this.paintGoal.b, 7),
      );
    }
    this.clear = damp(this.clear, state.glassClear, 8);
    for (const material of this.glass) material.opacity = 1 - this.clear * 0.94;

    // 램프와 조명
    this.head = damp(this.head, state.headLamp ? 1 : 0, 14);
    this.tail = damp(this.tail, state.tailLamp ? 1 : 0, 14);
    const lamps = this.scroll.lamps * this.replay.lamps;
    this.lampLevel = lamps * this.head * (1 - mostDrawn);
    this.studioLevel = this.scroll.studio * this.replay.studio;
    for (const material of this.headLamps) {
      material.emissiveIntensity = lamps * this.head * HEAD_LAMP_INTENSITY;
    }
    for (const material of this.tailLamps) {
      material.emissiveIntensity = lamps * this.tail * TAIL_LAMP_INTENSITY;
    }

    // 도어. 펼친 상태에서는 닫습니다.
    for (const [name, door] of this.doors) {
      const open = ready && !inspecting && state.openDoors.includes(name);
      door.angle = damp(door.angle, open ? 1 : 0, 5);
      turn(door.bound, Y, -door.side * door.angle * DOOR_ANGLE);
    }

    // 스티어링 휠과 바퀴
    this.steering = damp(this.steering, ready ? state.steering / STEERING_LIMIT : 0, 7);
    if (this.steeringWheel) {
      turn(this.steeringWheel, Z, this.steering * MathUtils.degToRad(STEERING_LIMIT));
    }
    this.speed = damp(this.speed, ready && state.driving && !inspecting ? 1 : 0, 2.5);
    this.spin = (this.spin + this.speed * DRIVE_SPEED * delta) % (Math.PI * 2);
    for (const { bound, steers } of this.wheels) {
      turn(bound, Y, steers ? -this.steering * WHEEL_TURN : 0);
      bound.node.rotateOnAxis(X, this.spin);
    }
    for (const { mesh, original } of this.rims) {
      mesh.geometry = state.rim === 0 ? original : (this.rimOptions[state.rim - 1] ?? original);
    }

    if (this.interior) this.interior.visible = !ready || inspecting || state.interior;

    return moving.value || this.speed > 0;
  }

}

const rotation = new Quaternion();

/** GLB에 저장된 자세를 기준으로 축을 따라 돌립니다. */
function turn({ node, quaternion }: BoundNode, axis: Vector3, angle: number) {
  node.quaternion.copy(quaternion).multiply(rotation.setFromAxisAngle(axis, angle));
}

function isInside(object: Object3D, ancestor: Object3D) {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (node === ancestor) return true;
  }
  return false;
}

const rigs = new WeakMap<Object3D, CarRig>();

/** 같은 GLB는 한 번만 묶습니다. 두 번 묶으면 움직인 자리를 제자리로 기억하게 됩니다. */
export function getCarRig(car: Object3D): CarRig {
  const existing = rigs.get(car);
  if (existing) return existing;
  const rig = new CarRig(car);
  rigs.set(car, rig);
  return rig;
}
