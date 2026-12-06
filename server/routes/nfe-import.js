import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import unzipper from 'unzipper';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, sanitizeKeys, toDbValue } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import { nfeUpload } from './uploads.js';
import {
  parseNFeXml,
  handleCancelledNFe,
  loadClassificacaoFiscalCache,
  classificarPorCfop,
  autoRegisterSupplierFromNFe,
  autoRegisterSupplierItems,
} from './nfe.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_EXTRACTED_SIZE = 500 * 1024 * 1024; // 500MB
const MAX_ZIP_DEPTH = 3;

// Factory que cria os helpers de extração de ZIP reutilizáveis entre os dois handlers
function createZipExtractors({ xmlContents, tempFiles, sendEvent, counter }) {
  let totalExtractedSize = 0;

  async function extractZipBuffer(zipBuffer, zipName, depth = 0) {
    if (depth > MAX_ZIP_DEPTH) {
      console.warn(`ZIP depth limit exceeded for ${zipName}, skipping`);
      return;
    }
    const tmpZipPath = path.join(__dirname, '..', '..', 'uploads', 'tmp', `${uuidv4()}.zip`);
    fs.writeFileSync(tmpZipPath, zipBuffer);
    tempFiles.push(tmpZipPath);
    await extractZipFile(tmpZipPath, zipName, depth);
  }

  async function extractZipFile(filePath, zipName, depth = 0) {
    if (depth > MAX_ZIP_DEPTH) {
      console.warn(`ZIP depth limit exceeded for ${zipName}, skipping`);
      return;
    }
    const directory = await unzipper.Open.file(filePath);
    const allEntries = directory.files.filter(e => e.type === 'File');
    const xmlEntries = allEntries.filter(e => e.path.toLowerCase().endsWith('.xml'));
    const innerZipEntries = allEntries.filter(e => e.path.toLowerCase().endsWith('.zip'));

    if (xmlEntries.length > 0 || innerZipEntries.length > 0) {
      sendEvent({ type: 'phase', phase: 'extracting', message: `${zipName}: ${xmlEntries.length} XMLs, ${innerZipEntries.length} ZIPs internos` });
    }

    for (const entry of xmlEntries) {
      const buf = await entry.buffer();
      totalExtractedSize += buf.length;
      if (totalExtractedSize > MAX_EXTRACTED_SIZE) {
        throw new Error('Tamanho total extraído excede o limite de 500MB. Possível zip bomb.');
      }
      xmlContents.push({ content: buf.toString('utf-8'), filename: entry.path });
      counter.value++;
      if (counter.value % 200 === 0) {
        sendEvent({ type: 'extracting_progress', current: counter.value, total: null, message: `${counter.value} XMLs extraídos...` });
      }
    }

    for (const entry of innerZipEntries) {
      try {
        const buf = await entry.buffer();
        totalExtractedSize += buf.length;
        if (totalExtractedSize > MAX_EXTRACTED_SIZE) {
          throw new Error('Tamanho total extraído excede o limite de 500MB. Possível zip bomb.');
        }
        await extractZipBuffer(buf, entry.path, depth + 1);
      } catch (err) {
        console.error(`Error extracting inner zip ${entry.path}:`, err.message);
      }
    }
  }

  return { extractZipBuffer, extractZipFile };
}

const router = express.Router();

