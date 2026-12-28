# vanta-web

VANTA 신차 공개 인터랙티브 웹사이트입니다. 지금은 VANTA GT 설계안으로 조립 연출과 부품 조작이 동작하는 단계입니다.

- 불러오기: GLB를 받는 동안 진행률을 보여 주고, 실패하면 안내 문구를 보여 줍니다.
- 조립: 스크롤하면 떨어져 있던 부품이 제자리를 찾아 한 대가 되고, 마지막에 램프가 켜집니다. 위로 올리면 되돌아갑니다.
- 조작하기: 회전(마우스, 터치, 좌우 화살표 키), 차체 색상, 유리 투명도, 도어, 램프, 바퀴 굴리기, 휠 교체, 스티어링 휠, 실내 숨기기, 부품 펼치기. 도어, 램프, 바퀴는 차를 직접 눌러도 됩니다.
- 부품 보기: 부품을 하나씩 골라 봅니다. 값이 없는 항목은 "정하기 전"으로 나옵니다.

화면 문구, 색상 후보, 카메라 각도는 모두 시안입니다.

## 실행

Node.js 22 이상이 필요합니다.

```bash
npm install
npm run dev
```

http://localhost:3000 을 엽니다.

| 명령 | 하는 일 |
| --- | --- |
| `npm run build` | 배포용 빌드 |
| `npm run lint` | 코드 규칙 검사 |
| `npm run typecheck` | 타입 검사 |
| `npm test` | 브라우저 테스트. 먼저 `npm run build`, 처음 한 번은 `npx playwright install chromium` |
| `npm run model:gt -- <VANTA_GT.glb> <VANTA_A02.glb>` | 설계 GLB로 웹용 `vanta-gt.glb` 만들기 |

## 폴더

| 위치 | 내용 |
| --- | --- |
| `src/app` | 페이지, 전역 스타일, 아이콘 |
| `src/components/viewer` | 3D 뷰어. `CarStage` 차량과 조명, `CameraRig` 카메라와 입력, `useAssemblyScroll` 스크롤 연출, `ControlPanel`과 `PartsPanel` 조작 화면 |
| `src/lib/model.ts` | 모델 경로, 웹이 찾는 재질 이름 |
| `src/lib/parts.ts` | 부품 이름, 펼친 자리, 조립 순서, 단계 문구, 부품 정보 |
| `src/lib/carRig.ts` | 이름으로 찾은 부품을 화면 상태에 맞춰 움직임 |
| `src/lib/lineMaterial.ts` | 설계 단면선에서 완성된 재질로 바뀌는 효과 |
| `src/store` | 화면 상태 (Zustand) |
| `public/models` | 웹용 GLB |
| `tests` | Playwright 테스트 |

## 차량 모델 바꾸기

1. GLB를 `public/models`에 넣습니다.
2. `src/lib/model.ts`에서 `MODEL_URL`을 바꾸고 `MODEL_NOTE`에 화면에 적을 모델 상태를 씁니다.
3. 부품 이름이 다르면 `src/lib/parts.ts`의 `nodes`를 고칩니다. 제자리는 GLB에 저장된 위치를 그대로 씁니다.
4. 분리되지 않았거나 이름이 다른 부품이 있으면 브라우저 콘솔에 `[모델링 규칙]` 경고가 나옵니다.

| 부품 | 모델에서 지킬 것 |
| --- | --- |
| 바퀴 | `Wheel_FL` 원점이 회전축 중심. 바꿀 휠은 바퀴 아래에 `Wheel_FL_Rim_1`, `Wheel_FL_Rim_2`처럼 겹쳐 둡니다 |
| 도어 | `Door_FL` 원점이 힌지. 옆 유리와 미러를 도어 아래에 두면 함께 열립니다 |
| 스티어링 휠 | `Steering_Wheel` 원점이 회전축 중심, 로컬 Z가 회전축 |
| 캘리퍼 | `Brake_FL` 원점이 바퀴 중심. 바퀴 아래에 두면 함께 굴러가므로 따로 둡니다 |
| 실내 | 대시보드, 시트, 스티어링 휠을 `Interior` 아래에 둡니다 |

없는 부품의 조립 단계와 버튼은 화면에서 빠집니다.

지금 GLB는 압축하지 않은 파일만 읽습니다. 압축 방식은 2주차 변환 실험에서 정합니다.
부품 이름 규칙도 아직 초안입니다.

### 지금 모델: VANTA GT 설계안

`scripts/prepare-gt.mjs`가 원본 GLB로 만듭니다. 원본은 Google Drive에 둡니다. 차체, 유리, 램프, 실내의 겉모양은 원본 그대로이며 아래는 웹을 위해 더한 제안입니다.

- 도어 네 개를 원본의 도어 경계선을 따라 차체 옆면에서 잘라 내고, 두께와 안쪽 면을 더했습니다.
- A02의 Y 스포크 휠을 두 번째 휠로 넣었습니다.
- 스티어링 휠의 기울기를 바로잡았습니다. 원본은 위쪽이 운전자 쪽으로 기울어 있습니다.
- 섀시, 배터리, 모터, 서스펜션은 구조를 보여 주는 형상이며 실제 설계가 아닙니다.

## 협업

- 커밋 제목: `<type>: <내용>` (feat, fix, docs, refactor)
- 브랜치: `이름/유형-기능` (예: `yejin/feat-scroll_interaction`)
- `main`은 PR로만 바꿉니다.
- CATIA, STEP, Blender 원본과 영상은 Google Drive에 둡니다.
