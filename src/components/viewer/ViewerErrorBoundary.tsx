"use client";

import { Component, type ReactNode } from "react";

type Props = { fallback: ReactNode; children: ReactNode };

/** 모델을 받지 못했거나 3D를 그릴 수 없을 때 대체 화면을 보여 줍니다. */
export class ViewerErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("[뷰어]", error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
