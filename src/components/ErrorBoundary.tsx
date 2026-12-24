import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('COMPOUND ErrorBoundary caught:', error, info);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0E1012] text-[#111827] dark:text-[#F3F4F6] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[#E5E7EB] dark:border-[#262A30] bg-white dark:bg-[#15181C] rounded-xl p-6 space-y-4">
            <h1 className="text-lg font-semibold tracking-tight">Something went wrong</h1>
            <p className="text-sm text-[#4B5563] dark:text-[#9CA3AF] leading-relaxed">
              Your local data is preserved. Reload the app to continue.
            </p>
            {this.state.errorMessage && (
              <p className="text-xs font-mono text-[#6B7280] dark:text-[#9CA3AF] break-words bg-[#F3F4F6] dark:bg-[#1E2228] p-3 rounded-lg">
                {this.state.errorMessage.slice(0, 220)}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[#111827] text-white dark:bg-[#F3F4F6] dark:text-[#0E1012] hover:opacity-90 transition-opacity"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
