/**
 * 웹에서 따로 움직이거나 바뀌는 부품 목록입니다.
 * 조립 연출, 부품 보기, 이름 검사가 모두 이 목록을 읽으므로 부품이 바뀌면 여기만 고칩니다.
 *
 * 부품 이름과 나누는 방식은 초안입니다. 차체와 외장, 부품과 실내 담당자와 정한 뒤 확정합니다.
 */

export type Vec3 = readonly [x: number, y: number, z: number];

export type StageId = "frame" | "interior" | "body" | "wheels" | "lamps";

export type PartId =
  | "underbody"
  | "chassis"
  | "battery"
  | "motor"
  | "suspension"
  | "cabin"
  | "dashboard"
  | "seats"
  | "steering"
  | "body"
  | "doors"
  | "mirrors"
  | "glass"
  | "wheels"
  | "brakes"
  | "headLamps"
  | "tailLamp";

export type Part = {
  id: PartId;
  label: string;
  /** 안내서의 모델링 우선순위 */
  tier: "필수" | "권장" | "선택";
  /** 조립되는 순서 */
  stage: StageId;
  /** 웹에서 하는 일 */
  role: string;
  /** GLB의 오브젝트 이름과, 펼쳤을 때 제자리에서 떨어지는 거리(m). 앞 +Z, 위 +Y, 왼쪽 +X */
  nodes: Readonly<Record<string, Vec3>>;
  /** 부품 보기에 나오는 값. 팀이 정한 값만 적습니다. 없으면 "정하기 전"으로 보입니다. */
  specs?: Partial<Record<SpecKey, string>>;
};

export const SPEC_KEYS = ["크기", "재질", "만든 방법"] as const;
export type SpecKey = (typeof SPEC_KEYS)[number];

