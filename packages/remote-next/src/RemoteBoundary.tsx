"use client";

import * as React from "react";

// Isola falhas de um componente remoto (inclusive erros que chegam no meio do stream RSC).
export class RemoteBoundary extends React.Component<
  { name: string; fallback?: React.ReactNode; children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error(`[remote:${this.props.name}]`, error);
  }
  render() {
    return this.state.error ? (this.props.fallback ?? null) : this.props.children;
  }
}
