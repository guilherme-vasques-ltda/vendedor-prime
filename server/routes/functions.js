import express from 'express';
import { pool, dbFilter, dbUpdate } from '../utils/db.js';
import { safeErr } from '../utils/errors.js';
import { authMiddleware } from '../utils/auth.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import {
  FUNCTIONS,
  autoRegisterSupplierItems,
  autoRegisterSupplierFromNFe,
  recalcFinimpSaldos,
  syncEncargosRecords,
  lancarEstoqueNFe,
  estornarEstoqueNFe,
  estornarEstoqueSaidaNFe,
  estornarEstoqueDevolucaoNFe,
  manageEstoqueMovimento,
  fecharPeriodoEstoque,
  reabrirPeriodoEstoque,
  transferirEstoque,
  estornarContasPagarNFe,
  criarAtivosFromNFe,
  lancarEstoqueSaidaNFe,
  lancarEstoqueDevolucaoNFe,
  lancarContasPagarNFe,
  lancarTransferenciaSimbolica,
} from '../functions/index.js';

const router = express.Router();

router.use(authMiddleware);

// ─── FINIMP Categorias endpoints ─────────────────────────────────────────────

router.get('/getFinimpCategorias', async (req, res) => {
  try {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    const rows = await dbFilter('empresas', { id: empresa_id });
    const categorias = (rows.length && rows[0].finimp_categorias_padrao) || {};
    res.json({ categorias });
  } catch (err) {
    console.error('getFinimpCategorias error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/getFinimpList', async (req, res) => {
  try {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: result } = await pool.query(`
      WITH lanc_agg AS (
        SELECT
          l.finimp_id,
          COALESCE(SUM(CASE WHEN l.status = 'pago' THEN ABS(l.valor) ELSE 0 END), 0) AS total_pago_brl,
          COALESCE(SUM(CASE WHEN l.status = 'pendente' THEN l.valor ELSE 0 END), 0) AS falta_pagar,
          MAX(CASE WHEN l.status = 'pago' AND l.data_pagamento IS NOT NULL THEN l.data_pagamento END) AS last_pag_date
        FROM lancamentos l
        WHERE l.empresa_id = $1 AND l.finimp_id IS NOT NULL
        GROUP BY l.finimp_id
      ),
      mov_agg AS (
        SELECT
          m.finimp_id,
          COALESCE(SUM(CASE WHEN m.tipo_movimentacao IN ('iof','ir','tarifa_contrato','juros','despesas_our','despesa_banqueiro','liquidacao','outros') THEN m.valor_usd ELSE 0 END), 0) AS total_encargos_usd
        FROM finimp_movimentacoes m
        WHERE m.empresa_id = $1
        GROUP BY m.finimp_id
      ),
      paid_mov_agg AS (
        SELECT
          m.finimp_id,
          COALESCE(SUM(CASE WHEN m.tipo_movimentacao IN ('liberacao_cambio','amortizacao') THEN ABS(m.valor_usd) ELSE 0 END), 0) AS principal_pago_usd,
          COALESCE(SUM(CASE WHEN m.tipo_movimentacao IN ('iof','ir','tarifa_contrato','juros','despesas_our','despesa_banqueiro','liquidacao','outros') THEN ABS(m.valor_usd) ELSE 0 END), 0) AS encargos_pago_usd
        FROM finimp_movimentacoes m
        INNER JOIN lancamentos l ON l.id = m.lancamento_id AND l.status = 'pago'
        WHERE m.empresa_id = $1
        GROUP BY m.finimp_id
      )
      SELECT
        f.*,
        COALESCE(la.falta_pagar, 0) AS falta_pagar_brl,
        COALESCE(ma.total_encargos_usd, 0) AS total_taxas_usd,
        GREATEST(0, COALESCE(f.valor_financiar, 0) - COALESCE(pa.principal_pago_usd, 0))
          + GREATEST(0, COALESCE(ma.total_encargos_usd, 0) - COALESCE(pa.encargos_pago_usd, 0)) AS saldo_devedor_calc,
        CASE WHEN COALESCE(la.falta_pagar, 0) <= 0 AND la.last_pag_date IS NOT NULL THEN la.last_pag_date ELSE NULL END AS data_liquidacao
      FROM finimp f
      LEFT JOIN lanc_agg la ON la.finimp_id = f.id
      LEFT JOIN mov_agg ma ON ma.finimp_id = f.id
      LEFT JOIN paid_mov_agg pa ON pa.finimp_id = f.id
      WHERE f.empresa_id = $1
    `, [empresa_id]);

    res.json(result);
  } catch (err) {
    console.error('getFinimpList error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/getEmprestimosList', async (req, res) => {
  try {
    const { empresa_id } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows } = await pool.query(`
      WITH lanc_agg AS (
        SELECT
          l.emprestimo_id,
          COALESCE(SUM(CASE WHEN l.status = 'pago' THEN l.valor ELSE 0 END), 0) AS "totalPaid",
          COALESCE(SUM(l.valor), 0) AS "totalAmount",
          COALESCE(SUM(l.valor), 0) - COALESCE(SUM(CASE WHEN l.status = 'pago' THEN l.valor ELSE 0 END), 0) AS "remainingAmount",
          COUNT(*) FILTER (WHERE l.status = 'pago') AS "paidCount"
        FROM lancamentos l
        WHERE l.empresa_id = $1 AND l.emprestimo_id IS NOT NULL AND l.tipo = 'saida'
        GROUP BY l.emprestimo_id
      ),
      next_inst AS (
        SELECT DISTINCT ON (l.emprestimo_id)
          l.emprestimo_id,
          l.id AS next_id,
          l.valor AS next_valor,
          l.data_vencimento AS next_data_vencimento,
          l.status AS next_status
        FROM lancamentos l
        WHERE l.empresa_id = $1 AND l.emprestimo_id IS NOT NULL AND l.tipo = 'saida' AND l.status != 'pago'
        ORDER BY l.emprestimo_id, l.data_vencimento ASC NULLS LAST
      )
      SELECT
        e.*,
        COALESCE(la."totalPaid", 0) AS "totalPaid",
        COALESCE(la."totalAmount", 0) AS "totalAmount",
        COALESCE(la."remainingAmount", 0) AS "remainingAmount",
        COALESCE(la."paidCount", 0) AS "paidCount",
        ni.next_id,
        ni.next_valor,
        ni.next_data_vencimento,
        ni.next_status
      FROM emprestimos e
      LEFT JOIN lanc_agg la ON la.emprestimo_id = e.id
      LEFT JOIN next_inst ni ON ni.emprestimo_id = e.id
      WHERE e.empresa_id = $1
    `, [empresa_id]);

    const result = rows.map(row => {
      const { next_id, next_valor, next_data_vencimento, next_status, ...loan } = row;
      return {
        ...loan,
        nextInstallment: next_id ? {
          id: next_id,
          valor: next_valor,
          data_vencimento: next_data_vencimento,
          status: next_status
        } : null
      };
    });

    res.json(result);
  } catch (err) {
    console.error('getEmprestimosList error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/saveFinimpCategorias', async (req, res) => {
  try {
    const { empresa_id, categorias } = req.body;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    await dbUpdate('empresas', empresa_id, { finimp_categorias_padrao: categorias || {} });

    const catMap = categorias || {};
    const tipoKeys = Object.keys(catMap).filter(k => catMap[k]);
    if (tipoKeys.length > 0) {
      const allMovs = await dbFilter('finimp_movimentacoes', { empresa_id });
      const allFinimpIds = [...new Set(allMovs.map(m => m.finimp_id).filter(Boolean))];

      let allRelatedLancs = [];
      if (allFinimpIds.length > 0) {
        const placeholders = allFinimpIds.map((_, i) => `$${i + 2}`).join(',');
        const lancResult = await pool.query(
          `SELECT * FROM lancamentos WHERE empresa_id = $1 AND finimp_id IN (${placeholders})`,
          [empresa_id, ...allFinimpIds]
        );
        allRelatedLancs = lancResult.rows;
      }

      for (const tipo of tipoKeys) {
        const catId = catMap[tipo];
        const movsOfType = allMovs.filter(m => m.tipo_movimentacao === tipo && m.lancamento_id);
        const lancIdsToUpdate = movsOfType
          .filter(mov => {
            const lanc = allRelatedLancs.find(l => l.id === mov.lancamento_id);
            return lanc && !lanc.categoria_id;
          })
          .map(mov => mov.lancamento_id);

        if (lancIdsToUpdate.length > 0) {
          const ph = lancIdsToUpdate.map((_, i) => `$${i + 3}`).join(',');
          await pool.query(
            `UPDATE lancamentos SET categoria_id = $1 WHERE empresa_id = $2 AND id IN (${ph}) AND categoria_id IS NULL`,
            [catId, empresa_id, ...lancIdsToUpdate]
          );
          lancIdsToUpdate.forEach(id => {
            const l = allRelatedLancs.find(x => x.id === id);
            if (l) l.categoria_id = catId;
          });
        }
      }

      const bulkUpdates = {};
      for (const l of allRelatedLancs) {
        if (l.categoria_id) continue;
        let targetCatId = null;
        const linkedMov = allMovs.find(m => m.lancamento_id === l.id);
        if (linkedMov && catMap[linkedMov.tipo_movimentacao]) {
          targetCatId = catMap[linkedMov.tipo_movimentacao];
        } else {
          const obs = (l.observacoes || '').toLowerCase();
          for (const tipo of tipoKeys) {
            if (obs.includes(tipo.replace(/_/g, ' ')) || obs.includes(tipo)) {
              targetCatId = catMap[tipo];
              break;
            }
          }
        }
        if (targetCatId) {
          if (!bulkUpdates[targetCatId]) bulkUpdates[targetCatId] = [];
          bulkUpdates[targetCatId].push(l.id);
          l.categoria_id = targetCatId;
        }
      }
      for (const [catId, ids] of Object.entries(bulkUpdates)) {
        await pool.query(
          `UPDATE lancamentos SET categoria_id = $1, updated_at = NOW() WHERE empresa_id = $2 AND id = ANY($3) AND categoria_id IS NULL`,
          [catId, empresa_id, ids]
        );
      }
    }

    res.json({ success: true, updated: true });
  } catch (err) {
    console.error('saveFinimpCategorias error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

// ─── Classificação Fiscal endpoints ──────────────────────────────────────────

router.get('/getClassificacaoFiscal', async (req, res) => {
  try {
    const { rows } = await pool.query(`SELECT * FROM classificacao_fiscal ORDER BY
      CAST(split_part(cfop, '.', 1) AS INTEGER),
      CASE WHEN position('.' in cfop) > 0 THEN CAST(split_part(cfop, '.', 2) AS INTEGER) ELSE -1 END`);
    res.json(rows);
  } catch (err) {
    console.error('getClassificacaoFiscal error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/updateClassificacaoFiscalGrupo', async (req, res) => {
  try {
    const { cfop_prefix, campo, valor } = req.body;
    if (!cfop_prefix || !campo) return res.status(400).json({ error: 'cfop_prefix and campo required' });
    if (!['classe_emitente', 'classe_destinatario'].includes(campo)) {
      return res.status(400).json({ error: 'campo must be classe_emitente or classe_destinatario' });
    }
    // Escapa metacaracteres de LIKE para evitar injeção via cfop_prefix
    const safeCfopPrefix = cfop_prefix.replace(/[%_\\]/g, '\\$&');
    const { rowCount } = await pool.query(
      `UPDATE classificacao_fiscal SET ${campo} = $1, updated_at = NOW() WHERE cfop LIKE $2 ESCAPE '\\' OR cfop = $3`,
      [valor || null, safeCfopPrefix + '.%', cfop_prefix]
    );
    res.json({ updated: rowCount });
  } catch (err) {
    console.error('updateClassificacaoFiscalGrupo error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

// ─── Generic Function Route ─────────────────────────────────────────────────

// Funções que NÃO recebem empresa_id no body porque fazem seu próprio
// access control interno (ex: manageTeam deriva da tabela user_empresas)
// ou operam por ID de registro com check interno de ownership (ex: getAtivoDetalhes,
// managePatrimonio.writeOff — adicionados temporariamente até o Wave 3 propagar
// o check interno e o frontend passar empresaId).
// getClassificacaoFiscal e updateClassificacaoFiscalGrupo operam em tabela de
// referência fiscal global (classificacao_fiscal não tem empresa_id).
const FUNCTIONS_WITHOUT_EMPRESA_ID = new Set([
  'manageTeam',
  'getClassificacaoFiscal',
  'updateClassificacaoFiscalGrupo',
]);

router.post('/:functionName', async (req, res) => {
  try {
    const fnName = req.params.functionName;
    const fn = FUNCTIONS[fnName];
    if (!fn) return res.status(404).json({ error: `Unknown function: ${fnName}` });
    const body = req.body;
    body._user = req.user;

    // Deny-by-default: toda função DEVE enviar empresa_id (ou empresaId) no body,
    // exceto as explicitamente exemptas acima (que fazem access control interno).
    if (!FUNCTIONS_WITHOUT_EMPRESA_ID.has(fnName)) {
      const bodyEmpresaId = body.empresa_id || body.empresaId || body.payload?.empresa_id || body.payload?.empresaId || body.payload?.data?.empresa_id;
      if (!bodyEmpresaId) {
        return res.status(400).json({ error: 'empresa_id é obrigatório' });
      }
      const fnAllowedIds = await getUserAllowedEmpresaIds(req.user.email);
      if (!fnAllowedIds.includes(bodyEmpresaId)) {
        return res.status(403).json({ error: 'Acesso negado: empresa_id não permitido' });
      }
    }
    const result = await fn(body);
    res.json(result);
  } catch (err) {
    console.error(`Function ${req.params.functionName} error:`, err);
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
export { FUNCTIONS, autoRegisterSupplierItems, autoRegisterSupplierFromNFe, recalcFinimpSaldos, syncEncargosRecords, lancarEstoqueNFe, estornarEstoqueNFe, estornarEstoqueSaidaNFe, estornarEstoqueDevolucaoNFe, manageEstoqueMovimento, fecharPeriodoEstoque, reabrirPeriodoEstoque, transferirEstoque, estornarContasPagarNFe, criarAtivosFromNFe, lancarEstoqueSaidaNFe, lancarEstoqueDevolucaoNFe, lancarContasPagarNFe, lancarTransferenciaSimbolica };
