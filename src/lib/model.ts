import type { Material, Object3D } from "three";
import { Mesh } from "three";
import { PARTS } from "./parts";

/** 원본에서 scripts/prepare-gt.mjs로 만듭니다. */
export const MODEL_URL = "/models/vanta-gt.glb";
/** 화면에 적는 모델 상태. 팀이 확정하면 빈 문자열로 둡니다. */
export const MODEL_NOTE = "VANTA GT 설계안이며 세부는 바뀔 수 있습니다";

/**
 * 웹이 이름으로 찾는 재질입니다. 부품 이름은 parts.ts에 있습니다.
 * 이름 규칙은 아직 초안이며, 2주차 변환 실험 뒤 팀이 확정하면 여기와 parts.ts만 고칩니다.
 */
export const MATERIAL = {
  paint: "Paint",
  glass: "Glass",
  headLamp: "Lamp_Head",
  tailLamp: "Lamp_Tail",
} as const;

/** 바퀴 아래에서 하나씩만 보이는 휠의 이름. 예: Wheel_FL_Rim_1 */
export const RIM_NAME = /_Rim_(\d+)$/;
/** 한 번에 숨길 수 있어야 하는 실내 묶음 */
export const INTERIOR = "Interior";

/** 따로 분리되어 있어야 하는데 모델에 없는 필수 부품 이름 */
export function findMissingParts(root: Object3D): string[] {
  return PARTS.filter((part) => part.tier === "필수")
    .flatMap((part) => Object.keys(part.nodes))
    .filter((name) => !root.getObjectByName(name));
}

/** 이름이 같은 재질을 모두 찾습니다. */
export function findMaterials(root: Object3D, name: string): Material[] {
  const found = new Set<Material>();
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials: Material[] = [object.material].flat();
    for (const material of materials) if (material.name === name) found.add(material);
  });
  return [...found];
}
