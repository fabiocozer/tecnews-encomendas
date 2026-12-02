import { useEffect, useState } from 'react';
import {
  CheckCheck,
  ExternalLink,
  MessageCircle,
  RefreshCw,
  Send,
  Smartphone,
} from 'lucide-react';
import type { WhatsAppMessage, WhatsAppProviderType } from '@shared/types';
import { api, formatDateTimeBR, formatPhoneBR } from '../lib/api';

interface WhatsAppViewProps {
  selectedCondoId: number | null;
  provider: WhatsAppProviderType;
  refreshTrigger: number;
  onToast: (msg: string) => void;
}

export function WhatsAppView({
  selectedCondoId,
  provider,
  refreshTrigger,
  onToast,
}: WhatsAppViewProps) {
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [testPhone, setTestPhone] = useState('(41) 99999-0000');
  const [sendingTest, setSendingTest] = useState(false);

  const loadMessages = () => {
    setLoading(true);
    api
      .getWhatsAppMessages(selectedCondoId)
      .then(setMessages)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCondoId, refreshTrigger]);

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingTest(true);
    try {
      await api.sendTestWhatsApp(testPhone, 'Morador Teste Tecnews');
      loadMessages();
      onToast('Mensagem de teste disparada!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao enviar teste.');
    } finally {
      setSendingTest(false);
    }
  };

  const typeLabel = (t: WhatsAppMessage['message_type']) => {
    switch (t) {
      case 'arrival':
        return { text: 'Chegada na Portaria', cls: 'bg-emerald-500/15 text-emerald-300' };
      case 'reminder':
        return { text: 'Lembrete de Atraso', cls: 'bg-amber-500/15 text-amber-300' };
      case 'pickup_receipt':
        return { text: 'Comprovante Retirada', cls: 'bg-sky-500/15 text-sky-300' };
      default:
        return { text: 'Teste', cls: 'bg-slate-700 text-slate-200' };
    }
  };

  return (
    <div className="space-y-5">
      {/* Header / Status Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
            <Smartphone className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-semibold text-white">
              Central & Simulador de Mensagens WhatsApp
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Provedor atual:{' '}
              <strong className="uppercase text-emerald-300">
                {provider === 'simulator' ? 'Simulador Local (Testes)' : provider}
              </strong>{' '}
              — Toda encomenda cadastrada, cobrada ou retirada gera automaticamente o registro abaixo.
            </p>
          </div>
        </div>

        <form onSubmit={handleSendTest} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={testPhone}
            onChange={(e) => setTestPhone(e.target.value)}
            placeholder="WhatsApp de teste"
            className="w-40 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
          />
          <button
            type="submit"
            disabled={sendingTest}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            Testar Envio
          </button>
          <button
            type="button"
            onClick={loadMessages}
            className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:text-white"
            title="Atualizar lista"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Messages Feed styled like WhatsApp */}
      {loading && messages.length === 0 ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
      ) : messages.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-center text-slate-400">
          <MessageCircle className="mx-auto h-10 w-10 text-slate-600" />
          <p className="mt-2 text-sm">Nenhuma mensagem enviada ainda.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {messages.map((m) => {
            const badge = typeLabel(m.message_type);
            const waUrl = `https://wa.me/${m.recipient_phone}?text=${encodeURIComponent(m.body)}`;
            return (
              <div
                key={m.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#0b141a] p-4 shadow-md"
              >
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                    <div>
                      <div className="font-semibold text-white">{m.resident_name}</div>
                      <div className="text-xs text-slate-400">
                        {formatPhoneBR(m.recipient_phone)}
                        {m.condominium_name ? ` · ${m.condominium_name}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                        {badge.text}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          m.status === 'failed'
                            ? 'bg-rose-500/20 text-rose-300'
                            : m.status === 'sent'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {m.status === 'simulated' ? 'Simulado' : m.status === 'sent' ? 'Enviado' : 'Erro'}
                      </span>
                    </div>
                  </div>

                  {/* WhatsApp green bubble */}
                  <div className="rounded-2xl rounded-tr-sm bg-[#005c4b] p-3.5 text-xs leading-relaxed text-[#e9edef] whitespace-pre-line shadow">
                    {m.body}
                    <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-emerald-200/80">
                      <span>{formatDateTimeBR(m.created_at)}</span>
                      <CheckCheck className="h-3.5 w-3.5 text-sky-300" />
                    </div>
                  </div>

                  {m.error_detail && (
                    <div className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
                      {m.error_detail}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between pt-1 text-[11px] text-slate-500">
                  <span>Provedor: {m.provider}</span>
                  {m.recipient_phone && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-emerald-400 hover:text-emerald-300"
                    >
                      Abrir no WhatsApp Web
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
