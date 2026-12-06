import { pool } from '../utils/db.js';

function calcularCustosItemNFe(item, nf) {
  const totalVProd = Number(nf.total_vprod) || 0;
  const totalVFrete = Number(nf.total_vfrete) || 0;
  const totalVSeg = Number(nf.total_vseg) || 0;
  const totalVDesc = Number(nf.total_vdesc) || 0;

  const vProd = Number(item.v_prod) || 0;
  const vIpi = Number(item.ipi_vipi) || 0;
  const vIcmsSt = Number(item.icms_vst) || 0;
  const itemVDesc = Number(item.v_desc) || 0;
  const itemVFrete = Number(item.v_frete) || 0;
  const itemVSeg = Number(item.v_seg) || 0;
  const itemVOutro = Number(item.v_outro) || 0;

  const proporcao = totalVProd > 0 ? vProd / totalVProd : 0;
  const freteRateado = itemVFrete || (totalVFrete > 0 ? proporcao * totalVFrete : 0);
  const seguroRateado = itemVSeg || (totalVSeg > 0 ? proporcao * totalVSeg : 0);
  const descontoRateado = itemVDesc || (totalVDesc > 0 ? proporcao * totalVDesc : 0);

  const custoTotal = vProd + vIpi + vIcmsSt + freteRateado + seguroRateado + itemVOutro - descontoRateado;
  const quantidade = Number(item.q_com_convertida) || Number(item.q_com) || 0;
  const custoUnitario = quantidade > 0 ? custoTotal / quantidade : 0;

  return {
    vProd, vIpi, vIcmsSt, itemVDesc, itemVFrete, itemVSeg, itemVOutro,
    freteRateado: Math.round(freteRateado * 100) / 100,
    seguroRateado: Math.round(seguroRateado * 100) / 100,
    descontoRateado: Math.round(descontoRateado * 100) / 100,
    custoTotal: Math.round(custoTotal * 100) / 100,
    custoUnitario: Math.round(custoUnitario * 100) / 100,
    quantidade,
    quantidadeOriginal: Number(item.q_com) || 0,
    unidadeOriginal: item.u_com || '',
    fatorConversao: Number(item.fator_conversao_aplicado) || 1,
  };
}

async function buscarAliquotasTributarias(queryRunner, empresaId, produtoId) {
  const { rows } = await queryRunner.query(
    `SELECT nfi.icms_picms, nfi.pis_ppis, nfi.cofins_pcofins
     FROM estoque_movimentacoes em
     JOIN notas_fiscais_itens nfi ON nfi.id = em.nota_fiscal_item_id
     WHERE em.empresa_id = $1 AND em.produto_id = $2 AND em.tipo = 'entrada' AND em.nota_fiscal_item_id IS NOT NULL
     ORDER BY em.data_movimento DESC LIMIT 1`,
    [empresaId, produtoId]
  );
  const nfeItem = rows.length > 0 ? rows[0] : null;
  const safeNumber = (val, fallback) => {
    const n = Number(val);
    return isNaN(n) ? fallback : n;
  };

  return {
    aliquotaIcms: nfeItem ? safeNumber(nfeItem.icms_picms, 0) : 0,
    aliquotaPis: nfeItem ? safeNumber(nfeItem.pis_ppis, 1.65) : 1.65,
    aliquotaCofins: nfeItem ? safeNumber(nfeItem.cofins_pcofins, 7.6) : 7.6,
  };
}

async function resolverProdutoParaNFe(queryRunner, empresaId, item, emitDoc) {
  if (item.sku_vinculado) {
    const { rows } = await queryRunner.query(
      'SELECT id, nome, sku FROM produtos WHERE empresa_id = $1 AND sku = $2',
      [empresaId, item.sku_vinculado]
    );
    if (rows.length > 0) return rows[0];
  }

  if (item.c_prod && emitDoc) {
    const { rows } = await queryRunner.query(
      `SELECT ifr.product_id as id, p.nome, p.sku FROM item_fornecedor ifr
       JOIN fornecedores f ON f.id = ifr.supplier_id
       JOIN produtos p ON p.id = ifr.product_id
       WHERE f.empresa_id = $1 AND f.cnpj_digits = $2 AND ifr.supplier_item_code = $3 AND ifr.product_id IS NOT NULL`,
      [empresaId, emitDoc, item.c_prod]
    );
    if (rows.length > 0) return rows[0];
  }

  return null;
}

export { calcularCustosItemNFe, buscarAliquotasTributarias, resolverProdutoParaNFe };
