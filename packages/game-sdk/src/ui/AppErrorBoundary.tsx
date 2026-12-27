import React from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';
import { clearAllLocalHubSession } from '../session/reconnect';

export interface AppErrorBoundaryProps {
  appName?: string;
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack: string;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorStack: '',
    };
  }

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const err = error instanceof Error ? error : new Error(String(error));
    return {
      hasError: true,
      errorMessage: err.message || 'Erro inesperado na interface.',
      errorStack: err.stack || '',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[${this.props.appName || 'Heid Gameboard'}] ErrorBoundary:`, error, info);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '', errorStack: '' });
  };

  private handleClearAndReload = () => {
    clearAllLocalHubSession();
    if (typeof window !== 'undefined') {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.location.replace(cleanUrl);
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-dvh flex items-center justify-center p-4 bg-[#F8FAFC] dark:bg-[#09090B] text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 shadow-2xl p-6 sm:p-7 space-y-5 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" />
          </div>

          <div className="space-y-1.5">
            <h1 className="font-display font-bold text-2xl">
              Ops! Algo saiu do esperado
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {this.props.appName || 'O aplicativo'} encontrou um erro ao renderizar esta tela. Você pode tentar novamente ou limpar a sessão local para voltar limpo ao início.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 p-3 text-left">
            <p className="text-xs font-mono font-bold text-rose-600 dark:text-rose-400 break-words">
              {this.state.errorMessage}
            </p>
            {this.state.errorStack && (
              <details className="mt-2">
                <summary className="text-[11px] font-semibold text-slate-500 cursor-pointer select-none">
                  Detalhes técnicos
                </summary>
                <pre className="mt-1.5 max-h-28 overflow-auto text-[10px] text-slate-500 whitespace-pre-wrap break-all">
                  {this.state.errorStack}
                </pre>
              </details>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={this.handleRetry}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-white font-bold px-4 py-3 text-sm transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={this.handleClearAndReload}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] hover:from-[#5B21B6] hover:to-[#6D28D9] text-white font-bold px-4 py-3 text-sm shadow-lg shadow-violet-600/25 transition-all"
            >
              <Trash2 className="w-4 h-4" />
              Limpar sessão e recarregar
            </button>
          </div>
        </div>
      </div>
    );
  }
}
