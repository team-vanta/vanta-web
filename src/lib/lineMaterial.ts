import type { Color, Material, Matrix4, Vector2 } from "three";

/** 부품 하나의 모든 재질이 함께 쓰는 값 */
export type LineUniforms = {
  /** 0이면 단면선만, 1이면 완성된 재질. 그 사이는 앞에서 뒤로 채워집니다. */
  uReveal: { value: number };
  /** 단면선의 밝기 */
  uLine: { value: number };
  /** 완성된 재질 위에 단면선을 겹치는 정도 */
  uOverlay: { value: number };
  uLineColor: { value: Color };
  /** 부품의 앞뒤 범위 (차량 좌표 z) */
  uBounds: { value: Vector2 };
};

/**
 * 원래 재질에 "설계 단면선 → 완성된 재질" 전환을 더합니다.
 * 선은 차량 좌표를 일정한 간격으로 자른 단면이라, UV나 별도 선 모델이 없는 GLB에도 그려집니다.
 */
export function addSectionLines(
  material: Material,
  part: LineUniforms,
  toCar: Matrix4,
  spacing: number,
) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, part, {
      uToCar: { value: toCar },
      uSpacing: { value: spacing },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform mat4 uToCar;
        varying vec3 vCarPosition;
        varying vec3 vCarNormal;
        varying vec3 vLineNormal;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vCarPosition = (uToCar * vec4(position, 1.0)).xyz;
        vCarNormal = mat3(uToCar) * normal;
        vLineNormal = normalMatrix * normal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uReveal;
        uniform float uLine;
        uniform float uOverlay;
        uniform float uSpacing;
        uniform vec3 uLineColor;
        uniform vec2 uBounds;
        varying vec3 vCarPosition;
        varying vec3 vCarNormal;
        varying vec3 vLineNormal;

        // 멀리서 선이 뭉치면 그 간격의 선은 옅어집니다.
        vec3 gridLines(vec3 p) {
          vec3 width = max(fwidth(p), 1e-5);
          vec3 line = 1.0 - min(abs(fract(p - 0.5) - 0.5) / (width * 1.2), 1.0);
          return line * (1.0 - smoothstep(0.12, 0.32, width));
        }

        float sectionLines() {
          vec3 p = vCarPosition / uSpacing;
          vec3 line = max(gridLines(p), gridLines(p / 3.0));
          // 단면과 나란한 면이 통째로 칠해지지 않게 합니다.
          line *= smoothstep(0.02, 0.2, 1.0 - abs(normalize(vCarNormal)));
          float facing = abs(dot(normalize(vLineNormal), normalize(vViewPosition)));
          float outline = smoothstep(0.35, 0.05, facing);
          return max(max(line.x * 0.45, line.y * 0.45), max(line.z * 0.8, outline * 0.9));
        }`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        float lineAmount = sectionLines();
        float fromFront = (uBounds.y - vCarPosition.z) / max(uBounds.y - uBounds.x, 1e-4);
        float front = uReveal * 1.04 - 0.02;
        bool isSolid = fromFront <= front;
        if (!isSolid && lineAmount * uLine < 0.05) discard;`,
      )
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        const vec3 BACKDROP = vec3(0.039, 0.039, 0.047);
        if (isSolid) {
          float seam = uReveal < 1.0 ? smoothstep(0.05, 0.0, front - fromFront) : 0.0;
          float over = max(seam, lineAmount * uOverlay);
          gl_FragColor = mix(gl_FragColor, vec4(uLineColor, 1.0), over);
        } else {
          gl_FragColor = vec4(mix(BACKDROP, uLineColor, lineAmount * uLine), 1.0);
        }`,
      );
  };
  material.customProgramCacheKey = () => "vanta-section-lines";
}
