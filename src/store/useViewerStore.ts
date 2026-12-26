import { create } from "zustand";
import type { PartId } from "@/lib/parts";

/** loading: 모델 받는 중, assembling: 스크롤로 조립 중, ready: 조작 가능 */
export type ViewerPhase = "loading" | "assembling" | "ready";

/** control: 완성된 차를 조작, parts: 펼친 부품을 하나씩 보기 */
export type ViewerMode = "control" | "parts";

/** 도장 색상 후보. 시안이며 확정이 아닙니다. */
export const PAINTS = [
  { name: "그래파이트", color: "#2b3036" },
  { name: "블랙", color: "#08090a" },
  { name: "화이트", color: "#d9dcde" },
  { name: "실버", color: "#868d93" },
  { name: "스틸 블루", color: "#6da2ba" },
] as const;

/** 스티어링 휠을 한쪽으로 끝까지 돌린 각도 */
export const STEERING_LIMIT = 90;

type Controls = {
  paint: string;
  /** 0 불투명 ~ 1 투명 */
  glassClear: number;
  headLamp: boolean;
  tailLamp: boolean;
  driving: boolean;
  rim: number;
  /** 열린 도어의 오브젝트 이름 */
  openDoors: readonly string[];
  /** 도 단위. 오른쪽이 + */
  steering: number;
  interior: boolean;
  /** 0 조립 ~ 1 펼침 */
  spread: number;
};

const INITIAL_CONTROLS: Controls = {
  paint: PAINTS[0].color,
  glassClear: 0.45,
  headLamp: true,
  tailLamp: true,
  driving: false,
  rim: 0,
  openDoors: [],
  steering: 0,
  interior: true,
  spread: 0,
};

/** 불러온 모델에 실제로 들어 있는 것. 없는 부품의 단계와 조작은 화면에서 빠집니다. */
export type ModelSummary = {
  parts: readonly PartId[];
  doors: readonly string[];
  rims: number;
  hasInterior: boolean;
};

type ViewerState = Controls & {
  phase: ViewerPhase;
  model: ModelSummary;
  /** 지금 조립 중인 단계. 0은 첫 화면 */
  stage: number;
  mode: ViewerMode;
  selected: PartId | null;
  /** 값이 바뀔 때마다 점등을 처음부터 재생합니다. */
  lightingRun: number;
  set: (values: Partial<Controls>) => void;
  setModel: (model: ModelSummary) => void;
  setPhase: (phase: ViewerPhase) => void;
  setStage: (stage: number) => void;
  setMode: (mode: ViewerMode) => void;
  select: (part: PartId | null) => void;
  toggleDoor: (door: string) => void;
  replayLighting: () => void;
  resetControls: () => void;
};

export const useViewerStore = create<ViewerState>((set) => ({
  ...INITIAL_CONTROLS,
  phase: "loading",
  model: { parts: [], doors: [], rims: 1, hasInterior: false },
  stage: 0,
  mode: "control",
  selected: null,
  lightingRun: 0,
  set: (values) => set(values),
  setModel: (model) => set({ model }),
  setPhase: (phase) => set({ phase }),
  setStage: (stage) => set({ stage }),
  setMode: (mode) => set({ mode, selected: null }),
  select: (selected) => set({ selected }),
  toggleDoor: (door) =>
    set(({ openDoors }) => ({
      openDoors: openDoors.includes(door)
        ? openDoors.filter((name) => name !== door)
        : [...openDoors, door],
    })),
  replayLighting: () =>
    set((state) => ({ headLamp: true, tailLamp: true, lightingRun: state.lightingRun + 1 })),
  resetControls: () => set(INITIAL_CONTROLS),
}));
