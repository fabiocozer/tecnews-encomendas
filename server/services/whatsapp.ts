import { db, getSettings } from '../db.js';
import type { WhatsAppMessage, WhatsAppProviderType } from '../../shared/types.js';

export function normalizeBrazilianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

export function renderTemplate(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const val = vars[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

export async function sendWhatsAppMessage(params: {
  packageId?: number | null;
  condominiumId?: number | null;
  residentId?: number | null;
  residentName: string;
  recipientPhone: string;
  messageType: WhatsAppMessage['message_type'];
  body: string;
}): Promise<WhatsAppMessage> {
  const settings = getSettings();
  const provider: WhatsAppProviderType = settings.whatsappProvider || 'simulator';
  const normalizedPhone = normalizeBrazilianPhone(params.recipientPhone);

  let status: WhatsAppMessage['status'] = 'simulated';
  let errorDetail: string | null = null;

  if (!normalizedPhone) {
    status = 'failed';
    errorDetail = 'Número de WhatsApp não informado para este morador.';
  } else if (provider === 'simulator') {
    status = 'simulated';
  } else if (provider === 'meta_cloud') {
    if (!settings.metaAccessToken || !settings.metaPhoneNumberId) {
      status = 'failed';
      errorDetail = 'Meta Cloud API selecionada, mas Access Token ou Phone Number ID não configurados.';
    } else {
      try {
        const res = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(settings.metaPhoneNumberId)}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${settings.metaAccessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: normalizedPhone,
              type: 'text',
              text: { body: params.body },
            }),
          },
        );
        if (!res.ok) {
          const txt = await res.text();
          status = 'failed';
          errorDetail = `Meta API HTTP ${res.status}: ${txt.slice(0, 200)}`;
        } else {
          status = 'sent';
        }
      } catch (err) {
        status = 'failed';
        errorDetail = err instanceof Error ? err.message : 'Erro de conexão Meta Cloud API';
      }
    }
  } else if (provider === 'evolution') {
    if (!settings.evolutionApiUrl || !settings.evolutionApiKey || !settings.evolutionInstance) {
      status = 'failed';
      errorDetail = 'Evolution API selecionada, mas URL, API Key ou Instância não configurados.';
    } else {
      try {
        const baseUrl = settings.evolutionApiUrl.replace(/\/+$/, '');
        const res = await fetch(
          `${baseUrl}/message/sendText/${encodeURIComponent(settings.evolutionInstance)}`,
          {
            method: 'POST',
            headers: {
              apikey: settings.evolutionApiKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              number: normalizedPhone,
              text: params.body,
            }),
          },
        );
        if (!res.ok) {
          const txt = await res.text();
          status = 'failed';
          errorDetail = `Evolution API HTTP ${res.status}: ${txt.slice(0, 200)}`;
        } else {
          status = 'sent';
        }
      } catch (err) {
        status = 'failed';
        errorDetail = err instanceof Error ? err.message : 'Erro de conexão Evolution API';
      }
    }
  } else if (provider === 'zapi') {
    if (!settings.zapiInstanceId || !settings.zapiToken) {
      status = 'failed';
      errorDetail = 'Z-API selecionada, mas Instance ID ou Token não configurados.';
    } else {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (settings.zapiClientToken) {
          headers['Client-Token'] = settings.zapiClientToken;
        }
        const res = await fetch(
          `https://api.z-api.io/instances/${encodeURIComponent(settings.zapiInstanceId)}/token/${encodeURIComponent(settings.zapiToken)}/send-text`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              phone: normalizedPhone,
              message: params.body,
            }),
          },
        );
        if (!res.ok) {
          const txt = await res.text();
          status = 'failed';
          errorDetail = `Z-API HTTP ${res.status}: ${txt.slice(0, 200)}`;
        } else {
          status = 'sent';
        }
      } catch (err) {
        status = 'failed';
        errorDetail = err instanceof Error ? err.message : 'Erro de conexão Z-API';
      }
    }
  }

  const info = db
    .prepare(
      `INSERT INTO whatsapp_messages (
        package_id, condominium_id, resident_id, resident_name, recipient_phone,
        message_type, provider, body, status, error_detail
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      params.packageId ?? null,
      params.condominiumId ?? null,
      params.residentId ?? null,
      params.residentName,
      normalizedPhone || params.recipientPhone || '',
      params.messageType,
      provider,
      params.body,
      status,
      errorDetail,
    );

  const inserted = db
    .prepare(
      `SELECT m.*, c.name AS condominium_name
       FROM whatsapp_messages m
       LEFT JOIN condominiums c ON c.id = m.condominium_id
       WHERE m.id = ?`,
    )
    .get(Number(info.lastInsertRowid)) as unknown as WhatsAppMessage;

  return inserted;
}
