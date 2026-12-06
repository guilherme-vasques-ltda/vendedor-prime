export const PATRIMONIO_CATEGORIAS = [
  { value: 'Veículos', label: 'Veículos', vida_util_meses: 60 },
  { value: 'Móveis e Utensílios', label: 'Móveis e Utensílios', vida_util_meses: 120 },
  { value: 'Equipamentos de Informática', label: 'Equipamentos de Informática', vida_util_meses: 60 },
  { value: 'Máquinas e Equipamentos', label: 'Máquinas e Equipamentos', vida_util_meses: 120 },
  { value: 'Imóveis', label: 'Imóveis', vida_util_meses: 300 },
];

export const PATRIMONIO_STATUS = {
  EM_USO: 'em_uso',
  BAIXADO: 'baixado',
  VENDIDO: 'vendido',
};

export const PATRIMONIO_STATUS_LABELS = {
  em_uso: 'Em Uso',
  baixado: 'Baixado',
  vendido: 'Vendido',
};

export const DEFAULT_VIDA_UTIL = 60;

export function getVidaUtilByCategoria(categoria) {
  const cat = PATRIMONIO_CATEGORIAS.find(c => c.value === categoria);
  return cat ? cat.vida_util_meses : DEFAULT_VIDA_UTIL;
}

export function formatCurrencyBRL(val) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
}
