import { Capacitor } from '@capacitor/core';
import type {
  AppSettings,
  Condominium,
  DashboardSummary,
  LabelExtractionResult,
  PackageRecord,
  Resident,
  WhatsAppMessage,
} from '@shared/types';
import { offlineApi } from './offlineStore';

const API_BASE_STORAGE_KEY = 'tecnews_api_base_url';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const stored = (localStorage.getItem(API_BASE_STORAGE_KEY) || '').trim();
  return stored.replace(/\/+$/, '');
}

export function isOfflineDemoMode(): boolean {
  return isNativeApp() && !getApiBaseUrl();
}

export function setApiBaseUrl(url: string): string {
  const clean = url.trim().replace(/\/+$/, '');
  if (!clean) {
    localStorage.removeItem(API_BASE_STORAGE_KEY);
    return '';
  }
  const normalized = /^https?:\/\//i.test(clean) ? clean : `http://${clean}`;
  localStorage.setItem(API_BASE_STORAGE_KEY, normalized);
  return normalized;
}

export function buildApiUrl(path: string): string {
  const base = getApiBaseUrl();
  if (!base) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function testServerConnection(
  candidateUrl: string,
): Promise<{ ok: boolean; message: string; normalizedUrl: string }> {
  const clean = candidateUrl.trim().replace(/\/+$/, '');
  const normalized = clean
    ? /^https?:\/\//i.test(clean)
      ? clean
      : `http://${clean}`
    : '';
  const target = normalized ? `${normalized}/api/health` : '/api/health';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(target, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        ok: false,
        message: `Servidor respondeu com HTTP ${res.status}. Verifique o endereço.`,
        normalizedUrl: normalized,
      };
    }
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return {
        ok: false,
        message:
          'Este endereço não retornou a API Tecnews (resposta HTML). Verifique se informou IP e porta corretos (ex: http://192.168.1.50:3001).',
        normalizedUrl: normalized,
      };
    }
    const json = (await res.json()) as { ok?: boolean; app?: string };
    if (json.ok) {
      return {
        ok: true,
        message: `Conectado com sucesso ao servidor ${json.app || 'Tecnews'}!`,
        normalizedUrl: normalized,
      };
    }
    return {
      ok: false,
      message: 'Resposta inesperada do servidor.',
      normalizedUrl: normalized,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error && err.name === 'AbortError'
          ? 'Tempo esgotado (timeout). Verifique se o celular está na mesma rede Wi-Fi e se o servidor está rodando.'
          : 'Não foi possível alcançar o servidor. Verifique IP, porta (3001) e firewall.',
      normalizedUrl: normalized,
    };
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(buildApiUrl(url), {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Servidor Tecnews indisponível neste endereço (resposta não-JSON). Toque em "Servidor" para configurar o IP da central.',
    );
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Erro HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  getDashboard: async (condominiumId?: number | null): Promise<DashboardSummary> => {
    if (isOfflineDemoMode()) return offlineApi.getDashboard(condominiumId);
    return request<DashboardSummary>(
      `/api/dashboard${condominiumId ? `?condominiumId=${condominiumId}` : ''}`,
    );
  },

  getCondominiums: async (): Promise<Condominium[]> => {
    if (isOfflineDemoMode()) return offlineApi.getCondominiums();
    return request<Condominium[]>('/api/condominiums');
  },
  createCondominium: async (payload: Partial<Condominium>): Promise<Condominium> => {
    if (isOfflineDemoMode()) return offlineApi.createCondominium(payload);
    return request<Condominium>('/api/condominiums', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateCondominium: async (id: number, payload: Partial<Condominium>): Promise<Condominium> => {
    if (isOfflineDemoMode()) return offlineApi.createCondominium(payload);
    return request<Condominium>(`/api/condominiums/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteCondominium: async (id: number): Promise<{ ok: boolean }> => {
    if (isOfflineDemoMode()) return offlineApi.deleteCondominium(id);
    return request<{ ok: boolean }>(`/api/condominiums/${id}`, { method: 'DELETE' });
  },

  getResidents: async (params?: {
    condominiumId?: number | null;
    q?: string;
  }): Promise<Resident[]> => {
    if (isOfflineDemoMode()) return offlineApi.getResidents(params);
    const sp = new URLSearchParams();
    if (params?.condominiumId) sp.set('condominiumId', String(params.condominiumId));
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return request<Resident[]>(`/api/residents${qs ? `?${qs}` : ''}`);
  },
  createResident: async (payload: Partial<Resident>): Promise<Resident> => {
    if (isOfflineDemoMode()) return offlineApi.createResident(payload);
    return request<Resident>('/api/residents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateResident: async (id: number, payload: Partial<Resident>): Promise<Resident> => {
    if (isOfflineDemoMode()) return offlineApi.createResident(payload);
    return request<Resident>(`/api/residents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  deleteResident: async (id: number): Promise<{ ok: boolean }> => {
    if (isOfflineDemoMode()) return offlineApi.deleteResident(id);
    return request<{ ok: boolean }>(`/api/residents/${id}`, { method: 'DELETE' });
  },
  importResidentsCsv: async (condominium_id: number, csv: string) => {
    if (isOfflineDemoMode()) return offlineApi.importResidentsCsv(condominium_id, csv);
    return request<{ imported: number; skipped: number; errors: string[] }>(
      '/api/residents/import-csv',
      {
        method: 'POST',
        body: JSON.stringify({ condominium_id, csv }),
      },
    );
  },

  getPackages: async (params?: {
    condominiumId?: number | null;
    status?: string;
    carrier?: string;
    q?: string;
  }): Promise<PackageRecord[]> => {
    if (isOfflineDemoMode()) return offlineApi.getPackages(params);
    const sp = new URLSearchParams();
    if (params?.condominiumId) sp.set('condominiumId', String(params.condominiumId));
    if (params?.status) sp.set('status', params.status);
    if (params?.carrier) sp.set('carrier', params.carrier);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return request<PackageRecord[]>(`/api/packages${qs ? `?${qs}` : ''}`);
  },
  createPackage: async (payload: Record<string, unknown>) => {
    if (isOfflineDemoMode()) return offlineApi.createPackage(payload);
    return request<{ package: PackageRecord; whatsappMessage: WhatsAppMessage | null }>(
      '/api/packages',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },
  pickupPackage: async (id: number, payload: Record<string, unknown>) => {
    if (isOfflineDemoMode()) return offlineApi.pickupPackage(id, payload);
    return request<{ package: PackageRecord; whatsappMessage: WhatsAppMessage | null }>(
      `/api/packages/${id}/pickup`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },
  remindPackage: async (id: number) => {
    if (isOfflineDemoMode()) return offlineApi.remindPackage(id);
    return request<{ ok: boolean; whatsappMessage: WhatsAppMessage }>(
      `/api/packages/${id}/remind`,
      { method: 'POST' },
    );
  },
  deletePackage: async (id: number) => {
    if (isOfflineDemoMode()) return offlineApi.deletePackage(id);
    return request<{ ok: boolean }>(`/api/packages/${id}`, { method: 'DELETE' });
  },

  lookupBarcode: async (code: string, condominiumId?: number | null) => {
    if (isOfflineDemoMode()) return offlineApi.lookupBarcode(code, condominiumId);
    const sp = new URLSearchParams({ code });
    if (condominiumId) sp.set('condominiumId', String(condominiumId));
    return request<{
      code: string;
      carrier: string;
      existingPackage: PackageRecord | null;
    }>(`/api/scan/lookup-barcode?${sp.toString()}`);
  },
  analyzeLabel: async (payload: {
    condominium_id?: number | null;
    imageBase64?: string;
    barcode?: string;
    demoPreset?: Record<string, string>;
  }): Promise<LabelExtractionResult> => {
    if (isOfflineDemoMode()) return offlineApi.analyzeLabel(payload);
    return request<LabelExtractionResult>('/api/scan/analyze-label', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getWhatsAppMessages: async (condominiumId?: number | null): Promise<WhatsAppMessage[]> => {
    if (isOfflineDemoMode()) return offlineApi.getWhatsAppMessages(condominiumId);
    return request<WhatsAppMessage[]>(
      `/api/whatsapp/messages${condominiumId ? `?condominiumId=${condominiumId}` : ''}`,
    );
  },
  sendTestWhatsApp: async (phone: string, residentName?: string): Promise<WhatsAppMessage> => {
    if (isOfflineDemoMode()) return offlineApi.sendTestWhatsApp(phone, residentName);
    return request<WhatsAppMessage>('/api/whatsapp/test', {
      method: 'POST',
      body: JSON.stringify({ phone, residentName }),
    });
  },

  getSettings: async (): Promise<AppSettings> => {
    if (isOfflineDemoMode()) return offlineApi.getSettings();
    return request<AppSettings>('/api/settings');
  },
  updateSettings: async (payload: Partial<AppSettings>): Promise<AppSettings> => {
    if (isOfflineDemoMode()) return offlineApi.updateSettings(payload);
    return request<AppSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  testGemini: async (geminiApiKey: string, geminiModel: string) => {
    if (isOfflineDemoMode()) {
      return {
        ok: false,
        message: 'Conecte o app ao servidor da central (botão "Servidor") para testar a API Gemini.',
      };
    }
    return request<{ ok: boolean; message: string }>('/api/integrations/gemini/test', {
      method: 'POST',
      body: JSON.stringify({ geminiApiKey, geminiModel }),
    });
  },
  syncWinker: async () => {
    if (isOfflineDemoMode()) {
      return {
        mode: 'mock' as const,
        syncedAt: `${new Date().toLocaleString('pt-BR')} (Local)`,
        importedCount: 0,
        updatedCount: 0,
        message:
          'Modo demonstração local no celular ativo. Conecte ao servidor da central para sincronizar via Winker.',
      };
    }
    return request<{
      mode: 'mock' | 'live';
      syncedAt: string;
      importedCount: number;
      updatedCount: number;
      message: string;
    }>('/api/integrations/winker/sync', { method: 'POST' });
  },
};

export function formatPhoneBR(phone?: string | null): string {
  if (!phone) return 'Sem telefone';
  const digits = phone.replace(/\D/g, '');
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return phone;
}

export function formatDateTimeBR(sqlDate?: string | null): string {
  if (!sqlDate) return '-';
  const d = new Date(sqlDate.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return sqlDate;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function hoursSince(sqlDate?: string | null): number {
  if (!sqlDate) return 0;
  const d = new Date(sqlDate.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return 0;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 3600000));
}

export function carrierBadgeClasses(carrier: string): string {
  switch (carrier) {
    case 'Mercado Livre':
      return 'bg-yellow-400/15 text-yellow-300 border-yellow-400/30';
    case 'Shopee':
      return 'bg-orange-500/15 text-orange-300 border-orange-500/30';
    case 'Amazon':
      return 'bg-amber-500/15 text-amber-200 border-amber-400/30';
    case 'Correios':
      return 'bg-sky-500/15 text-sky-300 border-sky-400/30';
    case 'Jadlog':
      return 'bg-rose-500/15 text-rose-300 border-rose-400/30';
    case 'Loggi':
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30';
    case 'Magalu':
      return 'bg-blue-500/15 text-blue-300 border-blue-400/30';
    case 'Shein':
      return 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/30';
    default:
      return 'bg-slate-500/20 text-slate-300 border-slate-500/30';
  }
}

export function compressImageToBase64(file: File, maxWidth = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Erro ao ler imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagem inválido.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
