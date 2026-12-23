# vanta-web

VANTA 신차 공개 인터랙티브 웹사이트입니다. 지금은 임시 차량으로 3D 뷰어가 동작하는 단계입니다.

- 불러오기: GLB를 받는 동안 진행률을 보여 주고, 실패하면 안내 문구를 보여 줍니다.
- 오프닝: 암전 → 램프 점등 → 차체가 드러남
- 회전: 마우스, 터치, 좌우 화살표 키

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
| `npm run model:sample` | 임시 차량 GLB 다시 만들기 |

## 폴더

| 위치 | 내용 |
| --- | --- |
| `src/app` | 페이지, 전역 스타일, 아이콘 |
| `src/components/viewer` | 3D 뷰어 (`CarStage` 차량과 조명, `OrbitRig` 카메라) |
| `src/lib/model.ts` | 모델 경로, 웹이 찾는 부품과 재질 이름 |
| `src/store` | 화면 상태 (Zustand) |
| `public/models` | 웹용 GLB |
| `tests` | Playwright 테스트 |

## 차량 모델 바꾸기

1. GLB를 `public/models`에 넣습니다.
2. `src/lib/model.ts`에서 `MODEL_URL`을 바꾸고 `IS_SAMPLE_MODEL`을 `false`로 둡니다.
3. 분리되지 않았거나 이름이 다른 부품이 있으면 브라우저 콘솔에 `[모델링 규칙]` 경고가 나옵니다.

지금 GLB는 압축하지 않은 파일만 읽습니다. 압축 방식은 2주차 변환 실험에서 정합니다.
`sample-car.glb`는 기능 확인용이며 VANTA 디자인이 아닙니다. 부품 이름 규칙도 아직 초안입니다.

## 협업

- 커밋 제목: `<type>: <내용>` (feat, fix, docs, refactor)
- 브랜치: `이름/유형-기능` (예: `yejin/feat-scroll_interaction`)
- `main`은 PR로만 바꿉니다.
- CATIA, STEP, Blender 원본과 영상은 Google Drive에 둡니다.
