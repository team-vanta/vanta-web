"use client";

import { useEffect, useRef } from "react";
import { PerspectiveCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Fog, MathUtils, Raycaster, Vector2, Vector3 } from "three";
import type { CarRig } from "@/lib/carRig";
import { prefersReducedMotion } from "@/lib/motion";
import { useViewerStore } from "@/store/useViewerStore";
import { hotspots } from "./hotspots";

const KEY_STEP = 10;
const TILT = { min: 40, max: 86 }; // 차 안이나 바닥 아래로 들어가지 않는 범위
const CLICK_DISTANCE = 6;
/** 조작 패널이 오른쪽으로 가는 화면 너비. Tailwind lg와 같습니다. */
const WIDE = 1024;

type Props = {
  rig: CarRig;
  /** 드래그와 화살표 키를 받을 바깥 요소 */
  container: React.RefObject<HTMLElement | null>;
};

export function CameraRig({ rig, container }: Props) {
  const getThree = useThree((state) => state.get);
  const drag = useRef({ angle: 0, tilt: 0 });
  const view = useRef({
    ...rig.scroll.camera,
    x: 0,
    z: 0,
    shiftX: 0,
    shiftY: 0,
    started: false,
  });

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const start = new Vector2();
    let pointer: number | null = null;
    let last = { x: 0, y: 0 };
    const isReady = () => useViewerStore.getState().phase === "ready";

    const onDown = (event: PointerEvent) => {
      if (!isReady() || !event.isPrimary || event.button !== 0) return;
      pointer = event.pointerId;
      start.set(event.clientX, event.clientY);
      last = { x: event.clientX, y: event.clientY };
      element.setPointerCapture(pointer);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      // 화면 높이만큼 끌면 반 바퀴 남짓 돕니다.
      const scale = 220 / element.clientHeight;
      drag.current.angle -= (event.clientX - last.x) * scale;
      if (event.pointerType === "mouse") drag.current.tilt -= (event.clientY - last.y) * scale;
      last = { x: event.clientX, y: event.clientY };
      getThree().invalidate();
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      if (event.type === "pointerup" && moved < CLICK_DISTANCE) press(event);
    };
    const press = (event: PointerEvent) => {
      const { camera } = getThree();
      const box = element.getBoundingClientRect();
      const raycaster = new Raycaster();
      raycaster.setFromCamera(
        new Vector2(
          ((event.clientX - box.left) / box.width) * 2 - 1,
          1 - ((event.clientY - box.top) / box.height) * 2,
        ),
        camera,
      );
      const hit = rig.pick(raycaster);
      const state = useViewerStore.getState();
      if (state.mode === "parts") {
        state.select(hit?.part ?? null);
      } else if (hit?.part === "doors") {
        state.toggleDoor(hit.node);
      } else if (hit?.part === "headLamps") {
        state.set({ headLamp: !state.headLamp });
      } else if (hit?.part === "tailLamp") {
        state.set({ tailLamp: !state.tailLamp });
      } else if (hit?.part === "wheels") {
        state.set({ driving: !state.driving });
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!direction || !isReady()) return;
      event.preventDefault();
      drag.current.angle += direction * KEY_STEP;
      getThree().invalidate();
    };

    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onUp);
    element.addEventListener("keydown", onKeyDown);
    return () => {
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onUp);
      element.removeEventListener("keydown", onKeyDown);
    };
  }, [container, getThree, rig]);

  useFrame(({ camera, scene, size, invalidate }, rawDelta) => {
    // 요청할 때만 그리므로 쉬었다가 그리는 첫 프레임의 시간은 길 수 있습니다.
    // 너무 짧게 자르면 느린 기기에서 움직임이 늘어지므로 0.1초까지는 그대로 씁니다.
    const delta = Math.min(rawDelta, 0.1);
    const calm = prefersReducedMotion();
    const state = useViewerStore.getState();
    const ready = state.phase === "ready";
    const inspecting = ready && state.mode === "parts";
    const wide = size.width >= WIDE;

    let moving = rig.update(delta, state, calm);

    const offset = drag.current;
    if (!ready) {
      // 다시 스크롤을 올리면 가까운 쪽으로 돌아 정해진 각도로 갑니다.
      offset.angle = MathUtils.euclideanModulo(offset.angle + 180, 360) - 180;
      offset.angle = calm ? 0 : MathUtils.damp(offset.angle, 0, 6, delta);
      offset.tilt = calm ? 0 : MathUtils.damp(offset.tilt, 0, 6, delta);
      if (Math.abs(offset.angle) + Math.abs(offset.tilt) > 0.05) moving = true;
    }

    const script = rig.scroll.camera;
    const spread = ready && !inspecting ? state.spread : 0;
    const baseTilt = inspecting ? 72 : script.tilt - spread * 10;
    offset.tilt = MathUtils.clamp(offset.tilt, TILT.min - baseTilt, TILT.max - baseTilt);
    const goal = {
      angle: script.angle + offset.angle,
      tilt: baseTilt + offset.tilt,
      distance: script.distance + spread * 0.55,
      height: script.height + spread * 0.55,
      x: 0,
      z: 0,
      shiftX: wide ? (ready ? 0.12 : -0.13) : 0,
      shiftY: wide ? 0 : ready ? 0.2 : 0.1,
    };
    if (inspecting) {
      goal.distance = 1.45;
      goal.height = 1.05;
      if (state.selected) {
        rig.anchor(state.selected, point);
        goal.x = point.x;
        goal.height = point.y;
        goal.z = point.z;
        goal.distance = MathUtils.clamp(0.42 + rig.sizeOf(state.selected) * 0.2, 0.5, 1.3);
      }
    }

    const current = view.current;
    for (const key of Object.keys(goal) as (keyof typeof goal)[]) {
      const next = current.started && !calm
        ? MathUtils.damp(current[key], goal[key], ready ? 7 : 12, delta)
        : goal[key];
      const settled = Math.abs(next - goal[key]) < (key === "angle" || key === "tilt" ? 0.02 : 5e-4);
      current[key] = settled ? goal[key] : next;
      if (!settled) moving = true;
    }
    current.started = true;

    // 세로 화면에서는 차가 잘리지 않도록 더 멀리서 봅니다.
    const base = MathUtils.clamp(9.6 / (size.width / size.height), 7.6, 22);
    // 폭이 좁으면 펼친 부품이 너무 작아지지 않게 덜 물러납니다.
    const pull = current.distance > 1 && !wide ? 1 + (current.distance - 1) * 0.6 : current.distance;
    const distance = base * pull;
    target.set(current.x, current.height, current.z);
    camera.position
      .setFromSphericalCoords(
        distance,
        MathUtils.degToRad(current.tilt),
        MathUtils.degToRad(current.angle),
      )
      .add(target);
    camera.position.y = Math.max(camera.position.y, 0.15);
    camera.lookAt(target);
    if ("setViewOffset" in camera) {
      const { width, height } = size;
      camera.setViewOffset(
        width,
        height,
        current.shiftX * width,
        current.shiftY * height,
        width,
        height,
      );
    }
    camera.updateMatrixWorld();
    // 바닥 끝이 배경에 자연스럽게 묻히도록 차 뒤쪽부터 어두워집니다.
    if (scene.fog instanceof Fog) {
      scene.fog.near = distance + 3;
      scene.fog.far = distance + 14;
    }

    for (const [id, element] of hotspots) {
      rig.anchor(id, point).project(camera);
      const x = ((point.x + 1) / 2) * size.width;
      const y = ((1 - point.y) / 2) * size.height;
      element.style.transform = `translate(${x}px, ${y}px)`;
    }

    if (moving) invalidate();
  });

  return (
    <>
      <fog attach="fog" args={["#0a0a0c", 12, 23]} />
      <PerspectiveCamera makeDefault fov={30} />
    </>
  );
}

const target = new Vector3();
const point = new Vector3();
