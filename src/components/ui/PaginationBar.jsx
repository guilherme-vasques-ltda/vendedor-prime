import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * PaginationBar — barra de paginação unificada.
 * Usar em conjunto com usePagination hook.
 *
 * Uso:
 *   const { pagedData, page, setPage, totalPages, totalItems } = usePagination(data, 50);
 *   ...
 *   <PaginationBar page={page} totalPages={totalPages} totalItems={totalItems} onPageChange={setPage} />
 */
export function PaginationBar({ page, totalPages, totalItems, pageSize = 50, onPageChange, className = '' }) {
  if (totalPages <= 1) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);

  return (
    <div className={`flex items-center justify-between px-2 py-3 border-t border-slate-100 ${className}`}>
      <span className="text-xs text-slate-500">
        Exibindo {start}–{end} de {totalItems} registros
      </span>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="h-7 w-7 p-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <span className="text-xs text-slate-600 px-2">
          {page} / {totalPages}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          className="h-7 w-7 p-0"
        >
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
