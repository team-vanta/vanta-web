"use client";

import { type ComponentRef, useEffect, useRef } from "react";
import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { MathUtils } from "three";
import { useViewerStore } from "@/store/useViewerStore";

const TARGET: [number, number, number] = [0, 0.55, 0];
const START_ANGLE = MathUtils.degToRad(32); // 정면에서 왼쪽으로 돌아간 각도
const START_HEIGHT = 1.25;
const KEY_STEP = MathUtils.degToRad(10);

type OrbitRigProps = {
  /** 화살표 키를 받을 바깥 요소 */
  keyTarget: React.RefObject<HTMLElement | null>;
};

export function OrbitRig({ keyTarget }: OrbitRigProps) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const aspect = useThree((state) => state.size.width / state.size.height);
  const openingRun = useViewerStore((state) => state.openingRun);

  // 세로 화면에서는 차가 잘리지 않도록 더 멀리서 봅니다.
  const distance = MathUtils.clamp(9.6 / aspect, 7.4, 22);

  useEffect(() => {
    controls.current?.reset();
  }, [openingRun]);

  useEffect(() => {
    const element = keyTarget.current;
    if (!element) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      const orbit = controls.current;
      if (!direction || !orbit) return;
      event.preventDefault();
      orbit.setAzimuthalAngle(orbit.getAzimuthalAngle() + direction * KEY_STEP);
    };
    element.addEventListener("keydown", onKeyDown);
    return () => element.removeEventListener("keydown", onKeyDown);
  }, [keyTarget]);

  return (
    <>
      {/* 바닥 끝이 배경에 자연스럽게 묻히도록 차 뒤쪽부터 어두워집니다. */}
      <fog attach="fog" args={["#0a0a0c", distance + 3, distance + 14]} />
      <PerspectiveCamera
        makeDefault
        fov={30}
        position={[
          Math.sin(START_ANGLE) * distance,
          START_HEIGHT,
          Math.cos(START_ANGLE) * distance,
        ]}
      />
      {/* 확대와 이동을 막고 각도를 제한해 차 안이나 바닥 아래로 들어가지 않게 합니다. */}
      <OrbitControls
        ref={controls}
        target={TARGET}
        enablePan={false}
        enableZoom={false}
        minPolarAngle={MathUtils.degToRad(40)}
        maxPolarAngle={MathUtils.degToRad(86)}
        rotateSpeed={0.7}
      />
    </>
  );
}
