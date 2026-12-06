import { cn } from '@/lib/utils';

/**
 * PageLayout — wrapper padrão de página.
 * Substitui as ~9 variações de padding/spacing espalhadas no projeto.
 *
 * Uso:
 *   <PageLayout>...</PageLayout>
 *   <PageLayout spacing="lg">...</PageLayout>
 *   <PageLayout noPadding>...</PageLayout>
 */
export function PageLayout({ children, className, spacing = 'md', noPadding = false }) {
  const spacingMap = {
    sm: 'space-y-4',
    md: 'space-y-6',
    lg: 'space-y-8',
  };

  return (
    <div
      className={cn(
        !noPadding && 'p-6 lg:p-8',
        spacingMap[spacing],
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * PageHeader — linha de cabeçalho com título e ações opcionais.
 * Uso:
 *   <PageHeader title="Contas a Pagar" icon={<DollarSign />}>
 *     <Button>Nova Conta</Button>
 *   </PageHeader>
 */
export function PageHeader({ title, subtitle, icon, children, className }) {
  return (
    <div className={cn('flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4', className)}>
      <div>
        <div className="flex items-center gap-2">
          {icon && <span className="text-brand">{icon}</span>}
          <h1 className="text-2xl font-bold text-slate-800">{title}</h1>
        </div>
        {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {children && (
        <div className="flex items-center gap-2 flex-shrink-0">
          {children}
        </div>
      )}
    </div>
  );
}
