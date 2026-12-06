import pg from 'pg';
import { v4 as uuidv4 } from 'uuid';

const { Pool } = pg;

const dbUrl = process.env.DATABASE_URL || '';
const disableSsl = dbUrl.includes('sslmode=disable');

const pool = new Pool({
  connectionString: dbUrl,
  ssl: (!disableSsl && process.env.NODE_ENV === 'production') ? { rejectUnauthorized: false } : false,
});

const ALLOWED_COLUMNS = {
  bancos: ['id', 'nome', 'codigo', 'empresa_id', 'created_at', 'updated_at'],
  cartoes_credito: ['id', 'empresa_id', 'nome', 'bandeira', 'limite_total', 'dia_fechamento', 'dia_vencimento', 'banco_id', 'conta_pagamento_id', 'ativo', 'created_at', 'updated_at'],
  categorias: ['id', 'empresa_id', 'nome', 'parent_id', 'tipo', 'cor', 'icone', 'created_at', 'updated_at'],
  centros_custo: ['id', 'empresa_id', 'nome', 'descricao', 'ativo', 'created_at', 'updated_at', 'is_padrao'],
  contas: ['id', 'empresa_id', 'nome', 'tipo', 'banco_id', 'agencia', 'numero_conta', 'saldo_inicial', 'saldo_atual', 'ativa', 'cartao_id', 'created_at', 'updated_at', 'data_saldo_inicial', 'instituicao', 'corretora', 'conta_padrao'],
  contatos: ['id', 'empresa_id', 'nome', 'tipo', 'cpf_cnpj', 'email', 'telefone', 'endereco', 'is_cliente', 'is_fornecedor', 'observacoes', 'created_at', 'updated_at', 'inscricao_estadual', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf'],
  credito_rotativo: ['id', 'empresa_id', 'nome', 'instituicao_financeira_id', 'valor_limite', 'saldo_devedor', 'taxa_juros_mensal', 'created_at', 'updated_at', 'numero_titulo', 'descricao', 'data_liberacao', 'data_vencimento', 'taxa_juros_inadimplente', 'correcao_monetaria', 'correcao_monetaria_inadimplente', 'situacao', 'conta_id', 'observacoes', 'categoria_id', 'centro_custo_id', 'juros_acumulados'],
  dre_estrutura: ['id', 'empresa_id', 'nome', 'tipo', 'natureza', 'parent_id', 'ordem', 'categoria_id', 'categoria_ids', 'tipo_especial', 'created_at', 'updated_at'],
  empresas: ['id', 'nome', 'cnpj', 'cpf', 'tipo_conta', 'tipo_empresa', 'razao_social', 'inscricao_estadual', 'endereco', 'cidade', 'estado', 'cep', 'telefone', 'email', 'logo_url', 'created_at', 'updated_at', 'cor_tema', 'rotativo_categorias_padrao', 'finimp_categorias_padrao', 'nfe_contas_pagar_padrao', 'categoria_cmv_id', 'capital_social'],
  emprestimos: ['id', 'empresa_id', 'numero_titulo', 'descricao', 'instituicao_financeira_id', 'valor_principal', 'data_contratacao', 'conta_id', 'numero_parcelas', 'valor_parcela', 'data_primeira_parcela', 'categoria_parcelas_id', 'carencia_meses', 'taxa_juros_mensal', 'sistema_amortizacao', 'indicador_tipo', 'indicador_descricao', 'status', 'parcelas_planejadas', 'observacoes', 'created_at', 'updated_at'],
  faturas: ['id', 'empresa_id', 'cartao_id', 'mes_referencia', 'valor_total', 'status', 'data_vencimento', 'data_pagamento', 'created_at', 'updated_at', 'data_fechamento', 'lancamento_pagamento_id'],
  feriados: ['id', 'empresa_id', 'nome', 'data', 'recorrente', 'created_at', 'updated_at', 'tipo'],
  historico_importacao_ofx: ['id', 'empresa_id', 'conta_id', 'data_importacao', 'arquivo_nome', 'total_transacoes', 'novos', 'conciliados', 'ignorados', 'periodo_inicio', 'periodo_fim'],
  lancamentos: ['id', 'empresa_id', 'descricao', 'valor', 'tipo', 'status', 'data_vencimento', 'data_competencia', 'data_pagamento', 'conta_id', 'categoria_id', 'contato_id', 'centro_custo_id', 'observacoes', 'grupo_id', 'parcela_atual', 'total_parcelas', 'emprestimo_id', 'valor_amortizacao', 'valor_juros', 'is_contabil', 'tags', 'ofx_id', 'conciliado', 'created_at', 'updated_at', 'cartao_id', 'fatura_id', 'credito_rotativo_id', 'anexo_url', 'finimp_id', 'nota_fiscal_id', 'duplicata_id', 'estoque_fechamento_id', 'parcelamento_simples_id'],
  movimentacoes_rotativo: ['id', 'credito_rotativo_id', 'tipo', 'valor', 'data_movimentacao', 'descricao', 'saldo_devedor', 'lancamento_id', 'created_at', 'updated_at', 'numero_parcela', 'empresa_id'],
  patrimonio_ativos: ['id', 'empresa_id', 'descricao', 'codigo', 'categoria', 'localizacao', 'data_aquisicao', 'valor_aquisicao', 'fornecedor_id', 'numero_nf', 'inicio_depreciacao', 'vida_util_meses', 'valor_residual', 'status', 'data_baixa', 'valor_baixa', 'motivo_baixa', 'created_at', 'updated_at', 'conta_origem_id', 'nota_fiscal_id', 'nota_fiscal_item_num'],
  patrimonio_depreciacao: ['id', 'empresa_id', 'ativo_id', 'data_referencia', 'valor', 'created_at', 'updated_at'],
  regras_ofx: ['id', 'empresa_id', 'padrao', 'categoria_id', 'contato_id', 'centro_custo_id', 'tipo', 'descricao_personalizada', 'ativo', 'created_at', 'updated_at', 'nome', 'campo_memo', 'conta_id'],
  tags: ['id', 'empresa_id', 'nome', 'cor', 'created_at', 'updated_at'],
  user_empresas: ['id', 'user_email', 'empresa_id', 'role', 'nome', 'created_at', 'updated_at'],
  users: ['id', 'email', 'name', 'role', 'created_at', 'updated_at', 'password_hash'],
  finimp: ['id', 'empresa_id', 'titular', 'cooperativa_conta', 'tipo_financiamento', 'cnpj', 'endereco', 'cidade', 'uf', 'tipo_moeda', 'valor_financiar', 'tipo_importacao', 'tempo_financiamento', 'previsao_embarque', 'data_contratacao', 'data_final', 'encargos_remuneratorios', 'fornecedor', 'beneficiario', 'swift', 'conta_beneficiario', 'despesas_banqueiro_exterior', 'faturas', 'anexos', 'instituicao_financeira_id', 'conta_id', 'numero_contrato', 'descricao', 'valor_financiar_brl', 'taxa_cambio_contratacao', 'saldo_devedor_usd', 'tarifa_contrato', 'juros', 'ir', 'iof_credito', 'iof_credito_diario', 'total_encargos_usd', 'status', 'observacoes', 'codigo', 'created_at', 'updated_at'],
  finimp_movimentacoes: ['id', 'finimp_id', 'empresa_id', 'data_movimentacao', 'descricao', 'documento', 'valor_usd', 'valor_brl', 'saldo_brl', 'dolar_operacao', 'dolar_pagamento', 'tipo_movimentacao', 'status_movimentacao', 'lancamento_id', 'created_at', 'updated_at'],
  notas_fiscais: ['id', 'empresa_id', 'chave_acesso', 'classificacao', 'cuf', 'cnf', 'nat_op', 'mod', 'serie', 'nnf', 'dh_emi', 'tp_nf', 'id_dest', 'c_mun_fg', 'c_mun_fg_ibs', 'tp_emis', 'cdv', 'fin_nfe', 'emit_cnpj', 'emit_cpf', 'emit_x_nome', 'emit_x_fant', 'emit_uf', 'emit_c_pais', 'emit_fone', 'emit_ie', 'emit_crt', 'dest_cnpj', 'dest_cpf', 'dest_x_nome', 'dest_uf', 'dest_c_pais', 'dest_x_pais', 'dest_fone', 'dest_email', 'dest_ie', 'dest_ind_ie_dest', 'total_vbc', 'total_vicms', 'total_vicms_deson', 'total_vfcp', 'total_vbcst', 'total_vst', 'total_vfcpst', 'total_vfcpst_ret', 'total_vprod', 'total_vfrete', 'total_vseg', 'total_vdesc', 'total_vii', 'total_vipi', 'total_vipi_devol', 'total_vpis', 'total_vcofins', 'total_voutro', 'total_vnf', 'total_vbc_ibscbs', 'total_vdif_ibs_uf', 'total_vdevtrib_ibs_uf', 'total_vibs_uf', 'total_vdif_ibs_mun', 'total_vdevtrib_ibs_mun', 'total_vibs_mun', 'total_vibs', 'total_vcred_pres_ibs', 'total_vcred_pres_cond_sus_ibs', 'total_vdif_cbs', 'total_vdevtrib_cbs', 'total_vcbs', 'total_vcred_pres_cbs', 'total_vcred_pres_cond_sus_cbs', 'total_vnf_tot', 'mod_frete', 'transp_cnpj', 'transp_cpf', 'transp_x_nome', 'transp_ie', 'transp_x_ender', 'transp_x_mun', 'transp_uf', 'transp_cod_antt', 'transp_placa', 'transp_placa_uf', 'transp_q_vol', 'transp_esp', 'transp_marca', 'transp_n_vol', 'transp_peso_l', 'transp_peso_b', 'inf_cpl', 'nfe_ref', 'emit_cnpj_digits', 'tipo_fornecedor', 'tag_status', 'canal_venda', 'fat_n_fat', 'fat_v_orig', 'fat_v_desc', 'fat_v_liq', 'created_at', 'updated_at'],
  notas_fiscais_itens: ['id', 'nota_fiscal_id', 'empresa_id', 'n_item', 'c_prod', 'c_ean', 'x_prod', 'ncm', 'cfop', 'u_com', 'q_com', 'v_un_com', 'v_prod', 'cest', 'v_desc', 'v_frete', 'v_seg', 'v_outro', 'c_ean_trib', 'u_trib', 'q_trib', 'v_un_trib', 'ind_tot', 'icms_orig', 'icms_cst', 'icms_mod_bc', 'icms_vbc', 'icms_picms', 'icms_vicms', 'icms_pred_bc', 'icms_vicms_deson', 'icms_pmvast', 'icms_mod_bcst', 'icms_pred_bcst', 'ipi_c_enq', 'ipi_cst', 'ipi_vipi', 'icms_vbcst', 'icms_pst', 'icms_vst', 'ipi_vbc', 'ipi_pipi', 'pis_cst', 'pis_vbc', 'pis_ppis', 'pis_vpis', 'cofins_cst', 'cofins_vbc', 'cofins_pcofins', 'cofins_vcofins', 'ibscbs_cst', 'ibscbs_c_class_trib', 'ibscbs_vbc', 'ibscbs_pibs_uf', 'ibscbs_vibs_uf', 'ibscbs_pibs_mun', 'ibscbs_vibs_mun', 'ibscbs_vibs', 'ibscbs_pcbs', 'ibscbs_vcbs', 'ibscbs_vcred_pres', 'ibscbs_vcred_pres_cond_sus', 'q_com_convertida', 'v_un_com_convertido', 'sku_vinculado', 'fator_conversao_aplicado', 'fator_tipo_aplicado', 'created_at', 'updated_at'],
  notas_fiscais_pagamentos: ['id', 'nota_fiscal_id', 'empresa_id', 'ind_pag', 't_pag', 'x_pag', 'v_pag', 'created_at', 'updated_at'],
  notas_fiscais_duplicatas: ['id', 'nota_fiscal_id', 'empresa_id', 'n_dup', 'd_venc', 'v_dup', 'created_at', 'updated_at'],
  origem_codigo: ['code', 'description', 'active'],
  fornecedores: ['id', 'empresa_id', 'cnpj', 'cnpj_digits', 'ie', 'razao_social', 'nome_fantasia', 'estado', 'pais', 'tipo', 'ativo', 'contato_id', 'created_at', 'updated_at'],
  produtos: ['id', 'empresa_id', 'sku', 'ean1', 'ean2', 'nome', 'marca', 'ncm', 'origem_codigo', 'unidade_padrao', 'tipo', 'ativo', 'created_at', 'updated_at'],
  produto_estrutura: ['id', 'empresa_id', 'kit_produto_id', 'componente_produto_id', 'quantidade', 'created_at', 'updated_at'],
  item_fornecedor: ['id', 'empresa_id', 'supplier_id', 'product_id', 'supplier_item_code', 'supplier_ean', 'supplier_description', 'unidade_fornecedor', 'fator_conversao', 'fator_tipo', 'ativo', 'status', 'created_at', 'updated_at'],
  nf_series: ['id', 'empresa_id', 'serie', 'nome_canal', 'descricao', 'ativo', 'categoria_receita_id', 'deposito_id', 'created_at', 'updated_at'],
  produto_sku_canal: ['id', 'empresa_id', 'produto_id', 'serie_id', 'codigo_canal', 'created_at', 'updated_at'],
  estoque_depositos: ['id', 'empresa_id', 'nome', 'tipo', 'descricao', 'ativo', 'deposito_custo_id', 'considera_fechamento', 'is_principal', 'is_padrao_devolucao', 'created_at', 'updated_at'],
  estoque_saldos: ['id', 'empresa_id', 'produto_id', 'deposito_id', 'quantidade', 'custo_medio', 'valor_total', 'created_at', 'updated_at'],
  estoque_movimentacoes: ['id', 'empresa_id', 'produto_id', 'deposito_id', 'deposito_destino_id', 'tipo', 'quantidade', 'custo_unitario', 'custo_total', 'custo_medio_anterior', 'custo_medio_posterior', 'quantidade_anterior', 'quantidade_posterior', 'data_movimento', 'nota_fiscal_id', 'nota_fiscal_item_id', 'fechamento_id', 'referencia', 'usuario_id', 'valor_produto', 'valor_ipi', 'valor_icms_st', 'valor_frete_rateado', 'valor_seguro_rateado', 'valor_desconto_rateado', 'valor_outros_rateado', 'fator_conversao', 'quantidade_original', 'unidade_original', 'motivo_perda', 'observacao_perda', 'estorno_icms', 'estorno_pis', 'estorno_cofins', 'aliquota_icms_entrada', 'created_at', 'updated_at'],
  estoque_perda_documentos: ['id', 'empresa_id', 'movimentacao_id', 'object_path', 'filename', 'content_type', 'size', 'created_at'],
  estoque_fechamentos: ['id', 'empresa_id', 'periodo', 'status', 'data_fechamento', 'usuario_id', 'observacoes', 'estoque_inicial', 'compras_periodo', 'estoque_final', 'cmv', 'faturamento', 'created_at', 'updated_at'],
  estoque_inventarios: ['id', 'empresa_id', 'deposito_id', 'data_referencia', 'status', 'observacoes', 'usuario_id', 'total_itens', 'itens_contados', 'itens_divergentes', 'created_at', 'updated_at', 'finalizado_at', 'cancelado_at'],
  estoque_inventario_itens: ['id', 'inventario_id', 'empresa_id', 'produto_id', 'produto_nome', 'produto_sku', 'quantidade_sistema', 'custo_medio_sistema', 'quantidade_contada', 'diferenca', 'custo_ajuste', 'movimentacao_id', 'contado', 'created_at', 'updated_at'],
  notas_servico: ['id', 'empresa_id', 'numero', 'serie', 'n_dps', 'chave_acesso', 'classificacao', 'prest_cnpj', 'prest_nome', 'prest_im', 'prest_endereco', 'toma_cnpj', 'toma_nome', 'toma_endereco', 'dh_emi', 'd_compet', 'dh_proc', 'descricao_servico', 'cod_trib_nac', 'cod_trib_mun', 'cod_nbs', 'v_servico', 'v_bc', 'aliq_iss', 'v_issqn', 'v_liquido', 'v_trib_fed', 'v_trib_est', 'v_trib_mun', 'loc_emissao', 'loc_prestacao', 'categoria_id', 'contato_id', 'xml_original', 'created_at', 'updated_at'],
  ctes: ['id', 'empresa_id', 'chave_acesso', 'numero', 'serie', 'dh_emi', 'cfop', 'nat_op', 'modal', 'tp_cte', 'tp_serv', 'toma', 'emit_cnpj', 'emit_nome', 'emit_uf', 'rem_cnpj', 'rem_nome', 'rem_uf', 'dest_cnpj_cpf', 'dest_nome', 'dest_uf', 'uf_ini', 'uf_fim', 'mun_ini', 'mun_fim', 'v_total_prestacao', 'v_receber', 'v_icms', 'v_carga', 'pro_pred', 'n_prot', 'categoria_id', 'xml_original', 'created_at', 'updated_at'],
  cte_nfe_refs: ['id', 'cte_id', 'chave_nfe', 'nfe_id'],
  das_simples: ['id', 'empresa_id', 'mes', 'ano', 'faturamento', 'valor_das', 'status', 'observacoes', 'conta_id', 'data_pagamento', 'lancamento_id', 'created_at', 'updated_at'],
  parcelamento_simples: ['id', 'empresa_id', 'descricao', 'valor_total', 'qtd_parcelas', 'valor_entrada', 'valor_parcela', 'data_primeira_parcela', 'data_entrada', 'categoria_id', 'centro_custo_id', 'conta_id', 'status', 'observacoes', 'created_at', 'updated_at'],
  parcelamento_simples_debitos: ['id', 'parcelamento_id', 'empresa_id', 'periodo_apuracao', 'data_vencimento', 'numero_processo', 'saldo_original', 'valor_atualizado', 'created_at', 'updated_at'],
  parcelamento_simples_parcelas: ['id', 'parcelamento_id', 'empresa_id', 'numero', 'tipo', 'data_vencimento', 'valor', 'status', 'data_pagamento', 'valor_pago', 'conta_id', 'categoria_id', 'centro_custo_id', 'lancamento_id', 'created_at', 'updated_at'],
  canal_categoria_map: ['id', 'empresa_id', 'canal_venda', 'categoria_id', 'created_at', 'updated_at'],
};

const _syncingEntities = new Set();

async function syncContatoToFornecedor(contatoId, empresaId) {
  const lockKey = `contato:${contatoId}`;
  if (_syncingEntities.has(lockKey)) return;
  _syncingEntities.add(lockKey);
  try {
    const { rows: [contato] } = await pool.query('SELECT * FROM contatos WHERE id = $1', [contatoId]);
    if (!contato || !contato.is_fornecedor || !contato.cpf_cnpj) return;

    const cnpjDigits = contato.cpf_cnpj.replace(/\D/g, '');
    if (cnpjDigits.length !== 14) return;

    const { rows: fornecedores } = await pool.query(
      `SELECT * FROM fornecedores WHERE empresa_id = $1 AND cnpj_digits = $2`,
      [empresaId, cnpjDigits]
    );

    if (fornecedores.length > 0) {
      const f = fornecedores[0];
      const newRazao = contato.nome || f.razao_social;
      const newIe = contato.inscricao_estadual || f.ie;
      const newEstado = contato.uf || f.estado;
      if (f.razao_social === newRazao && f.ie === newIe && f.estado === newEstado && f.contato_id === contatoId) return;
      await pool.query(
        `UPDATE fornecedores SET razao_social = $1, nome_fantasia = $2, ie = $3, estado = $4, contato_id = $5, updated_at = NOW() WHERE id = $6`,
        [newRazao, contato.nome || f.nome_fantasia, newIe, newEstado, contatoId, f.id]
      );
    } else {
      const newId = uuidv4();
      await pool.query(
        `INSERT INTO fornecedores (id, empresa_id, cnpj, cnpj_digits, razao_social, nome_fantasia, ie, estado, contato_id, tipo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'A Padronizar')`,
        [newId, empresaId, contato.cpf_cnpj, cnpjDigits, contato.nome, contato.nome, contato.inscricao_estadual || null, contato.uf || null, contatoId]
      );
    }
  } catch (err) {
    console.error('syncContatoToFornecedor error:', err.message);
  } finally {
    _syncingEntities.delete(lockKey);
  }
}

async function syncFornecedorToContato(fornecedorId, empresaId) {
  const lockKey = `fornecedor:${fornecedorId}`;
  if (_syncingEntities.has(lockKey)) return;
  _syncingEntities.add(lockKey);
  try {
    const { rows: [fornecedor] } = await pool.query('SELECT * FROM fornecedores WHERE id = $1', [fornecedorId]);
    if (!fornecedor || !fornecedor.cnpj) return;

    const cnpjDigits = (fornecedor.cnpj_digits || fornecedor.cnpj.replace(/\D/g, ''));
    if (cnpjDigits.length !== 14) return;

    const { rows: contatos } = await pool.query(
      `SELECT * FROM contatos WHERE empresa_id = $1 AND REGEXP_REPLACE(cpf_cnpj, '[^0-9]', '', 'g') = $2`,
      [empresaId, cnpjDigits]
    );

    if (contatos.length > 0) {
      const c = contatos[0];
      const updates = {};
      if (fornecedor.razao_social && fornecedor.razao_social !== c.nome) updates.nome = fornecedor.razao_social;
      if (fornecedor.ie && fornecedor.ie !== c.inscricao_estadual) updates.inscricao_estadual = fornecedor.ie;
      if (fornecedor.estado && fornecedor.estado !== c.uf) updates.uf = fornecedor.estado;
      if (!c.is_fornecedor) updates.is_fornecedor = true;

      if (Object.keys(updates).length > 0) {
        const setClauses = Object.keys(updates).map((k, i) => `"${k}" = $${i + 2}`).join(', ');
        await pool.query(
          `UPDATE contatos SET ${setClauses}, updated_at = NOW() WHERE id = $1`,
          [c.id, ...Object.values(updates)]
        );
      }

      if (!fornecedor.contato_id) {
        await pool.query('UPDATE fornecedores SET contato_id = $1 WHERE id = $2', [c.id, fornecedorId]);
      }
    } else {
      const newId = uuidv4();
      await pool.query(
        `INSERT INTO contatos (id, empresa_id, nome, cpf_cnpj, is_fornecedor, inscricao_estadual, uf)
         VALUES ($1, $2, $3, $4, true, $5, $6)`,
        [newId, empresaId, fornecedor.razao_social, fornecedor.cnpj, fornecedor.ie || null, fornecedor.estado || null]
      );
      await pool.query('UPDATE fornecedores SET contato_id = $1 WHERE id = $2', [newId, fornecedorId]);
    }
  } catch (err) {
    console.error('syncFornecedorToContato error:', err.message);
  } finally {
    _syncingEntities.delete(lockKey);
  }
}

function sanitizeKeys(table, keys) {
  const allowed = ALLOWED_COLUMNS[table];
  if (!allowed) return keys;
  return keys.filter(k => allowed.includes(k));
}

function toDbValue(v) {
  if (v === undefined || v === '') return null;
  return v;
}

async function insertRecord(table, data) {
  const id = data.id || uuidv4();
  const record = { ...data, id };
  const keys = sanitizeKeys(table, Object.keys(record));
  const placeholders = keys.map((_, i) => `$${i + 1}`);
  const vals = keys.map(k => toDbValue(record[k]));

  const sql = `INSERT INTO "${table}" (${keys.map(k => `"${k}"`).join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`;
  const { rows } = await pool.query(sql, vals);
  return rows[0];
}

async function dbFilter(table, filters = {}, sort, limit) {
  const conditions = [];
  const values = [];
  let idx = 1;
  for (const [key, val] of Object.entries(filters)) {
    if (val === undefined || val === null) continue;
    conditions.push(`"${key}" = $${idx}`);
    values.push(val);
    idx++;
  }
  let sql = `SELECT * FROM "${table}"`;
  if (conditions.length) sql += ` WHERE ${conditions.join(' AND ')}`;
  if (sort) {
    const desc = sort.startsWith('-');
    const col = desc ? sort.slice(1) : sort;
    sql += ` ORDER BY "${col}" ${desc ? 'DESC' : 'ASC'}`;
  } else {
    sql += ` ORDER BY created_at DESC`;
  }
  if (limit) sql += ` LIMIT ${parseInt(limit, 10)}`;
  const { rows } = await pool.query(sql, values);
  return rows;
}

async function dbUpdate(table, id, data) {
  const keys = sanitizeKeys(table, Object.keys(data).filter(k => k !== 'id'));
  if (keys.length === 0) return;
  const sets = keys.map((k, i) => `"${k}" = $${i + 1}`);
  const vals = keys.map(k => toDbValue(data[k]));
  vals.push(id);
  const sql = `UPDATE "${table}" SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${vals.length} RETURNING *`;
  const { rows } = await pool.query(sql, vals);
  return rows[0];
}

async function dbDelete(table, id) {
  await pool.query(`DELETE FROM "${table}" WHERE id = $1`, [id]);
}

export { pool, ALLOWED_COLUMNS, sanitizeKeys, toDbValue, insertRecord, dbFilter, dbUpdate, dbDelete, syncContatoToFornecedor, syncFornecedorToContato };
