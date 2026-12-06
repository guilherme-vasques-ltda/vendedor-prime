const TIPOS_ENTRADA_ESTOQUE = ['entrada', 'entrada_manual', 'ajuste_positivo', 'transferencia_entrada', 'inventario_ajuste_positivo', 'entrada_devolucao'];
const TIPOS_SAIDA_ESTOQUE = ['saida', 'saida_nfe', 'venda', 'perda', 'ajuste_negativo', 'transferencia_saida', 'inventario_ajuste_negativo'];
const TIPOS_COMPRAS_ESTOQUE = ['entrada', 'entrada_manual', 'ajuste_positivo', 'inventario_ajuste_positivo'];

const ENTITY_MAP = {
  Empresa: 'empresas',
  UserEmpresa: 'user_empresas',
  Banco: 'bancos',
  Conta: 'contas',
  Categoria: 'categorias',
  Contato: 'contatos',
  CentroCusto: 'centros_custo',
  Lancamento: 'lancamentos',
  CartaoCredito: 'cartoes_credito',
  Fatura: 'faturas',
  Tag: 'tags',
  Emprestimo: 'emprestimos',
  CreditoRotativo: 'credito_rotativo',
  MovimentacaoRotativo: 'movimentacoes_rotativo',
  RegraOFX: 'regras_ofx',
  HistoricoImportacaoOFX: 'historico_importacao_ofx',
  DreEstrutura: 'dre_estrutura',
  Feriado: 'feriados',
  PatrimonioAtivo: 'patrimonio_ativos',
  PatrimonioDepreciacao: 'patrimonio_depreciacao',
  Finimp: 'finimp',
  FinimpMovimentacao: 'finimp_movimentacoes',
  NotaFiscal: 'notas_fiscais',
  NotaFiscalItem: 'notas_fiscais_itens',
  NotaFiscalPagamento: 'notas_fiscais_pagamentos',
  NotaFiscalDuplicata: 'notas_fiscais_duplicatas',
  OrigemCodigo: 'origem_codigo',
  Fornecedor_MP: 'fornecedores',
  Produto: 'produtos',
  ProdutoEstrutura: 'produto_estrutura',
  ItemFornecedor: 'item_fornecedor',
  EstoqueDeposito: 'estoque_depositos',
  EstoqueSaldo: 'estoque_saldos',
  EstoqueMovimentacao: 'estoque_movimentacoes',
  EstoqueFechamento: 'estoque_fechamentos',
  EstoquePerdaDocumento: 'estoque_perda_documentos',
  NfSeries: 'nf_series',
  ClassificacaoFiscal: 'classificacao_fiscal',
  NotaServico: 'notas_servico',
  CTe: 'ctes',
  CTeNFeRef: 'cte_nfe_refs',
  DasSimples: 'das_simples',
  CanalCategoriaMap: 'canal_categoria_map',
};

function getTableName(entityName) {
  const table = ENTITY_MAP[entityName];
  if (!table) throw new Error(`Unknown entity: ${entityName}`);
  return table;
}

export { TIPOS_ENTRADA_ESTOQUE, TIPOS_SAIDA_ESTOQUE, TIPOS_COMPRAS_ESTOQUE, ENTITY_MAP, getTableName };
