"use client";

import type { CarRig } from "@/lib/carRig";
import { IS_SAMPLE_MODEL } from "@/lib/model";
import { useViewerStore } from "@/store/useViewerStore";

type Stages = CarRig["stages"];

/** 스크롤 단계마다 바뀌는 문구 */
export function AssemblyCaption({ stages, onSkip }: { stages: Stages; onSkip: () => void }) {
  const stage = useViewerStore((state) => state.stage);
  const ready = useViewerStore((state) => state.phase === "ready");

  return (
    <div className="pointer-events-none absolute inset-x-6 bottom-8 sm:inset-x-10 sm:bottom-12">
      <Caption shown={stage === 0 && !ready}>
        <p className="max-w-[9em] text-balance text-[clamp(2rem,5.2vw,4.5rem)] font-medium leading-[1.15] tracking-[-0.03em]">
          흩어진 부품이 한&nbsp;대의&nbsp;차가 됩니다
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <span className="text-muted">아래로 스크롤하면 조립이 시작됩니다</span>
          <button
            type="button"
            onClick={onSkip}
            tabIndex={stage === 0 ? 0 : -1}
            className="pointer-events-auto min-h-11 border-b border-foreground/40 transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            완성된 차 바로 보기
          </button>
        </div>
        {IS_SAMPLE_MODEL && (
          <p className="mt-2 text-xs text-muted">기능 확인용 임시 모델이며 VANTA 디자인이 아닙니다</p>
        )}
      </Caption>
      {stages.map((item, index) => (
        <Caption key={item.id} shown={stage === index + 1 && !ready}>
          <h2 className="text-[clamp(1.75rem,3.6vw,3.25rem)] font-medium leading-tight tracking-[-0.03em]">
            {item.title}
          </h2>
          <p className="mt-3 max-w-[24em] text-[0.9375rem] leading-relaxed text-muted sm:text-base">
            {item.text}
          </p>
        </Caption>
      ))}
    </div>
  );
}

function Caption({ shown, children }: { shown: boolean; children: React.ReactNode }) {
  return (
    <div
      aria-hidden={!shown}
      className={`absolute bottom-0 left-0 transition-opacity duration-300 ${
        shown ? "opacity-100 delay-150" : "invisible opacity-0 [transition-property:opacity,visibility]"
      }`}
    >
      {children}
    </div>
  );
}

/** 오른쪽의 조립 순서. 누르면 그 단계로 이동합니다. */
export function StageList({
  stages,
  onSelect,
}: {
  stages: Stages;
  onSelect: (stage: number) => void;
}) {
  const stage = useViewerStore((state) => state.stage);
  const ready = useViewerStore((state) => state.phase === "ready");
  if (ready) return null;

  return (
    <nav
      aria-label="조립 순서"
      className="absolute right-10 top-1/2 hidden -translate-y-1/2 lg:block"
    >
      <ol className="text-right text-sm">
        {stages.map((item, index) => {
          const current = stage === index + 1;
          const done = stage > index + 1;
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-current={current ? "step" : undefined}
                onClick={() => onSelect(index + 1)}
                className={`flex min-h-10 w-full items-center justify-end gap-3 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent ${
                  current ? "text-accent" : done ? "text-foreground" : "text-muted"
                }`}
              >
                {item.title}
                <span
                  className={`h-px transition-[width,background-color] duration-300 ${
                    current ? "w-10 bg-accent" : done ? "w-5 bg-foreground" : "w-5 bg-muted/50"
                  }`}
                />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
