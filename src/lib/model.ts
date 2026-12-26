import type { Material, Object3D } from "three";
import { Mesh } from "three";
import { PARTS } from "./parts";

/** 실제 차량 GLB가 오면 이 경로와 IS_SAMPLE_MODEL만 바꿉니다. */
export const MODEL_URL = "/models/sample-car.glb";
export const IS_SAMPLE_MODEL = true;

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

/** 교체할 휠을 담은 묶음. 안에 든 휠은 바퀴와 중심, 크기, 방향이 같아야 합니다. */
export const RIM_OPTIONS = "Rim_Options";
/** 바퀴 안에서 바뀌는 휠의 이름. 예: Wheel_FL_Rim */
export const RIM_SUFFIX = "_Rim";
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
