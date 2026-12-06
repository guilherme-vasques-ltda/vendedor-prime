import { useState, useCallback } from 'react';

/**
 * Hook para persistir estado no localStorage.
 * Substitui o padrão loadFilters/saveFilters duplicado em ContasPagar, ContasReceber, VisaoGeral.
 *
 * Uso:
 *   const [filters, setFilters] = useLocalStorage('contasPagar_filters', defaultFilters);
 */
export function useLocalStorage(key, defaultValue) {
  const [value, setValue] = useState(() => {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : defaultValue;
    } catch {
      return defaultValue;
    }
  });

  const setStoredValue = useCallback((updater) => {
    setValue(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Silenciosamente ignora erros de storage cheio
      }
      return next;
    });
  }, [key]);

  return [value, setStoredValue];
}
