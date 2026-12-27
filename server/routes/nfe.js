import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { XMLParser } from 'fast-xml-parser';
import { pool, ALLOWED_COLUMNS } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import { safeErr } from '../utils/errors.js';

const router = express.Router();

let _helpers = {};
export function setNfeHelpers(helpers) {
  _helpers = helpers;
}

export function getNfeHelpers() {
  return _helpers;
}

export function safeText(val) {
  if (val === undefined || val === null) return null;
  if (typeof val === 'object' && val['#text'] !== undefined) return String(val['#text']);
  return String(val);
}

export function safeNum(val) {
  const t = safeText(val);
  if (t === null) return null;
  const n = Number(t);
  return isNaN(n) ? null : n;
}

export function getFirstChild(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const keys = Object.keys(obj).filter(k => !k.startsWith('@_'));
  if (keys.length === 0) return null;
  return obj[keys[0]];
}

export async function handleCancelledNFe(empresaId, chaveAcesso, client) {
  if (!chaveAcesso) return { found: false };
  
  const { rows } = await client.query(
    'SELECT id FROM notas_fiscais WHERE empresa_id = $1 AND chave_acesso = $2',
    [empresaId, chaveAcesso]
  );
  if (rows.length === 0) return { found: false };
  
  const notaId = rows[0].id;
  let estoqueEstornado = 0;
  let lancamentosRemovidos = 0;

  const { rows: movs } = await client.query(
    "SELECT * FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 ORDER BY created_at DESC",
    [notaId, empresaId]
  );
  
  for (const mov of movs) {
    const { rows: saldoRows } = await client.query(
      'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3 FOR UPDATE',
      [empresaId, mov.produto_id, mov.deposito_id]
    );
    if (saldoRows.length > 0) {
      const saldo = saldoRows[0];
      const tipoEntrada = ['entrada', 'entrada_nfe', 'inventario_ajuste_positivo', 'transferencia_entrada', 'retorno_simbolico', 'entrada_devolucao'].includes(mov.tipo);
      const novaQtd = tipoEntrada
        ? Number(saldo.quantidade) - Number(mov.quantidade)
        : Number(saldo.quantidade) + Number(mov.quantidade);
      const novoCustoMedio = Number(mov.custo_medio_anterior) || Number(saldo.custo_medio);
      await client.query(
        'UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4',
        [Math.max(0, novaQtd), novoCustoMedio, Math.max(0, novaQtd) * novoCustoMedio, saldo.id]
      );
      estoqueEstornado++;
    }
  }
  
  if (movs.length > 0) {
    await client.query(
      'DELETE FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2',
      [notaId, empresaId]
    );
  }

  const lancResult = await client.query(
    'DELETE FROM lancamentos WHERE nota_fiscal_id = $1 AND empresa_id = $2',
    [notaId, empresaId]
  );
  lancamentosRemovidos = lancResult.rowCount;

  const dupResult = await client.query(
    'SELECT id FROM notas_fiscais_duplicatas WHERE nota_fiscal_id = $1 AND empresa_id = $2',
    [notaId, empresaId]
  );
  if (dupResult.rows.length > 0) {
    const dupIds = dupResult.rows.map(r => r.id);
    await client.query(
      'DELETE FROM lancamentos WHERE duplicata_id = ANY($1) AND empresa_id = $2',
      [dupIds, empresaId]
    );
  }

  await client.query(
    'UPDATE patrimonio_ativos SET nota_fiscal_id = NULL WHERE nota_fiscal_id = $1 AND empresa_id = $2',
    [notaId, empresaId]
  );

  await client.query('DELETE FROM notas_fiscais WHERE id = $1', [notaId]);

  return { found: true, notaId, estoqueEstornado, lancamentosRemovidos };
}

