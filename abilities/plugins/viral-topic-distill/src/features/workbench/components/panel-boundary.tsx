import { Component, useState, type ErrorInfo, type ReactNode } from "react";
import type { ReactElement } from "react";
import { Button } from "../../../shared/components/button";

class Boundary extends Component<{ onReset: () => void; children: ReactNode }, { failed: boolean; message: string }> {
  state = { failed: false, message: "" };
  static getDerivedStateFromError(error: Error): { failed: boolean; message: string } {
    return { failed: true, message: error.message };
  }
  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[viral-topic-distill] panel failed", error, info.componentStack);
  }
  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="m-0 text-sm font-semibold">工作台遇到错误</p>
        <p className="m-0 max-w-md text-xs text-muted-foreground">{this.state.message}</p>
        <Button variant="primary" onClick={() => { this.setState({ failed: false, message: "" }); this.props.onReset(); }}>重试</Button>
      </div>
    );
  }
}

export function PanelBoundary({ children }: { children: ReactNode }): ReactElement {
  const [key, setKey] = useState(0);
  return (
    <Boundary key={key} onReset={() => setKey((v) => v + 1)}>
      {children}
    </Boundary>
  );
}
