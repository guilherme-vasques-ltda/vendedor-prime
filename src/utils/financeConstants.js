export { TIPO_CONTA_LABELS, formatBRL, normalizeDate, formatDate } from './finimpConstants';

export const formatCurrency = (val) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(parseFloat(val) || 0);

export const ROTATIVO_TIPO_LABELS = {
  liberacao: 'Liberação',
  amortizacao: 'Amortização',
  juros: 'Juros',
  correcao_monetaria: 'Correção Monetária',
  iof: 'IOF',
  pagamento_juros: 'Pgto Juros',
  pagamento_cm: 'Pgto CM',
  pagamento_iof: 'Pgto IOF',
  outros: 'Outros',
};

export const ROTATIVO_SITUACAO_CONFIG = {
  normal: { label: 'Normal', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  inadimplente: { label: 'Inadimplente', className: 'bg-red-50 text-red-700 border-red-200' },
  vencido: { label: 'Vencido', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  quitado: { label: 'Quitado', className: 'bg-slate-50 text-slate-700 border-slate-200' },
};

export const ROTATIVO_CHARGE_TYPES = ['juros', 'correcao_monetaria', 'iof'];

export const ROTATIVO_NEGATIVE_TYPES = ['amortizacao', 'pagamento_juros', 'pagamento_cm', 'pagamento_iof', 'outros'];

export const ROTATIVO_TIPO_OPTIONS = [
  { value: 'liberacao', label: 'Liberação de Crédito', color: 'green' },
  { value: 'amortizacao', label: 'Amortização / Pagamento', color: 'red' },
  { value: 'juros', label: 'Juros', color: 'red' },
  { value: 'correcao_monetaria', label: 'Correção Monetária', color: 'red' },
  { value: 'iof', label: 'IOF', color: 'red' },
  { value: 'outros', label: 'Outros', color: 'red' },
];

export const parseBRLValue = (val) => {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return val;
  const cleaned = String(val).replace(/R\$\s?/g, '').replace(/\./g, '').replace(',', '.').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
};

export const parseDateValue = (val) => {
  if (!val) return '';
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substring(0, 10);
  const match = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (match) {
    const [, d, m, y] = match;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  if (typeof val === 'number' || /^\d+$/.test(s)) {
    const num = typeof val === 'number' ? val : Number(s);
    const date = new Date((num - 25569) * 86400 * 1000);
    if (!isNaN(date.getTime())) return date.toISOString().substring(0, 10);
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) return parsed.toISOString().substring(0, 10);
  return s;
};
