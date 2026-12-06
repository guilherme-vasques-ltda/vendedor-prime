import { useState, useMemo, useEffect } from 'react';

/**
 * usePagination — paginação client-side reutilizável.
 * Para ser usado nas páginas que recebem todos os dados de uma vez
 * e precisam paginar no frontend.
 *
 * @param {Array}  data      Array completo de dados
 * @param {number} pageSize  Itens por página (padrão: 50)
 * @returns { pagedData, page, setPage, totalPages, totalItems, PaginationControls }
 *
 * Uso:
 *   const { pagedData, page, setPage, totalPages } = usePagination(filteredData, 50);
 */
export function usePagination(data = [], pageSize = 50) {
  const [page, setPage] = useState(1);

  // Resetar para página 1 quando os dados mudam (ex: ao filtrar)
  useEffect(() => {
    setPage(1);
  }, [data.length]);

  const totalItems = data.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedData = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return data.slice(start, start + pageSize);
  }, [data, safePage, pageSize]);

  return {
    pagedData,
    page: safePage,
    setPage,
    totalPages,
    totalItems,
    pageSize,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
  };
}
