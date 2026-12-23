"use client";

import dynamic from "next/dynamic";

// Three.js는 브라우저에서만 동작하고 용량이 커서, 첫 화면을 그린 뒤 따로 받습니다.
export const ViewerLoader = dynamic(() => import("./CarViewer"), { ssr: false });
