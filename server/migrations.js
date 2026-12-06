import { pool } from './utils/db.js';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import XLSX from 'xlsx';
import { getCockpitCanaisSchemaStatements } from './services/cockpit-canais/schema.js';
import { getOpenFinanceSchemaStatements } from './services/openfinance/schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function ensureUpdatedAtColumns() {
  const tables = [
    'bancos', 'cartoes_credito', 'categorias', 'centros_custo', 'contas',
    'contatos', 'credito_rotativo', 'dre_estrutura', 'empresas', 'emprestimos',
    'faturas', 'feriados', 'historico_importacao_ofx', 'lancamentos',
    'movimentacoes_rotativo', 'patrimonio_ativos', 'patrimonio_depreciacao',
    'regras_ofx', 'tags', 'user_empresas', 'users',
    'finimp', 'finimp_movimentacoes',
    'notas_fiscais', 'notas_fiscais_itens', 'notas_fiscais_pagamentos', 'notas_fiscais_duplicatas', 'notas_servico', 'ctes',
    'fornecedores', 'produtos', 'item_fornecedor',
    'estoque_depositos', 'estoque_saldos', 'estoque_movimentacoes', 'estoque_fechamentos',
    'estoque_perda_documentos',
    'estoque_inventarios', 'estoque_inventario_itens',
    'nf_series', 'produto_sku_canal',
    'das_simples',
    'parcelamento_simples', 'parcelamento_simples_debitos', 'parcelamento_simples_parcelas'
  ];
  for (const table of tables) {
    await pool.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ`).catch(() => {});
  }
  await pool.query(`ALTER TABLE "credito_rotativo" ADD COLUMN IF NOT EXISTS categoria_id TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "credito_rotativo" ADD COLUMN IF NOT EXISTS centro_custo_id TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "empresas" ADD COLUMN IF NOT EXISTS rotativo_categorias_padrao JSONB DEFAULT '{}'`).catch(() => {});
  await pool.query(`ALTER TABLE "empresas" ADD COLUMN IF NOT EXISTS finimp_categorias_padrao JSONB DEFAULT '{}'`).catch(() => {});
  await pool.query(`ALTER TABLE "empresas" ADD COLUMN IF NOT EXISTS nfe_contas_pagar_padrao JSONB DEFAULT '{}'`).catch(() => {});
  await pool.query(`ALTER TABLE "regras_ofx" ADD COLUMN IF NOT EXISTS nome TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "regras_ofx" ADD COLUMN IF NOT EXISTS campo_memo TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "regras_ofx" ADD COLUMN IF NOT EXISTS conta_id TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "contas" ADD COLUMN IF NOT EXISTS conta_padrao BOOLEAN DEFAULT FALSE`).catch(() => {});
  await pool.query(`ALTER TABLE "empresas" ADD COLUMN IF NOT EXISTS categoria_cmv_id TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "lancamentos" ADD COLUMN IF NOT EXISTS nota_fiscal_id TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "lancamentos" ADD COLUMN IF NOT EXISTS estoque_fechamento_id TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "lancamentos" ADD COLUMN IF NOT EXISTS duplicata_id TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "item_fornecedor" ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'vincular'`).catch(() => {});
  await pool.query(`ALTER TABLE "item_fornecedor" ALTER COLUMN product_id DROP NOT NULL`).catch(err => console.warn('Migration warning (DROP NOT NULL):', err.message));
  await pool.query(`ALTER TABLE "item_fornecedor" ADD COLUMN IF NOT EXISTS fator_tipo VARCHAR(20) DEFAULT 'multiplicar'`).catch(() => {});
  await pool.query(`ALTER TABLE "notas_fiscais_itens" ADD COLUMN IF NOT EXISTS q_com_convertida NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE "notas_fiscais_itens" ADD COLUMN IF NOT EXISTS v_un_com_convertido NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE "notas_fiscais_itens" ADD COLUMN IF NOT EXISTS sku_vinculado TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "notas_fiscais_itens" ADD COLUMN IF NOT EXISTS fator_conversao_aplicado NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE "notas_fiscais_itens" ADD COLUMN IF NOT EXISTS fator_tipo_aplicado VARCHAR(20)`).catch(() => {});
  await pool.query(`ALTER TABLE patrimonio_ativos ADD COLUMN IF NOT EXISTS nota_fiscal_id TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE patrimonio_ativos ADD COLUMN IF NOT EXISTS nota_fiscal_item_num INTEGER`).catch(() => {});
  await pool.query(`ALTER TABLE nf_series ADD COLUMN IF NOT EXISTS categoria_receita_id TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE "lancamentos" ADD COLUMN IF NOT EXISTS parcelamento_simples_id TEXT`).catch(() => {});
}

async function ensureNFeTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notas_fiscais (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      chave_acesso TEXT NOT NULL,
      classificacao TEXT,
      cuf TEXT, cnf TEXT, nat_op TEXT, mod TEXT, serie TEXT, nnf TEXT,
      dh_emi TIMESTAMPTZ, tp_nf TEXT, id_dest TEXT, c_mun_fg TEXT,
      c_mun_fg_ibs TEXT, tp_emis TEXT, cdv TEXT, fin_nfe TEXT,
      emit_cnpj TEXT, emit_cpf TEXT, emit_x_nome TEXT, emit_x_fant TEXT,
      emit_uf TEXT, emit_c_pais TEXT, emit_fone TEXT, emit_ie TEXT, emit_crt TEXT,
      dest_cnpj TEXT, dest_cpf TEXT, dest_x_nome TEXT, dest_uf TEXT,
      dest_c_pais TEXT, dest_x_pais TEXT, dest_fone TEXT, dest_email TEXT,
      dest_ie TEXT, dest_ind_ie_dest TEXT,
      total_vbc NUMERIC, total_vicms NUMERIC, total_vicms_deson NUMERIC,
      total_vfcp NUMERIC, total_vbcst NUMERIC, total_vst NUMERIC,
      total_vfcpst NUMERIC, total_vfcpst_ret NUMERIC,
      total_vprod NUMERIC, total_vfrete NUMERIC, total_vseg NUMERIC,
      total_vdesc NUMERIC, total_vii NUMERIC, total_vipi NUMERIC,
      total_vipi_devol NUMERIC, total_vpis NUMERIC, total_vcofins NUMERIC,
      total_voutro NUMERIC, total_vnf NUMERIC,
      total_vbc_ibscbs NUMERIC,
      total_vdif_ibs_uf NUMERIC, total_vdevtrib_ibs_uf NUMERIC, total_vibs_uf NUMERIC,
      total_vdif_ibs_mun NUMERIC, total_vdevtrib_ibs_mun NUMERIC, total_vibs_mun NUMERIC,
      total_vibs NUMERIC, total_vcred_pres_ibs NUMERIC, total_vcred_pres_cond_sus_ibs NUMERIC,
      total_vdif_cbs NUMERIC, total_vdevtrib_cbs NUMERIC, total_vcbs NUMERIC,
      total_vcred_pres_cbs NUMERIC, total_vcred_pres_cond_sus_cbs NUMERIC,
      total_vnf_tot NUMERIC,
      mod_frete TEXT,
      transp_cnpj TEXT, transp_cpf TEXT, transp_x_nome TEXT, transp_ie TEXT,
      transp_x_ender TEXT, transp_x_mun TEXT, transp_uf TEXT,
      transp_cod_antt TEXT, transp_placa TEXT, transp_placa_uf TEXT,
      transp_q_vol NUMERIC, transp_esp TEXT, transp_marca TEXT, transp_n_vol TEXT,
      transp_peso_l NUMERIC, transp_peso_b NUMERIC,
      inf_cpl TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(empresa_id, chave_acesso)
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notas_fiscais_itens (
      id TEXT PRIMARY KEY,
      nota_fiscal_id TEXT NOT NULL REFERENCES notas_fiscais(id) ON DELETE CASCADE,
      empresa_id TEXT NOT NULL,
      n_item INTEGER,
      c_prod TEXT, c_ean TEXT, x_prod TEXT, ncm TEXT, cfop TEXT,
      u_com TEXT, q_com NUMERIC, v_un_com NUMERIC, v_prod NUMERIC,
      cest TEXT, v_desc NUMERIC, v_frete NUMERIC, v_seg NUMERIC, v_outro NUMERIC,
      c_ean_trib TEXT, u_trib TEXT, q_trib NUMERIC, v_un_trib NUMERIC,
      ind_tot TEXT,
      icms_orig TEXT, icms_cst TEXT, icms_mod_bc TEXT, icms_vbc NUMERIC,
      icms_picms NUMERIC, icms_vicms NUMERIC,
      icms_pred_bc NUMERIC, icms_vicms_deson NUMERIC, icms_pmvast NUMERIC, icms_mod_bcst TEXT, icms_pred_bcst NUMERIC,
      ipi_c_enq TEXT, ipi_cst TEXT,
      ipi_vipi NUMERIC, icms_vbcst NUMERIC, icms_pst NUMERIC, icms_vst NUMERIC,
      ipi_vbc NUMERIC, ipi_pipi NUMERIC,
      pis_cst TEXT, pis_vbc NUMERIC, pis_ppis NUMERIC, pis_vpis NUMERIC,
      cofins_cst TEXT, cofins_vbc NUMERIC, cofins_pcofins NUMERIC, cofins_vcofins NUMERIC,
      ibscbs_cst TEXT, ibscbs_c_class_trib TEXT,
      ibscbs_vbc NUMERIC, ibscbs_pibs_uf NUMERIC, ibscbs_vibs_uf NUMERIC,
      ibscbs_pibs_mun NUMERIC, ibscbs_vibs_mun NUMERIC, ibscbs_vibs NUMERIC,
      ibscbs_pcbs NUMERIC, ibscbs_vcbs NUMERIC,
      ibscbs_vcred_pres NUMERIC, ibscbs_vcred_pres_cond_sus NUMERIC,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notas_fiscais_pagamentos (
      id TEXT PRIMARY KEY,
      nota_fiscal_id TEXT NOT NULL REFERENCES notas_fiscais(id) ON DELETE CASCADE,
      empresa_id TEXT NOT NULL,
      ind_pag TEXT,
      t_pag TEXT,
      x_pag TEXT,
      v_pag NUMERIC,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ
    );
  `);
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS nfe_ref TEXT`).catch(() => {});

  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nf_empresa_classificacao_dhemi ON notas_fiscais (empresa_id, classificacao, dh_emi DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nf_empresa_dhemi ON notas_fiscais (empresa_id, dh_emi DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nf_emit_cnpj ON notas_fiscais (emit_cnpj)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nf_dest_cnpj ON notas_fiscais (dest_cnpj)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nf_empresa_emit_xnome ON notas_fiscais (empresa_id, emit_x_nome)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nf_empresa_nnf ON notas_fiscais (empresa_id, nnf)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nfi_nota_fiscal_id ON notas_fiscais_itens (nota_fiscal_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nfi_nota_nitem ON notas_fiscais_itens (nota_fiscal_id, n_item)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nfp_nota_fiscal_id ON notas_fiscais_pagamentos (nota_fiscal_id)`).catch(() => {});
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notas_fiscais_duplicatas (
      id TEXT PRIMARY KEY,
      nota_fiscal_id TEXT NOT NULL REFERENCES notas_fiscais(id) ON DELETE CASCADE,
      empresa_id TEXT NOT NULL,
      n_dup TEXT,
      d_venc TEXT,
      v_dup NUMERIC,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nfd_nota_fiscal_id ON notas_fiscais_duplicatas (nota_fiscal_id)`).catch(() => {});

  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS emit_cnpj_digits VARCHAR(14)`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS tipo_fornecedor VARCHAR(100)`).catch(() => {});

  await pool.query(`UPDATE notas_fiscais SET emit_cnpj_digits = LPAD(REGEXP_REPLACE(emit_cnpj, '[^0-9]', '', 'g'), 14, '0') WHERE emit_cnpj IS NOT NULL AND emit_cnpj <> '' AND (emit_cnpj_digits IS NULL OR LENGTH(emit_cnpj_digits) < 14)`).catch(err => console.warn('Data migration warning:', err.message));
  await pool.query(`UPDATE notas_fiscais nf SET tipo_fornecedor = f.tipo FROM fornecedores f WHERE f.empresa_id = nf.empresa_id AND f.cnpj_digits = nf.emit_cnpj_digits AND nf.emit_cnpj_digits IS NOT NULL AND nf.tipo_fornecedor IS NULL`).catch(err => console.warn('Data migration warning:', err.message));

  await pool.query(`CREATE INDEX IF NOT EXISTS idx_notas_fiscais_emit_cnpj_digits ON notas_fiscais(empresa_id, emit_cnpj_digits)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_notas_fiscais_tipo_fornecedor ON notas_fiscais(empresa_id, tipo_fornecedor)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nf_empresa_chave_acesso ON notas_fiscais(empresa_id, chave_acesso)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_item_fornecedor_supplier_empresa ON item_fornecedor(supplier_id, empresa_id)`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS ipi_vipi NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS icms_vbcst NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS icms_pst NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS icms_vst NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS cest TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS v_desc NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS v_frete NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS v_seg NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS v_outro NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS icms_pred_bc NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS icms_vicms_deson NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS icms_pmvast NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS icms_mod_bcst TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS icms_pred_bcst NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS ipi_vbc NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS ipi_pipi NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS pis_vbc NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS pis_ppis NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS pis_vpis NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS cofins_vbc NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS cofins_pcofins NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS cofins_vcofins NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS ibscbs_vcred_pres NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais_itens ADD COLUMN IF NOT EXISTS ibscbs_vcred_pres_cond_sus NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vdif_ibs_uf NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vdevtrib_ibs_uf NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vdif_ibs_mun NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vdevtrib_ibs_mun NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vcred_pres_ibs NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vcred_pres_cond_sus_ibs NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vdif_cbs NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vdevtrib_cbs NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vcred_pres_cbs NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vcred_pres_cond_sus_cbs NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS total_vnf_tot NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais RENAME COLUMN total_vcred_pres TO total_vcred_pres_ibs`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais RENAME COLUMN total_vcred_pres_cond_sus TO total_vcred_pres_cond_sus_ibs`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS fat_n_fat TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS fat_v_orig NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS fat_v_desc NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS fat_v_liq NUMERIC`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS tag_status VARCHAR(20) DEFAULT NULL`).catch(() => {});
  await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS canal_venda TEXT`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nf_canal_venda ON notas_fiscais(empresa_id, canal_venda)`).catch(() => {});
  await pool.query(`UPDATE notas_fiscais SET canal_venda = 'Amazon FBA' WHERE serie = '4' AND canal_venda IS NULL AND tp_nf = '1'`).catch(() => {});
  await pool.query(`UPDATE notas_fiscais SET canal_venda = 'Mercado Livre Full' WHERE serie = '8' AND canal_venda IS NULL AND tp_nf = '1'`).catch(() => {});
  await pool.query(`UPDATE notas_fiscais SET tag_status = 'Aguarda' WHERE classificacao = 'entrada' AND tag_status IS NULL`).catch(err => console.warn('Data migration warning:', err.message));
  await pool.query(`UPDATE notas_fiscais SET classificacao = 'devolucao_compra' WHERE classificacao = 'saida' AND (UPPER(nat_op) LIKE '%DEVOLUCAO DE COMPRA%' OR UPPER(nat_op) LIKE '%TROCA DE MERCADORIAS%' OR id IN (SELECT DISTINCT nota_fiscal_id FROM notas_fiscais_itens WHERE cfop IN ('5411','6411')))`).catch(err => console.warn('Data migration warning:', err.message));
  await pool.query(`UPDATE notas_fiscais SET classificacao = 'bonificacao' WHERE classificacao = 'saida' AND id IN (SELECT DISTINCT nota_fiscal_id FROM notas_fiscais_itens WHERE cfop IN ('5910','6910'))`).catch(err => console.warn('Data migration warning:', err.message));
  await pool.query(`
    INSERT INTO categorias (id, empresa_id, nome, tipo)
    SELECT gen_random_uuid()::text, e.id, 'Bonificações Concedidas', 'saida'
    FROM empresas e
    WHERE NOT EXISTS (SELECT 1 FROM categorias c WHERE c.empresa_id = e.id AND c.nome = 'Bonificações Concedidas')
  `).catch(err => console.warn('Data migration warning:', err.message));
  await pool.query(`
    INSERT INTO dre_estrutura (id, empresa_id, nome, tipo, natureza, parent_id, ordem, categoria_id)
    SELECT gen_random_uuid()::text, e.id, '(-) Bonificações concedidas', 'ITEM', 'SAIDA',
      (SELECT de.id FROM dre_estrutura de WHERE de.empresa_id = e.id AND de.nome LIKE '%CUSTO DA MERCADORIA VENDIDA (CMV)%' LIMIT 1),
      5,
      (SELECT c.id FROM categorias c WHERE c.empresa_id = e.id AND c.nome = 'Bonificações Concedidas' LIMIT 1)
    FROM empresas e
    WHERE NOT EXISTS (SELECT 1 FROM dre_estrutura de WHERE de.empresa_id = e.id AND de.nome ILIKE '%bonifica%')
    AND EXISTS (SELECT 1 FROM categorias c WHERE c.empresa_id = e.id AND c.nome = 'Bonificações Concedidas')
    AND EXISTS (SELECT 1 FROM dre_estrutura de WHERE de.empresa_id = e.id AND de.nome LIKE '%CUSTO DA MERCADORIA VENDIDA (CMV)%')
  `).catch(err => console.warn('Data migration warning:', err.message));
  for (const col of ['transp_cnpj TEXT','transp_cpf TEXT','transp_x_nome TEXT','transp_ie TEXT','transp_x_ender TEXT','transp_x_mun TEXT','transp_uf TEXT','transp_cod_antt TEXT','transp_placa TEXT','transp_placa_uf TEXT','transp_q_vol NUMERIC','transp_esp TEXT','transp_marca TEXT','transp_n_vol TEXT','transp_peso_l NUMERIC','transp_peso_b NUMERIC']) {
    await pool.query(`ALTER TABLE notas_fiscais ADD COLUMN IF NOT EXISTS ${col}`).catch(() => {});
  }
  await pool.query(`
    CREATE TABLE IF NOT EXISTS canal_categoria_map (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
      empresa_id TEXT NOT NULL,
      canal_venda TEXT NOT NULL,
      categoria_id TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(empresa_id, canal_venda)
    );
  `);
}

async function ensureDasSimplesTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS das_simples (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      mes INTEGER NOT NULL,
      ano INTEGER NOT NULL,
      faturamento NUMERIC(15,2) DEFAULT 0,
      valor_das NUMERIC(15,2) DEFAULT 0,
      status VARCHAR(20) DEFAULT 'pendente',
      observacoes TEXT,
      conta_id TEXT,
      data_pagamento DATE,
      lancamento_id TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(empresa_id, mes, ano)
    );
  `);
}

async function ensureParcelamentoSimplesTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS parcelamento_simples (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      descricao TEXT,
      valor_total NUMERIC(15,2) DEFAULT 0,
      qtd_parcelas INTEGER DEFAULT 1,
      valor_entrada NUMERIC(15,2) DEFAULT 0,
      valor_parcela NUMERIC(15,2) DEFAULT 0,
      data_primeira_parcela DATE,
      data_entrada DATE,
      categoria_id TEXT,
      centro_custo_id TEXT,
      conta_id TEXT,
      status VARCHAR(20) DEFAULT 'ativo',
      observacoes TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS parcelamento_simples_debitos (
      id TEXT PRIMARY KEY,
      parcelamento_id TEXT NOT NULL,
      empresa_id TEXT NOT NULL,
      periodo_apuracao VARCHAR(20),
      data_vencimento DATE,
      numero_processo TEXT,
      saldo_original NUMERIC(15,2) DEFAULT 0,
      valor_atualizado NUMERIC(15,2) DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS parcelamento_simples_parcelas (
      id TEXT PRIMARY KEY,
      parcelamento_id TEXT NOT NULL,
      empresa_id TEXT NOT NULL,
      numero INTEGER NOT NULL,
      tipo VARCHAR(20) DEFAULT 'parcela',
      data_vencimento DATE,
      valor NUMERIC(15,2) DEFAULT 0,
      status VARCHAR(20) DEFAULT 'pendente',
      data_pagamento DATE,
      valor_pago NUMERIC(15,2),
      conta_id TEXT,
      categoria_id TEXT,
      centro_custo_id TEXT,
      lancamento_id TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(parcelamento_id, numero)
    );
  `);
}

async function ensureNFSeTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS notas_servico (
      id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
      empresa_id VARCHAR(255) NOT NULL,
      numero VARCHAR(50),
      serie VARCHAR(10),
      n_dps VARCHAR(50),
      chave_acesso TEXT,
      classificacao VARCHAR(20) NOT NULL DEFAULT 'tomada',
      prest_cnpj VARCHAR(30),
      prest_nome TEXT,
      prest_im VARCHAR(50),
      prest_endereco TEXT,
      toma_cnpj VARCHAR(30),
      toma_nome TEXT,
      toma_endereco TEXT,
      dh_emi TIMESTAMP WITH TIME ZONE,
      d_compet DATE,
      dh_proc TIMESTAMP WITH TIME ZONE,
      descricao_servico TEXT,
      cod_trib_nac VARCHAR(20),
      cod_trib_mun VARCHAR(20),
      cod_nbs VARCHAR(20),
      v_servico NUMERIC DEFAULT 0,
      v_bc NUMERIC DEFAULT 0,
      aliq_iss NUMERIC DEFAULT 0,
      v_issqn NUMERIC DEFAULT 0,
      v_liquido NUMERIC DEFAULT 0,
      v_trib_fed NUMERIC DEFAULT 0,
      v_trib_est NUMERIC DEFAULT 0,
      v_trib_mun NUMERIC DEFAULT 0,
      loc_emissao TEXT,
      loc_prestacao TEXT,
      categoria_id VARCHAR(255),
      contato_id VARCHAR(255),
      xml_original TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_ns_empresa_classificacao ON notas_servico (empresa_id, classificacao)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_ns_empresa_dhemi ON notas_servico (empresa_id, dh_emi DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_ns_prest_cnpj ON notas_servico (prest_cnpj)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_ns_toma_cnpj ON notas_servico (toma_cnpj)`).catch(() => {});
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_ns_empresa_chave ON notas_servico (empresa_id, chave_acesso)`).catch(() => {});
  await pool.query(`ALTER TABLE notas_servico ADD COLUMN IF NOT EXISTS cancelado BOOLEAN DEFAULT FALSE`).catch(() => {});
}

async function ensureCTeTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ctes (
      id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
      empresa_id VARCHAR(255) NOT NULL,
      chave_acesso VARCHAR(50) UNIQUE,
      numero INTEGER,
      serie INTEGER,
      dh_emi TIMESTAMP WITH TIME ZONE,
      cfop VARCHAR(10),
      nat_op TEXT,
      modal INTEGER,
      tp_cte INTEGER,
      tp_serv INTEGER,
      toma INTEGER,
      emit_cnpj VARCHAR(30),
      emit_nome TEXT,
      emit_uf VARCHAR(2),
      rem_cnpj VARCHAR(30),
      rem_nome TEXT,
      rem_uf VARCHAR(2),
      dest_cnpj_cpf VARCHAR(30),
      dest_nome TEXT,
      dest_uf VARCHAR(2),
      uf_ini VARCHAR(2),
      uf_fim VARCHAR(2),
      mun_ini TEXT,
      mun_fim TEXT,
      v_total_prestacao NUMERIC DEFAULT 0,
      v_receber NUMERIC DEFAULT 0,
      v_icms NUMERIC DEFAULT 0,
      v_carga NUMERIC DEFAULT 0,
      pro_pred TEXT,
      n_prot VARCHAR(20),
      categoria_id VARCHAR(255),
      xml_original TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cte_nfe_refs (
      id SERIAL PRIMARY KEY,
      cte_id VARCHAR(255) NOT NULL REFERENCES ctes(id) ON DELETE CASCADE,
      chave_nfe VARCHAR(50) NOT NULL,
      nfe_id VARCHAR(255)
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_cte_empresa_dhemi ON ctes (empresa_id, dh_emi DESC)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_cte_emit_cnpj ON ctes (emit_cnpj)`).catch(() => {});
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_cte_empresa_chave ON ctes (empresa_id, chave_acesso)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_cte_nfe_refs_cte_id ON cte_nfe_refs (cte_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_cte_nfe_refs_chave_nfe ON cte_nfe_refs (chave_nfe)`).catch(() => {});
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_cte_nfe_refs_unique ON cte_nfe_refs (cte_id, chave_nfe)`).catch(() => {});
  await pool.query(`ALTER TABLE ctes ADD COLUMN IF NOT EXISTS cancelado BOOLEAN DEFAULT FALSE`).catch(() => {});
}

