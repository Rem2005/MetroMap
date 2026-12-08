import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  fallbackMessage?: string;
}

interface State {
  hasError: boolean;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MetroMap UI error boundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded-2xl border border-danger/40 bg-card p-5 text-ink shadow-sm"
        >
          <h2 className="text-lg font-bold text-danger">
            {this.props.fallbackTitle ?? 'Something went wrong'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {this.props.fallbackMessage ?? 'Please retry or switch back to the 2D floor map.'}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-3 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
