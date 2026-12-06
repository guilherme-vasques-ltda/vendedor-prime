export const MOTIVOS_PERDA = [
  { value: 'deterioracao', label: 'Deterioração' },
  { value: 'roubo_furto', label: 'Roubo/Furto' },
  { value: 'avaria', label: 'Avaria' },
  { value: 'obsolescencia', label: 'Obsolescência' },
  { value: 'validade_vencida', label: 'Validade Vencida' },
  { value: 'quebra', label: 'Quebra' },
  { value: 'consumo_interno', label: 'Consumo Interno' },
  { value: 'amostra', label: 'Amostra/Brinde' },
  { value: 'outros', label: 'Outros' },
];

export const MOTIVOS_PERDA_MAP = Object.fromEntries(MOTIVOS_PERDA.map(m => [m.value, m.label]));
