import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, getSettings, initDatabase, saveSettings } from './db.js';
import {
  analyzeShippingLabel,
  detectCarrierFromBarcode,
  testGeminiConnection,
} from './services/labelAnalyzer.js';
import {
  normalizeBrazilianPhone,
  renderTemplate,
  sendWhatsAppMessage,
} from './services/whatsapp.js';
import {
  importResidentsFromCsv,
  syncWithWinker,
} from './services/winkerAdapter.js';
import type {
  Condominium,
  DashboardSummary,
  PackageRecord,
  Resident,
  WhatsAppMessage,
} from '../shared/types.js';

// Load .env if present
const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '20mb' }));

function generatePin(): string {
  return String(crypto.randomInt(1000, 9999));
}

function formatUnitLabel(block: string, unit: string): string {
  if (block && unit) return `${block} - Apto ${unit}`;
  if (unit) return `Unidade ${unit}`;
  return block || 'Sem unidade';
}

function hoursBetween(sqlDateStr: string): number {
  const parsed = new Date(sqlDateStr.replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) return 0;
  return Math.max(0, Math.round((Date.now() - parsed.getTime()) / 3600000));
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, app: 'Tecnews Encomendas', timestamp: new Date().toISOString() });
});

// Dashboard KPIs
app.get('/api/dashboard', (req, res) => {
  const condoId = req.query.condominiumId ? Number(req.query.condominiumId) : null;
  const settings = getSettings();
  const overdueHours = Number(settings.overdueHours || 48);

  const whereCondo = condoId ? 'AND p.condominium_id = ?' : '';
  const condoParam = condoId ? [condoId] : [];

  const awaitingPickup = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM packages p WHERE p.status = 'awaiting_pickup' ${whereCondo}`,
      )
      .get(...condoParam) as { c: number }
  ).c;

  const receivedToday = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM packages p
         WHERE date(p.received_at) = date('now', 'localtime') ${whereCondo}`,
      )
      .get(...condoParam) as { c: number }
  ).c;

  const overduePackages = db
    .prepare(
      `SELECT p.*, c.name AS condominium_name
       FROM packages p
       JOIN condominiums c ON c.id = p.condominium_id
       WHERE p.status = 'awaiting_pickup'
         AND (julianday('now', 'localtime') - julianday(p.received_at)) * 24 >= ?
         ${whereCondo}
       ORDER BY p.received_at ASC`,
    )
    .all(overdueHours, ...condoParam) as unknown as PackageRecord[];

  const pickedUpMonth = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM packages p
         WHERE p.status = 'picked_up'
           AND strftime('%Y-%m', p.picked_up_at) = strftime('%Y-%m', 'now', 'localtime')
           ${whereCondo}`,
      )
      .get(...condoParam) as { c: number }
  ).c;

  const whatsappSentToday = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM whatsapp_messages m
         WHERE date(m.created_at) = date('now', 'localtime')
           AND m.status IN ('sent', 'simulated')
           ${condoId ? 'AND m.condominium_id = ?' : ''}`,
      )
      .get(...condoParam) as { c: number }
  ).c;

  const totalCondominiums = (
    db.prepare('SELECT COUNT(*) as c FROM condominiums WHERE active = 1').get() as {
      c: number;
    }
  ).c;

  const totalResidents = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM residents WHERE active = 1 ${condoId ? 'AND condominium_id = ?' : ''}`,
      )
      .get(...condoParam) as { c: number }
  ).c;

  const byCarrier = db
    .prepare(
      `SELECT p.carrier, COUNT(*) as count
       FROM packages p
       WHERE p.status = 'awaiting_pickup' ${whereCondo}
       GROUP BY p.carrier
       ORDER BY count DESC`,
    )
    .all(...condoParam) as Array<{ carrier: string; count: number }>;

  const byCondominium = db
    .prepare(
      `SELECT
         c.id,
         c.name,
         (SELECT COUNT(*) FROM packages p WHERE p.condominium_id = c.id AND p.status = 'awaiting_pickup') AS awaiting,
         (SELECT COUNT(*) FROM packages p WHERE p.condominium_id = c.id AND p.status = 'awaiting_pickup'
           AND (julianday('now', 'localtime') - julianday(p.received_at)) * 24 >= ?) AS overdue,
         (SELECT COUNT(*) FROM packages p WHERE p.condominium_id = c.id
           AND date(p.received_at) = date('now', 'localtime')) AS receivedToday,
         (SELECT COUNT(*) FROM residents r WHERE r.condominium_id = c.id AND r.active = 1) AS residents
       FROM condominiums c
       WHERE c.active = 1
       ORDER BY awaiting DESC, c.name ASC`,
    )
    .all(overdueHours) as DashboardSummary['byCondominium'];

  const recentPackages = db
    .prepare(
      `SELECT p.*, c.name AS condominium_name
       FROM packages p
       JOIN condominiums c ON c.id = p.condominium_id
       WHERE 1=1 ${whereCondo}
       ORDER BY p.received_at DESC
       LIMIT 8`,
    )
    .all(...condoParam) as unknown as PackageRecord[];

  const summary: DashboardSummary = {
    awaitingPickup,
    receivedToday,
    overdueCount: overduePackages.length,
    pickedUpMonth,
    whatsappSentToday,
    totalCondominiums,
    totalResidents,
    overdueHoursThreshold: overdueHours,
    byCarrier,
    byCondominium,
    overduePackages,
    recentPackages,
  };

  res.json(summary);
});

// Condominiums CRUD
app.get('/api/condominiums', (_req, res) => {
  const settings = getSettings();
  const overdueHours = Number(settings.overdueHours || 48);
  const rows = db
    .prepare(
      `SELECT
         c.*,
         (SELECT COUNT(*) FROM residents r WHERE r.condominium_id = c.id AND r.active = 1) AS resident_count,
         (SELECT COUNT(*) FROM packages p WHERE p.condominium_id = c.id AND p.status = 'awaiting_pickup') AS pending_packages,
         (SELECT COUNT(*) FROM packages p WHERE p.condominium_id = c.id AND p.status = 'awaiting_pickup'
           AND (julianday('now', 'localtime') - julianday(p.received_at)) * 24 >= ?) AS overdue_packages
       FROM condominiums c
       WHERE c.active = 1
       ORDER BY c.name ASC`,
    )
    .all(overdueHours) as unknown as Condominium[];
  res.json(rows);
});

app.post('/api/condominiums', (req, res) => {
  const { name, address = '', city = '', phone = '', winker_condo_id = null } = req.body;
  if (!name?.trim()) {
    return res.status(400).json({ error: 'Nome do condomínio é obrigatório.' });
  }
  const info = db
    .prepare(
      `INSERT INTO condominiums (name, address, city, phone, winker_condo_id)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(name.trim(), address.trim(), city.trim(), phone.trim(), winker_condo_id || null);

  const created = db
    .prepare('SELECT * FROM condominiums WHERE id = ?')
    .get(Number(info.lastInsertRowid));
  res.status(201).json(created);
});

