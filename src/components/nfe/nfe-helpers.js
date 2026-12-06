import { format, parseISO } from 'date-fns';
import { formatCurrency } from '@/lib/formatters';

export const TPAG_MAP = {
  '01': 'Dinheiro', '02': 'Cheque', '03': 'Cartão Crédito', '04': 'Cartão Débito',
  '05': 'Crédito Loja', '10': 'Vale Alimentação', '11': 'Vale Refeição', '12': 'Vale Presente',
  '13': 'Vale Combustível', '14': 'Duplicata Mercantil', '15': 'Boleto Bancário',
  '16': 'Depósito Bancário', '17': 'PIX', '18': 'Transferência', '19': 'Cashback',
  '90': 'Sem Pagamento', '99': 'Outros',
};

export const formatBRL = formatCurrency;

export const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const d = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    return format(d, 'dd/MM/yyyy HH:mm');
  } catch {
    return dateStr;
  }
};
