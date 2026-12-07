import { Component, type ReactNode } from 'react'

/** Renders `fallback` (default: nothing) when a child throws; reports once through onError. */
export class ErrorBoundary extends Component<{ children: ReactNode; fallback?: ReactNode; onError?: (error: unknown) => void }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  override componentDidCatch(error: unknown): void {
    this.props.onError?.(error)
  }

  override render(): ReactNode {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children
  }
}