app.put('/api/condominiums/:id', (req, res) => {
  const id = Number(req.params.id);
  const { name, address = '', city = '', phone = '', winker_condo_id = null } = req.body;
  if (!name?.trim()) {
    return res.status(400).json({ error: 'Nome do condomínio é obrigatório.' });
  }
  db.prepare(
    `UPDATE condominiums SET name = ?, address = ?, city = ?, phone = ?, winker_condo_id = ? WHERE id = ?`,
  ).run(name.trim(), address.trim(), city.trim(), phone.trim(), winker_condo_id || null, id);

  const updated = db.prepare('SELECT * FROM condominiums WHERE id = ?').get(id);
  res.json(updated);
});

app.delete('/api/condominiums/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM condominiums WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Residents CRUD + CSV import
app.get('/api/residents', (req, res) => {
  const condoId = req.query.condominiumId ? Number(req.query.condominiumId) : null;
  const q = String(req.query.q || '').trim().toLowerCase();

  let sql = `
    SELECT r.*, c.name AS condominium_name
    FROM residents r
    JOIN condominiums c ON c.id = r.condominium_id
    WHERE r.active = 1
  `;
  const params: Array<string | number> = [];

  if (condoId) {
    sql += ' AND r.condominium_id = ?';
    params.push(condoId);
  }
  if (q) {
    sql +=
      ' AND (LOWER(r.name) LIKE ? OR LOWER(r.unit) LIKE ? OR LOWER(r.block) LIKE ? OR r.whatsapp LIKE ?)';
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  sql += ' ORDER BY c.name ASC, r.block ASC, CAST(r.unit AS INTEGER) ASC, r.name ASC';

  const rows = db.prepare(sql).all(...params) as unknown as Resident[];
  res.json(rows);
});

app.post('/api/residents', (req, res) => {
  const {
    condominium_id,
    name,
    block = '',
    unit,
    whatsapp,
    email = null,
    notes = null,
    winker_resident_id = null,
  } = req.body;

  if (!condominium_id || !name?.trim() || !unit?.trim() || !whatsapp?.trim()) {
    return res.status(400).json({
      error: 'Condomínio, nome, unidade e WhatsApp são obrigatórios.',
    });
  }

  const normalizedPhone = normalizeBrazilianPhone(whatsapp);
  const info = db
    .prepare(
      `INSERT INTO residents (condominium_id, name, block, unit, whatsapp, email, notes, winker_resident_id, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'local')`,
    )
    .run(
      Number(condominium_id),
      name.trim(),
      block.trim(),
      unit.trim(),
      normalizedPhone,
      email?.trim() || null,
      notes?.trim() || null,
      winker_resident_id?.trim() || null,
    );

  const created = db
    .prepare(
      `SELECT r.*, c.name AS condominium_name
       FROM residents r
       JOIN condominiums c ON c.id = r.condominium_id
       WHERE r.id = ?`,
    )
    .get(Number(info.lastInsertRowid));
  res.status(201).json(created);
});

app.put('/api/residents/:id', (req, res) => {
  const id = Number(req.params.id);
  const {
    condominium_id,
    name,
    block = '',
    unit,
    whatsapp,
    email = null,
    notes = null,
    winker_resident_id = null,
  } = req.body;

  const normalizedPhone = normalizeBrazilianPhone(whatsapp || '');
  db.prepare(
    `UPDATE residents
     SET condominium_id = ?, name = ?, block = ?, unit = ?, whatsapp = ?, email = ?, notes = ?, winker_resident_id = ?
     WHERE id = ?`,
  ).run(
    Number(condominium_id),
    name.trim(),
    block.trim(),
    unit.trim(),
    normalizedPhone,
    email?.trim() || null,
    notes?.trim() || null,
    winker_resident_id?.trim() || null,
    id,
  );

  const updated = db
    .prepare(
      `SELECT r.*, c.name AS condominium_name
       FROM residents r
       JOIN condominiums c ON c.id = r.condominium_id
       WHERE r.id = ?`,
    )
    .get(id);
  res.json(updated);
});

app.delete('/api/residents/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM residents WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/residents/import-csv', (req, res) => {
  const { condominium_id, csv } = req.body as {
    condominium_id?: number;
    csv?: string;
  };
  if (!condominium_id || !csv) {
    return res
      .status(400)
      .json({ error: 'Informe o condomínio e o conteúdo CSV.' });
  }
  const summary = importResidentsFromCsv(Number(condominium_id), csv);
  res.json(summary);
});

// Scan & Gemini Vision Label Analysis
app.get('/api/scan/lookup-barcode', (req, res) => {
  const code = String(req.query.code || '').trim().toUpperCase();
  const condoId = req.query.condominiumId ? Number(req.query.condominiumId) : null;

  const carrier = detectCarrierFromBarcode(code);
  let existingPackage: PackageRecord | null = null;

  if (code) {
    const query = condoId
      ? `SELECT p.*, c.name AS condominium_name FROM packages p
         JOIN condominiums c ON c.id = p.condominium_id
         WHERE (UPPER(p.tracking_code) = ? OR p.pickup_pin = ?) AND p.condominium_id = ?
         ORDER BY p.received_at DESC LIMIT 1`
      : `SELECT p.*, c.name AS condominium_name FROM packages p
         JOIN condominiums c ON c.id = p.condominium_id
         WHERE UPPER(p.tracking_code) = ? OR p.pickup_pin = ?
         ORDER BY p.received_at DESC LIMIT 1`;

    existingPackage = (
      condoId
        ? db.prepare(query).get(code, code, condoId)
        : db.prepare(query).get(code, code)
    ) as unknown as PackageRecord | null;
  }

  res.json({
    code,
    carrier,
    existingPackage: existingPackage || null,
  });
});

app.post('/api/scan/analyze-label', async (req, res) => {
  const { condominium_id, imageBase64, barcode, demoPreset } = req.body;
  const condoId = condominium_id ? Number(condominium_id) : null;

  const residents = (
    condoId
      ? db
          .prepare(
            `SELECT r.*, c.name AS condominium_name
             FROM residents r
             JOIN condominiums c ON c.id = r.condominium_id
             WHERE r.active = 1 AND r.condominium_id = ?`,
          )
          .all(condoId)
      : db
          .prepare(
            `SELECT r.*, c.name AS condominium_name
             FROM residents r
             JOIN condominiums c ON c.id = r.condominium_id
             WHERE r.active = 1`,
          )
          .all()
  ) as unknown as Resident[];

  const result = await analyzeShippingLabel({
    imageBase64,
    barcode,
    residents,
    demoPreset,
  });

  res.json(result);
});

// Packages CRUD + Pickup + Reminder
app.get('/api/packages', (req, res) => {
  const condoId = req.query.condominiumId ? Number(req.query.condominiumId) : null;
  const status = String(req.query.status || '').trim();
  const carrier = String(req.query.carrier || '').trim();
  const q = String(req.query.q || '').trim().toLowerCase();
  const settings = getSettings();
  const overdueHours = Number(settings.overdueHours || 48);

  let sql = `
    SELECT p.*, c.name AS condominium_name
    FROM packages p
    JOIN condominiums c ON c.id = p.condominium_id
    WHERE 1=1
  `;
  const params: Array<string | number> = [];

  if (condoId) {
    sql += ' AND p.condominium_id = ?';
    params.push(condoId);
  }
  if (status === 'overdue') {
    sql += ` AND p.status = 'awaiting_pickup'
             AND (julianday('now', 'localtime') - julianday(p.received_at)) * 24 >= ?`;
    params.push(overdueHours);
  } else if (status && status !== 'all') {
    sql += ' AND p.status = ?';
    params.push(status);
  }
  if (carrier && carrier !== 'all') {
    sql += ' AND p.carrier = ?';
    params.push(carrier);
  }
  if (q) {
    sql += ` AND (
      LOWER(p.resident_name) LIKE ?
      OR LOWER(p.tracking_code) LIKE ?
      OR LOWER(p.unit) LIKE ?
      OR LOWER(p.block) LIKE ?
      OR p.pickup_pin LIKE ?
      OR LOWER(c.name) LIKE ?
    )`;
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like);
  }

  sql += ' ORDER BY p.received_at DESC LIMIT 200';
  const rows = db.prepare(sql).all(...params) as unknown as PackageRecord[];
  res.json(rows);
});

app.post('/api/packages', async (req, res) => {
  const {
    condominium_id,
    resident_id = null,
    resident_name,
    resident_whatsapp = '',
    block = '',
    unit = '',
    tracking_code,
    carrier = 'Outro',
    package_type = 'Caixa / Pacote',
    storage_location = 'Prateleira A',
    label_image = null,
    ocr_raw_json = null,
    received_by = 'Central Tecnews',
    notes = null,
    send_whatsapp = true,
  } = req.body;

  if (!condominium_id || !resident_name?.trim() || !tracking_code?.trim()) {
    return res.status(400).json({
      error: 'Condomínio, nome do morador e código de rastreio são obrigatórios.',
    });
  }

  const condo = db
    .prepare('SELECT * FROM condominiums WHERE id = ?')
    .get(Number(condominium_id)) as unknown as Condominium | undefined;
  if (!condo) {
    return res.status(404).json({ error: 'Condomínio não encontrado.' });
  }

  let finalName = resident_name.trim();
  let finalPhone = normalizeBrazilianPhone(resident_whatsapp || '');
  let finalBlock = block.trim();
  let finalUnit = unit.trim();

  if (resident_id) {
    const resident = db
      .prepare('SELECT * FROM residents WHERE id = ?')
      .get(Number(resident_id)) as unknown as Resident | undefined;
    if (resident) {
      finalName = resident.name;
      finalPhone = finalPhone || resident.whatsapp;
      finalBlock = finalBlock || resident.block;
      finalUnit = finalUnit || resident.unit;
    }
  }

  const pin = generatePin();
  const finalCarrier =
    carrier && carrier !== 'Outro'
      ? carrier
      : detectCarrierFromBarcode(tracking_code);

  const info = db
    .prepare(
      `INSERT INTO packages (
        condominium_id, resident_id, resident_name, resident_whatsapp, block, unit,
        tracking_code, carrier, package_type, status, pickup_pin, storage_location,
        label_image, ocr_raw_json, received_by, whatsapp_notified, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'awaiting_pickup', ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      Number(condominium_id),
      resident_id ? Number(resident_id) : null,
      finalName,
      finalPhone || null,
      finalBlock,
      finalUnit,
      tracking_code.trim().toUpperCase(),
      finalCarrier,
      package_type.trim() || 'Caixa / Pacote',
      pin,
      storage_location.trim() || 'Prateleira A',
      label_image || null,
      ocr_raw_json ? JSON.stringify(ocr_raw_json) : null,
      received_by.trim() || 'Central Tecnews',
      0,
      notes?.trim() || null,
    );

  const packageId = Number(info.lastInsertRowid);
  let whatsappMessage: WhatsAppMessage | null = null;

  if (send_whatsapp && finalPhone) {
    const settings = getSettings();
    const body = renderTemplate(settings.arrivalTemplate, {
      empresa: settings.companyName,
      condominio: condo.name,
      morador: finalName,
      unidade: formatUnitLabel(finalBlock, finalUnit),
      transportadora: finalCarrier,
      rastreio: tracking_code.trim().toUpperCase(),
      local: storage_location.trim() || 'Portaria',
      pin,
    });

    whatsappMessage = await sendWhatsAppMessage({
      packageId,
      condominiumId: Number(condominium_id),
      residentId: resident_id ? Number(resident_id) : null,
      residentName: finalName,
      recipientPhone: finalPhone,
      messageType: 'arrival',
      body,
    });

    if (whatsappMessage.status !== 'failed') {
      db.prepare('UPDATE packages SET whatsapp_notified = 1 WHERE id = ?').run(
        packageId,
      );
    }
  }

  const created = db
    .prepare(
      `SELECT p.*, c.name AS condominium_name
       FROM packages p
       JOIN condominiums c ON c.id = p.condominium_id
       WHERE p.id = ?`,
    )
    .get(packageId) as unknown as PackageRecord;

  res.status(201).json({ package: created, whatsappMessage });
});

app.post('/api/packages/:id/pickup', async (req, res) => {
  const id = Number(req.params.id);
  const {
    picked_up_by,
    picked_up_doc = '',
    pin = '',
    skip_pin_check = false,
    pickup_signature = null,
    send_whatsapp_receipt = true,
  } = req.body;

  const pkg = db
    .prepare(
      `SELECT p.*, c.name AS condominium_name
       FROM packages p
       JOIN condominiums c ON c.id = p.condominium_id
       WHERE p.id = ?`,
    )
    .get(id) as unknown as PackageRecord | undefined;

  if (!pkg) {
    return res.status(404).json({ error: 'Encomenda não encontrada.' });
  }
  if (pkg.status === 'picked_up') {
    return res.status(400).json({ error: 'Esta encomenda já foi retirada.' });
  }
  if (!picked_up_by?.trim()) {
    return res
      .status(400)
      .json({ error: 'Informe o nome de quem está retirando a encomenda.' });
  }
  if (!skip_pin_check && pin.trim() && pin.trim() !== pkg.pickup_pin) {
    return res.status(400).json({
      error: `PIN inválido! O PIN informado (${pin.trim()}) não confere com o código enviado ao morador.`,
    });
  }

  const nowStr = new Date().toLocaleString('pt-BR');
  db.prepare(
    `UPDATE packages
     SET status = 'picked_up',
         picked_up_at = datetime('now', 'localtime'),
         picked_up_by = ?,
         picked_up_doc = ?,
         pickup_signature = ?
     WHERE id = ?`,
  ).run(
    picked_up_by.trim(),
    picked_up_doc.trim() || null,
    pickup_signature || null,
    id,
  );

  let whatsappMessage: WhatsAppMessage | null = null;
  if (send_whatsapp_receipt && pkg.resident_whatsapp) {
    const settings = getSettings();
    const body = renderTemplate(settings.pickupTemplate, {
      empresa: settings.companyName,
      condominio: pkg.condominium_name || '',
      morador: pkg.resident_name,
      unidade: formatUnitLabel(pkg.block, pkg.unit),
      transportadora: pkg.carrier,
      rastreio: pkg.tracking_code,
      retirado_por: picked_up_by.trim(),
      data_hora: nowStr,
    });

    whatsappMessage = await sendWhatsAppMessage({
      packageId: id,
      condominiumId: pkg.condominium_id,
      residentId: pkg.resident_id,
      residentName: pkg.resident_name,
      recipientPhone: pkg.resident_whatsapp,
      messageType: 'pickup_receipt',
      body,
    });
  }

  const updated = db
    .prepare(
      `SELECT p.*, c.name AS condominium_name
       FROM packages p
       JOIN condominiums c ON c.id = p.condominium_id
       WHERE p.id = ?`,
    )
    .get(id) as unknown as PackageRecord;

  res.json({ package: updated, whatsappMessage });
});

app.post('/api/packages/:id/remind', async (req, res) => {
  const id = Number(req.params.id);
  const pkg = db
    .prepare(
      `SELECT p.*, c.name AS condominium_name
       FROM packages p
       JOIN condominiums c ON c.id = p.condominium_id
       WHERE p.id = ?`,
    )
    .get(id) as unknown as PackageRecord | undefined;

  if (!pkg) {
    return res.status(404).json({ error: 'Encomenda não encontrada.' });
  }
  if (!pkg.resident_whatsapp) {
    return res
      .status(400)
      .json({ error: 'Esta encomenda não possui número de WhatsApp cadastrado.' });
  }

  const settings = getSettings();
  const elapsed = hoursBetween(pkg.received_at);
  const body = renderTemplate(settings.reminderTemplate, {
    empresa: settings.companyName,
    condominio: pkg.condominium_name || '',
    morador: pkg.resident_name,
    unidade: formatUnitLabel(pkg.block, pkg.unit),
    transportadora: pkg.carrier,
    rastreio: pkg.tracking_code,
    pin: pkg.pickup_pin,
    local: pkg.storage_location,
    horas: Math.max(elapsed, 1),
  });

  const whatsappMessage = await sendWhatsAppMessage({
    packageId: id,
    condominiumId: pkg.condominium_id,
    residentId: pkg.resident_id,
    residentName: pkg.resident_name,
    recipientPhone: pkg.resident_whatsapp,
    messageType: 'reminder',
    body,
  });

  db.prepare(
    `UPDATE packages
     SET reminder_count = reminder_count + 1,
         last_reminder_at = datetime('now', 'localtime'),
         whatsapp_notified = 1
     WHERE id = ?`,
  ).run(id);

  res.json({ ok: true, whatsappMessage });
});

app.delete('/api/packages/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM packages WHERE id = ?').run(id);
  res.json({ ok: true });
});

// WhatsApp History & Test
app.get('/api/whatsapp/messages', (req, res) => {
  const condoId = req.query.condominiumId ? Number(req.query.condominiumId) : null;
  const limit = Math.min(Number(req.query.limit || 100), 300);

  const sql = condoId
    ? `SELECT m.*, c.name AS condominium_name
       FROM whatsapp_messages m
       LEFT JOIN condominiums c ON c.id = m.condominium_id
       WHERE m.condominium_id = ?
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT ?`
    : `SELECT m.*, c.name AS condominium_name
       FROM whatsapp_messages m
       LEFT JOIN condominiums c ON c.id = m.condominium_id
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT ?`;

  const rows = (
    condoId ? db.prepare(sql).all(condoId, limit) : db.prepare(sql).all(limit)
  ) as unknown as WhatsAppMessage[];

  res.json(rows);
});

app.post('/api/whatsapp/test', async (req, res) => {
  const { phone, residentName = 'Teste Tecnews' } = req.body;
  const settings = getSettings();
  const msg = await sendWhatsAppMessage({
    residentName,
    recipientPhone: phone || '5541999990000',
    messageType: 'test',
    body: `🔔 *Teste de Integração — ${settings.companyName}*\n\nSua conexão de envio automático de encomendas via WhatsApp (${settings.whatsappProvider}) está ativa!`,
  });
  res.json(msg);
});

// Settings & Integrations
app.get('/api/settings', (_req, res) => {
  const s = getSettings();
  res.json({
    ...s,
    geminiApiKeyConfigured: Boolean(s.geminiApiKey?.trim()),
  });
});

app.put('/api/settings', (req, res) => {
  const updated = saveSettings(req.body);
  res.json({
    ...updated,
    geminiApiKeyConfigured: Boolean(updated.geminiApiKey?.trim()),
  });
});

app.post('/api/integrations/gemini/test', async (req, res) => {
  const current = getSettings();
  const apiKey = req.body.geminiApiKey ?? current.geminiApiKey;
  const model = req.body.geminiModel ?? current.geminiModel;
  const result = await testGeminiConnection(apiKey, model);
  res.json(result);
});

app.post('/api/integrations/winker/sync', async (_req, res) => {
  try {
    const result = await syncWithWinker();
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Erro ao sincronizar com Winker',
    });
  }
});

// Serve static frontend build in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Tecnews Encomendas API rodando em http://localhost:${PORT}`);
});
