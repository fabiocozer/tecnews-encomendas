import type {
  CarrierType,
  LabelExtractionResult,
  Resident,
} from '../../shared/types.js';
import { getSettings } from '../db.js';

export function detectCarrierFromBarcode(code: string): CarrierType {
  const clean = code.trim().toUpperCase();
  if (!clean) return 'Outro';

  // Mercado Livre / Mercado Envios
  if (
    /^MLB\d+/i.test(clean) ||
    /^MEL\d+/i.test(clean) ||
    /^4\d{10,12}$/.test(clean) && clean.startsWith('44')
  ) {
    return 'Mercado Livre';
  }

  // Shopee Xpress (BR + digits + optional letter)
  if (/^BR\d{10,16}[A-Z]?$/i.test(clean) || /^SPX/i.test(clean)) {
    return 'Shopee';
  }

  // Amazon Logistics (TBR, TBA, AMZ)
  if (/^(TBR|TBA|AMZ|AZ)[A-Z0-9]{6,}$/i.test(clean)) {
    return 'Amazon';
  }

  // Correios (SRO padrão 2 letras + 9 dígitos + BR)
  if (/^[A-Z]{2}\d{9}BR$/i.test(clean)) {
    return 'Correios';
  }

  // Jadlog
  if (/^(JAD|181)\d{8,}$/i.test(clean)) {
    return 'Jadlog';
  }

  // Loggi
  if (/^(LGG|LOG)\d+/i.test(clean)) {
    return 'Loggi';
  }

  // Magalu
  if (/^(MGL|MAG)\d+/i.test(clean)) {
    return 'Magalu';
  }

  // Shein
  if (/^(SHN|GSH)\w+/i.test(clean)) {
    return 'Shein';
  }

  return 'Outro';
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractUnitNumber(raw: string): string {
  const cleaned = normalizeText(raw).replace(
    /\b(apto|apt|apartamento|ap|unidade|und|sala|casa|lote)\b/g,
    '',
  );
  const match = cleaned.match(/\b(\d{1,5}[a-z]?)\b/);
  return match ? match[1] : cleaned.trim();
}

function extractBlockToken(raw: string): string {
  const cleaned = normalizeText(raw).replace(
    /\b(bloco|bl|torre|tr|edificio|ed)\b/g,
    '',
  );
  return cleaned.trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[a.length][b.length];
}

export function matchResidents(
  residents: Resident[],
  extracted: {
    recipientName?: string;
    block?: string;
    unit?: string;
    rawText?: string;
  },
): Array<{ resident: Resident; score: number; reasons: string[] }> {
  const targetName = normalizeText(extracted.recipientName || '');
  const targetNameTokens = targetName.split(' ').filter((t) => t.length >= 2);
  const targetUnit = extractUnitNumber(extracted.unit || '');
  const targetBlock = extractBlockToken(extracted.block || '');
  const targetRaw = normalizeText(extracted.rawText || '');

  const scored: Array<{ resident: Resident; score: number; reasons: string[] }> = [];

  for (const resident of residents) {
    let score = 0;
    const reasons: string[] = [];

    const resName = normalizeText(resident.name);
    const resNameTokens = resName.split(' ').filter((t) => t.length >= 2);
    const resUnit = extractUnitNumber(resident.unit);
    const resBlock = extractBlockToken(resident.block);

    // 1. Unit match (very strong signal in condominiums)
    if (targetUnit && resUnit) {
      if (targetUnit === resUnit) {
        score += 48;
        reasons.push(`Unidade exata (${resident.unit})`);
      } else if (
        targetUnit.replace(/^0+/, '') === resUnit.replace(/^0+/, '')
      ) {
        score += 45;
        reasons.push(`Unidade compatível (${resident.unit})`);
      }
    } else if (targetRaw && resUnit && new RegExp(`\\b${resUnit}\\b`).test(targetRaw)) {
      score += 28;
      reasons.push(`Número ${resident.unit} encontrado no texto`);
    }

    // 2. Block match
    if (targetBlock && resBlock) {
      if (targetBlock === resBlock) {
        score += 18;
        reasons.push(`Bloco/Torre exato (${resident.block})`);
      } else if (resBlock.includes(targetBlock) || targetBlock.includes(resBlock)) {
        score += 12;
        reasons.push(`Bloco/Torre compatível (${resident.block})`);
      }
    }

    // 3. Name fuzzy token match
    if (targetNameTokens.length > 0) {
      let matchedTokens = 0;
      for (const tToken of targetNameTokens) {
        const exact = resNameTokens.some((rToken) => rToken === tToken);
        if (exact) {
          matchedTokens += 1;
          continue;
        }
        const close = resNameTokens.some((rToken) => {
          if (rToken.startsWith(tToken) || tToken.startsWith(rToken)) return true;
          const dist = levenshtein(tToken, rToken);
          return tToken.length >= 4 && dist <= 1;
        });
        if (close) matchedTokens += 0.75;
      }

      const ratio = matchedTokens / Math.max(targetNameTokens.length, 1);
      if (ratio >= 0.8) {
        score += 42;
        reasons.push('Nome altamente compatível');
      } else if (ratio >= 0.5) {
        score += Math.round(ratio * 40);
        reasons.push('Nome parcialmente compatível');
      } else if (matchedTokens >= 1) {
        score += 18;
        reasons.push('Primeiro nome ou sobrenome encontrado');
      }
    }

    if (score >= 18) {
      scored.push({
        resident,
        score: Math.min(99, score),
        reasons,
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, 5);
}

interface GeminiLabelPayload {
  carrier?: string;
  trackingCode?: string;
  recipientName?: string;
  block?: string;
  unit?: string;
  rawText?: string;
  confidence?: number;
  notes?: string;
}

const VALID_CARRIERS: CarrierType[] = [
  'Mercado Livre',
  'Shopee',
  'Amazon',
  'Correios',
  'Jadlog',
  'Loggi',
  'Magalu',
  'Shein',
  'Outro',
];

function normalizeCarrier(value?: string, fallbackBarcode?: string): CarrierType {
  if (value) {
    const lower = value.toLowerCase();
    if (lower.includes('mercado')) return 'Mercado Livre';
    if (lower.includes('shopee') || lower.includes('spx')) return 'Shopee';
    if (lower.includes('amazon') || lower.includes('prime')) return 'Amazon';
    if (lower.includes('correio') || lower.includes('sedex') || lower.includes('pac'))
      return 'Correios';
    if (lower.includes('jadlog')) return 'Jadlog';
    if (lower.includes('loggi')) return 'Loggi';
    if (lower.includes('magalu') || lower.includes('magazine')) return 'Magalu';
    if (lower.includes('shein')) return 'Shein';
    const found = VALID_CARRIERS.find((c) => c.toLowerCase() === lower);
    if (found) return found;
  }
  if (fallbackBarcode) {
    return detectCarrierFromBarcode(fallbackBarcode);
  }
  return 'Outro';
}

function parseDataUrl(imageBase64: string): { mimeType: string; data: string } {
  const match = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: imageBase64 };
}

export async function analyzeShippingLabel(params: {
  imageBase64?: string;
  barcode?: string;
  residents: Resident[];
  demoPreset?: {
    carrier: CarrierType;
    trackingCode: string;
    recipientName: string;
    block: string;
    unit: string;
    rawText: string;
  };
}): Promise<LabelExtractionResult> {
  const { imageBase64, barcode, residents, demoPreset } = params;

  // Demo preset mode (for instant testing without physical box or API key)
  if (demoPreset) {
    const matchedResidents = matchResidents(residents, {
      recipientName: demoPreset.recipientName,
      block: demoPreset.block,
      unit: demoPreset.unit,
      rawText: demoPreset.rawText,
    });
    return {
      source: 'demo',
      carrier: demoPreset.carrier,
      trackingCode: demoPreset.trackingCode,
      recipientName: demoPreset.recipientName,
      block: demoPreset.block,
      unit: demoPreset.unit,
      rawText: demoPreset.rawText,
      confidence: 96,
      notes: 'Leitura simulada de etiqueta de demonstração.',
      matchedResidents,
    };
  }

  const settings = getSettings();
  const apiKey = settings.geminiApiKey?.trim();
  const model = settings.geminiModel?.trim() || 'gemini-2.5-flash';

  // Barcode-only path when no image was sent
  if (!imageBase64) {
    const carrier = detectCarrierFromBarcode(barcode || '');
    return {
      source: 'barcode_only',
      carrier,
      trackingCode: (barcode || '').trim().toUpperCase(),
      recipientName: '',
      block: '',
      unit: '',
      rawText: barcode || '',
      confidence: barcode ? 85 : 0,
      notes:
        'Código de barras lido. Fotografe a etiqueta para identificar automaticamente o morador com Gemini IA.',
      matchedResidents: [],
    };
  }

  // If image was sent, but Gemini API Key is not configured yet
  if (!apiKey) {
    const carrier = detectCarrierFromBarcode(barcode || '');
    return {
      source: 'barcode_only',
      carrier,
      trackingCode: (barcode || '').trim().toUpperCase(),
      recipientName: '',
      block: '',
      unit: '',
      rawText: '',
      confidence: 0,
      notes:
        'Foto anexada com sucesso, mas a chave da API Gemini ainda não foi configurada.',
      warning:
        'Configure sua GEMINI_API_KEY na aba "Configurações" para ativar a leitura automática de nome, bloco e apartamento diretamente da foto da etiqueta.',
      matchedResidents: [],
    };
  }

  // Real Google Gemini Vision API call
  const { mimeType, data } = parseDataUrl(imageBase64);
  const prompt = `Você é um especialista em portaria virtual brasileira lendo etiquetas de entrega (Mercado Livre, Shopee, Amazon, Correios, Jadlog, Loggi, Shein, Magalu).
Analise a imagem desta etiqueta de encomenda e extraia APENAS um JSON válido com esta estrutura exata:
{
  "carrier": "Mercado Livre | Shopee | Amazon | Correios | Jadlog | Loggi | Magalu | Shein | Outro",
  "trackingCode": "código de rastreio ou código de barras principal impresso na etiqueta (ou vazio se ilegível)",
  "recipientName": "nome completo do DESTINATÁRIO (nunca o remetente/loja)",
  "block": "bloco ou torre do destinatário, ex: Bloco A, Torre 1 (ou vazio se não constar)",
  "unit": "número do apartamento, casa ou sala do destinatário, ex: 204, 1102 (apenas o número/identificador da unidade)",
  "rawText": "texto relevante lido na área do destinatário",
  "confidence": 0 a 100,
  "notes": "observação breve se algo estiver borrado ou ambíguo"
}
Regras importantes:
- Atenção para NÃO confundir o remetente/vendedor com o destinatário.
- Se houver complemento como "Ap 302 Bl B" ou "Torre A Apto 901", separe corretamente em block e unit.
- Retorne exclusivamente JSON válido, sem markdown.`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini HTTP ${response.status}: ${errText.slice(0, 260)}`);
    }

    const json = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const textOutput =
      json.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim() || '{}';

    const cleanedJson = textOutput
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(cleanedJson) as GeminiLabelPayload;
    const finalTracking =
      (barcode && barcode.trim()) || (parsed.trackingCode || '').trim();
    const finalCarrier = normalizeCarrier(parsed.carrier, finalTracking);

    const matchedResidents = matchResidents(residents, {
      recipientName: parsed.recipientName,
      block: parsed.block,
      unit: parsed.unit,
      rawText: parsed.rawText,
    });

    return {
      source: 'gemini',
      carrier: finalCarrier,
      trackingCode: finalTracking.toUpperCase(),
      recipientName: (parsed.recipientName || '').trim(),
      block: (parsed.block || '').trim(),
      unit: (parsed.unit || '').trim(),
      rawText: (parsed.rawText || '').trim(),
      confidence: Number(parsed.confidence ?? 88),
      notes: (parsed.notes || 'Etiqueta analisada via Google Gemini Vision.').trim(),
      matchedResidents,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido no Gemini';
    return {
      source: 'barcode_only',
      carrier: detectCarrierFromBarcode(barcode || ''),
      trackingCode: (barcode || '').trim().toUpperCase(),
      recipientName: '',
      block: '',
      unit: '',
      rawText: '',
      confidence: 0,
      notes: 'Falha ao consultar API Gemini.',
      warning: `Não foi possível ler a etiqueta via Gemini: ${message}`,
      matchedResidents: [],
    };
  }
}

export async function testGeminiConnection(
  apiKey: string,
  model: string,
): Promise<{ ok: boolean; message: string }> {
  if (!apiKey.trim()) {
    return { ok: false, message: 'Informe uma chave GEMINI_API_KEY antes de testar.' };
  }
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model || 'gemini-2.5-flash')}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Responda apenas: OK' }] }],
        generationConfig: { maxOutputTokens: 10 },
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      return {
        ok: false,
        message: `Erro HTTP ${res.status}: ${txt.slice(0, 180)}`,
      };
    }
    return {
      ok: true,
      message: `Conexão com Gemini (${model}) validada com sucesso!`,
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? `Erro de rede ao conectar no Gemini: ${error.message}`
          : 'Erro de conexão com o Gemini.',
    };
  }
}