router.post('/nfe/import', authMiddleware, nfeUpload.array('files', 100), async (req, res) => {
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

    const empresaResult = await pool.query('SELECT cnpj, cpf FROM empresas WHERE id = $1', [empresaId]);
    if (empresaResult.rows.length === 0) {
      sendEvent({ type: 'error', message: 'Empresa não encontrada' });
      return res.end();
    }
    const empresa = empresaResult.rows[0];
    const empresaCnpj = (empresa.cnpj || '').replace(/\D/g, '');
    const empresaCpf = (empresa.cpf || '').replace(/\D/g, '');

    const cfopCache = await loadClassificacaoFiscalCache(pool);

    sendEvent({ type: 'phase', phase: 'extracting', message: 'Extraindo arquivos XML...' });

    const xmlContents = [];
    const files = req.files || [];
    const counter = { value: 0 };
    const { extractZipFile } = createZipExtractors({ xmlContents, tempFiles, sendEvent, counter });

    for (const file of files) {
      tempFiles.push(file.path);
      const ext = path.extname(file.originalname).toLowerCase();

      if (ext === '.zip') {
        await extractZipFile(file.path, file.originalname);
      } else if (ext === '.xml') {
        const content = fs.readFileSync(file.path, 'utf-8');
        xmlContents.push({ content, filename: file.originalname });
        counter.value++;
      }
    }

    sendEvent({ type: 'extracting_progress', current: counter.value, total: counter.value, message: `${counter.value} XMLs extraídos` });

    const totalXml = xmlContents.length;
    sendEvent({ type: 'phase', phase: 'importing', message: `Importando ${totalXml} notas...`, total: totalXml });

    // OTIMIZAÇÃO: Parse de todos os XMLs sem acesso ao banco
    const parsedAll = xmlContents.map(({ content, filename }) => {
      try {
        return { ...parseNFeXml(content), filename };
      } catch (parseErr) {
        return { filename, parseError: parseErr.message };
      }
    });

    // OTIMIZAÇÃO: Verificação de duplicatas em batch (1 query para todos)
    const chavesPendentes = parsedAll
      .filter(p => !p.parseError && !p.cancelled && p.header?.chave_acesso)
      .map(p => p.header.chave_acesso);
    const existingChavesSet = new Set();
    if (chavesPendentes.length > 0) {
      const existRes = await pool.query(
        'SELECT chave_acesso FROM notas_fiscais WHERE empresa_id = $1 AND chave_acesso = ANY($2)',
        [empresaId, chavesPendentes]
      );
      existRes.rows.forEach(r => existingChavesSet.add(r.chave_acesso));
    }

    // OTIMIZAÇÃO: Pre-fetch de fornecedores e vínculos (substitui N+1 queries por 2 queries totais)
    const emitDigitsList = [...new Set(
      parsedAll
        .filter(p => !p.parseError && !p.cancelled)
        .map(p => ((p.header?.emit_cnpj || p.header?.emit_cpf || '').replace(/\D/g, '').padStart(14, '0')))
        .filter(d => d && d !== '00000000000000')
    )];
    const fornPreMap = new Map(); // cnpj_digits -> { id, tipo, cnpj }
    const vincPreMap = new Map(); // supplier_id -> Map(c_prod -> { product_id, fator_conversao, fator_tipo })
    const skuPreMap  = new Map(); // product_id -> sku
    if (emitDigitsList.length > 0) {
      const fornRes = await pool.query(
        'SELECT id, tipo, cnpj, cnpj_digits FROM fornecedores WHERE empresa_id = $1 AND cnpj_digits = ANY($2)',
        [empresaId, emitDigitsList]
      );
      fornRes.rows.forEach(f => fornPreMap.set(f.cnpj_digits, f));
      const suppIds = fornRes.rows.map(r => r.id);
      if (suppIds.length > 0) {
        const vincRes = await pool.query(
          'SELECT supplier_id, supplier_item_code, product_id, fator_conversao, fator_tipo FROM item_fornecedor WHERE supplier_id = ANY($1) AND empresa_id = $2',
          [suppIds, empresaId]
        );
        vincRes.rows.forEach(v => {
          if (!vincPreMap.has(v.supplier_id)) vincPreMap.set(v.supplier_id, new Map());
          vincPreMap.get(v.supplier_id).set(v.supplier_item_code, v);
        });
        const prodIds = [...new Set(vincRes.rows.filter(v => v.product_id).map(v => v.product_id))];
        if (prodIds.length > 0) {
          const skuRes = await pool.query('SELECT id, sku FROM produtos WHERE id = ANY($1)', [prodIds]);
          skuRes.rows.forEach(r => skuPreMap.set(r.id, r.sku));
        }
      }
    }

    let importados = 0;
    let duplicados = 0;
    let erros = 0;
    let cancelados = 0;
    const detalhesErros = [];

    for (let i = 0; i < parsedAll.length; i++) {
      const parsed = parsedAll[i];
      const { filename } = parsed;

      if (parsed.parseError) {
        erros++;
        if (detalhesErros.length < 50) detalhesErros.push({ arquivo: filename, erro: parsed.parseError });
        if ((i + 1) % 10 === 0 || i === parsedAll.length - 1) {
          sendEvent({ type: 'progress', current: i + 1, total: totalXml, importados, duplicados, erros, cancelados });
        }
        continue;
      }

      const client = await pool.connect();
      try {
        if (parsed.cancelled) {
          if (parsed.chave_acesso) {
            try {
              await client.query('BEGIN');
              const cancelResult = await handleCancelledNFe(empresaId, parsed.chave_acesso, client);
              await client.query('COMMIT');
              if (cancelResult.found) {
                console.log(`NF-e cancelada removida: chave=${parsed.chave_acesso}, estoque_estornado=${cancelResult.estoqueEstornado}, lanc_removidos=${cancelResult.lancamentosRemovidos}`);
              }
            } catch (cancelErr) {
              await client.query('ROLLBACK');
              console.error('Erro ao processar NF-e cancelada:', cancelErr.message);
            }
          }
          cancelados++;
          client.release();
          if ((i + 1) % 10 === 0 || i === parsedAll.length - 1) {
            sendEvent({ type: 'progress', current: i + 1, total: totalXml, importados, duplicados, erros, cancelados });
          }
          continue;
        }

        const { header, items, payments, duplicatas } = parsed;

        // Verificação de duplicata via Set pré-carregado (sem query ao banco)
        if (existingChavesSet.has(header.chave_acesso)) {
          duplicados++;
          client.release();
          if ((i + 1) % 10 === 0 || i === parsedAll.length - 1) {
            sendEvent({ type: 'progress', current: i + 1, total: totalXml, importados, duplicados, erros });
          }
          continue;
        }

        const emitCnpj = (header.emit_cnpj || '').replace(/\D/g, '');
        const emitCpf = (header.emit_cpf || '').replace(/\D/g, '');
        const destCnpj = (header.dest_cnpj || '').replace(/\D/g, '');
        const destCpf = (header.dest_cpf || '').replace(/\D/g, '');

        const emitIsEmpresa = (empresaCnpj && emitCnpj === empresaCnpj) || (empresaCpf && emitCpf === empresaCpf);
        const destIsEmpresa = (empresaCnpj && destCnpj === empresaCnpj) || (empresaCpf && destCpf === empresaCpf);

        const firstItemCfop = (items && items.length > 0) ? (items[0].cfop || '') : '';

        let classificacao = classificarPorCfop(firstItemCfop, emitIsEmpresa, destIsEmpresa, cfopCache);
        if (classificacao === null) {
          if (destIsEmpresa) {
            classificacao = 'entrada';
          } else if (emitIsEmpresa) {
            classificacao = 'saida';
          }
        }

        await client.query('BEGIN');

        if (classificacao === 'entrada') {
          try {
            await autoRegisterSupplierFromNFe(empresaId, header, client, empresaCnpj, empresaCpf);
          } catch (regErr) {
            console.error('Auto-register supplier error:', regErr.message);
          }
        }

        const notaId = uuidv4();
        const headerData = { id: notaId, empresa_id: empresaId, classificacao, ...header };
        headerData.tag_status = classificacao === 'entrada' ? 'Aguarda' : null;

        if (header.tp_nf === '1') {
          if (header.serie === '4') headerData.canal_venda = 'Amazon FBA';
          else if (header.serie === '8') headerData.canal_venda = 'Mercado Livre Full';
        }

        const rawEmitDigits = (header.emit_cnpj || '').replace(/\D/g, '');
        headerData.emit_cnpj_digits = rawEmitDigits ? rawEmitDigits.padStart(14, '0') : null;

        // Lookup de tipo_fornecedor via Map pré-carregado (sem query ao banco)
        if (headerData.emit_cnpj_digits) {
          const fornPre = fornPreMap.get(headerData.emit_cnpj_digits);
          if (fornPre) headerData.tipo_fornecedor = fornPre.tipo;
        }

        const hKeys = sanitizeKeys('notas_fiscais', Object.keys(headerData));
        const hPlaceholders = hKeys.map((_, j) => `$${j + 1}`);
        const hVals = hKeys.map(k => toDbValue(headerData[k]));
        await client.query(
          `INSERT INTO notas_fiscais (${hKeys.map(k => `"${k}"`).join(', ')}) VALUES (${hPlaceholders.join(', ')})`,
          hVals
        );

        for (const item of items) {
          const itemId = uuidv4();
          const itemData = { id: itemId, nota_fiscal_id: notaId, empresa_id: empresaId, ...item };
          const iKeys = sanitizeKeys('notas_fiscais_itens', Object.keys(itemData));
          const iPlaceholders = iKeys.map((_, j) => `$${j + 1}`);
          const iVals = iKeys.map(k => toDbValue(itemData[k]));
          await client.query(
            `INSERT INTO notas_fiscais_itens (${iKeys.map(k => `"${k}"`).join(', ')}) VALUES (${iPlaceholders.join(', ')})`,
            iVals
          );
        }

        for (const pmt of payments) {
          const pmtId = uuidv4();
          const pmtData = { id: pmtId, nota_fiscal_id: notaId, empresa_id: empresaId, ...pmt };
          const pKeys = sanitizeKeys('notas_fiscais_pagamentos', Object.keys(pmtData));
          const pPlaceholders = pKeys.map((_, j) => `$${j + 1}`);
          const pVals = pKeys.map(k => toDbValue(pmtData[k]));
          await client.query(
            `INSERT INTO notas_fiscais_pagamentos (${pKeys.map(k => `"${k}"`).join(', ')}) VALUES (${pPlaceholders.join(', ')})`,
            pVals
          );
        }

        for (const dup of duplicatas) {
          const dupId = uuidv4();
          const dupData = { id: dupId, nota_fiscal_id: notaId, empresa_id: empresaId, ...dup };
          const dKeys = sanitizeKeys('notas_fiscais_duplicatas', Object.keys(dupData));
          const dPlaceholders = dKeys.map((_, j) => `$${j + 1}`);
          const dVals = dKeys.map(k => toDbValue(dupData[k]));
          await client.query(
            `INSERT INTO notas_fiscais_duplicatas (${dKeys.map(k => `"${k}"`).join(', ')}) VALUES (${dPlaceholders.join(', ')})`,
            dVals
          );
        }

        if (classificacao === 'entrada') {
          try {
            await autoRegisterSupplierItems(empresaId, header, items, client);
          } catch (regItemsErr) {
            console.error('Auto-register supplier items error:', regItemsErr.message);
          }

          // Aplica conversões via Maps pré-carregados — 1 UPDATE em batch por NF-e
          try {
            const emitDigits = rawEmitDigits ? rawEmitDigits.padStart(14, '0') : null;
            const fornPre = emitDigits ? fornPreMap.get(emitDigits) : null;
            const itemVincMap = fornPre ? vincPreMap.get(fornPre.id) : null;

            if (itemVincMap) {
              const cProdsConv = [], qConvs = [], vConvs = [], skusConv = [], fatores = [], tipos = [];
              const cProdsSku = [], skusSku = [];

              for (const item of items) {
                const vinc = itemVincMap.get(item.c_prod);
                if (!vinc) continue;
                const fator = parseFloat(vinc.fator_conversao) || 1;
                const tipo = vinc.fator_tipo || 'multiplicar';
                const sku = vinc.product_id ? (skuPreMap.get(vinc.product_id) || null) : null;
                if (fator > 0 && fator !== 1) {
                  const qConvertida = tipo === 'multiplicar'
                    ? parseFloat(item.q_com) * fator
                    : parseFloat(item.q_com) / fator;
                  const vConvertido = tipo === 'multiplicar'
                    ? parseFloat(item.v_un_com) / fator
                    : parseFloat(item.v_un_com) * fator;
                  cProdsConv.push(item.c_prod);
                  qConvs.push(qConvertida);
                  vConvs.push(vConvertido);
                  skusConv.push(sku);
                  fatores.push(fator);
                  tipos.push(tipo);
                } else if (sku) {
                  cProdsSku.push(item.c_prod);
                  skusSku.push(sku);
                }
              }

              // Batch UPDATE de conversão (substitui N UPDATEs individuais por 1)
              if (cProdsConv.length > 0) {
                await client.query(
                  `UPDATE notas_fiscais_itens nfi
                   SET q_com_convertida = vals.q_conv,
                       v_un_com_convertido = vals.v_conv,
                       sku_vinculado = vals.sku,
                       fator_conversao_aplicado = vals.fator,
                       fator_tipo_aplicado = vals.tipo
                   FROM (SELECT unnest($1::text[]) AS c_prod, unnest($2::numeric[]) AS q_conv,
                                unnest($3::numeric[]) AS v_conv, unnest($4::text[]) AS sku,
                                unnest($5::numeric[]) AS fator, unnest($6::text[]) AS tipo) vals
                   WHERE nfi.nota_fiscal_id = $7 AND nfi.empresa_id = $8 AND nfi.c_prod = vals.c_prod`,
                  [cProdsConv, qConvs, vConvs, skusConv, fatores, tipos, notaId, empresaId]
                );
              }
              if (cProdsSku.length > 0) {
                await client.query(
                  `UPDATE notas_fiscais_itens nfi
                   SET sku_vinculado = vals.sku
                   FROM (SELECT unnest($1::text[]) AS c_prod, unnest($2::text[]) AS sku) vals
                   WHERE nfi.nota_fiscal_id = $3 AND nfi.empresa_id = $4 AND nfi.c_prod = vals.c_prod`,
                  [cProdsSku, skusSku, notaId, empresaId]
                );
              }
            }
          } catch (convErr) {
            console.error('Apply conversion error:', convErr.message);
          }
        }

        await client.query('COMMIT');
        // Registra chave como importada para evitar duplicata dentro do mesmo batch
        if (header.chave_acesso) existingChavesSet.add(header.chave_acesso);
        importados++;
        client.release();
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        client.release();
        erros++;
        if (detalhesErros.length < 50) {
          detalhesErros.push({ arquivo: filename, erro: err.message });
        }
      }

      if ((i + 1) % 10 === 0 || i === parsedAll.length - 1) {
        sendEvent({ type: 'progress', current: i + 1, total: totalXml, importados, duplicados, erros });
      }
    }

    sendEvent({ type: 'complete', total: totalXml, importados, duplicados, erros, cancelados, detalhes_erros: detalhesErros });
    res.end();
  } catch (err) {
    console.error('NF-e import error:', err);
    sendEvent({ type: 'error', message: err.message });
    res.end();
  } finally {
    for (const f of tempFiles) {
      fs.promises.unlink(f).catch(e => console.error(`Erro ao remover temp ${f}:`, e.message));
    }
  }
});

