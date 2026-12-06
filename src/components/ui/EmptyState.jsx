import { cn } from '@/lib/utils';

/**
 * EmptyState — estado vazio unificado.
 * Substitui as ~95 implementações ad-hoc espalhadas no projeto.
 *
 * Uso:
 *   <EmptyState
 *     icon={<Package className="w-10 h-10" />}
 *     title="Nenhum produto encontrado"
 *     description="Adicione seu primeiro produto para começar."
 *     action={<Button onClick={...}>Adicionar produto</Button>}
 *   />
 */
export function EmptyState({ icon, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center py-16 px-6', className)}>
      {icon && (
        <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center mb-4 text-slate-400">
          {icon}
        </div>
      )}
      {title && (
        <h3 className="text-lg font-semibold text-slate-700 mb-1">{title}</h3>
      )}
      {description && (
        <p className="text-sm text-slate-500 max-w-sm mb-4">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/**
 * EmptyTableRow — empty state para dentro de tabelas.
 * Uso: <TableRow><EmptyTableRow colSpan={5} message="Nenhum resultado." /></TableRow>
 */
export function EmptyTableRow({ colSpan = 1, message = 'Nenhum registro encontrado.' }) {
  return (
    <tr>
      <td colSpan={colSpan} className="text-center py-10 text-slate-400 text-sm">
        {message}
      </td>
    </tr>
  );
}
