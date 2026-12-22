import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('CodeWhy ErrorBoundary caught error:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex flex-1 items-center justify-center p-8"
        >
          <div
            className="w-full max-w-md rounded-2xl border p-7 text-center backdrop-blur-xl"
            style={{
              backgroundColor: 'var(--surface-glass)',
              borderColor: 'var(--rose-border, var(--border-strong))',
              color: 'var(--text)',
            }}
          >
            <div
              className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border"
              style={{
                backgroundColor: 'var(--rose-soft, transparent)',
                borderColor: 'var(--rose-border, var(--border))',
                color: 'var(--rose)',
              }}
            >
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              className="text-lg font-semibold"
              style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
            >
              Something went wrong in this view
            </h2>
            <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="dev-btn-primary mt-5 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Try rendering again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
