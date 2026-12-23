"use client";

import { useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { ContactShadows, Environment, Lightformer, useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import gsap from "gsap";
import { MeshStandardMaterial, Object3D, type SpotLight } from "three";
import { MATERIAL, MODEL_URL, findMaterial, findMissingParts } from "@/lib/model";
import { useViewerStore } from "@/store/useViewerStore";

gsap.registerPlugin(useGSAP);

const HEAD_LAMP_INTENSITY = 5;
const TAIL_LAMP_INTENSITY = 3;
const BEAM_INTENSITY = 14;

export function CarStage() {
  const { scene: car } = useGLTF(MODEL_URL, false);
  const getThree = useThree((state) => state.get);
  const beamLeft = useRef<SpotLight>(null);
  const beamRight = useRef<SpotLight>(null);
  const openingRun = useViewerStore((state) => state.openingRun);

  useGSAP(
    () => {
      const { setPhase } = useViewerStore.getState();
      const headLamp = findMaterial(car, MATERIAL.headLamp);
      const tailLamp = findMaterial(car, MATERIAL.tailLamp);
      const missing = findMissingParts(car);
      if (missing.length > 0) {
        console.warn(`[모델링 규칙] 분리되지 않았거나 이름이 다른 부품: ${missing.join(", ")}`);
      }

      const light = { head: 0, tail: 0, studio: 0 };
      const apply = () => {
        const { scene, invalidate } = getThree();
        scene.environmentIntensity = light.studio;
        if (headLamp instanceof MeshStandardMaterial) {
          headLamp.emissiveIntensity = light.head * HEAD_LAMP_INTENSITY;
        }
        if (tailLamp instanceof MeshStandardMaterial) {
          tailLamp.emissiveIntensity = light.tail * TAIL_LAMP_INTENSITY;
        }
        for (const beam of [beamLeft.current, beamRight.current]) {
          if (beam) beam.intensity = light.head * BEAM_INTENSITY;
        }
        invalidate();
      };

      apply();
      setPhase("opening");
      const timeline = gsap
        .timeline({ onUpdate: apply, onComplete: () => setPhase("ready") })
        // 암전
        .to({}, { duration: 0.8 })
        // 램프가 한 번 깜빡인 뒤 켜짐
        .to(light, { head: 0.45, duration: 0.08, ease: "none" })
        .to(light, { head: 0.05, duration: 0.14, ease: "none" })
        .to(light, { head: 1, duration: 0.7, ease: "power2.out" })
        .to(light, { tail: 1, duration: 0.7, ease: "power2.out" }, "<")
        // 차체가 드러남
        .to(light, { studio: 1, duration: 2.2, ease: "power2.inOut" }, "-=0.1");

      // 기기의 '동작 줄이기'를 켠 방문자에게는 켜진 상태를 바로 보여 줍니다.
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        timeline.progress(1);
      }
    },
    { dependencies: [car, openingRun, getThree] },
  );

  return (
    <>
      <primitive object={car} />
      <HeadBeam ref={beamLeft} x={0.6} />
      <HeadBeam ref={beamRight} x={-0.6} />

      <mesh rotation-x={-Math.PI / 2} position-y={-0.002}>
        <circleGeometry args={[40, 64]} />
        <meshStandardMaterial color="#08090b" roughness={0.65} metalness={0} />
      </mesh>
      <ContactShadows frames={1} scale={[4, 7]} far={1} blur={2} opacity={0.8} resolution={512} />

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

/** 헤드램프가 바닥을 비추는 빛 */
function HeadBeam({ ref, x }: { ref: React.Ref<SpotLight>; x: number }) {
  const [target] = useState(() => new Object3D());
  return (
    <>
      <primitive object={target} position={[x * 1.6, -0.5, 9]} />
      <spotLight
        ref={ref}
        position={[x, 0.62, 2.55]}
        target={target}
        angle={0.6}
        penumbra={1}
        distance={12}
        intensity={0}
      />
    </>
  );
}

useGLTF.preload(MODEL_URL, false);
