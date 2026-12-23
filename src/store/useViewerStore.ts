import { create } from "zustand";

/** loading: 모델 받는 중, opening: 암전 후 점등 중, ready: 조작 가능 */
export type ViewerPhase = "loading" | "opening" | "ready";

type ViewerState = {
  phase: ViewerPhase;
  /** 값이 바뀔 때마다 오프닝을 처음부터 재생합니다. */
  openingRun: number;
  setPhase: (phase: ViewerPhase) => void;
  replayOpening: () => void;
};

export const useViewerStore = create<ViewerState>((set) => ({
  phase: "loading",
  openingRun: 0,
  setPhase: (phase) => set({ phase }),
  replayOpening: () => set((state) => ({ openingRun: state.openingRun + 1 })),
}));
