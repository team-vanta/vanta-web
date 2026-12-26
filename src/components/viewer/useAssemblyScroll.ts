"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { invalidate } from "@react-three/fiber";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { CarRig } from "@/lib/carRig";
import type { StageId } from "@/lib/parts";
import { useViewerStore } from "@/store/useViewerStore";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/** 첫 화면에 머무는 길이와 조립이 끝난 뒤의 여유 (단계 하나 = 1) */
const HOLD = { start: 0.3, end: 0.35 };

/** 조립이 끝난 뒤의 조명 밝기 */
const STUDIO = 1.25;

/** 단계마다 카메라가 도착하는 자리. angle은 정면 0도, 왼쪽 옆 90도 */
const SHOTS: Record<StageId, { angle: number; tilt: number; distance: number; height: number }> = {
  frame: { angle: 52, tilt: 66, distance: 1.45, height: 0.95 },
  interior: { angle: 74, tilt: 70, distance: 1.4, height: 1 },
  body: { angle: 54, tilt: 77, distance: 1.25, height: 0.8 },
  wheels: { angle: 80, tilt: 83, distance: 1.25, height: 0.6 },
  lamps: { angle: 32, tilt: 84, distance: 1, height: 0.55 },
};

export function assemblyLength(stages: number) {
  return HOLD.start + stages + HOLD.end;
}

/** 스크롤 위치에 맞춰 부품을 제자리로 옮기고 램프를 켭니다. 위로 올리면 그대로 되돌아갑니다. */
export function useAssemblyScroll(rig: CarRig | null, track: React.RefObject<HTMLElement | null>) {
  const trigger = useRef<ScrollTrigger | null>(null);

  useGSAP(
    () => {
      if (!rig) return;
      const { setPhase, setStage } = useViewerStore.getState();
      const { stages, scroll } = rig;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const timeline = gsap.timeline({ defaults: { ease: "none" }, onUpdate: sync });
      function sync() {
        const time = timeline.time();
        const state = useViewerStore.getState();
        const stage = Math.min(Math.max(Math.floor(time - HOLD.start) + 1, 0), stages.length);
        if (stage !== state.stage) setStage(stage);
        const phase = time >= HOLD.start + stages.length + HOLD.end * 0.6 ? "ready" : "assembling";
        if (phase !== state.phase) setPhase(phase);
        invalidate();
      }

      stages.forEach((stage, index) => {
        const at = HOLD.start + index;
        const step = Math.min(0.18, 0.4 / stage.parts.length);
        // 동작 줄이기를 켠 방문자에게는 카메라를 고정합니다.
        if (!calm) {
          timeline.to(scroll.camera, { ...SHOTS[stage.id], duration: 0.95, ease: "sine.inOut" }, at);
        }
        stage.parts.forEach((part, order) => {
          const start = at + order * step;
          timeline
            .to(scroll.active, { [part]: 1, duration: 0.1 }, start)
            .to(scroll.seat, { [part]: 1, duration: 0.45, ease: "power2.inOut" }, start)
            .to(scroll.reveal, { [part]: 1, duration: 0.3 }, start + 0.3)
            .to(scroll.active, { [part]: 0, duration: 0.1 }, start + 0.6);
        });
      });

      // 암전 → 램프가 한 번 깜빡인 뒤 켜짐 → 차체가 드러남
      const lights = HOLD.start + stages.length - 0.35;
      timeline
        .to(scroll, { studio: 0.02, duration: 0.2 }, lights - 0.1)
        .to(scroll, { lamps: 0.45, duration: 0.03 }, lights + 0.14)
        .to(scroll, { lamps: 0.05, duration: 0.04 })
        .to(scroll, { lamps: 1, duration: 0.12 })
        .to(scroll, { studio: STUDIO, duration: 0.2 }, lights + 0.36);
      if (calm) timeline.set(scroll.camera, SHOTS.lamps, lights + 0.1);
      timeline.set({}, {}, assemblyLength(stages.length));

      trigger.current = ScrollTrigger.create({
        trigger: track.current,
        start: "top top",
        end: "bottom bottom",
        scrub: calm ? true : 0.5,
        animation: timeline,
      });
      sync();
    },
    { dependencies: [rig, track] },
  );

  /** 단계로 이동합니다. 0은 첫 화면, 단계 수보다 크면 조작 화면 */
  return (stage: number) => {
    const current = trigger.current;
    if (!current || !rig) return;
    const total = assemblyLength(rig.stages.length);
    const time = stage === 0 ? 0 : Math.min(HOLD.start + stage - 0.1, total);
    const top = current.start + ((current.end - current.start) * time) / total;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.ceil(top), behavior: calm ? "auto" : "smooth" });
  };
}
