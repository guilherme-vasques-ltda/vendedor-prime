// Inclua a nota aberta mesmo se uma atualização da lista a tirar da página.
export function consultaStatusNFe(tipo, empresaId, idsVisiveis, notaAbertaId = null) {
  const ids = new Set(idsVisiveis);
  if (notaAbertaId) ids.add(notaAbertaId);
  const lista = [...ids].sort().map(encodeURIComponent).join(',');
  return {
    queryKey: [`nfe-${tipo}-map`, empresaId, lista],
    enabled: !!empresaId && !!lista,
    queryFn: async ({ signal }) => {
      const url = `/api/nfe-${tipo}-status?empresa_id=${encodeURIComponent(empresaId)}&ids=${lista}`;
      const res = await fetch(url, { credentials: 'include', signal });
      if (!res.ok) throw new Error('Erro ao consultar a situação das notas fiscais.');
      return res.json();
    },
  };
}
