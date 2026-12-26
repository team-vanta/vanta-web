import type { PartId } from "@/lib/parts";

/** 부품 위에 떠 있는 버튼. CameraRig가 매 프레임 3D 위치에 맞춰 옮깁니다. */
export const hotspots = new Map<PartId, HTMLElement>();
