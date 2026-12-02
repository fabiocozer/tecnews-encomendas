import { useState } from 'react';
import { CheckCircle2, Server, Wifi, WifiOff, X } from 'lucide-react';
import {
  getApiBaseUrl,
  isNativeApp,
  setApiBaseUrl,
  testServerConnection,
} from '../lib/api';

interface ServerConfigModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function ServerConfigModal({
  open,
  onClose,
  onSaved,
}: ServerConfigModalProps) {
  const [url, setUrl] = useState(getApiBaseUrl());
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  if (!open) return null;

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    const res = await testServerConnection(url);
    if (res.normalizedUrl) setUrl(res.normalizedUrl);
    setStatus({ ok: res.ok, message: res.message });
    setTesting(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiBaseUrl(url);
    onSaved();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Servidor da Central Tecnews</h3>
              <p className="text-xs text-slate-400">
                {isNativeApp()
                  ? 'App Android — informe o endereço do servidor'
                  : 'Configuração de conexão com a API'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          <p className="text-xs leading-relaxed text-slate-300">
            Informe o IP local (quando na mesma rede Wi-Fi da central) ou o endereço na nuvem onde o
            servidor <strong>Tecnews Pack</strong> está rodando.
          </p>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              URL / IP do Servidor Tecnews
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Ex: http://192.168.1.50:3001 ou https://encomendas.tecnews.com.br"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white placeholder:font-sans placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-slate-500">
              Deixe em branco se estiver acessando diretamente pelo navegador no mesmo servidor.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTest()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 disabled:opacity-50"
            >
              <Wifi className="h-3.5 w-3.5" />
              {testing ? 'Testando...' : 'Testar Conexão'}
            </button>
            {url && (
              <button
                type="button"
                onClick={() => {
                  setUrl('');
                  setStatus(null);
                }}
                className="text-xs text-slate-400 hover:text-white"
              >
                Usar padrão local
              </button>
            )}
          </div>

          {status && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                status.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
              }`}
            >
              {status.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <span>{status.message}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              Salvar e Conectar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
