"use client";

import { Suspense, useRef, useState } from "react";
import { useProgress } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import type { CarRig } from "@/lib/carRig";
import { useViewerStore } from "@/store/useViewerStore";
import { AssemblyCaption, StageList } from "./AssemblyCaption";
import { CarStage } from "./CarStage";
import { ControlPanel } from "./ControlPanel";
import { PartsPanel } from "./PartsPanel";
import { assemblyLength, useAssemblyScroll } from "./useAssemblyScroll";
import { ViewerErrorBoundary } from "./ViewerErrorBoundary";

export default function CarViewer() {
  return (
    <ViewerErrorBoundary fallback={<Unavailable />}>
      <Experience />
    </ViewerErrorBoundary>
  );
}

function Experience() {
  const track = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const [rig, setRig] = useState<CarRig | null>(null);
  const phase = useViewerStore((state) => state.phase);
  const goTo = useAssemblyScroll(rig, track);

  const ready = phase === "ready";
  const height = rig ? assemblyLength(rig.stages.length) * 110 + 100 : 100;

  return (
    <div ref={track} style={{ height: `${height}svh` }}>
      <div data-phase={phase} className="sticky top-0 h-svh overflow-hidden">
        <div
          ref={container}
          role="application"
          aria-label="3D 차량. 조립이 끝나면 드래그하거나 좌우 화살표 키로 돌릴 수 있습니다."
          tabIndex={0}
          className={`absolute inset-0 touch-pan-y select-none outline-offset-[-4px] focus-visible:outline-2 focus-visible:outline-accent ${
            ready ? "cursor-grab active:cursor-grabbing" : ""
          }`}
        >
          <Canvas frameloop="demand" dpr={[1, 2]} style={{ touchAction: "pan-y" }}>
            <color attach="background" args={["#0a0a0c"]} />
            <Suspense fallback={null}>
              <CarStage container={container} onReady={setRig} />
            </Suspense>
          </Canvas>
        </div>

        {rig ? (
          <>
            <AssemblyCaption stages={rig.stages} onSkip={() => goTo(rig.stages.length + 1)} />
            <StageList stages={rig.stages} onSelect={goTo} />
            {ready && (
              <>
                <PartsPanel />
                <ControlPanel onRestart={() => goTo(0)} />
              </>
            )}
          </>
        ) : (
          <Loading />
        )}
      </div>
    </div>
  );
}

function Loading() {
  const progress = useProgress((state) => state.progress);
  return (
    <p role="status" className="absolute inset-x-0 bottom-10 text-center text-sm text-muted">
      차량을 불러오는 중 {Math.round(progress)}%
    </p>
  );
}

function Unavailable() {
  return (
    <p role="alert" className="absolute inset-0 grid place-items-center p-8 text-center text-muted">
      이 기기에서 3D 차량을 불러오지 못했습니다. 새로고침하거나 다른 브라우저로 열어 주세요.
    </p>
  );
}
