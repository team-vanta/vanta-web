"use client";

import { Suspense, useRef } from "react";
import { useProgress } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { IS_SAMPLE_MODEL } from "@/lib/model";
import { useViewerStore } from "@/store/useViewerStore";
import { CarStage } from "./CarStage";
import { OrbitRig } from "./OrbitRig";
import { ViewerErrorBoundary } from "./ViewerErrorBoundary";

export default function CarViewer() {
  const container = useRef<HTMLDivElement>(null);

  return (
    <ViewerErrorBoundary fallback={<Unavailable />}>
      <div
        ref={container}
        role="application"
        aria-label="3D 차량. 드래그하거나 좌우 화살표 키로 돌릴 수 있습니다."
        tabIndex={0}
        className="absolute inset-0 cursor-grab outline-offset-[-4px] focus-visible:outline-2 focus-visible:outline-accent active:cursor-grabbing"
      >
        <Canvas frameloop="demand" dpr={[1, 2]}>
          <color attach="background" args={["#0a0a0c"]} />
          <OrbitRig keyTarget={container} />
          <Suspense fallback={null}>
            <CarStage />
          </Suspense>
        </Canvas>
      </div>
      <Status />
    </ViewerErrorBoundary>
  );
}

function Status() {
  const phase = useViewerStore((state) => state.phase);
  const replayOpening = useViewerStore((state) => state.replayOpening);
  const progress = useProgress((state) => state.progress);

  if (phase === "loading") {
    return (
      <p role="status" className="absolute inset-x-0 bottom-10 text-center text-sm text-muted">
        차량을 불러오는 중 {Math.round(progress)}%
      </p>
    );
  }

  return (
    <div
      data-phase={phase}
      className={`pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-6 transition-opacity duration-700 sm:p-10 ${
        phase === "ready" ? "opacity-100" : "opacity-0"
      }`}
    >
      <p className="text-sm leading-relaxed text-foreground/80">
        드래그해서 돌려 보세요
        {IS_SAMPLE_MODEL && (
          <>
            <br />
            기능 확인용 임시 모델입니다
          </>
        )}
      </p>
      <button
        type="button"
        disabled={phase !== "ready"}
        onClick={replayOpening}
        className="pointer-events-auto min-h-11 shrink-0 rounded-full border border-foreground/30 px-5 text-sm transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        점등 다시 보기
      </button>
    </div>
  );
}

function Unavailable() {
  return (
    <p role="alert" className="absolute inset-0 grid place-items-center p-8 text-center text-muted">
      이 기기에서 3D 차량을 불러오지 못했습니다. 새로고침하거나 다른 브라우저로 열어 주세요.
    </p>
  );
}