export const PARTS: readonly Part[] = [
  {
    id: "underbody",
    label: "하부",
    tier: "선택",
    stage: "frame",
    role: "펼쳐서 보기",
    nodes: { Underbody: [0, -1.0, 0] },
  },
  {
    id: "chassis",
    label: "섀시",
    tier: "선택",
    stage: "frame",
    role: "펼쳐서 보기",
    nodes: { Chassis: [0, -0.15, 0] },
  },
  {
    id: "battery",
    label: "배터리",
    tier: "선택",
    stage: "frame",
    role: "펼쳐서 보기",
    nodes: { Battery: [0, -0.55, 0] },
  },
  {
    id: "motor",
    label: "모터",
    tier: "선택",
    stage: "frame",
    role: "펼쳐서 보기",
    nodes: { Motor: [0, -0.7, -1.2] },
  },
  {
    id: "suspension",
    label: "서스펜션",
    tier: "선택",
    stage: "frame",
    role: "펼쳐서 보기",
    nodes: {
      Suspension_FL: [0.45, -0.1, 0.35],
      Suspension_FR: [-0.45, -0.1, 0.35],
      Suspension_RL: [0.45, -0.1, -0.35],
      Suspension_RR: [-0.45, -0.1, -0.35],
    },
  },
  {
    id: "cabin",
    label: "실내 바닥, 콘솔",
    tier: "권장",
    stage: "interior",
    role: "실내와 함께 숨기기",
    nodes: { Cabin: [0, 0.22, 0] },
  },
  {
    id: "dashboard",
    label: "대시보드",
    tier: "권장",
    stage: "interior",
    role: "실내와 함께 숨기기",
    nodes: { Dashboard: [0, 0.4, 0.55] },
  },
  {
    id: "seats",
    label: "시트",
    tier: "권장",
    stage: "interior",
    role: "실내와 함께 숨기기",
    nodes: {
      Seat_FL: [0.12, 0.4, 0],
      Seat_FR: [-0.12, 0.4, 0],
      Seat_RL: [0.12, 0.4, -0.35],
      Seat_RR: [-0.12, 0.4, -0.35],
    },
  },
  {
    id: "steering",
    label: "스티어링 휠",
    tier: "권장",
    stage: "interior",
    role: "돌리면 앞바퀴도 함께 돌아감",
    nodes: { Steering_Wheel: [0.1, 0.62, 0.4] },
  },
  {
    id: "body",
    label: "차체",
    tier: "필수",
    stage: "body",
    role: "색상 변경",
    nodes: {
      Body_Side_L: [0.9, 0.55, 0],
      Body_Side_R: [-0.9, 0.55, 0],
      Body_Hood: [0, 1.15, 0.55],
      Body_Deck: [0, 1.15, -0.55],
      Bumper_F: [0, 0.3, 0.8],
      Bumper_R: [0, 0.3, -0.8],
    },
  },
  {
    id: "doors",
    label: "도어",
    tier: "권장",
    stage: "body",
    role: "열고 닫기",
    nodes: {
      Door_FL: [1.15, 0.75, 0.15],
      Door_FR: [-1.15, 0.75, 0.15],
      Door_RL: [1.15, 0.75, -0.15],
      Door_RR: [-1.15, 0.75, -0.15],
    },
  },
  {
    id: "mirrors",
    label: "사이드미러",
    tier: "필수",
    stage: "body",
    role: "차체와 함께 색상 변경",
    nodes: { Mirror_L: [1.4, 1.05, 0.55], Mirror_R: [-1.4, 1.05, 0.55] },
  },
  {
    id: "glass",
    label: "유리",
    tier: "필수",
    stage: "body",
    role: "투명도 조절",
    nodes: { Glass: [0, 1.85, 0] },
  },
  {
    id: "wheels",
    label: "휠, 타이어",
    tier: "필수",
    stage: "wheels",
    role: "바퀴 회전, 휠 교체",
    nodes: {
      Wheel_FL: [1.0, -0.1, 0.55],
      Wheel_FR: [-1.0, -0.1, 0.55],
      Wheel_RL: [1.0, -0.1, -0.55],
      Wheel_RR: [-1.0, -0.1, -0.55],
    },
  },
  {
    id: "brakes",
    label: "브레이크 캘리퍼",
    tier: "선택",
    stage: "wheels",
    role: "바퀴가 굴러도 제자리에 있음",
    nodes: {
      Brake_FL: [0.55, -0.1, 0.55],
      Brake_FR: [-0.55, -0.1, 0.55],
      Brake_RL: [0.55, -0.1, -0.55],
      Brake_RR: [-0.55, -0.1, -0.55],
    },
  },
  {
    id: "headLamps",
    label: "헤드램프",
    tier: "필수",
    stage: "lamps",
    role: "켜고 끄기",
    nodes: { Lamp_Head_L: [0.15, 0.75, 0.85], Lamp_Head_R: [-0.15, 0.75, 0.85] },
  },
  {
    id: "tailLamp",
    label: "테일램프",
    tier: "필수",
    stage: "lamps",
    role: "켜고 끄기",
    nodes: { Lamp_Tail: [0, 0.75, -0.85] },
  },
];

export const PART_BY_ID = Object.fromEntries(PARTS.map((part) => [part.id, part])) as Record<
  PartId,
  Part
>;

/** 조립 순서와 화면 문구. 문구는 시안입니다. */
export const STAGES: readonly { id: StageId; title: string; text: string }[] = [
  {
    id: "frame",
    title: "뼈대와 구동계",
    text: "바닥과 섀시 사이에 배터리가 놓이고 모터와 서스펜션이 자리를 잡습니다.",
  },
  {
    id: "interior",
    title: "실내",
    text: "시트와 대시보드, 스티어링 휠이 배터리 위에 놓입니다.",
  },
  {
    id: "body",
    title: "차체와 유리",
    text: "옆면과 보닛, 범퍼가 모이고 도어와 유리가 닫히면 옆모습이 드러납니다.",
  },
  {
    id: "wheels",
    title: "휠과 타이어",
    text: "캘리퍼와 네 바퀴가 각자의 회전축에 맞춰 끼워집니다.",
  },
  {
    id: "lamps",
    title: "점등",
    text: "마지막으로 램프가 들어가고, 어둠 속에서 불이 켜집니다.",
  },
];