export function parseNFeXml(xmlContent) {
  const parser = new XMLParser({
    removeNSPrefix: true,
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    parseTagValue: false,
    parseAttributeValue: false,
    processEntities: false,
  });
  const parsed = parser.parse(xmlContent);

  if (parsed.procEventoNFe || parsed.envEvento || parsed.retEnvEvento || parsed.eventoCCe) {
    const evento = parsed.procEventoNFe?.evento?.infEvento || parsed.procEventoNFe?.evento?.[0]?.infEvento || {};
    const tpEvento = safeText(evento.tpEvento);
    const chaveEvento = safeText(evento.chNFe) || '';
    if (tpEvento === '110111' || tpEvento === '110112') {
      return { cancelled: true, reason: 'Nota cancelada', chave_acesso: chaveEvento };
    }
    return { cancelled: true, reason: 'XML de evento (não é NF-e)' };
  }

  let infNFe;
  if (parsed.nfeProc && parsed.nfeProc.NFe) {
    infNFe = parsed.nfeProc.NFe.infNFe;
    const protNFe = parsed.nfeProc.protNFe;
    if (protNFe) {
      const cStat = safeText(protNFe.infProt?.cStat);
      if (cStat === '101' || cStat === '135' || cStat === '151' || cStat === '155') {
        let chaveCancel = safeText(infNFe['@_Id']) || '';
        if (chaveCancel.startsWith('NFe')) chaveCancel = chaveCancel.substring(3);
        return { cancelled: true, reason: 'Nota cancelada (cStat ' + cStat + ')', chave_acesso: chaveCancel };
      }
    }
  } else if (parsed.NFe) {
    infNFe = parsed.NFe.infNFe;
  } else {
    return { cancelled: true, reason: 'Estrutura XML não reconhecida como NF-e' };
  }

  if (!infNFe) return { cancelled: true, reason: 'infNFe não encontrado no XML' };

  let chaveAcesso = safeText(infNFe['@_Id']) || '';
  if (chaveAcesso.startsWith('NFe')) chaveAcesso = chaveAcesso.substring(3);
  if (!chaveAcesso) throw new Error('Chave de acesso não encontrada no XML');

  const ide = infNFe.ide || {};

  let nfeRef = null;
  const nfRefGroup = ide.NFref;
  if (nfRefGroup) {
    if (Array.isArray(nfRefGroup)) {
      nfeRef = nfRefGroup.map(r => safeText(r.refNFe)).filter(Boolean).join(',');
    } else {
      nfeRef = safeText(nfRefGroup.refNFe);
    }
  }

  const emit = infNFe.emit || {};
  const dest = infNFe.dest || {};
  const total = infNFe.total || {};
  const icmsTot = total.ICMSTot || {};
  const ibscbsTot = total.IBSCBSTot || {};
  const gIBS = ibscbsTot.gIBS || {};
  const gIBSUF_tot = gIBS.gIBSUF || {};
  const gIBSMun_tot = gIBS.gIBSMun || {};
  const gCBS_tot = ibscbsTot.gCBS || {};
  const transp = infNFe.transp || {};
  const pag = infNFe.pag || {};
  const infAdic = infNFe.infAdic || {};
  const cobr = infNFe.cobr || {};
  const fat = cobr.fat || {};

  const emitEnder = emit.enderEmit || {};
  const destEnder = dest.enderDest || {};

  const header = {
    chave_acesso: chaveAcesso,
    cuf: safeText(ide.cUF), cnf: safeText(ide.cNF), nat_op: safeText(ide.natOp),
    mod: safeText(ide.mod), serie: safeText(ide.serie), nnf: safeText(ide.nNF),
    dh_emi: safeText(ide.dhEmi), tp_nf: safeText(ide.tpNF), id_dest: safeText(ide.idDest),
    c_mun_fg: safeText(ide.cMunFG), c_mun_fg_ibs: safeText(ide.cMunFGIBS),
    tp_emis: safeText(ide.tpEmis), cdv: safeText(ide.cDV), fin_nfe: safeText(ide.finNFe),
    emit_cnpj: safeText(emit.CNPJ), emit_cpf: safeText(emit.CPF),
    emit_x_nome: safeText(emit.xNome), emit_x_fant: safeText(emit.xFant),
    emit_uf: safeText(emitEnder.UF), emit_c_pais: safeText(emitEnder.cPais),
    emit_fone: safeText(emitEnder.fone), emit_ie: safeText(emit.IE), emit_crt: safeText(emit.CRT),
    dest_cnpj: safeText(dest.CNPJ), dest_cpf: safeText(dest.CPF),
    dest_x_nome: safeText(dest.xNome),
    dest_uf: safeText(destEnder.UF), dest_c_pais: safeText(destEnder.cPais),
    dest_x_pais: safeText(destEnder.xPais), dest_fone: safeText(destEnder.fone),
    dest_email: safeText(dest.email), dest_ie: safeText(dest.IE),
    dest_ind_ie_dest: safeText(dest.indIEDest),
    total_vbc: safeNum(icmsTot.vBC), total_vicms: safeNum(icmsTot.vICMS),
    total_vicms_deson: safeNum(icmsTot.vICMSDeson), total_vfcp: safeNum(icmsTot.vFCP),
    total_vbcst: safeNum(icmsTot.vBCST), total_vst: safeNum(icmsTot.vST),
    total_vfcpst: safeNum(icmsTot.vFCPST), total_vfcpst_ret: safeNum(icmsTot.vFCPSTRet),
    total_vprod: safeNum(icmsTot.vProd), total_vfrete: safeNum(icmsTot.vFrete),
    total_vseg: safeNum(icmsTot.vSeg), total_vdesc: safeNum(icmsTot.vDesc),
    total_vii: safeNum(icmsTot.vII), total_vipi: safeNum(icmsTot.vIPI),
    total_vipi_devol: safeNum(icmsTot.vIPIDevol), total_vpis: safeNum(icmsTot.vPIS),
    total_vcofins: safeNum(icmsTot.vCOFINS), total_voutro: safeNum(icmsTot.vOutro),
    total_vnf: safeNum(icmsTot.vNF),
    total_vbc_ibscbs: safeNum(ibscbsTot.vBCIBSCBS),
    total_vdif_ibs_uf: safeNum(gIBSUF_tot.vDif),
    total_vdevtrib_ibs_uf: safeNum(gIBSUF_tot.vDevTrib),
    total_vibs_uf: safeNum(gIBSUF_tot.vIBSUF),
    total_vdif_ibs_mun: safeNum(gIBSMun_tot.vDif),
    total_vdevtrib_ibs_mun: safeNum(gIBSMun_tot.vDevTrib),
    total_vibs_mun: safeNum(gIBSMun_tot.vIBSMun),
    total_vibs: safeNum(gIBS.vIBS),
    total_vcred_pres_ibs: safeNum(gIBS.vCredPres),
    total_vcred_pres_cond_sus_ibs: safeNum(gIBS.vCredPresCondSus),
    total_vdif_cbs: safeNum(gCBS_tot.vDif),
    total_vdevtrib_cbs: safeNum(gCBS_tot.vDevTrib),
    total_vcbs: safeNum(gCBS_tot.vCBS),
    total_vcred_pres_cbs: safeNum(gCBS_tot.vCredPres),
    total_vcred_pres_cond_sus_cbs: safeNum(gCBS_tot.vCredPresCondSus),
    total_vnf_tot: safeNum(ibscbsTot.vNFTot),
    mod_frete: safeText(transp.modFrete),
    transp_cnpj: safeText((transp.transporta || {}).CNPJ),
    transp_cpf: safeText((transp.transporta || {}).CPF),
    transp_x_nome: safeText((transp.transporta || {}).xNome),
    transp_ie: safeText((transp.transporta || {}).IE),
    transp_x_ender: safeText((transp.transporta || {}).xEnder),
    transp_x_mun: safeText((transp.transporta || {}).xMun),
    transp_uf: safeText((transp.transporta || {}).UF),
    transp_cod_antt: safeText((transp.veicTransp || {}).RNTC),
    transp_placa: safeText((transp.veicTransp || {}).placa),
    transp_placa_uf: safeText((transp.veicTransp || {}).UF),
    transp_q_vol: (() => { const vols = Array.isArray(transp.vol) ? transp.vol : transp.vol ? [transp.vol] : []; return vols.reduce((s, v) => s + (safeNum(v.qVol) || 0), 0) || null; })(),
    transp_esp: safeText((Array.isArray(transp.vol) ? transp.vol[0] : transp.vol || {}).esp),
    transp_marca: safeText((Array.isArray(transp.vol) ? transp.vol[0] : transp.vol || {}).marca),
    transp_n_vol: safeText((Array.isArray(transp.vol) ? transp.vol[0] : transp.vol || {}).nVol),
    transp_peso_l: (() => { const vols = Array.isArray(transp.vol) ? transp.vol : transp.vol ? [transp.vol] : []; return vols.reduce((s, v) => s + (safeNum(v.pesoL) || 0), 0) || null; })(),
    transp_peso_b: (() => { const vols = Array.isArray(transp.vol) ? transp.vol : transp.vol ? [transp.vol] : []; return vols.reduce((s, v) => s + (safeNum(v.pesoB) || 0), 0) || null; })(),
    inf_cpl: safeText(infAdic.infCpl),
    fat_n_fat: safeText(fat.nFat),
    fat_v_orig: safeNum(fat.vOrig),
    fat_v_desc: safeNum(fat.vDesc),
    fat_v_liq: safeNum(fat.vLiq),
    nfe_ref: nfeRef,
  };

  let detArray = infNFe.det || [];
  if (!Array.isArray(detArray)) detArray = [detArray];

  const items = detArray.map(det => {
    const prod = det.prod || {};
    const imposto = det.imposto || {};

    const icmsGroup = imposto.ICMS ? getFirstChild(imposto.ICMS) : null;
    const ipiGroup = imposto.IPI ? (imposto.IPI.IPITrib || imposto.IPI.IPINT || getFirstChild(imposto.IPI)) : null;
    const pisGroup = imposto.PIS ? getFirstChild(imposto.PIS) : null;
    const cofinsGroup = imposto.COFINS ? getFirstChild(imposto.COFINS) : null;
    const ibscbsGroup = imposto.IBSCBS ? getFirstChild(imposto.IBSCBS) : null;

    return {
      n_item: safeNum(det['@_nItem']),
      c_prod: safeText(prod.cProd), c_ean: safeText(prod.cEAN), x_prod: safeText(prod.xProd),
      ncm: safeText(prod.NCM), cfop: safeText(prod.CFOP),
      u_com: safeText(prod.uCom), q_com: safeNum(prod.qCom), v_un_com: safeNum(prod.vUnCom),
      v_prod: safeNum(prod.vProd),
      cest: safeText(prod.CEST),
      v_desc: safeNum(prod.vDesc),
      v_frete: safeNum(prod.vFrete),
      v_seg: safeNum(prod.vSeg),
      v_outro: safeNum(prod.vOutro),
      c_ean_trib: safeText(prod.cEANTrib), u_trib: safeText(prod.uTrib),
      q_trib: safeNum(prod.qTrib), v_un_trib: safeNum(prod.vUnTrib),
      ind_tot: safeText(prod.indTot),
      icms_orig: icmsGroup ? safeText(icmsGroup.orig) : null,
      icms_cst: icmsGroup ? (safeText(icmsGroup.CST) || safeText(icmsGroup.CSOSN)) : null,
      icms_mod_bc: icmsGroup ? safeText(icmsGroup.modBC) : null,
      icms_vbc: icmsGroup ? safeNum(icmsGroup.vBC) : null,
      icms_picms: icmsGroup ? safeNum(icmsGroup.pICMS) : null,
      icms_vicms: icmsGroup ? safeNum(icmsGroup.vICMS) : null,
      icms_pred_bc: icmsGroup ? safeNum(icmsGroup.pRedBC) : null,
      icms_vicms_deson: icmsGroup ? safeNum(icmsGroup.vICMSDeson) : null,
      icms_pmvast: icmsGroup ? safeNum(icmsGroup.pMVAST) : null,
      icms_mod_bcst: icmsGroup ? safeText(icmsGroup.modBCST) : null,
      icms_pred_bcst: icmsGroup ? safeNum(icmsGroup.pRedBCST) : null,
      ipi_c_enq: imposto.IPI ? safeText(imposto.IPI.cEnq) : null,
      ipi_cst: ipiGroup ? safeText(ipiGroup.CST) : null,
      ipi_vipi: ipiGroup ? safeNum(ipiGroup.vIPI) : null,
      ipi_vbc: ipiGroup ? safeNum(ipiGroup.vBC) : null,
      ipi_pipi: ipiGroup ? safeNum(ipiGroup.pIPI) : null,
      icms_vbcst: icmsGroup ? safeNum(icmsGroup.vBCST) : null,
      icms_pst: icmsGroup ? safeNum(icmsGroup.pICMSST) : null,
      icms_vst: icmsGroup ? safeNum(icmsGroup.vICMSST) : null,
      pis_cst: pisGroup ? safeText(pisGroup.CST) : null,
      pis_vbc: pisGroup ? safeNum(pisGroup.vBC) : null,
      pis_ppis: pisGroup ? safeNum(pisGroup.pPIS) : null,
      pis_vpis: pisGroup ? safeNum(pisGroup.vPIS) : null,
      cofins_cst: cofinsGroup ? safeText(cofinsGroup.CST) : null,
      cofins_vbc: cofinsGroup ? safeNum(cofinsGroup.vBC) : null,
      cofins_pcofins: cofinsGroup ? safeNum(cofinsGroup.pCOFINS) : null,
      cofins_vcofins: cofinsGroup ? safeNum(cofinsGroup.vCOFINS) : null,
      ibscbs_cst: ibscbsGroup ? safeText(ibscbsGroup.CST) : null,
      ibscbs_c_class_trib: ibscbsGroup ? safeText(ibscbsGroup.cClassTrib) : null,
      ibscbs_vbc: ibscbsGroup ? safeNum(ibscbsGroup.vBC) : null,
      ibscbs_pibs_uf: ibscbsGroup ? safeNum(ibscbsGroup.pIBSUF) : null,
      ibscbs_vibs_uf: ibscbsGroup ? safeNum(ibscbsGroup.vIBSUF) : null,
      ibscbs_pibs_mun: ibscbsGroup ? safeNum(ibscbsGroup.pIBSMun) : null,
      ibscbs_vibs_mun: ibscbsGroup ? safeNum(ibscbsGroup.vIBSMun) : null,
      ibscbs_vibs: ibscbsGroup ? safeNum(ibscbsGroup.vIBS) : null,
      ibscbs_pcbs: ibscbsGroup ? safeNum(ibscbsGroup.pCBS) : null,
      ibscbs_vcbs: ibscbsGroup ? safeNum(ibscbsGroup.vCBS) : null,
      ibscbs_vcred_pres: ibscbsGroup ? safeNum(ibscbsGroup.vCredPres) : null,
      ibscbs_vcred_pres_cond_sus: ibscbsGroup ? safeNum(ibscbsGroup.vCredPresCondSus) : null,
    };
  });

  let detPagArray = pag.detPag || [];
  if (!Array.isArray(detPagArray)) detPagArray = [detPagArray];

  const payments = detPagArray.filter(p => p).map(dp => ({
    ind_pag: safeText(dp.indPag),
    t_pag: safeText(dp.tPag),
    x_pag: safeText(dp.xPag),
    v_pag: safeNum(dp.vPag),
  }));

  let dupArray = cobr.dup || [];
  if (!Array.isArray(dupArray)) dupArray = [dupArray];

  const duplicatas = dupArray.filter(d => d).map(d => ({
    n_dup: safeText(d.nDup),
    d_venc: safeText(d.dVenc),
    v_dup: safeNum(d.vDup),
  }));

  return { header, items, payments, duplicatas };
}

