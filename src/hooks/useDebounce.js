import { useState, useEffect } from 'react';

/**
 * useDebounce — adia a atualização de um valor por `delay` ms.
 * Substitui o padrão useEffect + setTimeout espalhado em ~8 páginas.
 *
 * @param {*}      value  Valor a ser debounced (string, number, etc.)
 * @param {number} delay  Atraso em ms (padrão: 300ms)
 * @returns        Valor debounced
 *
 * Uso:
 *   const [search, setSearch] = useState('');
 *   const debouncedSearch = useDebounce(search, 400);
 *
 *   useQuery({ queryKey: ['items', debouncedSearch], ... });
 */
export function useDebounce(value, delay = 300) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}
