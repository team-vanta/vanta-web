import type { Material, Object3D } from "three";
import { Mesh } from "three";

/** 실제 차량 GLB가 오면 이 경로와 IS_SAMPLE_MODEL만 바꿉니다. */
export const MODEL_URL = "/models/sample-car.glb";
export const IS_SAMPLE_MODEL = true;

/**
 * 웹이 이름으로 찾는 부품과 재질입니다.
 * 이름 규칙은 아직 초안이며, 2주차 변환 실험 뒤 팀이 확정하면 여기만 고칩니다.
 */
export const REQUIRED_PARTS = [
  "Body_Paint",
  "Glass",
  "Lamp_Head_L",
  "Lamp_Head_R",
  "Lamp_Tail",
  "Wheel_FL",
  "Wheel_FR",
  "Wheel_RL",
  "Wheel_RR",
  "Mirror_L",
  "Mirror_R",
] as const;

export const MATERIAL = {
  paint: "Paint",
  glass: "Glass",
  headLamp: "Lamp_Head",
  tailLamp: "Lamp_Tail",
} as const;

/** 따로 분리되어 있어야 하는데 모델에 없는 부품 이름 */
export function findMissingParts(root: Object3D): string[] {
  return REQUIRED_PARTS.filter((name) => !root.getObjectByName(name));
}

export function findMaterial(root: Object3D, name: string): Material | undefined {
  let found: Material | undefined;
  root.traverse((object) => {
    if (found || !(object instanceof Mesh)) return;
    const materials: Material[] = Array.isArray(object.material)
      ? object.material
      : [object.material];
    found = materials.find((material) => material.name === name);
  });
  return found;
}
