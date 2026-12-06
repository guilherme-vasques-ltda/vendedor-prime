import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { XMLParser } from 'fast-xml-parser';
import unzipper from 'unzipper';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, sanitizeKeys, toDbValue } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { nfeUpload } from './uploads.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import { safeText, safeNum } from './nfe.js';
import { safeErr } from '../utils/errors.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

function parseCTeXml(xmlContent) {
  const cteParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    removeNSPrefix: true,
    numberParseOptions: { leadingZeros: false, hex: false, eNotation: false },
    tagValueProcessor: (tagName, tagValue) => {
      if (['chave', 'chCTe', 'CNPJ', 'CPF', 'IE', 'CEP', 'cMun', 'nProt', 'cCT'].includes(tagName)) {
        return String(tagValue);
      }
      return tagValue;
    }
  });

  const parsed = cteParser.parse(xmlContent);
  const cteProc = parsed.cteProc || parsed.CTeProc || parsed;
  const cte = cteProc.CTe || cteProc.cte || parsed.CTe || parsed;
  const infCte = cte.infCte || cte.infCTe || {};

  let chaveAcesso = safeText(infCte['@_Id']) || '';
  if (chaveAcesso.toUpperCase().startsWith('CTE')) {
    chaveAcesso = chaveAcesso.substring(3);
  }

  const ide = infCte.ide || {};
  const emit = infCte.emit || {};
  const rem = infCte.rem || {};
  const dest = infCte.dest || {};
  const vPrest = infCte.vPrest || {};
  const imp = infCte.imp || {};
  const icmsObj = imp.ICMS || {};

  let tomaValue = null;
  if (ide.toma3) {
    tomaValue = safeNum(ide.toma3.toma);
  } else if (ide.toma4) {
    tomaValue = safeNum(ide.toma4.toma);
  }

  let vICMS = null;
  const icmsVariants = ['ICMS00', 'ICMS20', 'ICMS45', 'ICMS60', 'ICMS90', 'ICMSOutraUF', 'ICMSSN'];
  for (const variant of icmsVariants) {
    if (icmsObj[variant] && icmsObj[variant].vICMS !== undefined) {
      vICMS = safeNum(icmsObj[variant].vICMS);
      break;
    }
  }

  const infCTeNorm = infCte.infCTeNorm || {};
  const infCarga = infCTeNorm.infCarga || {};
  const infDoc = infCTeNorm.infDoc || {};

  let infNFeList = infDoc.infNFe || [];
  if (infNFeList && !Array.isArray(infNFeList)) {
    infNFeList = [infNFeList];
  }
  const nfeChaves = infNFeList.map(nf => String(safeText(nf.chave) || '')).filter(c => c.length >= 44);

  const protCTe = cteProc.protCTe || {};
  const infProt = protCTe.infProt || {};

  return {
    chave_acesso: chaveAcesso,
    numero: safeNum(ide.nCT),
    serie: safeNum(ide.serie),
    dh_emi: safeText(ide.dhEmi),
    cfop: safeText(ide.CFOP),
    nat_op: safeText(ide.natOp),
    modal: safeNum(ide.modal),
    tp_cte: safeNum(ide.tpCTe),
    tp_serv: safeNum(ide.tpServ),
    toma: tomaValue,
    emit_cnpj: safeText(emit.CNPJ),
    emit_nome: safeText(emit.xNome),
    emit_uf: safeText((emit.enderEmit || {}).UF),
    rem_cnpj: safeText(rem.CNPJ),
    rem_nome: safeText(rem.xNome),
    rem_uf: safeText((rem.enderReme || {}).UF),
    dest_cnpj_cpf: safeText(dest.CNPJ) || safeText(dest.CPF),
    dest_nome: safeText(dest.xNome),
    dest_uf: safeText((dest.enderDest || {}).UF),
    uf_ini: safeText(ide.UFIni),
    uf_fim: safeText(ide.UFFim),
    mun_ini: safeText(ide.xMunIni),
    mun_fim: safeText(ide.xMunFim),
    v_total_prestacao: safeNum(vPrest.vTPrest),
    v_receber: safeNum(vPrest.vRec),
    v_icms: vICMS,
    v_carga: safeNum(infCarga.vCarga),
    pro_pred: safeText(infCarga.proPred),
    n_prot: safeText(infProt.nProt),
    nfe_chaves: nfeChaves,
  };
}

