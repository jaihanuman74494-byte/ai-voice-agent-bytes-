import React from 'react';
import { AlertTriangle, RotateCcw, Sparkles } from 'lucide-react';

export interface ByteErrorBoundaryProps {
  children: React.ReactNode;
  onErrorDetected?: (errorMessage: string) => void;
  fallbackTitle?: string;
}

interface ByteErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ByteErrorBoundary extends React.Component<
  ByteErrorBoundaryProps,
  ByteErrorBoundaryState
> {
  constructor(props: ByteErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ByteErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error): void {
    const msg = error?.message || 'Unexpected rendering error.';
    this.props.onErrorDetected?.(msg);
  }

  handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded-2xl border border-amber-400/40 bg-[#17120c]/95 p-6 text-slate-100 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-amber-200">
                {this.props.fallbackTitle || 'Preview encountered a runtime error'}
              </h3>
              <p className="text-xs font-mono text-amber-100/80 mt-1 break-words">
                {this.state.message}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry panel</span>
            </button>
            <span className="inline-flex items-center gap-1.5 text-xs text-cyan-200/85">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Error forwarded to Bytes auto-fix loop</span>
            </span>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
