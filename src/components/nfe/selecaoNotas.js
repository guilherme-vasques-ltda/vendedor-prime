// Em uma atualização gradual o servidor anterior ainda devolve as notas completas.
export function selecaoCompleta({ ids, data, total }) {
  const selecao = new Set(ids ?? data.map(nota => nota.id));
  return selecao.size === total ? selecao : null;
}