export const CLASSE_TO_CLASSIFICACAO = {
  'Compra': 'entrada',
  'Recebimento': 'entrada',
  'Aquisição de Serviço': 'entrada',
  'Bonificação Recebida': 'entrada',
  'Recebimento de Devolução': 'entrada',
  'Recebimento de Transferência': 'entrada',
  'Venda': 'saida',
  'Saída': 'saida',
  'Prestação de Serviço': 'saida',
  'Remessa': 'saida',
  'Retorno': 'saida',
  'Bonificação para Clientes': 'bonificacao',
  'Envio': 'saida',
  'Envio de Transferência': 'saida',
  'Devolução de Venda': 'devolucao',
  'Devolução de Compra': 'devolucao_compra',
  'Envio de Devolução': 'devolucao_compra',
  'Envio Simbólico': 'envio_simbolico',
  'Retorno Simbólico': 'retorno_simbolico',
};

export function formatCfopForLookup(cfop) {
  const digits = (cfop || '').toString().replace(/\D/g, '');
  if (digits.length >= 2) {
    return digits[0] + '.' + digits.substring(1);
  }
  return digits;
}

export async function loadClassificacaoFiscalCache(dbConn) {
  const cfopMap = new Map();
  try {
    const result = await dbConn.query('SELECT cfop, classe_emitente, classe_destinatario FROM classificacao_fiscal');
    for (const row of result.rows) {
      const digitsOnly = (row.cfop || '').replace(/\D/g, '');
      cfopMap.set(digitsOnly, {
        classe_emitente: row.classe_emitente,
        classe_destinatario: row.classe_destinatario,
      });
    }
  } catch (err) {
    console.warn('Could not load classificacao_fiscal cache:', err.message);
  }
  return { cfopMap };
}

