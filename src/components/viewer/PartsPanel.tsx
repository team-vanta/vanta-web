"use client";

import { PARTS, PART_BY_ID, SPEC_KEYS } from "@/lib/parts";
import { type ViewerMode, useViewerStore } from "@/store/useViewerStore";
import { hotspots } from "./hotspots";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const MODES: { id: ViewerMode; label: string }[] = [
  { id: "control", label: "조작하기" },
  { id: "parts", label: "부품 보기" },
];

/** 조작하기와 부품 보기를 오가는 버튼, 그리고 부품 보기 화면 */
export function PartsPanel() {
  const { mode, setMode, selected, select, model } = useViewerStore();
  const parts = PARTS.filter((part) => model.parts.includes(part.id));
  const part = selected ? PART_BY_ID[selected] : null;

  return (
    <>
      <div
        role="group"
        aria-label="보기 방식"
        className="absolute right-6 top-5 flex border border-foreground/30 sm:right-10 sm:top-9"
      >
        {MODES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => setMode(id)}
            className={`min-h-9 px-3.5 text-[0.8125rem] transition-colors ${FOCUS} ${
              mode === id ? "bg-foreground text-background" : "hover:text-accent"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "parts" && (
        <>
          {parts.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              // 같은 부품을 아래 목록에서도 고를 수 있어 키보드 순서에서는 뺍니다.
              tabIndex={-1}
              aria-hidden
              ref={(element) => {
                if (element) hotspots.set(id, element);
                else hotspots.delete(id);
              }}
              onClick={() => select(selected === id ? null : id)}
              className={`group absolute left-0 top-0 -ml-4 -mt-4 grid size-8 place-items-center transition-opacity ${
                selected && selected !== id ? "opacity-30 hover:opacity-100" : ""
              }`}
            >
              <span
                className={`rounded-full border transition-[width,height,border-color] duration-200 ${
                  selected === id
                    ? "size-7 border-accent"
                    : "size-3.5 border-foreground bg-background/60 group-hover:size-5 group-hover:border-accent"
                }`}
              />
              <span className="pointer-events-none absolute left-9 whitespace-nowrap bg-background/80 px-1.5 py-0.5 text-xs opacity-0 transition-opacity group-hover:opacity-100">
                {label}
              </span>
            </button>
          ))}

          <section
            aria-label="부품 정보"
            className="absolute inset-x-0 bottom-0 bg-background/85 px-6 pb-6 sm:px-10 lg:inset-x-auto lg:right-10 lg:top-24 lg:w-72 lg:bg-background/70 lg:px-1"
          >
            <div aria-live="polite" className="min-h-44 border-t border-foreground/15 pt-4">
              {part ? (
                <>
                  <h2 className="text-2xl font-medium tracking-[-0.02em]">{part.label}</h2>
                  <dl className="mt-3 text-sm">
                    <Spec label="웹에서" value={part.role} />
                    {SPEC_KEYS.map((key) => (
                      <Spec key={key} label={key} value={part.specs?.[key]} />
                    ))}
                  </dl>
                </>
              ) : (
                <>
                  <h2 className="text-2xl font-medium tracking-[-0.02em]">부품 {parts.length}가지</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    목록이나 차 위의 원을 누르면 그 부품만 또렷하게 보입니다.
                  </p>
                </>
              )}
            </div>
            <ul className="-mx-6 mt-3 flex gap-1 overflow-x-auto px-6 pb-1 sm:-mx-10 sm:px-10 lg:mx-0 lg:mt-5 lg:flex-wrap lg:overflow-visible lg:px-0">
              {parts.map(({ id, label }) => (
                <li key={id} className="shrink-0">
                  <button
                    type="button"
                    aria-pressed={selected === id}
                    onClick={() => select(selected === id ? null : id)}
                    className={`min-h-9 border px-2.5 text-[0.8125rem] transition-colors ${FOCUS} ${
                      selected === id
                        ? "border-accent bg-accent text-background"
                        : "border-foreground/25 hover:border-foreground/70"
                    }`}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}

function Spec({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex justify-between gap-6 py-1">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className={`text-right ${value ? "" : "text-muted"}`}>{value ?? "정하기 전"}</dd>
    </div>
  );
}