async function ensureMeusProdutosTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS origem_codigo (
      code TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      active BOOLEAN DEFAULT true
    );
  `);

  const origemData = [
    ['0', 'Nacional, exceto as indicadas nos códigos 3, 4, 5 e 8'],
    ['1', 'Estrangeira – Importação direta'],
    ['2', 'Estrangeira – Adquirida no mercado interno'],
    ['3', 'Nacional, mercadoria ou bem com Conteúdo de Importação superior a 40%'],
    ['4', 'Nacional, cuja produção tenha sido feita em conformidade com os processos produtivos básicos (PPB)'],
    ['5', 'Nacional, mercadoria ou bem com Conteúdo de Importação inferior ou igual a 40%'],
    ['6', 'Estrangeira – Importação direta, sem similar nacional (lista CAMEX)'],
    ['7', 'Estrangeira – Adquirida no mercado interno, sem similar nacional (lista CAMEX)'],
    ['8', 'Nacional, mercadoria ou bem com Conteúdo de Importação superior a 70%'],
  ];
  for (const [code, desc] of origemData) {
    await pool.query(
      `INSERT INTO origem_codigo (code, description, active) VALUES ($1, $2, true) ON CONFLICT (code) DO NOTHING`,
      [code, desc]
    );
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS fornecedores (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      cnpj TEXT NOT NULL,
      ie TEXT,
      razao_social TEXT NOT NULL,
      nome_fantasia TEXT,
      estado TEXT,
      pais TEXT DEFAULT 'Brasil',
      tipo VARCHAR(50) DEFAULT 'A Padronizar',
      ativo BOOLEAN DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(empresa_id, cnpj)
    );
  `);
  await pool.query(`ALTER TABLE fornecedores ADD COLUMN IF NOT EXISTS tipo VARCHAR(50) DEFAULT 'A Padronizar'`).catch(() => {});
  await pool.query(`ALTER TABLE fornecedores ADD COLUMN IF NOT EXISTS cnpj_digits TEXT`).catch(() => {});
  await pool.query(`UPDATE fornecedores SET cnpj_digits = REGEXP_REPLACE(cnpj, '[^0-9]', '', 'g') WHERE cnpj IS NOT NULL AND cnpj_digits IS NULL`).catch(err => console.warn('Data migration warning:', err.message));
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_fornecedores_empresa ON fornecedores(empresa_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_fornecedores_cnpj ON fornecedores(cnpj)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_fornecedores_cnpj_digits ON fornecedores(empresa_id, cnpj_digits)`).catch(() => {});
  await pool.query(`ALTER TABLE fornecedores ADD COLUMN IF NOT EXISTS contato_id TEXT REFERENCES contatos(id) ON DELETE SET NULL`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_fornecedores_contato ON fornecedores(contato_id)`).catch(() => {});
  await pool.query(`
    UPDATE fornecedores f SET contato_id = c.id
    FROM contatos c
    WHERE f.empresa_id = c.empresa_id
      AND f.contato_id IS NULL
      AND c.is_fornecedor = true
      AND c.cpf_cnpj IS NOT NULL
      AND REGEXP_REPLACE(f.cnpj, '[^0-9]', '', 'g') = REGEXP_REPLACE(c.cpf_cnpj, '[^0-9]', '', 'g')
  `).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS produtos (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      ean1 TEXT,
      ean2 TEXT,
      nome TEXT NOT NULL,
      marca TEXT,
      ncm TEXT,
      origem_codigo TEXT REFERENCES origem_codigo(code),
      unidade_padrao TEXT DEFAULT 'UN',
      tipo VARCHAR(20) DEFAULT 'SIMPLES',
      ativo BOOLEAN DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(empresa_id, sku)
    );
  `);
  await pool.query(`ALTER TABLE produtos ADD COLUMN IF NOT EXISTS tipo VARCHAR(20) DEFAULT 'SIMPLES'`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produtos_empresa ON produtos(empresa_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produtos_sku ON produtos(empresa_id, sku)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produtos_ean1 ON produtos(ean1) WHERE ean1 IS NOT NULL`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS produto_estrutura (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      kit_produto_id TEXT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
      componente_produto_id TEXT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
      quantidade NUMERIC NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(kit_produto_id, componente_produto_id)
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produto_estrutura_kit ON produto_estrutura(kit_produto_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produto_estrutura_componente ON produto_estrutura(componente_produto_id)`).catch(() => {});
  await pool.query(`ALTER TABLE produto_estrutura ADD CONSTRAINT chk_no_self_reference CHECK (kit_produto_id != componente_produto_id)`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS item_fornecedor (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      supplier_id TEXT NOT NULL REFERENCES fornecedores(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES produtos(id) ON DELETE SET NULL,
      supplier_item_code TEXT NOT NULL,
      supplier_ean TEXT,
      supplier_description TEXT,
      unidade_fornecedor TEXT,
      fator_conversao NUMERIC DEFAULT 1,
      ativo BOOLEAN DEFAULT true,
      status VARCHAR(20) DEFAULT 'vincular',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(supplier_id, supplier_item_code)
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_item_fornecedor_supplier ON item_fornecedor(supplier_id, supplier_item_code)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_item_fornecedor_product ON item_fornecedor(product_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_item_fornecedor_ean ON item_fornecedor(supplier_ean) WHERE supplier_ean IS NOT NULL`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_item_fornecedor_empresa ON item_fornecedor(empresa_id)`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS nf_series (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      serie TEXT NOT NULL,
      nome_canal TEXT NOT NULL,
      descricao TEXT,
      ativo BOOLEAN DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(empresa_id, serie)
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_nf_series_empresa ON nf_series(empresa_id)`).catch(() => {});
  await pool.query(`ALTER TABLE nf_series ADD COLUMN IF NOT EXISTS deposito_id TEXT REFERENCES estoque_depositos(id)`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS produto_sku_canal (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      produto_id TEXT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
      serie_id TEXT NOT NULL REFERENCES nf_series(id) ON DELETE CASCADE,
      codigo_canal TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(empresa_id, serie_id, codigo_canal)
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produto_sku_canal_produto ON produto_sku_canal(produto_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produto_sku_canal_serie ON produto_sku_canal(serie_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_produto_sku_canal_codigo ON produto_sku_canal(empresa_id, serie_id, codigo_canal)`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS estoque_depositos (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      nome TEXT NOT NULL,
      tipo VARCHAR(50) DEFAULT 'proprio',
      descricao TEXT,
      ativo BOOLEAN DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(empresa_id, nome)
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_depositos_empresa ON estoque_depositos(empresa_id)`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_depositos ADD COLUMN IF NOT EXISTS deposito_custo_id TEXT REFERENCES estoque_depositos(id)`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_depositos ADD COLUMN IF NOT EXISTS considera_fechamento BOOLEAN DEFAULT true`).catch(() => {});
  await pool.query(`UPDATE estoque_depositos SET considera_fechamento = false WHERE tipo IN ('full_amazon', 'full_mercadolivre') AND considera_fechamento = true`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_depositos ADD COLUMN IF NOT EXISTS is_principal BOOLEAN DEFAULT false`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_depositos ADD COLUMN IF NOT EXISTS is_padrao_devolucao BOOLEAN DEFAULT false`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS estoque_saldos (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      produto_id TEXT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
      deposito_id TEXT NOT NULL REFERENCES estoque_depositos(id) ON DELETE CASCADE,
      quantidade NUMERIC DEFAULT 0,
      custo_medio NUMERIC DEFAULT 0,
      valor_total NUMERIC DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(empresa_id, produto_id, deposito_id)
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_saldos_empresa ON estoque_saldos(empresa_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_saldos_produto ON estoque_saldos(empresa_id, produto_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_saldos_deposito ON estoque_saldos(empresa_id, deposito_id)`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS estoque_movimentacoes (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      produto_id TEXT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
      deposito_id TEXT NOT NULL REFERENCES estoque_depositos(id) ON DELETE CASCADE,
      deposito_destino_id TEXT REFERENCES estoque_depositos(id),
      tipo VARCHAR(30) NOT NULL,
      quantidade NUMERIC NOT NULL,
      custo_unitario NUMERIC NOT NULL DEFAULT 0,
      custo_total NUMERIC NOT NULL DEFAULT 0,
      custo_medio_anterior NUMERIC DEFAULT 0,
      custo_medio_posterior NUMERIC DEFAULT 0,
      quantidade_anterior NUMERIC DEFAULT 0,
      quantidade_posterior NUMERIC DEFAULT 0,
      data_movimento DATE NOT NULL,
      nota_fiscal_id TEXT REFERENCES notas_fiscais(id),
      nota_fiscal_item_id TEXT,
      fechamento_id TEXT,
      referencia TEXT,
      valor_produto NUMERIC DEFAULT 0,
      valor_ipi NUMERIC DEFAULT 0,
      valor_icms_st NUMERIC DEFAULT 0,
      valor_frete_rateado NUMERIC DEFAULT 0,
      valor_seguro_rateado NUMERIC DEFAULT 0,
      valor_desconto_rateado NUMERIC DEFAULT 0,
      valor_outros_rateado NUMERIC DEFAULT 0,
      fator_conversao NUMERIC DEFAULT 1,
      quantidade_original NUMERIC,
      unidade_original TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_mov_empresa ON estoque_movimentacoes(empresa_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_mov_produto ON estoque_movimentacoes(empresa_id, produto_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_mov_nf ON estoque_movimentacoes(nota_fiscal_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_mov_data ON estoque_movimentacoes(empresa_id, data_movimento)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_mov_deposito_data_tipo ON estoque_movimentacoes(empresa_id, deposito_id, data_movimento, tipo)`).catch(() => {});

  await pool.query(`CREATE INDEX IF NOT EXISTS idx_lancamentos_empresa ON lancamentos(empresa_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_lancamentos_empresa_tipo_status ON lancamentos(empresa_id, tipo, status)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_lancamentos_empresa_conta ON lancamentos(empresa_id, conta_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_lancamentos_empresa_categoria ON lancamentos(empresa_id, categoria_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_lancamentos_empresa_competencia ON lancamentos(empresa_id, data_competencia)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_lancamentos_empresa_pagamento ON lancamentos(empresa_id, data_pagamento)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_lancamentos_emprestimo ON lancamentos(emprestimo_id) WHERE emprestimo_id IS NOT NULL`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_lancamentos_finimp ON lancamentos(finimp_id) WHERE finimp_id IS NOT NULL`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_lancamentos_cartao_fatura ON lancamentos(cartao_id, fatura_id) WHERE cartao_id IS NOT NULL`).catch(() => {});

  await pool.query(`ALTER TABLE estoque_movimentacoes ADD COLUMN IF NOT EXISTS motivo_perda TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_movimentacoes ADD COLUMN IF NOT EXISTS observacao_perda TEXT`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_movimentacoes ADD COLUMN IF NOT EXISTS estorno_icms NUMERIC DEFAULT 0`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_movimentacoes ADD COLUMN IF NOT EXISTS estorno_pis NUMERIC DEFAULT 0`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_movimentacoes ADD COLUMN IF NOT EXISTS estorno_cofins NUMERIC DEFAULT 0`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_movimentacoes ADD COLUMN IF NOT EXISTS aliquota_icms_entrada NUMERIC DEFAULT 0`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_movimentacoes ADD COLUMN IF NOT EXISTS usuario_id TEXT`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS estoque_perda_documentos (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      movimentacao_id TEXT NOT NULL REFERENCES estoque_movimentacoes(id) ON DELETE CASCADE,
      object_path TEXT NOT NULL,
      filename TEXT NOT NULL,
      content_type TEXT,
      size INTEGER,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_perda_docs_mov ON estoque_perda_documentos(movimentacao_id)`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS estoque_fechamentos (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      periodo VARCHAR(7) NOT NULL,
      status VARCHAR(20) DEFAULT 'aberto',
      data_fechamento TIMESTAMPTZ,
      usuario_id TEXT,
      observacoes TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      UNIQUE(empresa_id, periodo)
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_fech_empresa ON estoque_fechamentos(empresa_id)`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_fechamentos ADD COLUMN IF NOT EXISTS estoque_inicial NUMERIC DEFAULT 0`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_fechamentos ADD COLUMN IF NOT EXISTS compras_periodo NUMERIC DEFAULT 0`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_fechamentos ADD COLUMN IF NOT EXISTS estoque_final NUMERIC DEFAULT 0`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_fechamentos ADD COLUMN IF NOT EXISTS cmv NUMERIC DEFAULT 0`).catch(() => {});
  await pool.query(`ALTER TABLE estoque_fechamentos ADD COLUMN IF NOT EXISTS faturamento NUMERIC DEFAULT 0`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS estoque_inventarios (
      id TEXT PRIMARY KEY,
      empresa_id TEXT NOT NULL,
      deposito_id TEXT NOT NULL REFERENCES estoque_depositos(id),
      data_referencia DATE NOT NULL,
      status VARCHAR(20) DEFAULT 'rascunho',
      observacoes TEXT,
      usuario_id TEXT,
      total_itens INTEGER DEFAULT 0,
      itens_contados INTEGER DEFAULT 0,
      itens_divergentes INTEGER DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      finalizado_at TIMESTAMPTZ,
      cancelado_at TIMESTAMPTZ
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_inventarios_empresa ON estoque_inventarios(empresa_id)`).catch(() => {});

  await pool.query(`
    CREATE TABLE IF NOT EXISTS estoque_inventario_itens (
      id TEXT PRIMARY KEY,
      inventario_id TEXT NOT NULL REFERENCES estoque_inventarios(id) ON DELETE CASCADE,
      empresa_id TEXT NOT NULL,
      produto_id TEXT NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
      produto_nome TEXT,
      produto_sku TEXT,
      quantidade_sistema NUMERIC DEFAULT 0,
      custo_medio_sistema NUMERIC DEFAULT 0,
      quantidade_contada NUMERIC,
      diferenca NUMERIC,
      custo_ajuste NUMERIC DEFAULT 0,
      movimentacao_id TEXT REFERENCES estoque_movimentacoes(id),
      contado BOOLEAN DEFAULT false,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_inv_itens_inventario ON estoque_inventario_itens(inventario_id)`).catch(() => {});
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_estoque_inv_itens_produto ON estoque_inventario_itens(empresa_id, produto_id)`).catch(() => {});
}

async function ensureClassificacaoFiscalTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS classificacao_fiscal (
      id VARCHAR(255) PRIMARY KEY DEFAULT gen_random_uuid(),
      cfop VARCHAR(20) NOT NULL UNIQUE,
      descricao TEXT NOT NULL,
      classe_emitente VARCHAR(100),
      classe_destinatario VARCHAR(100),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    )
  `);

  const { rows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM classificacao_fiscal');
  if (rows[0].cnt > 0) return;

  try {
    const candidateDirs = [
      path.join(__dirname, 'seeds'),
      path.join(__dirname, '..', 'attached_assets'),
    ];
    const seedDir = candidateDirs.find(dir => fs.existsSync(dir));
    if (!seedDir) {
      return;
    }
    const files = fs.readdirSync(seedDir);
    const cfopFile = files.find(f => f.includes('CFOP') && f.endsWith('.xlsx'));
    if (!cfopFile) {
      console.warn('CFOP XLSX file not found, skipping seed');
      return;
    }
    const xlsxPath = path.join(seedDir, cfopFile);
    const workbook = XLSX.readFile(xlsxPath);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawData = XLSX.utils.sheet_to_json(sheet);

    const colKeys = Object.keys(rawData[0] || {});
    let cfopKey = colKeys.find(k => rawData[0][k] === 'CFOP') || colKeys[0];
    let descKey = colKeys.find(k => String(rawData[0][k] || '').includes('Descri')) || colKeys[1];
    let emitKey = colKeys.find(k => String(rawData[0][k] || '').includes('Emitente')) || colKeys[2];
    let destKey = colKeys.find(k => String(rawData[0][k] || '').includes('Destinat')) || colKeys[3];

    const data = rawData.slice(1);

    for (const row of data) {
      const rawCfop = row[cfopKey];
      if (rawCfop === undefined || rawCfop === null || rawCfop === '') continue;
      let cfop;
      if (typeof rawCfop === 'number') {
        cfop = Number.isInteger(rawCfop) ? String(rawCfop) : String(rawCfop);
      } else {
        cfop = String(rawCfop).trim();
      }
      if (cfop === 'CFOP') continue;
      const descricao = String(row[descKey] || '').trim();
      const classeEmitente = row[emitKey] || null;
      const classeDestinatario = row[destKey] || null;

      await pool.query(
        `INSERT INTO classificacao_fiscal (id, cfop, descricao, classe_emitente, classe_destinatario)
         VALUES (gen_random_uuid(), $1, $2, $3, $4)
         ON CONFLICT (cfop) DO NOTHING`,
        [cfop, descricao, classeEmitente ? String(classeEmitente).trim() : null, classeDestinatario ? String(classeDestinatario).trim() : null]
      );
    }
    console.log(`Seeded ${data.length} CFOP records`);
  } catch (err) {
    console.error('Error seeding classificacao_fiscal:', err);
  }
}

async function ensureCockpitCanaisTables() {
  for (const statement of getCockpitCanaisSchemaStatements()) {
    await pool.query(statement);
  }
}

async function ensureOpenFinanceTables() {
  for (const statement of getOpenFinanceSchemaStatements()) {
    await pool.query(statement);
  }
}

export async function runMigrations() {
  await ensureUpdatedAtColumns().catch(err => console.error('Error adding updated_at columns:', err));
  await ensureNFeTables().catch(err => console.error('Error creating NF-e tables:', err));
  await ensureDasSimplesTables().catch(err => console.error('Error creating DAS Simples tables:', err));
  await ensureParcelamentoSimplesTables().catch(err => console.error('Error creating Parcelamento Simples tables:', err));
  await ensureNFSeTables().catch(err => console.error('Error creating NFS-e tables:', err));
  await ensureCTeTables().catch(err => console.error('Error creating CT-e tables:', err));
  await ensureMeusProdutosTables().catch(err => console.error('Error creating Meus Produtos tables:', err));
  await ensureClassificacaoFiscalTable().catch(err => console.error('Error creating classificacao_fiscal table:', err));
  await ensureCockpitCanaisTables().catch(err => console.error('Error creating Cockpit Canais tables:', err));
  await ensureOpenFinanceTables().catch(err => console.error('Error creating Open Finance tables:', err));
  // AI Audit Log para rastreamento de ações do Finn
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ai_audit_log (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT,
      empresa_id UUID,
      action_type TEXT,
      action_summary TEXT,
      status TEXT DEFAULT 'executed',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `).catch(err => console.error('Error creating ai_audit_log table:', err));
  // FAF-07: campo tipo_especial para localização robusta de nós no DRE
  await pool.query(`ALTER TABLE dre_estrutura ADD COLUMN IF NOT EXISTS tipo_especial TEXT`).catch(() => {});
  // FAF-08: capital social da empresa para cálculo independente do PL (NBC TG 26)
  await pool.query(`ALTER TABLE empresas ADD COLUMN IF NOT EXISTS capital_social NUMERIC(15,2) DEFAULT 0`).catch(() => {});
  // FAF-11: juros acumulados no crédito rotativo para separar capital de encargos
  await pool.query(`ALTER TABLE credito_rotativo ADD COLUMN IF NOT EXISTS juros_acumulados NUMERIC(15,2) DEFAULT 0`).catch(() => {});
}
