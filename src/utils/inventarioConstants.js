export const INVENTARIO_STATUS = [
  { value: 'rascunho', label: 'Rascunho' },
  { value: 'em_contagem', label: 'Em Contagem' },
  { value: 'apurado', label: 'Apurado' },
  { value: 'finalizado', label: 'Finalizado' },
  { value: 'cancelado', label: 'Cancelado' },
];

export const INVENTARIO_STATUS_MAP = Object.fromEntries(INVENTARIO_STATUS.map(s => [s.value, s.label]));

export const INVENTARIO_STATUS_COLORS = {
  rascunho: 'bg-gray-100 text-gray-700',
  em_contagem: 'bg-blue-100 text-blue-700',
  apurado: 'bg-yellow-100 text-yellow-700',
  finalizado: 'bg-green-100 text-green-700',
  cancelado: 'bg-red-100 text-red-700',
};