router.post('/nfe/update', authMiddleware, nfeUpload.array('files', 100), async (req, res) => {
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
    const counter = { value: 0 };
    const { extractZipFile } = createZipExtractors({ xmlContents, tempFiles, sendEvent, counter });

    for (const file of files) {
      tempFiles.push(file.path);
      const ext = path.extname(file.originalname).toLowerCase();

      if (ext === '.zip') {
        await extractZipFile(file.path, file.originalname);
      } else if (ext === '.xml') {
        const content = fs.readFileSync(file.path, 'utf-8');
        xmlContents.push({ content, filename: file.originalname });
        counter.value++;
      }
    }

    sendEvent({ type: 'extracting_progress', current: counter.value, total: counter.value, message: `${counter.value} XMLs extraídos` });

    const totalXml = xmlContents.length;
    sendEvent({ type: 'phase', phase: 'updating', message: `Atualizando ${totalXml} notas...`, total: totalXml });

    let atualizados = 0;
    let nao_encontrados = 0;
    let erros = 0;
    let cancelados = 0;
    const detalhesErros = [];

    for (let i = 0; i < xmlContents.length; i++) {
      const { content, filename } = xmlContents[i];
      const client = await pool.connect();
      try {
        const parsed = parseNFeXml(content);
        if (parsed.cancelled) {
          if (parsed.chave_acesso) {
            try {
              await client.query('BEGIN');
              const cancelResult = await handleCancelledNFe(empresaId, parsed.chave_acesso, client);
              await client.query('COMMIT');
              if (cancelResult.found) {
                console.log(`NF-e cancelada removida (atualização): chave=${parsed.chave_acesso}, estoque_estornado=${cancelResult.estoqueEstornado}, lanc_removidos=${cancelResult.lancamentosRemovidos}`);
              }
            } catch (cancelErr) {
              await client.query('ROLLBACK');
              console.error('Erro ao processar NF-e cancelada (atualização):', cancelErr.message);
            }
          }
          cancelados++;
          client.release();
          if ((i + 1) % 10 === 0 || i === xmlContents.length - 1) {
            sendEvent({ type: 'progress', current: i + 1, total: totalXml, atualizados, nao_encontrados, erros, cancelados });
          }
          continue;
        }
        const { header, items, payments, duplicatas } = parsed;

        const existing = await client.query(
          'SELECT id FROM notas_fiscais WHERE empresa_id = $1 AND chave_acesso = $2',
          [empresaId, header.chave_acesso]
        );
        if (existing.rows.length === 0) {
          nao_encontrados++;
          client.release();
          continue;
        }

        const notaId = existing.rows[0].id;
        await client.query('BEGIN');

        const skipHeaderFields = ['id', 'empresa_id', 'chave_acesso', 'classificacao', 'tag_status', 'emit_cnpj_digits', 'tipo_fornecedor', 'created_at'];
        const headerUpdate = { ...header, updated_at: new Date().toISOString() };
        const hKeys = sanitizeKeys('notas_fiscais', Object.keys(headerUpdate)).filter(k => !skipHeaderFields.includes(k));
        if (hKeys.length > 0) {
          const setClauses = hKeys.map((k, j) => `"${k}" = $${j + 1}`);
          const hVals = hKeys.map(k => toDbValue(headerUpdate[k]));
          hVals.push(notaId);
          await client.query(
            `UPDATE notas_fiscais SET ${setClauses.join(', ')} WHERE id = $${hVals.length}`,
            hVals
          );
        }

        const skipItemFields = ['id', 'nota_fiscal_id', 'empresa_id', 'c_prod', 'q_com_convertida', 'v_un_com_convertido', 'sku_vinculado', 'fator_conversao_aplicado', 'fator_tipo_aplicado', 'created_at'];
        for (const item of items) {
          const itemUpdate = { ...item, updated_at: new Date().toISOString() };
          const iKeys = sanitizeKeys('notas_fiscais_itens', Object.keys(itemUpdate)).filter(k => !skipItemFields.includes(k));
          if (iKeys.length > 0) {
            const setClauses = iKeys.map((k, j) => `"${k}" = $${j + 1}`);
            const iVals = iKeys.map(k => toDbValue(itemUpdate[k]));
            iVals.push(notaId, item.n_item);
            await client.query(
              `UPDATE notas_fiscais_itens SET ${setClauses.join(', ')} WHERE nota_fiscal_id = $${iVals.length - 1} AND n_item = $${iVals.length}`,
              iVals
            );
          }
        }

        await client.query('DELETE FROM notas_fiscais_pagamentos WHERE nota_fiscal_id = $1', [notaId]);
        for (const pmt of payments) {
          const pmtId = uuidv4();
          const pmtData = { id: pmtId, nota_fiscal_id: notaId, empresa_id: empresaId, ...pmt };
          const pKeys = sanitizeKeys('notas_fiscais_pagamentos', Object.keys(pmtData));
          const pPlaceholders = pKeys.map((_, j) => `$${j + 1}`);
          const pVals = pKeys.map(k => toDbValue(pmtData[k]));
          await client.query(
            `INSERT INTO notas_fiscais_pagamentos (${pKeys.map(k => `"${k}"`).join(', ')}) VALUES (${pPlaceholders.join(', ')})`,
            pVals
          );
        }

        await client.query('DELETE FROM notas_fiscais_duplicatas WHERE nota_fiscal_id = $1', [notaId]);
        for (const dup of duplicatas) {
          const dupId = uuidv4();
          const dupData = { id: dupId, nota_fiscal_id: notaId, empresa_id: empresaId, ...dup };
          const dKeys = sanitizeKeys('notas_fiscais_duplicatas', Object.keys(dupData));
          const dPlaceholders = dKeys.map((_, j) => `$${j + 1}`);
          const dVals = dKeys.map(k => toDbValue(dupData[k]));
          await client.query(
            `INSERT INTO notas_fiscais_duplicatas (${dKeys.map(k => `"${k}"`).join(', ')}) VALUES (${dPlaceholders.join(', ')})`,
            dVals
          );
        }

        await client.query('COMMIT');
        atualizados++;
        client.release();
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        client.release();
        erros++;
        if (detalhesErros.length < 50) {
          detalhesErros.push({ arquivo: filename, erro: err.message });
        }
      }

      if ((i + 1) % 10 === 0 || i === xmlContents.length - 1) {
        sendEvent({ type: 'progress', current: i + 1, total: totalXml, atualizados, nao_encontrados, erros });
      }
    }

    sendEvent({ type: 'complete', total: totalXml, atualizados, nao_encontrados, erros, cancelados, detalhes_erros: detalhesErros });
    res.end();
  } catch (err) {
    console.error('NF-e update error:', err);
    sendEvent({ type: 'error', message: err.message });
    res.end();
  } finally {
    for (const f of tempFiles) {
      fs.promises.unlink(f).catch(e => console.error(`Erro ao remover temp ${f}:`, e.message));
    }
  }
});

export default router;
