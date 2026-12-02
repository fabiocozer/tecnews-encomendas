import { db, getSettings, saveSettings } from '../db.js';
import { normalizeBrazilianPhone } from './whatsapp.js';

export interface WinkerResidentPayload {
  winker_resident_id: string;
  winker_condo_id: string;
  name: string;
  block: string;
  unit: string;
  whatsapp: string;
  email?: string;
}

export interface WinkerSyncResult {
  mode: 'mock' | 'live';
  syncedAt: string;
  importedCount: number;
  updatedCount: number;
  message: string;
}

/**
 * Adaptador desacoplado para integração futura com o sistema Winker.
 * Assim que as credenciais de API ou Webhook do Winker forem liberadas pela Tecnews,
 * basta preencher `winkerApiUrl` e `winkerApiToken` nas Configurações e habilitar o modo live.
 */
export async function syncWithWinker(): Promise<WinkerSyncResult> {
  const settings = getSettings();
  const now = new Date().toLocaleString('pt-BR');

  if (!settings.winkerEnabled || !settings.winkerApiToken.trim()) {
    // Demonstração segura do contrato de sincronização quando ainda sem credenciais do Winker
    saveSettings({ winkerLastSync: `${now} (Simulação)` });
    return {
      mode: 'mock',
      syncedAt: `${now} (Simulação)`,
      importedCount: 0,
      updatedCount: 0,
      message:
        'Adaptador Winker pronto! Modo demonstração executado sem alterar os cadastros fictícios. Assim que liberar o token da API do Winker, ative a integração para sincronizar condomínios e moradores automaticamente.',
    };
  }

  // Estrutura preparada para consumo REST real do Winker
  try {
    const baseUrl = settings.winkerApiUrl.replace(/\/+$/, '');
    const res = await fetch(`${baseUrl}/residents`, {
      headers: {
        Authorization: `Bearer ${settings.winkerApiToken}`,
        Accept: 'application/json',
      },
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} retornado pelo endpoint Winker`);
    }

    const payload = (await res.json()) as { data?: WinkerResidentPayload[] };
    const items = payload.data || [];

    let importedCount = 0;
    let updatedCount = 0;

    const findCondo = db.prepare(
      'SELECT id FROM condominiums WHERE winker_condo_id = ?',
    );
    const findResident = db.prepare(
      'SELECT id FROM residents WHERE winker_resident_id = ?',
    );
    const insertRes = db.prepare(
      `INSERT INTO residents (condominium_id, name, block, unit, whatsapp, email, winker_resident_id, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'winker')`,
    );
    const updateRes = db.prepare(
      `UPDATE residents SET name = ?, block = ?, unit = ?, whatsapp = ?, email = ? WHERE id = ?`,
    );

    for (const item of items) {
      const condo = findCondo.get(item.winker_condo_id) as { id: number } | undefined;
      if (!condo) continue;
      const existing = findResident.get(item.winker_resident_id) as
        | { id: number }
        | undefined;
      const phone = normalizeBrazilianPhone(item.whatsapp);
      if (existing) {
        updateRes.run(
          item.name,
          item.block,
          item.unit,
          phone,
          item.email || null,
          existing.id,
        );
        updatedCount++;
      } else {
        insertRes.run(
          condo.id,
          item.name,
          item.block,
          item.unit,
          phone,
          item.email || null,
          item.winker_resident_id,
        );
        importedCount++;
      }
    }

    saveSettings({ winkerLastSync: now });
    return {
      mode: 'live',
      syncedAt: now,
      importedCount,
      updatedCount,
      message: `Sincronização Winker concluída: ${importedCount} novos, ${updatedCount} atualizados.`,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Erro desconhecido';
    throw new Error(`Falha ao sincronizar com Winker: ${detail}`);
  }
}

export interface CsvImportSummary {
  imported: number;
  skipped: number;
  errors: string[];
}

/**
 * Importa moradores a partir de CSV (suporta separador ';' do Excel BR ou ',').
 * Colunas esperadas (flexível por cabeçalho): nome, bloco, unidade/apto, whatsapp/telefone, email, observacao
 */
export function importResidentsFromCsv(
  condominiumId: number,
  csvText: string,
): CsvImportSummary {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      imported: 0,
      skipped: 0,
      errors: ['O arquivo CSV precisa ter cabeçalho e ao menos 1 linha de morador.'],
    };
  }

  const separator = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0]
    .split(separator)
    .map((h) =>
      h
        .replace(/^"|"$/g, '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim(),
    );

  const findCol = (aliases: string[]) =>
    headers.findIndex((h) => aliases.some((a) => h.includes(a)));

  const nameIdx = findCol(['nome', 'morador', 'name']);
  const blockIdx = findCol(['bloco', 'torre', 'block']);
  const unitIdx = findCol(['unidade', 'apto', 'apartamento', 'unit', 'casa', 'sala']);
  const phoneIdx = findCol(['whatsapp', 'telefone', 'celular', 'fone', 'phone']);
  const emailIdx = findCol(['email', 'e-mail']);
  const notesIdx = findCol(['obs', 'nota', 'notes']);

  if (nameIdx === -1 || unitIdx === -1 || phoneIdx === -1) {
    return {
      imported: 0,
      skipped: lines.length - 1,
      errors: [
        'Cabeçalho obrigatório não encontrado. Inclua ao menos as colunas: nome, unidade (ou apto) e whatsapp (ou telefone).',
      ],
    };
  }

  const insertStmt = db.prepare(
    `INSERT INTO residents (condominium_id, name, block, unit, whatsapp, email, notes, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'csv')`,
  );

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i]
      .split(separator)
      .map((c) => c.replace(/^"|"$/g, '').trim());
    const name = cols[nameIdx] || '';
    const block = blockIdx >= 0 ? cols[blockIdx] || '' : '';
    const unit = cols[unitIdx] || '';
    const rawPhone = cols[phoneIdx] || '';
    const email = emailIdx >= 0 ? cols[emailIdx] || null : null;
    const notes = notesIdx >= 0 ? cols[notesIdx] || null : null;

    if (!name || !unit) {
      skipped++;
      errors.push(`Linha ${i + 1}: nome ou unidade vazio.`);
      continue;
    }

    const phone = normalizeBrazilianPhone(rawPhone);
    insertStmt.run(condominiumId, name, block, unit, phone, email, notes);
    imported++;
  }

  return { imported, skipped, errors };
}
