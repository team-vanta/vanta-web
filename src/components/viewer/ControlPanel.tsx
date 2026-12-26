"use client";

import { useId, useState } from "react";
import { IS_SAMPLE_MODEL } from "@/lib/model";
import type { PartId } from "@/lib/parts";
import { PAINTS, STEERING_LIMIT, useViewerStore } from "@/store/useViewerStore";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const DOOR_LABELS: Record<string, string> = {
  Door_FL: "앞 왼쪽",
  Door_FR: "앞 오른쪽",
  Door_RL: "뒤 왼쪽",
  Door_RR: "뒤 오른쪽",
};

const TABS = ["외장", "램프", "바퀴", "실내", "분해"] as const;
type Tab = (typeof TABS)[number];

/** 완성된 차를 조작하는 패널. 넓은 화면은 오른쪽에 모두, 좁은 화면은 아래에 한 묶음씩 보입니다. */
export function ControlPanel({ onRestart }: { onRestart: () => void }) {
  const state = useViewerStore();
  const [tab, setTab] = useState<Tab>("외장");
  const has = (part: PartId) => state.model.parts.includes(part);
  if (state.mode !== "control") return null;

  return (
    <section
      aria-label="차량 조작"
      className="absolute inset-x-0 bottom-0 bg-background/85 px-6 pb-5 sm:px-10 lg:inset-x-auto lg:bottom-auto lg:right-10 lg:top-24 lg:max-h-[calc(100svh-8rem)] lg:w-72 lg:overflow-y-auto lg:bg-transparent lg:px-1 lg:pb-1"
    >
      <div role="group" aria-label="조작 묶음" className="flex justify-between lg:hidden">
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name}
            onClick={() => setTab(name)}
            className={`min-h-12 px-2 text-sm ${FOCUS} ${
              tab === name ? "text-foreground shadow-[inset_0_2px_var(--color-accent)]" : "text-muted"
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="h-44 overflow-y-auto pt-1 lg:h-auto lg:overflow-visible lg:pt-0">
        <Group name="외장" tab={tab}>
          <Row label="차체 색상">
            <div role="radiogroup" aria-label="차체 색상" className="flex gap-1">
              {PAINTS.map(({ name, color }) => (
                <button
                  key={name}
                  type="button"
                  role="radio"
                  aria-checked={state.paint === color}
                  aria-label={name}
                  title={name}
                  onClick={() => state.set({ paint: color })}
                  className={`grid size-8 place-items-center rounded-full border transition-colors ${FOCUS} ${
                    state.paint === color ? "border-accent" : "border-transparent"
                  }`}
                >
                  <span
                    className="size-5 rounded-full border border-foreground/25"
                    style={{ background: color }}
                  />
                </button>
              ))}
            </div>
          </Row>
          {has("glass") && (
            <Range
              label="유리 투명도"
              value={Math.round(state.glassClear * 100)}
              min={0}
              max={100}
              unit="%"
              onChange={(value) => state.set({ glassClear: value / 100 })}
            />
          )}
          {state.model.doors.length > 0 && (
            <Row label="도어">
              <div className="grid grid-cols-2 gap-1">
                {state.model.doors.map((door) => (
                  <Choice
                    key={door}
                    pressed={state.openDoors.includes(door)}
                    onClick={() => state.toggleDoor(door)}
                  >
                    {DOOR_LABELS[door] ?? door}
                  </Choice>
                ))}
              </div>
            </Row>
          )}
        </Group>

        <Group name="램프" tab={tab}>
          <Switch
            label="헤드램프"
            on={state.headLamp}
            onChange={(headLamp) => state.set({ headLamp })}
          />
          <Switch
            label="테일램프"
            on={state.tailLamp}
            onChange={(tailLamp) => state.set({ tailLamp })}
          />
          <Row label="점등 연출">
            <Choice onClick={state.replayLighting}>점등 다시 보기</Choice>
          </Row>
        </Group>

        <Group name="바퀴" tab={tab}>
          <Switch
            label="바퀴 굴리기"
            on={state.driving}
            onChange={(driving) => state.set({ driving })}
          />
          {state.model.rims > 1 && (
            <Row label="휠">
              <div role="radiogroup" aria-label="휠" className="flex gap-1">
                {Array.from({ length: state.model.rims }, (_, index) => (
                  <Choice
                    key={index}
                    radio
                    pressed={state.rim === index}
                    onClick={() => state.set({ rim: index })}
                  >
                    {`${index + 1}번`}
                  </Choice>
                ))}
              </div>
            </Row>
          )}
          {has("steering") && (
            <Range
              label="스티어링 휠"
              value={state.steering}
              min={-STEERING_LIMIT}
              max={STEERING_LIMIT}
              step={5}
              unit="°"
              onChange={(steering) => state.set({ steering })}
            />
          )}
        </Group>

        <Group name="실내" tab={tab}>
          {state.model.hasInterior && (
            <Switch
              label="실내 보이기"
              on={state.interior}
              onChange={(interior) => state.set({ interior })}
            />
          )}
        </Group>

        <Group name="분해" tab={tab}>
          <Range
            label="부품 펼치기"
            value={Math.round(state.spread * 100)}
            min={0}
            max={100}
            unit="%"
            onChange={(value) => state.set({ spread: value / 100 })}
          />
          <Row label="처음 상태">
            <div className="flex gap-1">
              <Choice onClick={state.resetControls}>되돌리기</Choice>
              <Choice onClick={onRestart}>다시 조립</Choice>
            </div>
          </Row>
        </Group>
      </div>
      {IS_SAMPLE_MODEL && (
        <p className="pt-3 text-xs text-muted">기능 확인용 임시 모델입니다</p>
      )}
    </section>
  );
}

function Group({ name, tab, children }: { name: Tab; tab: Tab; children: React.ReactNode }) {
  return (
    <div
      role="group"
      aria-label={name}
      className={`${tab === name ? "" : "hidden"} lg:block lg:border-t lg:border-foreground/15 lg:py-2`}
    >
      {children}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-1 text-sm">
      <span className="shrink-0 text-muted">{label}</span>
      {children}
    </div>
  );
}

function Choice({
  pressed,
  radio = false,
  onClick,
  children,
}: {
  pressed?: boolean;
  radio?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role={radio ? "radio" : undefined}
      aria-checked={radio ? pressed : undefined}
      aria-pressed={radio ? undefined : pressed}
      onClick={onClick}
      className={`min-h-8 border px-2.5 text-[0.8125rem] transition-colors ${FOCUS} ${
        pressed
          ? "border-accent bg-accent text-background"
          : "border-foreground/25 hover:border-foreground/70"
      }`}
    >
      {children}
    </button>
  );
}

function Switch({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`flex min-h-11 w-full items-center justify-between gap-4 py-1 text-sm ${FOCUS}`}
    >
      <span className="text-muted">{label}</span>
      <span
        className={`flex h-5 w-9 items-center border p-0.5 transition-colors ${
          on ? "justify-end border-accent" : "justify-start border-foreground/30"
        }`}
      >
        <span className={`h-full w-3.5 ${on ? "bg-accent" : "bg-muted"}`} />
      </span>
    </button>
  );
}

function Range({
  label,
  value,
  unit,
  onChange,
  ...input
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-1 text-sm">
      <label htmlFor={id} className="shrink-0 text-muted">
        {label}
      </label>
      <span className="flex items-center gap-3">
        <input
          id={id}
          type="range"
          value={value}
          aria-valuetext={`${value}${unit}`}
          onChange={(event) => onChange(Number(event.target.value))}
          className={`h-8 w-28 cursor-pointer accent-accent ${FOCUS}`}
          {...input}
        />
        <span className="w-9 text-right text-[0.8125rem] tabular-nums">
          {value}
          {unit}
        </span>
      </span>
    </div>
  );
}
