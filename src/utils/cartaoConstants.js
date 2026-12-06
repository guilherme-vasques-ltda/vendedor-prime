export const BANDEIRAS = [
  { value: 'visa', label: 'Visa' },
  { value: 'mastercard', label: 'Mastercard' },
  { value: 'elo', label: 'Elo' },
  { value: 'amex', label: 'American Express' },
  { value: 'hipercard', label: 'Hipercard' },
  { value: 'outro', label: 'Outro' },
];

export const BANDEIRA_LABELS = {
  visa: 'Visa', mastercard: 'Mastercard', elo: 'Elo',
  amex: 'Amex', hipercard: 'Hipercard', outro: 'Outro'
};

export const BANDEIRA_COLORS = {
  visa: 'bg-blue-100 text-blue-700',
  mastercard: 'bg-orange-100 text-orange-700',
  elo: 'bg-yellow-100 text-yellow-700',
  amex: 'bg-teal-100 text-teal-700',
  hipercard: 'bg-red-100 text-red-700',
  outro: 'bg-slate-100 text-slate-700'
};

export const FATURA_STATUS_CONFIG = {
  aberta: { label: 'Aberta', color: 'bg-blue-100 text-blue-700', border: 'border-blue-200' },
  fechada: { label: 'Fechada', color: 'bg-yellow-100 text-yellow-700', border: 'border-yellow-200' },
  paga: { label: 'Paga', color: 'bg-emerald-100 text-emerald-700', border: 'border-emerald-200' },
};

export const formatCurrencyBRL = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);
