import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado ao renderizar o aplicativo.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Tecnews Pack UI Error:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-slate-900 p-6 shadow-2xl">
          <h1 className="text-lg font-bold text-white">Ops! Ocorreu um erro na tela</h1>
          <p className="mt-2 text-xs text-slate-300">
            O aplicativo encontrou um problema inesperado ao carregar os dados.
          </p>
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-[11px] text-rose-300 break-words">
            {this.state.errorMessage}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('tecnews_api_base_url');
                window.location.reload();
              }}
              className="rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950"
            >
              Resetar Conexão e Recarregar
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-medium text-white"
            >
              Tentar Novamente
            </button>
          </div>
        </div>
      </div>
    );
  }
}
