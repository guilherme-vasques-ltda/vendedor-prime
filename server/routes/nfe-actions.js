import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import {
  loadClassificacaoFiscalCache,
  classificarPorCfop,
  autoRegisterSupplierFromNFe,
  autoRegisterSupplierItems,
  getNfeHelpers,
} from './nfe.js';
import { safeErr } from '../utils/errors.js';

const VALID_NF_TAGS = ['Aguarda', 'Conferido', 'Analise', 'Problema', 'Cancelada'];

const router = express.Router();

router.post('/nfe/reprocessar-classificacao', authMiddleware, async (req, res) => {
  try {
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.length) return res.json({ updated: 0 });

    const cfopCache = await loadClassificacaoFiscalCache(pool);
    let totalUpdated = 0;

    for (const empresaId of allowedIds) {
      const empRes = await pool.query('SELECT cnpj, cpf FROM empresas WHERE id = $1', [empresaId]);
      if (!empRes.rows.length) continue;
      const empresaCnpj = (empRes.rows[0].cnpj || '').replace(/\D/g, '');
      const empresaCpf = (empRes.rows[0].cpf || '').replace(/\D/g, '');

      const notasRes = await pool.query(
        `SELECT nf.id, nf.classificacao, nf.tipo_fornecedor, nf.emit_cnpj, nf.emit_cpf, nf.emit_x_nome, 
                nf.emit_x_fant, nf.emit_ie, nf.emit_uf, nf.emit_fone,
                nf.dest_cnpj, nf.dest_cpf, nf.dest_x_nome, nf.nat_op,
                (SELECT i.cfop FROM notas_fiscais_itens i WHERE i.nota_fiscal_id = nf.id ORDER BY i.n_item ASC LIMIT 1) as first_cfop
         FROM notas_fiscais nf WHERE nf.empresa_id = $1`, [empresaId]
      );

      const existingFornRes = await pool.query(
        'SELECT cnpj_digits FROM fornecedores WHERE empresa_id = $1 AND cnpj_digits IS NOT NULL',
        [empresaId]
      );
      const existingFornSet = new Set(existingFornRes.rows.map(f => f.cnpj_digits));

      const registeredCnpjs = new Set();
      for (const nota of notasRes.rows) {
        const emitCnpj = (nota.emit_cnpj || '').replace(/\D/g, '');
        const emitCpf = (nota.emit_cpf || '').replace(/\D/g, '');
        const cpfCnpj = emitCnpj || emitCpf;
        if (!cpfCnpj) continue;
        const cpfCnpjNorm = cpfCnpj.padStart(14, '0');
        if (cpfCnpjNorm === empresaCnpj || cpfCnpj === empresaCpf) continue;
        if (existingFornSet.has(cpfCnpjNorm) || existingFornSet.has(cpfCnpj)) continue;
        if (registeredCnpjs.has(cpfCnpjNorm)) continue;

        try {
          const header = {
            emit_cnpj: nota.emit_cnpj, emit_cpf: nota.emit_cpf,
            emit_x_nome: nota.emit_x_nome, emit_x_fant: nota.emit_x_fant,
            emit_ie: nota.emit_ie, emit_uf: nota.emit_uf, emit_fone: nota.emit_fone
          };
          await autoRegisterSupplierFromNFe(empresaId, header, pool, empresaCnpj, empresaCpf);
          registeredCnpjs.add(cpfCnpjNorm);
        } catch (regErr) {
          console.error('Reprocessar auto-register supplier error:', regErr.message);
        }
      }

      const fornRes = await pool.query(
        'SELECT cnpj_digits, tipo FROM fornecedores WHERE empresa_id = $1 AND cnpj_digits IS NOT NULL',
        [empresaId]
      );
      const fornecedorTipoMap = {};
      for (const f of fornRes.rows) {
        fornecedorTipoMap[f.cnpj_digits] = f.tipo;
      }

      const updates = [];

      for (const nota of notasRes.rows) {
        const emitCnpj = (nota.emit_cnpj || '').replace(/\D/g, '');
        const emitCpf = (nota.emit_cpf || '').replace(/\D/g, '');
        const destCnpj = (nota.dest_cnpj || '').replace(/\D/g, '');
        const destCpf = (nota.dest_cpf || '').replace(/\D/g, '');
        const natOp = (nota.nat_op || '').toUpperCase();
        const isImportacao = natOp.includes('IMPORTA');

        const emitIsEmpresa = (empresaCnpj && emitCnpj === empresaCnpj) || (empresaCpf && emitCpf === empresaCpf);
        const destIsEmpresa = (empresaCnpj && destCnpj === empresaCnpj) || (empresaCpf && destCpf === empresaCpf);

        const firstItemCfop = (nota.first_cfop || '').toString().trim();

        let newClassificacao = classificarPorCfop(firstItemCfop, emitIsEmpresa, destIsEmpresa, cfopCache);
        if (newClassificacao === null) {
          if (destIsEmpresa) {
            newClassificacao = 'entrada';
          } else if (emitIsEmpresa) {
            newClassificacao = 'saida';
          }
        }

        const emitDigits = emitCnpj ? emitCnpj.padStart(14, '0') : '';
        const newTipoFornecedor = emitDigits ? (fornecedorTipoMap[emitDigits] || null) : null;

        if ((newClassificacao && newClassificacao !== nota.classificacao) || 
            (newTipoFornecedor !== undefined && newTipoFornecedor !== nota.tipo_fornecedor)) {
          updates.push({ 
            id: nota.id, 
            classificacao: newClassificacao || nota.classificacao, 
            tipo_fornecedor: newTipoFornecedor 
          });
        }
      }

      if (updates.length > 0) {
        const batchSize = 500;
        for (let i = 0; i < updates.length; i += batchSize) {
          const batch = updates.slice(i, i + batchSize);
          const cases_class = batch.map((u, idx) => `WHEN id = $${idx * 3 + 1} THEN $${idx * 3 + 2}`).join(' ');
          const cases_tipo = batch.map((u, idx) => `WHEN id = $${idx * 3 + 1} THEN $${idx * 3 + 3}`).join(' ');
          const ids = batch.map((u, idx) => `$${idx * 3 + 1}`).join(', ');
          const params = batch.flatMap(u => [u.id, u.classificacao, u.tipo_fornecedor]);
          await pool.query(
            `UPDATE notas_fiscais SET classificacao = CASE ${cases_class} END, tipo_fornecedor = CASE ${cases_tipo} END, updated_at = NOW() WHERE id IN (${ids})`,
            params
          );
        }
        totalUpdated += updates.length;
      }
    }

    res.json({ updated: totalUpdated });
  } catch (err) {
    console.error('Reprocessar classificacao error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/nfe/bulk-register-suppliers', authMiddleware, async (req, res) => {
  try {
    const { empresa_id } = req.body;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id é obrigatório' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const empresaResult = await pool.query('SELECT cnpj, cpf FROM empresas WHERE id = $1', [empresa_id]);
    if (empresaResult.rows.length === 0) return res.status(404).json({ error: 'Empresa não encontrada' });
    const empresa = empresaResult.rows[0];
    const empresaCnpj = (empresa.cnpj || '').replace(/\D/g, '');
    const empresaCpf = (empresa.cpf || '').replace(/\D/g, '');

    const notasResult = await pool.query(
      `SELECT DISTINCT ON (emit_cnpj, emit_cpf) emit_cnpj, emit_cpf, emit_x_nome, emit_x_fant, emit_uf, emit_ie, emit_fone
       FROM notas_fiscais
       WHERE empresa_id = $1 AND classificacao = 'entrada'
         AND (emit_cnpj IS NOT NULL OR emit_cpf IS NOT NULL)
       ORDER BY emit_cnpj, emit_cpf, created_at DESC`,
      [empresa_id]
    );

    let cadastrados = 0;
    let jaExistentes = 0;
    let erros = 0;

    let fornecedoresCriados = 0;

    for (const nota of notasResult.rows) {
      try {
        const header = {
          emit_cnpj: nota.emit_cnpj,
          emit_cpf: nota.emit_cpf,
          emit_x_nome: nota.emit_x_nome,
          emit_x_fant: nota.emit_x_fant,
          emit_uf: nota.emit_uf,
          emit_ie: nota.emit_ie,
          emit_fone: nota.emit_fone,
        };

        const emitClean = (nota.emit_cnpj || nota.emit_cpf || '').replace(/\D/g, '');
        if ((empresaCnpj && emitClean === empresaCnpj) || (empresaCpf && emitClean === empresaCpf)) {
          continue;
        }

        const existingContato = await pool.query(
          `SELECT id FROM contatos WHERE empresa_id = $1 AND REPLACE(REPLACE(REPLACE("cpf_cnpj", '.', ''), '-', ''), '/', '') = $2 LIMIT 1`,
          [empresa_id, emitClean]
        );

        if (existingContato.rows.length > 0) {
          jaExistentes++;
        } else {
          await autoRegisterSupplierFromNFe(empresa_id, header, null, empresaCnpj, empresaCpf);
          cadastrados++;
        }

        const formattedCnpj = emitClean.length >= 12
          ? emitClean.padStart(14, '0').replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
          : emitClean.length >= 9
            ? emitClean.padStart(11, '0').replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
            : emitClean;
        const cnpjDigits = emitClean.padStart(14, '0');
        const fornId = uuidv4();
        const now = new Date().toISOString();
        const upsertResult = await pool.query(
          `INSERT INTO fornecedores (id, empresa_id, cnpj, cnpj_digits, razao_social, nome_fantasia, ie, estado, pais, ativo, tipo, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           ON CONFLICT (empresa_id, cnpj) DO UPDATE SET
             cnpj_digits = COALESCE(EXCLUDED.cnpj_digits, fornecedores.cnpj_digits),
             razao_social = COALESCE(EXCLUDED.razao_social, fornecedores.razao_social),
             nome_fantasia = COALESCE(EXCLUDED.nome_fantasia, fornecedores.nome_fantasia),
             ie = COALESCE(EXCLUDED.ie, fornecedores.ie),
             estado = COALESCE(EXCLUDED.estado, fornecedores.estado),
             updated_at = EXCLUDED.updated_at
           RETURNING (xmax = 0) as inserted`,
          [
            fornId,
            empresa_id,
            formattedCnpj,
            cnpjDigits,
            header.emit_x_nome || header.emit_x_fant || 'Fornecedor sem nome',
            header.emit_x_fant || null,
            header.emit_ie || null,
            header.emit_uf || null,
            'Brasil',
            true,
            'Nacional',
            now,
            now
          ]
        );
        if (upsertResult.rows[0]?.inserted) {
          fornecedoresCriados++;
        }
      } catch (err) {
        console.error('Bulk register supplier error:', err.message);
        erros++;
      }
    }

    res.json({
      success: true,
      total_notas_entrada: notasResult.rows.length,
      cadastrados,
      ja_existentes: jaExistentes,
      fornecedores_criados: fornecedoresCriados,
      erros
    });
  } catch (err) {
    console.error('Bulk register suppliers error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/nfe/:id/processar-vinculo', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const notaResult = await pool.query('SELECT * FROM notas_fiscais WHERE id = $1', [id]);
    if (notaResult.rows.length === 0) return res.status(404).json({ error: 'Nota não encontrada' });
    const nota = notaResult.rows[0];

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nota.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    if (nota.classificacao !== 'entrada') return res.status(400).json({ error: 'Apenas notas de entrada podem ser processadas' });

    const empresaResult = await pool.query('SELECT cnpj, cpf FROM empresas WHERE id = $1', [nota.empresa_id]);
    const empresa = empresaResult.rows[0] || {};
    const empresaCnpj = (empresa.cnpj || '').replace(/\D/g, '');
    const empresaCpf = (empresa.cpf || '').replace(/\D/g, '');

    const header = {
      emit_cnpj: nota.emit_cnpj, emit_cpf: nota.emit_cpf,
      emit_x_nome: nota.emit_x_nome, emit_x_fant: nota.emit_x_fant,
      emit_uf: nota.emit_uf, emit_ie: nota.emit_ie, emit_fone: nota.emit_fone,
    };

    await autoRegisterSupplierFromNFe(nota.empresa_id, header, null, empresaCnpj, empresaCpf);

    const itensResult = await pool.query('SELECT * FROM notas_fiscais_itens WHERE nota_fiscal_id = $1', [id]);
    const items = itensResult.rows;

    const emitDigits = (nota.emit_cnpj || '').replace(/\D/g, '').padStart(14, '0');
    const formattedCnpj = emitDigits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
    const beforeCount = await pool.query(
      'SELECT COUNT(*) as cnt FROM item_fornecedor WHERE supplier_id IN (SELECT id FROM fornecedores WHERE empresa_id = $1 AND cnpj = $2)',
      [nota.empresa_id, formattedCnpj]
    );
    const countBefore = parseInt(beforeCount.rows[0].cnt, 10);

    await autoRegisterSupplierItems(nota.empresa_id, header, items, null);

    const supplierResult = await pool.query(
      'SELECT id FROM fornecedores WHERE empresa_id = $1 AND cnpj = $2',
      [nota.empresa_id, formattedCnpj]
    );
    if (supplierResult.rows.length > 0) {
      const supplierId = supplierResult.rows[0].id;
      const allVincResult = await pool.query(
        'SELECT supplier_item_code, product_id, fator_conversao, fator_tipo FROM item_fornecedor WHERE supplier_id = $1 AND empresa_id = $2',
        [supplierId, nota.empresa_id]
      );
      const vincMap = new Map(allVincResult.rows.map(r => [r.supplier_item_code, r]));

      const productIds = [...new Set(allVincResult.rows.filter(r => r.product_id).map(r => r.product_id))];
      const skuMap = new Map();
      if (productIds.length > 0) {
        const skuResult = await pool.query(
          'SELECT id, sku FROM produtos WHERE id = ANY($1)',
          [productIds]
        );
        skuResult.rows.forEach(r => skuMap.set(r.id, r.sku));
      }

      for (const item of items) {
        const vinc = vincMap.get(item.c_prod);
        if (vinc) {
          const fator = parseFloat(vinc.fator_conversao) || 1;
          const tipo = vinc.fator_tipo || 'multiplicar';
          const sku = vinc.product_id ? (skuMap.get(vinc.product_id) || null) : null;
          if (fator > 0 && fator !== 1) {
            let qConvertida = tipo === 'multiplicar' ? parseFloat(item.q_com) * fator : parseFloat(item.q_com) / fator;
            let vConvertido = tipo === 'multiplicar' ? parseFloat(item.v_un_com) / fator : parseFloat(item.v_un_com) * fator;
            await pool.query(
              'UPDATE notas_fiscais_itens SET q_com_convertida = $1, v_un_com_convertido = $2, sku_vinculado = $3, fator_conversao_aplicado = $4, fator_tipo_aplicado = $5 WHERE nota_fiscal_id = $6 AND c_prod = $7 AND empresa_id = $8',
              [qConvertida, vConvertido, sku, fator, tipo, id, item.c_prod, nota.empresa_id]
            );
          } else if (sku) {
            await pool.query(
              'UPDATE notas_fiscais_itens SET sku_vinculado = $1 WHERE nota_fiscal_id = $2 AND c_prod = $3 AND empresa_id = $4',
              [sku, id, item.c_prod, nota.empresa_id]
            );
          }
        }
      }
    }

    const afterCount = await pool.query(
      `SELECT COUNT(*) as cnt, SUM(CASE WHEN status = 'vinculado' THEN 1 ELSE 0 END) as vinculados FROM item_fornecedor WHERE supplier_id IN (SELECT id FROM fornecedores WHERE empresa_id = $1 AND cnpj = $2)`,
      [nota.empresa_id, formattedCnpj]
    );
    const countAfter = parseInt(afterCount.rows[0].cnt, 10);
    const vinculados = parseInt(afterCount.rows[0].vinculados || 0, 10);

    res.json({
      success: true,
      fornecedor: nota.emit_x_nome || nota.emit_x_fant,
      itens_nota: items.length,
      itens_novos: countAfter - countBefore,
      itens_total: countAfter,
      itens_vinculados: vinculados,
    });
  } catch (err) {
    console.error('Processar vinculo error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/nfe/:id/reprocessar-itens', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const notaResult = await pool.query('SELECT * FROM notas_fiscais WHERE id = $1', [id]);
    if (notaResult.rows.length === 0) return res.status(404).json({ error: 'Nota não encontrada' });
    const nota = notaResult.rows[0];

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nota.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    if (nota.classificacao !== 'entrada') return res.status(400).json({ error: 'Apenas notas de entrada podem ser reprocessadas' });

    const emitDigits = (nota.emit_cnpj || nota.emit_cpf || '').replace(/\D/g, '').padStart(14, '0');
    const formattedCnpj = emitDigits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');

    const supplierResult = await pool.query(
      'SELECT id FROM fornecedores WHERE empresa_id = $1 AND cnpj = $2',
      [nota.empresa_id, formattedCnpj]
    );

    if (supplierResult.rows.length === 0) {
      return res.json({ success: true, message: 'Fornecedor não encontrado', atualizados: 0, total_itens: 0 });
    }

    const supplierId = supplierResult.rows[0].id;
    const itensResult = await pool.query('SELECT * FROM notas_fiscais_itens WHERE nota_fiscal_id = $1', [id]);
    const items = itensResult.rows;

    let atualizados = 0;
    let skuVinculados = 0;

    const allVincResult = await pool.query(
      'SELECT supplier_item_code, product_id, fator_conversao, fator_tipo FROM item_fornecedor WHERE supplier_id = $1 AND empresa_id = $2',
      [supplierId, nota.empresa_id]
    );
    const vincMap = new Map(allVincResult.rows.map(r => [r.supplier_item_code, r]));

    const productIds = [...new Set(allVincResult.rows.filter(r => r.product_id).map(r => r.product_id))];
    const skuMap = new Map();
    if (productIds.length > 0) {
      const skuResult = await pool.query(
        'SELECT id, sku FROM produtos WHERE id = ANY($1)',
        [productIds]
      );
      skuResult.rows.forEach(r => skuMap.set(r.id, r.sku));
    }

    for (const item of items) {
      const vinc = vincMap.get(item.c_prod);

      if (vinc) {
        const fator = parseFloat(vinc.fator_conversao) || 1;
        const tipo = vinc.fator_tipo || 'multiplicar';
        const sku = vinc.product_id ? (skuMap.get(vinc.product_id) || null) : null;

        if (fator > 0 && fator !== 1) {
          let qConvertida, vConvertido;
          if (tipo === 'multiplicar') {
            qConvertida = parseFloat(item.q_com) * fator;
            vConvertido = parseFloat(item.v_un_com) / fator;
          } else {
            qConvertida = parseFloat(item.q_com) / fator;
            vConvertido = parseFloat(item.v_un_com) * fator;
          }
          await pool.query(
            'UPDATE notas_fiscais_itens SET q_com_convertida = $1, v_un_com_convertido = $2, sku_vinculado = $3, fator_conversao_aplicado = $4, fator_tipo_aplicado = $5, updated_at = NOW() WHERE id = $6',
            [qConvertida, vConvertido, sku, fator, tipo, item.id]
          );
          atualizados++;
        } else {
          await pool.query(
            'UPDATE notas_fiscais_itens SET q_com_convertida = NULL, v_un_com_convertido = NULL, sku_vinculado = $1, fator_conversao_aplicado = NULL, fator_tipo_aplicado = NULL, updated_at = NOW() WHERE id = $2',
            [sku, item.id]
          );
          if (sku) skuVinculados++;
        }
      } else {
        await pool.query(
          'UPDATE notas_fiscais_itens SET q_com_convertida = NULL, v_un_com_convertido = NULL, sku_vinculado = NULL, fator_conversao_aplicado = NULL, fator_tipo_aplicado = NULL, updated_at = NOW() WHERE id = $1',
          [item.id]
        );
      }
    }

    res.json({
      success: true,
      total_itens: items.length,
      atualizados,
      sku_vinculados: skuVinculados,
    });
  } catch (err) {
    console.error('Reprocessar itens error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/nfe/sincronizar-depara', authMiddleware, async (req, res) => {
  try {
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (allowedIds.length === 0) return res.status(403).json({ error: 'Acesso negado' });

    const { empresa_id } = req.body;
    const targetIds = empresa_id && allowedIds.includes(empresa_id) ? [empresa_id] : allowedIds;

    const result = await pool.query(`
      UPDATE notas_fiscais_itens nfi
      SET sku_vinculado = p.sku, updated_at = NOW()
      FROM notas_fiscais nf,
           nf_series ns,
           produto_sku_canal psc,
           produtos p
      WHERE nfi.nota_fiscal_id = nf.id
      AND ns.empresa_id = nf.empresa_id AND ns.serie = nf.serie
      AND psc.serie_id = ns.id AND psc.empresa_id = nf.empresa_id 
      AND UPPER(TRIM(psc.codigo_canal)) = UPPER(TRIM(nfi.c_prod))
      AND p.id = psc.produto_id
      AND nf.empresa_id = ANY($1)
      AND nf.classificacao IN ('saida', 'devolucao', 'bonificacao', 'envio_simbolico', 'retorno_simbolico')
      AND (nfi.sku_vinculado IS NULL OR nfi.sku_vinculado = '')
      AND nfi.c_prod IS NOT NULL AND nfi.c_prod != ''
    `, [targetIds]);

    res.json({ success: true, atualizados: result.rowCount });
  } catch (err) {
    console.error('Sincronizar DE-PARA error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.patch('/nfe/:id/tag', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { tag_status } = req.body;
    if (!VALID_NF_TAGS.includes(tag_status)) {
      return res.status(400).json({ error: 'Tag inválida' });
    }
    const nota = await pool.query('SELECT empresa_id FROM notas_fiscais WHERE id = $1', [id]);
    if (nota.rows.length === 0) return res.status(404).json({ error: 'Nota não encontrada' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nota.rows[0].empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }
    await pool.query('UPDATE notas_fiscais SET tag_status = $1, updated_at = NOW() WHERE id = $2', [tag_status, id]);
    res.json({ success: true, tag_status });
  } catch (err) {
    console.error('Update tag error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/nfe/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const nota = await pool.query('SELECT empresa_id FROM notas_fiscais WHERE id = $1', [id]);
    if (nota.rows.length === 0) return res.status(404).json({ error: 'Nota fiscal não encontrada' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nota.rows[0].empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    await pool.query('DELETE FROM notas_fiscais WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE NF-e error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/nfe/batch-tag-status', authMiddleware, async (req, res) => {
  try {
    const { ids, tag_status } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids é obrigatório' });
    }
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    const result = await pool.query(
      `UPDATE notas_fiscais SET tag_status = $1 WHERE id = ANY($2) AND empresa_id = ANY($3)`,
      [tag_status, ids, allowedIds]
    );
    res.json({ updated: result.rowCount });
  } catch (err) {
    console.error('Batch tag_status error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/nfe/batch-lancar-cp', authMiddleware, async (req, res) => {
  try {
    const { ids, contaId, empresaId } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids é obrigatório' });
    }
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }
    const validNfResult = await pool.query(
      'SELECT id FROM notas_fiscais WHERE id = ANY($1) AND empresa_id = ANY($2)',
      [ids, allowedIds]
    );
    const validIds = validNfResult.rows.map(r => r.id);
    let launched = 0, skipped = (ids.length - validIds.length);
    const _helpers = getNfeHelpers();
    for (const nfId of validIds) {
      try {
        const existing = await pool.query(
          'SELECT COUNT(*)::int as cnt FROM lancamentos WHERE nota_fiscal_id = $1',
          [nfId]
        );
        if (existing.rows[0].cnt > 0) {
          skipped++;
          continue;
        }
        await _helpers.lancarContasPagarNFe({
          notaFiscalId: nfId,
          contaId,
          empresaId,
          _user: req.user,
        });
        launched++;
      } catch (e) {
        console.error(`Batch lancar CP error for NF ${nfId}:`, e.message);
        skipped++;
      }
    }
    res.json({ launched, skipped });
  } catch (err) {
    console.error('Batch lancar CP error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/nfe/batch-lancar-estoque', authMiddleware, async (req, res) => {
  try {
    const { ids, empresaId, depositoId, depositoOrigemId, depositoDestinoId } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids é obrigatório' });
    }
    if (!empresaId) {
      return res.status(400).json({ error: 'empresaId é obrigatório' });
    }
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const nfsResult = await pool.query(
      'SELECT id, classificacao, serie FROM notas_fiscais WHERE id = ANY($1) AND empresa_id = $2',
      [ids, empresaId]
    );
    const nfsMap = {};
    nfsResult.rows.forEach(row => { nfsMap[row.id] = { classificacao: row.classificacao, serie: row.serie }; });

    const seriesUsed = [...new Set(nfsResult.rows.map(r => r.serie).filter(Boolean))];
    const seriesDepositos = {};
    if (seriesUsed.length > 0) {
      const { rows: seriesRows } = await pool.query(
        'SELECT serie, deposito_id FROM nf_series WHERE empresa_id = $1 AND serie = ANY($2) AND deposito_id IS NOT NULL',
        [empresaId, seriesUsed]
      );
      seriesRows.forEach(r => { seriesDepositos[r.serie] = r.deposito_id; });
    }

    let defaultDepositId = null;
    const { rows: defaultRows } = await pool.query(
      'SELECT nfe_contas_pagar_padrao FROM empresas WHERE id = $1',
      [empresaId]
    );
    if (defaultRows.length > 0 && defaultRows[0].nfe_contas_pagar_padrao) {
      const padrao = typeof defaultRows[0].nfe_contas_pagar_padrao === 'string'
        ? JSON.parse(defaultRows[0].nfe_contas_pagar_padrao)
        : defaultRows[0].nfe_contas_pagar_padrao;
      if (padrao.deposito_id) defaultDepositId = padrao.deposito_id;
    }

    let launched = 0;
    let failed = 0;
    const errors = [];
    const _helpers = getNfeHelpers();

    for (const nfId of ids) {
      const nfData = nfsMap[nfId];
      if (!nfData) {
        failed++;
        errors.push({ nfId, error: 'NF-e não encontrada ou sem acesso' });
        continue;
      }
      const classificacao = nfData.classificacao;

      try {
        if (classificacao === 'entrada') {
          if (!depositoId) {
            throw new Error('depositoId é obrigatório para entrada');
          }
          await _helpers.lancarEstoqueNFe({
            notaFiscalId: nfId,
            empresaId,
            depositoId,
            _user: req.user,
          });
          launched++;
        } else if (classificacao === 'saida' || classificacao === 'devolucao_compra') {
          if (!depositoId) {
            throw new Error('depositoId é obrigatório para saída');
          }
          await _helpers.lancarEstoqueSaidaNFe({
            notaFiscalId: nfId,
            empresaId,
            depositoId,
            _user: req.user,
          });
          launched++;
        } else if (classificacao === 'devolucao') {
          await _helpers.lancarEstoqueDevolucaoNFe({
            notaFiscalId: nfId,
            empresaId,
            _user: req.user,
          });
          launched++;
        } else if (classificacao === 'envio_simbolico' || classificacao === 'retorno_simbolico') {
          const serieDepositId = nfData.serie ? seriesDepositos[nfData.serie] : null;
          let resolvedOrigemId = depositoOrigemId;
          let resolvedDestinoId = depositoDestinoId;

          if (!resolvedOrigemId || !resolvedDestinoId) {
            if (classificacao === 'envio_simbolico') {
              resolvedOrigemId = resolvedOrigemId || defaultDepositId;
              resolvedDestinoId = resolvedDestinoId || serieDepositId;
            } else {
              resolvedOrigemId = resolvedOrigemId || serieDepositId;
              resolvedDestinoId = resolvedDestinoId || defaultDepositId;
            }
          }

          if (!resolvedOrigemId || !resolvedDestinoId) {
            throw new Error('Depósitos não configurados para esta série. Configure o depósito vinculado na tela DE-PARA.');
          }

          await _helpers.lancarTransferenciaSimbolica({
            notaFiscalId: nfId,
            empresaId,
            depositoOrigemId: resolvedOrigemId,
            depositoDestinoId: resolvedDestinoId,
            _user: req.user,
          });
          launched++;
        } else {
          failed++;
          errors.push({ nfId, error: `Classificação não suportada: ${classificacao}` });
        }
      } catch (e) {
        console.error(`Batch lancar estoque error for NF ${nfId}:`, e.message);
        failed++;
        errors.push({ nfId, error: e.message });
      }
    }

    res.json({ success: true, launched, failed, errors });
  } catch (err) {
    console.error('Batch lancar estoque error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
