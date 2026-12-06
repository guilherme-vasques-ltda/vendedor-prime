export const TIPO_MOV_LABELS = {
  iof: 'IOF',
  iof_diario: 'IOF Diário',
  ir: 'IR',
  tarifa_contrato: 'Tarifa de Contrato',
  despesas_our: 'Despesas OUR',
  juros: 'Juros',
  liberacao_cambio: 'Liberação Câmbio',
  amortizacao: 'Amortização',
  despesa_banqueiro: 'Despesa Banqueiro',
  devolucao_iof: 'Devolução IOF',
  liquidacao: 'Liquidação',
  outros: 'Outros'
};

export const STATUS_MOV_LABELS = {
  contratacao: 'Contratação',
  pagamento: 'Pagamento'
};

export const TIPO_FIN_LABELS = {
  mercadorias: 'Mercadorias',
  gastos_locais: 'Gastos Locais'
};

export const TIPO_CONTA_LABELS = {
  corrente: 'Conta Corrente',
  poupanca: 'Poupança',
  investimento: 'Investimento',
  carteira_digital: 'Carteira Digital',
  caixa: 'Caixa',
  cartao_credito: 'Cartão de Crédito'
};

export const CHARGE_TYPES = ['iof', 'ir', 'tarifa_contrato', 'juros', 'despesas_our', 'despesa_banqueiro', 'liquidacao', 'outros'];

export const MOVEMENT_TYPES = [
  { key: 'tarifa_contrato', label: 'Tarifa de Contrato' },
  { key: 'juros', label: 'Juros' },
  { key: 'ir', label: 'IR (Imposto de Renda)' },
  { key: 'iof', label: 'IOF Crédito' },
  { key: 'iof_diario', label: 'IOF Crédito Diário' },
  { key: 'despesas_our', label: 'Despesas OUR' },
  { key: 'liberacao_cambio', label: 'Liberação Câmbio' },
  { key: 'amortizacao', label: 'Amortização' },
  { key: 'despesa_banqueiro', label: 'Despesa Banqueiro' },
  { key: 'devolucao_iof', label: 'Devolução IOF' },
  { key: 'liquidacao', label: 'Liquidação' },
  { key: 'outros', label: 'Outros' },
];

export const formatUSD = (val) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD' }).format(parseFloat(val) || 0);

export const formatBRL = (val) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(parseFloat(val) || 0);

export const normalizeDate = (dateStr) => {
  if (!dateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return dateStr.substring(0, 10);
  if (/^\d{2}\/\d{2}\/\d{4}/.test(dateStr)) {
    const [d, m, y] = dateStr.split('/');
    return `${y}-${m}-${d}`;
  }
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) return parsed.toISOString().substring(0, 10);
  return dateStr;
};

export const formatDate = (date) => {
  const norm = normalizeDate(date);
  if (/^\d{4}-\d{2}-\d{2}$/.test(norm)) {
    const [y, m, d] = norm.split('-');
    return `${d}/${m}/${y}`;
  }
  return date || '—';
};

export const getUsdFromObservacoes = (obs) => {
  const match = (obs || '').match(/USD\s*([\d.,]+)/i);
  return match ? parseFloat(match[1].replace(',', '.')) : 0;
};

export const getDolarFromObservacoes = (obs) => {
  const match = (obs || '').match(/@\s*([\d.]+)/);
  return match ? Number(match[1]) : 0;
};

export const findRelatedMov = (lancamento, movimentacoes) => {
  let rm = movimentacoes.find(m => m.lancamento_id === lancamento.id);
  if (!rm) {
    const obs = (lancamento.observacoes || '').toLowerCase();
    if (obs.includes('pagamento futuro') || obs.includes('liberação câmbio') || obs.includes('liberacao cambio')) {
      rm = movimentacoes.find(m => m.tipo_movimentacao === 'liberacao_cambio' && m.data_movimentacao === lancamento.data_competencia);
    }
  }
  return rm;
};
