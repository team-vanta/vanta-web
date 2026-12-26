"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import gsap from "gsap";
import {
  CanvasTexture,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  Object3D,
  type SpotLight,
  type Vector3,
} from "three";
import { type CarRig, getCarRig } from "@/lib/carRig";
import { MODEL_URL, findMissingParts } from "@/lib/model";
import { useViewerStore } from "@/store/useViewerStore";
import { CameraRig } from "./CameraRig";

gsap.registerPlugin(useGSAP);

const BEAM_INTENSITY = 3;
const FLOOR_RADIUS = 11;

type Props = {
  container: React.RefObject<HTMLElement | null>;
  onReady: (rig: CarRig) => void;
};

export function CarStage({ container, onReady }: Props) {
  const { scene: car } = useGLTF(MODEL_URL, false);
  const rig = useMemo(() => getCarRig(car), [car]);
  const getThree = useThree((state) => state.get);
  const lightingRun = useViewerStore((state) => state.lightingRun);

  useEffect(() => {
    const missing = findMissingParts(car);
    if (missing.length > 0) {
      console.warn(`[모델링 규칙] 분리되지 않았거나 이름이 다른 부품: ${missing.join(", ")}`);
    }
    useViewerStore.getState().setModel(rig.model);
    onReady(rig);
  }, [car, onReady, rig]);

  // 화면 상태가 바뀌면 다시 그립니다.
  useEffect(() => useViewerStore.subscribe(() => getThree().invalidate()), [getThree]);

  // 처음에 단면선이 서서히 나타납니다.
  useGSAP(
    () => {
      gsap.to(rig.intro, {
        value: 1,
        duration: prefersReducedMotion() ? 0 : 1.6,
        ease: "power2.out",
        onUpdate: () => getThree().invalidate(),
      });
    },
    { dependencies: [rig, getThree] },
  );

  // 점등 다시 보기: 암전 → 램프가 한 번 깜빡인 뒤 켜짐 → 차체가 드러남
  useGSAP(
    () => {
      if (lightingRun === 0 || prefersReducedMotion()) return;
      const light = rig.replay;
      gsap
        .timeline({ onUpdate: () => getThree().invalidate() })
        .set(light, { lamps: 0, studio: 0 })
        .to({}, { duration: 0.8 })
        .to(light, { lamps: 0.45, duration: 0.08, ease: "none" })
        .to(light, { lamps: 0.05, duration: 0.14, ease: "none" })
        .to(light, { lamps: 1, duration: 0.7, ease: "power2.out" })
        .to(light, { studio: 1, duration: 2.2, ease: "power2.inOut" }, "-=0.1");
    },
    { dependencies: [lightingRun, rig, getThree], revertOnUpdate: true },
  );

  useFrame(({ scene }) => {
    scene.environmentIntensity = rig.studioLevel;
  });

  return (
    <>
      <CameraRig rig={rig} container={container} />
      <primitive object={car} />
      {rig.beams.map((position, index) => (
        <HeadBeam key={index} rig={rig} position={position} />
      ))}
      <Ground rig={rig} />

      {/* 외부 HDR 파일 없이 조명판만으로 만든 스튜디오 */}
      <Environment frames={1} resolution={256}>
        <Lightformer
          form="rect"
          intensity={7}
          position={[0, 5, 0]}
          rotation-x={Math.PI / 2}
          scale={[1.6, 9, 1]}
        />
        <Lightformer
          form="rect"
          intensity={5}
          position={[6, 0.7, 0]}
          rotation-y={-Math.PI / 2}
          scale={[10, 0.7, 1]}
        />
        <Lightformer
          form="rect"
          intensity={5}
          position={[-6, 0.7, 0]}
          rotation-y={Math.PI / 2}
          scale={[10, 0.7, 1]}
        />
        <Lightformer
          form="rect"
          intensity={5}
          color="#6da2ba"
          position={[0, 2.2, -7]}
          scale={[8, 1.2, 1]}
        />
        <Lightformer
          form="rect"
          intensity={2.5}
          position={[0, 1.2, 7]}
          rotation-y={Math.PI}
          scale={[6, 1, 1]}
        />
      </Environment>
    </>
  );
}

/** 바닥과 차 아래 그림자. 부품이 떨어져 있는 동안에는 보이지 않습니다. */
function Ground({ rig }: { rig: CarRig }) {
  const floor = useRef<Mesh>(null);
  const shadow = useRef<Mesh>(null);
  const [texture] = useState(makeShadow);
  const [fade] = useState(makeFloorFade);
  const width = rig.bounds.max.x - rig.bounds.min.x;
  const length = rig.bounds.max.z - rig.bounds.min.z;

  useFrame(() => {
    if (!floor.current || !shadow.current) return;
    floor.current.visible = shadow.current.visible = rig.ground > 0;
    (floor.current.material as MeshStandardMaterial).opacity = rig.ground;
    (shadow.current.material as MeshBasicMaterial).opacity = rig.ground * 0.9;
  });

  return (
    <>
      <mesh ref={floor} rotation-x={-Math.PI / 2} position-y={-0.004} renderOrder={-2}>
        <circleGeometry args={[FLOOR_RADIUS, 64]} />
        <meshStandardMaterial
          color="#08090b"
          roughness={0.65}
          metalness={0}
          alphaMap={fade}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh
        ref={shadow}
        rotation-x={-Math.PI / 2}
        position-y={-0.002}
        scale={[width * 1.35, length * 1.2, 1]}
        renderOrder={-1}
      >
        <planeGeometry />
        <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}

/** 바닥이 멀어질수록 배경에 묻히게 합니다. */
function makeFloorFade() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(128, 128, 20, 128, 128, 126);
  gradient.addColorStop(0, "#fff");
  gradient.addColorStop(0.45, "#777");
  gradient.addColorStop(1, "#000");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  return new CanvasTexture(canvas);
}

function makeShadow() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d")!;
  const image = context.createImageData(128, 128);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const u = Math.abs(x - 63.5) / 63.5;
      const v = Math.abs(y - 63.5) / 63.5;
      const edge = 1 - Math.min((u ** 4 + v ** 4) ** 0.25, 1);
      const amount = Math.min(edge / 0.45, 1);
      image.data[(y * 128 + x) * 4 + 3] = 255 * amount * amount * (3 - 2 * amount);
    }
  }
  context.putImageData(image, 0, 0);
  return new CanvasTexture(canvas);
}

/** 헤드램프가 바닥을 비추는 빛 */
function HeadBeam({ rig, position }: { rig: CarRig; position: Vector3 }) {
  const light = useRef<SpotLight>(null);
  const [target] = useState(() => new Object3D());

  useFrame(() => {
    if (light.current) light.current.intensity = rig.lampLevel * rig.ground * BEAM_INTENSITY;
  });

  return (
    <>
      <primitive object={target} position={[position.x * 1.6, -0.5, position.z + 3]} />
      <spotLight
        ref={light}
        position={[position.x, position.y, position.z + 0.12]}
        target={target}
        angle={0.9}
        penumbra={1}
        distance={12}
        intensity={0}
      />
    </>
  );
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

useGLTF.preload(MODEL_URL, false);