export function classificarPorCfop(cfop, emitIsEmpresa, destIsEmpresa, cfopCache) {
  const digits = (cfop || '').toString().replace(/\D/g, '');
  if (!digits) return null;
  const entry = cfopCache.cfopMap.get(digits);
  if (!entry) return null;
  let classe = null;
  if (emitIsEmpresa) {
    classe = entry.classe_emitente;
  } else if (destIsEmpresa) {
    classe = entry.classe_destinatario;
  }
  if (!classe) return null;
  return CLASSE_TO_CLASSIFICACAO[classe] || null;
}

export async function autoRegisterSupplierItems(empresaId, header, items, clientConn) {
  try {
    const db = clientConn || pool;
    const digits = (header.emit_cnpj || '').replace(/\D/g, '').padStart(14, '0');
    const formattedCnpj = digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');

    const fornResult = await db.query(
      `SELECT id, tipo FROM fornecedores WHERE empresa_id = $1 AND cnpj = $2 LIMIT 1`,
      [empresaId, formattedCnpj]
    );
    if (fornResult.rows.length === 0) return;
    const fornecedor = fornResult.rows[0];
    if (fornecedor.tipo !== 'Mercadoria para Revenda') return;

    const supplierId = fornecedor.id;
    const now = new Date().toISOString();

    for (const item of items) {
      const cProd = item.c_prod;
      if (!cProd) continue;

      const rawEan = item.c_ean;
      const supplierEan = (rawEan && rawEan !== 'SEM GTIN' && rawEan.trim() !== '') ? rawEan : null;

      const existingItem = await db.query(
        `SELECT id, supplier_description, supplier_ean FROM item_fornecedor WHERE supplier_id = $1 AND supplier_item_code = $2 AND empresa_id = $3 LIMIT 1`,
        [supplierId, cProd, empresaId]
      );

      if (existingItem.rows.length > 0) {
        const existing = existingItem.rows[0];
        const updates = [];
        const vals = [];
        let idx = 1;
        if (item.x_prod && item.x_prod !== existing.supplier_description) {
          updates.push(`supplier_description = $${idx++}`);
          vals.push(item.x_prod);
        }
        if (supplierEan && supplierEan !== existing.supplier_ean) {
          updates.push(`supplier_ean = $${idx++}`);
          vals.push(supplierEan);
        }
        if (updates.length > 0) {
          updates.push(`updated_at = $${idx++}`);
          vals.push(now);
          vals.push(existing.id);
          await db.query(
            `UPDATE item_fornecedor SET ${updates.join(', ')} WHERE id = $${idx}`,
            vals
          );
        }
      } else {
        const itemId = uuidv4();
        let productId = null;
        let status = 'vincular';

        if (supplierEan) {
          const prodMatch = await db.query(
            `SELECT id FROM produtos WHERE empresa_id = $1 AND (ean1 = $2 OR ean2 = $2) AND ativo = true LIMIT 1`,
            [empresaId, supplierEan]
          );
          if (prodMatch.rows.length > 0) {
            productId = prodMatch.rows[0].id;
            status = 'vinculado';
          }
        }

        await db.query(
          `INSERT INTO item_fornecedor (id, empresa_id, supplier_id, product_id, supplier_item_code, supplier_ean, supplier_description, unidade_fornecedor, fator_conversao, ativo, status, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
          [itemId, empresaId, supplierId, productId, cProd, supplierEan, item.x_prod || null, item.u_com || null, 1, true, status, now, now]
        );
      }
    }
  } catch (err) {
    console.error('Auto-register supplier items error:', err.message);
  }
}

export async function autoRegisterSupplierFromNFe(empresaId, header, clientConn, empresaCnpjClean, empresaCpfClean) {
  const emitCnpj = (header.emit_cnpj || '').replace(/\D/g, '');
  const emitCpf = (header.emit_cpf || '').replace(/\D/g, '');
  const cpfCnpj = emitCnpj || emitCpf;
  if (!cpfCnpj) return null;

  if ((empresaCnpjClean && emitCnpj === empresaCnpjClean) || (empresaCpfClean && emitCpf === empresaCpfClean)) return null;

  const db = clientConn || pool;

  const existing = await db.query(
    `SELECT id FROM contatos WHERE empresa_id = $1 AND REGEXP_REPLACE(cpf_cnpj, '[^0-9]', '', 'g') = $2 LIMIT 1`,
    [empresaId, cpfCnpj]
  );

  if (existing.rows.length > 0) return existing.rows[0].id;

  const nome = header.emit_x_fant || header.emit_x_nome || 'Fornecedor sem nome';
  const formattedCpfCnpj = emitCnpj
    ? emitCnpj.padStart(14, '0').replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
    : emitCpf.padStart(11, '0').replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');

  const now = new Date().toISOString();

  const { rows: insertedContato } = await db.query(
    `INSERT INTO contatos (id, empresa_id, nome, cpf_cnpj, tipo, is_fornecedor, is_cliente, inscricao_estadual, uf, telefone, email, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (empresa_id, cpf_cnpj) WHERE cpf_cnpj IS NOT NULL AND cpf_cnpj != '' DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [
      uuidv4(),
      empresaId,
      nome,
      formattedCpfCnpj,
      emitCnpj ? 'juridica' : 'fisica',
      true,
      false,
      header.emit_ie || null,
      header.emit_uf || null,
      header.emit_fone || null,
      null,
      now,
      now
    ]
  );
  const contatoId = insertedContato[0].id;

  const fornId = uuidv4();
  await db.query(
    `INSERT INTO fornecedores (id, empresa_id, cnpj, cnpj_digits, razao_social, nome_fantasia, ie, estado, pais, ativo, tipo, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (empresa_id, cnpj) DO NOTHING`,
    [
      fornId,
      empresaId,
      formattedCpfCnpj,
      (formattedCpfCnpj || '').replace(/\D/g, ''),
      header.emit_x_nome || nome,
      header.emit_x_fant || null,
      header.emit_ie || null,
      header.emit_uf || null,
      'Brasil',
      true,
      emitCnpj ? 'Nacional' : 'Nacional',
      now,
      now
    ]
  );

  return contatoId;
}

import nfeImportRouter from './nfe-import.js';
import nfeStatusRouter from './nfe-status.js';
import nfeActionsRouter from './nfe-actions.js';

router.use(nfeImportRouter);
router.use(nfeStatusRouter);
router.use(nfeActionsRouter);

router.get('/nfe', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, classificacao, data_inicio, data_fim, _limit: limitParam, _page: pageParam, _sort, search, _year, _month, fornecedor_tipo, tag_status, nao_lancado, serie, nnf, canal_venda } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id é obrigatório' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const idsOnly = req.query.ids_only === 'true';
    const requested = parseInt(limitParam, 10) || 50;
    const limit = idsOnly ? Math.min(requested, 99999) : requested;
    const page = parseInt(pageParam, 10) || 1;
    const offset = (page - 1) * limit;
    const sort = _sort || '-dh_emi';
    const desc = typeof sort === 'string' && sort.startsWith('-');
    const column = desc ? sort.slice(1) : sort;
    if (!ALLOWED_COLUMNS.notas_fiscais.includes(column) || limit < 1 || page < 1 || !Number.isSafeInteger(offset)) {
      return res.status(400).json({ error: 'Ordenação ou paginação inválida.' });
    }
    const direction = desc ? 'DESC' : 'ASC';

    const conditions = ['nf.empresa_id = $1'];
    const values = [empresa_id];
    let idx = 2;

    if (classificacao) {
      const classValues = classificacao.split(',').map(c => c.trim()).filter(Boolean);
      if (classValues.length === 1) {
        conditions.push(`nf.classificacao = $${idx}`);
        values.push(classValues[0]);
        idx++;
      } else if (classValues.length > 1) {
        const placeholders = classValues.map((_, i) => `$${idx + i}`).join(', ');
        conditions.push(`nf.classificacao IN (${placeholders})`);
        values.push(...classValues);
        idx += classValues.length;
      }
    }
    if (data_inicio) {
      conditions.push(`(nf.dh_emi AT TIME ZONE 'America/Sao_Paulo') >= $${idx}`);
      values.push(data_inicio);
      idx++;
    }
    if (data_fim) {
      conditions.push(`(nf.dh_emi AT TIME ZONE 'America/Sao_Paulo') <= $${idx}`);
      values.push(data_fim);
      idx++;
    }
    if (search) {
      conditions.push(`(nf.emit_x_nome ILIKE $${idx} OR nf.dest_x_nome ILIKE $${idx} OR nf.nnf ILIKE $${idx} OR nf.chave_acesso ILIKE $${idx} OR nf.id IN (SELECT nfi.nota_fiscal_id FROM notas_fiscais_itens nfi WHERE nfi.nota_fiscal_id = nf.id AND (nfi.x_prod ILIKE $${idx} OR nfi.c_prod ILIKE $${idx})))`);
      values.push(`%${search}%`);
      idx++;
    }
    if (_year) {
      conditions.push(`(nf.dh_emi AT TIME ZONE 'America/Sao_Paulo') >= $${idx} AND (nf.dh_emi AT TIME ZONE 'America/Sao_Paulo') < $${idx + 1}`);
      const yr = parseInt(_year, 10);
      if (_month && parseInt(_month, 10) > 0) {
        const mo = parseInt(_month, 10);
        values.push(`${yr}-${String(mo).padStart(2, '0')}-01`);
        const nextMo = mo === 12 ? 1 : mo + 1;
        const nextYr = mo === 12 ? yr + 1 : yr;
        values.push(`${nextYr}-${String(nextMo).padStart(2, '0')}-01`);
      } else {
        values.push(`${yr}-01-01`);
        values.push(`${yr + 1}-01-01`);
      }
      idx += 2;
    } else if (_month && parseInt(_month, 10) > 0) {
      conditions.push(`EXTRACT(MONTH FROM (nf.dh_emi AT TIME ZONE 'America/Sao_Paulo')) = $${idx}`);
      values.push(parseInt(_month, 10));
      idx++;
    }
    if (fornecedor_tipo) {
      conditions.push(`nf.tipo_fornecedor = $${idx}`);
      values.push(fornecedor_tipo);
      idx++;
    }
    if (tag_status) {
      if (tag_status === 'Aguarda') {
        conditions.push(`(nf.tag_status IS NULL OR nf.tag_status = 'Aguarda')`);
      } else {
        conditions.push(`nf.tag_status = $${idx}`);
        values.push(tag_status);
        idx++;
      }
    }
    if (nao_lancado === 'true') {
      conditions.push(`nf.id NOT IN (SELECT DISTINCT nota_fiscal_id FROM lancamentos WHERE nota_fiscal_id IS NOT NULL)`);
    }
    if (serie) {
      conditions.push(`nf.serie = $${idx}`);
      values.push(serie);
      idx++;
    }
    if (nnf) {
      conditions.push(`nf.nnf = $${idx}`);
      values.push(nnf);
      idx++;
    }
    if (canal_venda) {
      if (canal_venda === '__sem_canal__') {
        conditions.push(`nf.canal_venda IS NULL`);
      } else {
        conditions.push(`nf.canal_venda = $${idx}`);
        values.push(canal_venda);
        idx++;
      }
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    // A seleção em lote só precisa dos IDs. Use o mesmo filtro e desempate
    // da listagem e conte todas as correspondências, até em uma página vazia.
    if (idsOnly) {
      const { rows: [result] } = await pool.query(
        `WITH filtradas AS (
           SELECT nf.id, nf."${column}" AS ordem FROM notas_fiscais nf ${whereClause}
         ), pagina AS (
           SELECT id FROM filtradas ORDER BY ordem ${direction}, id LIMIT $${idx} OFFSET $${idx + 1}
         )
         SELECT (SELECT COUNT(*)::int FROM filtradas) AS total, COALESCE(json_agg(id), '[]') AS ids
         FROM pagina`,
        [...values, limit, offset]
      );
      return res.json({ ...result, page, limit, totalPages: Math.ceil(result.total / limit) });
    }

    const countSql = `SELECT COUNT(*) as total, 
      COALESCE(SUM(CASE WHEN nf.classificacao = 'entrada' THEN nf.total_vnf ELSE 0 END), 0) as total_entrada, 
      COALESCE(SUM(CASE WHEN nf.classificacao = 'saida' THEN nf.total_vnf ELSE 0 END), 0) as total_saida, 
      COALESCE(SUM(CASE WHEN nf.classificacao = 'devolucao' THEN nf.total_vnf ELSE 0 END), 0) as total_devolucao, 
      COALESCE(SUM(CASE WHEN nf.classificacao = 'devolucao_compra' THEN nf.total_vnf ELSE 0 END), 0) as total_devolucao_compra, 
      COALESCE(SUM(CASE WHEN nf.classificacao = 'retorno_simbolico' THEN nf.total_vnf ELSE 0 END), 0) as total_retorno_simbolico, 
      COALESCE(SUM(CASE WHEN nf.classificacao = 'envio_simbolico' THEN nf.total_vnf ELSE 0 END), 0) as total_envio_simbolico 
      FROM notas_fiscais nf ${whereClause}`;
    const countResult = await pool.query(countSql, values);
    const total = parseInt(countResult.rows[0].total, 10);
    const totalEntrada = parseFloat(countResult.rows[0].total_entrada);
    const totalSaida = parseFloat(countResult.rows[0].total_saida);
    const totalDevolucao = parseFloat(countResult.rows[0].total_devolucao);
    const totalDevolucaoCompra = parseFloat(countResult.rows[0].total_devolucao_compra);
    const totalRetornoSimbolico = parseFloat(countResult.rows[0].total_retorno_simbolico);
    const totalEnvioSimbolico = parseFloat(countResult.rows[0].total_envio_simbolico);

    let sql = `SELECT nf.id, nf.empresa_id, nf.chave_acesso, nf.classificacao, nf.nat_op, nf.serie, nf.nnf, 
      nf.dh_emi, nf.tp_nf, nf.fin_nfe, nf.emit_cnpj, nf.emit_x_nome, nf.emit_x_fant, nf.emit_uf, 
      nf.dest_cnpj, nf.dest_x_nome, nf.dest_uf, nf.total_vnf, nf.total_vprod, nf.nfe_ref,
      nf.total_vbc, nf.total_vicms, nf.total_vicms_deson, nf.total_vfcp, nf.total_vbcst, nf.total_vst,
      nf.total_vfcpst, nf.total_vfcpst_ret, nf.total_vfrete, nf.total_vseg, nf.total_vdesc,
      nf.total_vii, nf.total_vipi, nf.total_vipi_devol, nf.total_vpis, nf.total_vcofins, nf.total_voutro,
      nf.total_vbc_ibscbs, nf.total_vdif_ibs_uf, nf.total_vdevtrib_ibs_uf, nf.total_vibs_uf,
      nf.total_vdif_ibs_mun, nf.total_vdevtrib_ibs_mun, nf.total_vibs_mun, nf.total_vibs,
      nf.total_vcred_pres_ibs, nf.total_vcred_pres_cond_sus_ibs,
      nf.total_vdif_cbs, nf.total_vdevtrib_cbs, nf.total_vcbs,
      nf.total_vcred_pres_cbs, nf.total_vcred_pres_cond_sus_cbs, nf.total_vnf_tot,
      nf.mod_frete, nf.transp_cnpj, nf.transp_cpf, nf.transp_x_nome, nf.transp_ie,
      nf.transp_x_ender, nf.transp_x_mun, nf.transp_uf, nf.transp_cod_antt,
      nf.transp_placa, nf.transp_placa_uf, nf.transp_q_vol, nf.transp_esp,
      nf.transp_marca, nf.transp_n_vol, nf.transp_peso_l, nf.transp_peso_b,
      nf.inf_cpl, nf.fat_n_fat, nf.fat_v_orig, nf.fat_v_desc, nf.fat_v_liq,
      nf.tag_status, nf.canal_venda,
      nf.tipo_fornecedor as fornecedor_tipo,
      (SELECT STRING_AGG(DISTINCT nfi_cfop.cfop, ', ' ORDER BY nfi_cfop.cfop) FROM notas_fiscais_itens nfi_cfop WHERE nfi_cfop.nota_fiscal_id = nf.id AND nfi_cfop.cfop IS NOT NULL AND nfi_cfop.cfop != '') as cfop,
      CASE WHEN nf.tipo_fornecedor = 'Mercadoria para Revenda' THEN 
        (SELECT COUNT(*) FROM notas_fiscais_itens nfi2 WHERE nfi2.nota_fiscal_id = nf.id AND nfi2.c_prod IS NOT NULL AND nfi2.c_prod != '') > 0
        AND NOT EXISTS(
          SELECT 1 FROM notas_fiscais_itens nfi2 
          WHERE nfi2.nota_fiscal_id = nf.id 
          AND nfi2.c_prod IS NOT NULL AND nfi2.c_prod != ''
          AND NOT EXISTS(
            SELECT 1 FROM item_fornecedor ifn 
            JOIN fornecedores f2 ON f2.id = ifn.supplier_id 
            WHERE f2.empresa_id = nf.empresa_id 
            AND f2.cnpj_digits = nf.emit_cnpj_digits
            AND ifn.supplier_item_code = nfi2.c_prod
            AND ifn.empresa_id = nf.empresa_id
            AND ifn.product_id IS NOT NULL
          )
        )
      ELSE NULL END as vinculo_processado
      , CASE WHEN nf.classificacao IN ('saida', 'devolucao', 'bonificacao', 'envio_simbolico', 'retorno_simbolico') THEN
        (SELECT COUNT(*) FROM notas_fiscais_itens nfi3 WHERE nfi3.nota_fiscal_id = nf.id AND nfi3.c_prod IS NOT NULL AND nfi3.c_prod != '') > 0
        AND NOT EXISTS(
          SELECT 1 FROM notas_fiscais_itens nfi3
          WHERE nfi3.nota_fiscal_id = nf.id
          AND nfi3.c_prod IS NOT NULL AND nfi3.c_prod != ''
          AND (nfi3.sku_vinculado IS NULL OR nfi3.sku_vinculado = '')
        )
      ELSE NULL END as depara_processado
      , CASE WHEN nf.classificacao IN ('saida', 'devolucao', 'bonificacao', 'envio_simbolico', 'retorno_simbolico') THEN
        EXISTS(
          SELECT 1 FROM notas_fiscais_itens nfi4
          JOIN nf_series ns2 ON ns2.empresa_id = nf.empresa_id AND ns2.serie = nf.serie
          JOIN produto_sku_canal psc2 ON psc2.empresa_id = nf.empresa_id AND psc2.serie_id = ns2.id AND UPPER(TRIM(psc2.codigo_canal)) = UPPER(TRIM(nfi4.c_prod))
          JOIN produtos p2 ON p2.id = psc2.produto_id AND p2.tipo = 'KIT'
          WHERE nfi4.nota_fiscal_id = nf.id AND nfi4.c_prod IS NOT NULL AND nfi4.c_prod != ''
        )
      ELSE false END as has_kit
      FROM notas_fiscais nf ${whereClause}`;

    sql += ` ORDER BY nf."${column}" ${direction}, nf.id LIMIT $${idx} OFFSET $${idx + 1}`;
    const { rows } = await pool.query(sql, [...values, limit, offset]);
    res.json({
      data: rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      total_entrada: totalEntrada,
      total_saida: totalSaida,
      total_devolucao: totalDevolucao,
      total_devolucao_compra: totalDevolucaoCompra,
      total_retorno_simbolico: totalRetornoSimbolico,
      total_envio_simbolico: totalEnvioSimbolico,
    });
  } catch (err) {
    console.error('GET NF-e error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe/:id/itens', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const nota = await pool.query('SELECT empresa_id, emit_cnpj, emit_cpf FROM notas_fiscais WHERE id = $1', [id]);
    if (nota.rows.length === 0) return res.status(404).json({ error: 'Nota fiscal não encontrada' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nota.rows[0].empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const emitCnpj = (nota.rows[0].emit_cnpj || nota.rows[0].emit_cpf || '').replace(/\D/g, '').padStart(14, '0');
    const empresaId = nota.rows[0].empresa_id;

    const notaInfo = await pool.query('SELECT serie FROM notas_fiscais WHERE id = $1', [id]);
    const notaSerie = notaInfo.rows[0]?.serie || '';
    
    const { rows } = await pool.query(`
      SELECT nfi.*, 
        ifn.product_id as vinculo_product_id,
        ifn.status as vinculo_status,
        COALESCE(p.sku, p_depara.sku) as vinculo_sku,
        ifn.fator_conversao as vinculo_fator,
        ifn.fator_tipo as vinculo_fator_tipo,
        nfi.q_com_convertida,
        nfi.v_un_com_convertido,
        nfi.sku_vinculado,
        COALESCE(p.nome, p_depara.nome) as vinculo_produto_nome,
        COALESCE(p.tipo, p_depara.tipo) as vinculo_produto_tipo
      FROM notas_fiscais_itens nfi
      LEFT JOIN fornecedores f ON f.cnpj_digits = $2 AND f.empresa_id = $3
      LEFT JOIN item_fornecedor ifn ON ifn.supplier_item_code = nfi.c_prod AND ifn.supplier_id = f.id AND ifn.empresa_id = $3
      LEFT JOIN produtos p ON p.id = ifn.product_id
      LEFT JOIN nf_series ns ON ns.empresa_id = $3 AND ns.serie = $4
      LEFT JOIN produto_sku_canal psc ON psc.empresa_id = $3 AND psc.serie_id = ns.id AND UPPER(TRIM(psc.codigo_canal)) = UPPER(TRIM(nfi.c_prod))
      LEFT JOIN produtos p_depara ON p_depara.id = psc.produto_id
      WHERE nfi.nota_fiscal_id = $1
      ORDER BY nfi.n_item
    `, [id, emitCnpj, empresaId, notaSerie]);
    res.json(rows);
  } catch (err) {
    console.error('GET NF-e itens error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.put('/nfe/itens/:itemId', authMiddleware, async (req, res) => {
  try {
    const { itemId } = req.params;
    const { c_prod } = req.body;

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (allowedIds.length === 0) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const item = await pool.query('SELECT * FROM notas_fiscais_itens WHERE id = $1', [itemId]);
    if (item.rows.length === 0) {
      return res.status(404).json({ error: 'Item não encontrado' });
    }
    if (!allowedIds.includes(item.rows[0].empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const { rows } = await pool.query(
      'UPDATE notas_fiscais_itens SET c_prod = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [c_prod, itemId]
    );
    res.json(rows[0]);
  } catch (err) {
    console.error('PUT NF-e item error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe/:id/pagamentos', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const nota = await pool.query('SELECT empresa_id FROM notas_fiscais WHERE id = $1', [id]);
    if (nota.rows.length === 0) return res.status(404).json({ error: 'Nota fiscal não encontrada' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nota.rows[0].empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const { rows } = await pool.query('SELECT * FROM notas_fiscais_pagamentos WHERE nota_fiscal_id = $1', [id]);
    res.json(rows);
  } catch (err) {
    console.error('GET NF-e pagamentos error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe/:id/duplicatas', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    const nota = await pool.query('SELECT empresa_id FROM notas_fiscais WHERE id = $1', [id]);
    if (!nota.rows.length || !allowedIds.includes(nota.rows[0].empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows } = await pool.query('SELECT * FROM notas_fiscais_duplicatas WHERE nota_fiscal_id = $1 ORDER BY d_venc ASC, n_dup ASC', [id]);
    res.json(rows);
  } catch (err) {
    console.error('GET NF-e duplicatas error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe/:id/referencias', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const notaResult = await pool.query('SELECT id, empresa_id, chave_acesso, nfe_ref FROM notas_fiscais WHERE id = $1', [id]);
    if (notaResult.rows.length === 0) return res.status(404).json({ error: 'Nota fiscal não encontrada' });

    const nota = notaResult.rows[0];
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nota.empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const selectFields = 'id, nnf, serie, emit_x_nome, dest_x_nome, dh_emi, total_vnf, classificacao, nat_op, chave_acesso';

    let referenciaDe = [];
    const nfeRefChaves = [];
    if (nota.nfe_ref) {
      const chaves = nota.nfe_ref.split(',').map(c => c.trim()).filter(Boolean);
      nfeRefChaves.push(...chaves);
      if (chaves.length > 0) {
        const placeholders = chaves.map((_, i) => `$${i + 1}`).join(', ');
        const result = await pool.query(
          `SELECT ${selectFields} FROM notas_fiscais WHERE chave_acesso IN (${placeholders}) AND empresa_id = $${chaves.length + 1}`,
          [...chaves, nota.empresa_id]
        );
        referenciaDe = result.rows;
      }
    }

    const referenciadaPorResult = await pool.query(
      `SELECT ${selectFields}, nfe_ref FROM notas_fiscais WHERE nfe_ref LIKE $1 AND empresa_id = $2 AND id != $3`,
      [`%${nota.chave_acesso}%`, nota.empresa_id, nota.id]
    );
    const referenciadaPor = referenciadaPorResult.rows;

    const chavesNaoImportadas = nfeRefChaves.filter(
      chave => !referenciaDe.some(n => n.chave_acesso === chave)
    );

    res.json({
      referencia_de: referenciaDe,
      referenciada_por: referenciadaPor,
      chaves_nao_importadas: chavesNaoImportadas,
    });
  } catch (err) {
    console.error('GET NF-e referencias error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe/:id/lancamentos', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    const { rows } = await pool.query(
      `SELECT l.*, c.nome as conta_nome FROM lancamentos l LEFT JOIN contas c ON l.conta_id = c.id WHERE l.nota_fiscal_id = $1 AND l.empresa_id = ANY($2) ORDER BY l.parcela_atual ASC`,
      [id, empresaIds]
    );
    res.json(rows);
  } catch (err) {
    console.error('GET NF-e lancamentos error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe/:id/ctes', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const nfe = await pool.query('SELECT empresa_id, chave_acesso FROM notas_fiscais WHERE id = $1', [id]);
    if (nfe.rows.length === 0) return res.status(404).json({ error: 'NF-e não encontrada' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nfe.rows[0].empresa_id)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const result = await pool.query(
      `SELECT c.id, c.numero, c.serie, c.dh_emi, c.emit_nome, c.v_total_prestacao, c.chave_acesso
       FROM ctes c
       INNER JOIN cte_nfe_refs r ON r.cte_id = c.id
       WHERE (r.nfe_id = $1 OR r.chave_nfe = $2)
       ORDER BY c.dh_emi DESC`,
      [id, nfe.rows[0].chave_acesso]
    );

    res.json(result.rows);
  } catch (err) {
    console.error('GET NF-e CT-es error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
