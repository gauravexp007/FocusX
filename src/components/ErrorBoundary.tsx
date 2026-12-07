import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('FocusX ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#f0edf4] dark:bg-[#191622] px-6 text-[#1F1A1E] dark:text-[#F5EFF3]">
          <div className="max-w-md w-full rounded-3xl p-8 bg-white/95 dark:bg-[#211d2b] border border-[#EAE0E5] dark:border-[#342D3E] shadow-xl text-center space-y-4">
            <h1 className="fx-lemon text-xl font-bold">FocusX</h1>
            <p className="text-sm text-[#574146] dark:text-[#C4B7C1]">
              Something went wrong while syncing your workspace.
            </p>
            <p className="text-xs font-mono text-[#8A7177] dark:text-[#9D8F99] break-words bg-[#FCF1F6] dark:bg-[#171420] p-3 rounded-xl">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#006948] text-white text-xs font-semibold cursor-pointer"
            >
              Reload FocusX
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