router.post('/cte/import', authMiddleware, nfeUpload.array('files', 100), async (req, res) => {
  const tempFiles = [];

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  const sendEvent = (data) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const empresaId = req.body.empresa_id;
    if (!empresaId) {
      sendEvent({ type: 'error', message: 'empresa_id é obrigatório' });
      return res.end();
    }

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) {
      sendEvent({ type: 'error', message: 'Acesso negado' });
      return res.end();
    }

    sendEvent({ type: 'phase', phase: 'extracting', message: 'Extraindo arquivos XML...' });

    const xmlContents = [];
    const files = req.files || [];
    let extractedCount = 0;

    async function extractZipBufferCTe(zipBuffer, zipName) {
      const tmpZipPath = path.join(__dirname, '..', '..', 'uploads', 'tmp', `${uuidv4()}.zip`);
      fs.writeFileSync(tmpZipPath, zipBuffer);
      tempFiles.push(tmpZipPath);
      await extractZipFileCTe(tmpZipPath, zipName);
    }

    async function extractZipFileCTe(filePath, zipName) {
      const directory = await unzipper.Open.file(filePath);
      const allEntries = directory.files.filter(e => e.type === 'File');
      const xmlEntries = allEntries.filter(e => e.path.toLowerCase().endsWith('.xml'));
      const innerZipEntries = allEntries.filter(e => e.path.toLowerCase().endsWith('.zip'));

      if (xmlEntries.length > 0 || innerZipEntries.length > 0) {
        sendEvent({ type: 'phase', phase: 'extracting', message: `${zipName}: ${xmlEntries.length} XMLs, ${innerZipEntries.length} ZIPs internos` });
      }

      for (const entry of xmlEntries) {
        const buf = await entry.buffer();
        xmlContents.push({ content: buf.toString('utf-8'), filename: entry.path });
        extractedCount++;
        if (extractedCount % 200 === 0) {
          sendEvent({ type: 'extracting_progress', current: extractedCount, total: null, message: `${extractedCount} XMLs extraídos...` });
        }
      }

      for (const entry of innerZipEntries) {
        try {
          const buf = await entry.buffer();
          await extractZipBufferCTe(buf, entry.path);
        } catch (err) {
          console.error(`Error extracting inner zip ${entry.path}:`, err.message);
        }
      }
    }

    for (const file of files) {
      tempFiles.push(file.path);
      const ext = path.extname(file.originalname).toLowerCase();

      if (ext === '.zip') {
        await extractZipFileCTe(file.path, file.originalname);
      } else if (ext === '.xml') {
        const content = fs.readFileSync(file.path, 'utf-8');
        xmlContents.push({ content, filename: file.originalname });
        extractedCount++;
      }
    }

    sendEvent({ type: 'extracting_progress', current: extractedCount, total: extractedCount, message: `${extractedCount} XMLs extraídos` });

    const totalXml = xmlContents.length;
    sendEvent({ type: 'phase', phase: 'importing', message: `Importando ${totalXml} CT-e...`, total: totalXml });

    let importados = 0;
    let duplicados = 0;
    let erros = 0;
    const detalhesErros = [];

    for (let i = 0; i < xmlContents.length; i++) {
      const { content, filename } = xmlContents[i];
      const client = await pool.connect();
      try {
        const parsed = parseCTeXml(content);
        if (!parsed.chave_acesso || parsed.chave_acesso.length < 44) {
          erros++;
          detalhesErros.push({ filename, error: 'Chave de acesso não encontrada ou inválida' });
          continue;
        }

        const existing = await client.query(
          'SELECT id FROM ctes WHERE empresa_id = $1 AND chave_acesso = $2',
          [empresaId, parsed.chave_acesso]
        );
        if (existing.rows.length > 0) {
          duplicados++;
          if ((i + 1) % 10 === 0 || i === xmlContents.length - 1) {
            sendEvent({ type: 'progress', current: i + 1, total: totalXml, importados, duplicados, erros });
          }
          continue;
        }

        await client.query('BEGIN');

        const cteId = uuidv4();
        const { nfe_chaves, ...cteFields } = parsed;
        const cteData = {
          id: cteId,
          empresa_id: empresaId,
          xml_original: content,
          ...cteFields,
        };

        const cKeys = sanitizeKeys('ctes', Object.keys(cteData));
        const cPlaceholders = cKeys.map((_, j) => `$${j + 1}`);
        const cVals = cKeys.map(k => toDbValue(cteData[k]));
        await client.query(
          `INSERT INTO ctes (${cKeys.map(k => `"${k}"`).join(', ')}) VALUES (${cPlaceholders.join(', ')})`,
          cVals
        );

        for (const chaveNfe of nfe_chaves) {
          let nfeId = null;
          try {
            const nfeResult = await client.query(
              'SELECT id FROM notas_fiscais WHERE empresa_id = $1 AND chave_acesso = $2 LIMIT 1',
              [empresaId, chaveNfe]
            );
            if (nfeResult.rows.length > 0) {
              nfeId = nfeResult.rows[0].id;
            }
          } catch (_) {}

          await client.query(
            'INSERT INTO cte_nfe_refs (cte_id, chave_nfe, nfe_id) VALUES ($1, $2, $3) ON CONFLICT (cte_id, chave_nfe) DO NOTHING',
            [cteId, chaveNfe, nfeId]
          );
        }

        await client.query('COMMIT');
        importados++;
      } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        erros++;
        detalhesErros.push({ filename, error: err.message });
        console.error(`CT-e import error (${filename}):`, err.message);
      } finally {
        client.release();
      }

      if ((i + 1) % 10 === 0 || i === xmlContents.length - 1) {
        sendEvent({ type: 'progress', current: i + 1, total: totalXml, importados, duplicados, erros });
      }
    }

    sendEvent({ type: 'done', importados, duplicados, erros, detalhes_erros: detalhesErros });
  } catch (err) {
    console.error('CT-e import general error:', err);
    sendEvent({ type: 'error', message: err.message });
  } finally {
    for (const f of tempFiles) {
      try { fs.unlinkSync(f); } catch (_) {}
    }
    res.end();
  }
});

router.get('/functions/getCTes', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, ano, mes, search, categoria_id, emit_cnpj, emit_nome, page = '1', limit = '50' } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id é obrigatório' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const conditions = ['c.empresa_id = $1'];
    const values = [empresa_id];
    let idx = 2;

    if (ano) {
      const yr = parseInt(ano, 10);
      if (mes && parseInt(mes, 10) > 0) {
        const mo = parseInt(mes, 10);
        conditions.push(`(c.dh_emi AT TIME ZONE 'America/Sao_Paulo') >= $${idx} AND (c.dh_emi AT TIME ZONE 'America/Sao_Paulo') < $${idx + 1}`);
        values.push(`${yr}-${String(mo).padStart(2, '0')}-01`);
        const nextMo = mo === 12 ? 1 : mo + 1;
        const nextYr = mo === 12 ? yr + 1 : yr;
        values.push(`${nextYr}-${String(nextMo).padStart(2, '0')}-01`);
        idx += 2;
      } else {
        conditions.push(`(c.dh_emi AT TIME ZONE 'America/Sao_Paulo') >= $${idx} AND (c.dh_emi AT TIME ZONE 'America/Sao_Paulo') < $${idx + 1}`);
        values.push(`${yr}-01-01`);
        values.push(`${yr + 1}-01-01`);
        idx += 2;
      }
    }

    if (search) {
      conditions.push(`(c.emit_nome ILIKE $${idx} OR c.rem_nome ILIKE $${idx} OR c.dest_nome ILIKE $${idx} OR CAST(c.numero AS TEXT) ILIKE $${idx} OR c.chave_acesso ILIKE $${idx} OR c.id IN (SELECT r.cte_id FROM cte_nfe_refs r WHERE r.chave_nfe ILIKE $${idx}))`);
      values.push(`%${search}%`);
      idx++;
    }

    if (categoria_id) {
      conditions.push(`c.categoria_id = $${idx}`);
      values.push(categoria_id);
      idx++;
    }

    if (emit_cnpj) {
      conditions.push(`c.emit_cnpj = $${idx}`);
      values.push(emit_cnpj);
      idx++;
    }

    if (emit_nome) {
      conditions.push(`c.emit_nome = $${idx}`);
      values.push(emit_nome);
      idx++;
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (pageNum - 1) * limitNum;

    const [kpiResult, dataResult] = await Promise.all([
      pool.query(`
        SELECT 
          COUNT(*)::int AS total,
          COALESCE(SUM(c.v_total_prestacao), 0) AS valor_frete,
          COALESCE(SUM(c.v_icms), 0) AS icms_total,
          COUNT(*) FILTER (WHERE c.categoria_id IS NULL)::int AS sem_categoria,
          COUNT(*) FILTER (WHERE c.cancelado = true)::int AS cancelados,
          json_agg(DISTINCT c.emit_nome) FILTER (WHERE c.emit_nome IS NOT NULL) AS emitentes
        FROM ctes c
        ${whereClause}
      `, values),
      pool.query(`
        SELECT c.id, c.empresa_id, c.chave_acesso, c.numero, c.serie, c.dh_emi, c.cfop, c.nat_op,
          c.emit_cnpj, c.emit_nome, c.emit_uf, c.rem_cnpj, c.rem_nome, c.rem_uf,
          c.dest_cnpj_cpf, c.dest_nome, c.dest_uf, c.uf_ini, c.uf_fim, c.mun_ini, c.mun_fim,
          c.toma, c.v_total_prestacao, c.v_receber, c.v_icms, c.v_carga, c.pro_pred,
          c.categoria_id, c.cancelado, c.created_at, c.updated_at,
          cat.nome AS categoria_nome,
          COALESCE(nfe_refs.refs, '[]'::json) AS nfe_refs
        FROM ctes c
        LEFT JOIN categorias cat ON cat.id = c.categoria_id
        LEFT JOIN LATERAL (
          SELECT json_agg(json_build_object('chave_nfe', r.chave_nfe, 'nfe_id', r.nfe_id)) AS refs
          FROM cte_nfe_refs r WHERE r.cte_id = c.id
        ) nfe_refs ON true
        ${whereClause}
        ORDER BY c.dh_emi DESC
        LIMIT ${limitNum} OFFSET ${offset}
      `, values)
    ]);

    const kpi = kpiResult.rows[0] || {};
    res.json({
      data: dataResult.rows,
      kpis: {
        total: kpi.total || 0,
        valorFrete: Number(kpi.valor_frete || 0),
        icmsTotal: Number(kpi.icms_total || 0),
        semCategoria: kpi.sem_categoria || 0,
        cancelados: kpi.cancelados || 0,
      },
      emitentes: (kpi.emitentes || []).filter(Boolean).sort(),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: kpi.total || 0,
        totalPages: Math.ceil((kpi.total || 0) / limitNum),
      },
    });
  } catch (err) {
    console.error('GET CT-e list error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.patch('/cte/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const cte = await pool.query('SELECT empresa_id FROM ctes WHERE id = $1', [id]);
    if (cte.rows.length === 0) return res.status(404).json({ error: 'CT-e não encontrado' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(cte.rows[0].empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const { categoria_id, cancelado } = req.body;
    const setClauses = [];
    const vals = [];
    let pIdx = 1;

    if (categoria_id !== undefined) {
      setClauses.push(`categoria_id = $${pIdx}`);
      vals.push(categoria_id || null);
      pIdx++;
    }
    if (cancelado !== undefined) {
      setClauses.push(`cancelado = $${pIdx}`);
      vals.push(!!cancelado);
      pIdx++;
    }

    if (setClauses.length === 0) return res.status(400).json({ error: 'Nenhum campo para atualizar' });

    setClauses.push(`updated_at = NOW()`);
    vals.push(id);

    await pool.query(
      `UPDATE ctes SET ${setClauses.join(', ')} WHERE id = $${pIdx}`,
      vals
    );

    const updated = await pool.query('SELECT * FROM ctes WHERE id = $1', [id]);
    res.json(updated.rows[0]);
  } catch (err) {
    console.error('PATCH CT-e error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/cte/bulk-category', authMiddleware, async (req, res) => {
  try {
    const { ids, categoria_id, empresa_id } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids é obrigatório' });
    }
    if (!empresa_id) {
      return res.status(400).json({ error: 'empresa_id é obrigatório' });
    }

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const placeholders = ids.map((_, i) => `$${i + 3}`).join(', ');
    await pool.query(
      `UPDATE ctes SET categoria_id = $1, updated_at = NOW() WHERE empresa_id = $2 AND id IN (${placeholders})`,
      [categoria_id || null, empresa_id, ...ids]
    );

    res.json({ success: true, updated: ids.length });
  } catch (err) {
    console.error('POST CT-e bulk-category error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/cte/reprocessar-nfe-refs', authMiddleware, async (req, res) => {
  try {
    const { empresa_id } = req.body;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id é obrigatório' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const ctes = await pool.query(
      'SELECT id, xml_original FROM ctes WHERE empresa_id = $1 AND xml_original IS NOT NULL',
      [empresa_id]
    );

    let processados = 0, refsInseridas = 0, erros = 0;

    for (const cte of ctes.rows) {
      try {
        const parsed = parseCTeXml(cte.xml_original);
        const nfeChaves = parsed.nfe_chaves || [];

        for (const chaveNfe of nfeChaves) {
          let nfeId = null;
          try {
            const nfeResult = await pool.query(
              'SELECT id FROM notas_fiscais WHERE empresa_id = $1 AND chave_acesso = $2 LIMIT 1',
              [empresa_id, chaveNfe]
            );
            if (nfeResult.rows.length > 0) nfeId = nfeResult.rows[0].id;
          } catch (_) {}

          const ins = await pool.query(
            'INSERT INTO cte_nfe_refs (cte_id, chave_nfe, nfe_id) VALUES ($1, $2, $3) ON CONFLICT (cte_id, chave_nfe) DO NOTHING RETURNING id',
            [cte.id, chaveNfe, nfeId]
          );
          if (ins.rowCount > 0) refsInseridas++;
        }
        processados++;
      } catch (err) {
        erros++;
      }
    }

    res.json({ processados, refsInseridas, erros, total: ctes.rows.length });
  } catch (err) {
    console.error('Reprocessar NF-e refs error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/cte/cancelados/bulk', authMiddleware, async (req, res) => {
  try {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id é obrigatório' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const result = await pool.query(
      'DELETE FROM ctes WHERE empresa_id = $1 AND cancelado = true RETURNING id',
      [empresa_id]
    );
    res.json({ removidos: result.rowCount });
  } catch (err) {
    console.error('DELETE CT-e cancelados error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/cte/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const cte = await pool.query('SELECT empresa_id FROM ctes WHERE id = $1', [id]);
    if (cte.rows.length === 0) return res.status(404).json({ error: 'CT-e não encontrado' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(cte.rows[0].empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    await pool.query('DELETE FROM ctes WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE CT-e error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
