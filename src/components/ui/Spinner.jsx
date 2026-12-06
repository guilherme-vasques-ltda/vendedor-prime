import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const sizeMap = {
  xs: 'w-3 h-3',
  sm: 'w-4 h-4',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
  xl: 'w-10 h-10',
};

/**
 * Spinner — indicador de carregamento unificado.
 * Substitui as ~20 variações de animate-spin espalhadas no projeto.
 *
 * @param {'xs'|'sm'|'md'|'lg'|'xl'} size
 * @param {string} className  classes extras opcionais
 */
export function Spinner({ size = 'md', className }) {
  return (
    <Loader2
      className={cn('animate-spin text-brand', sizeMap[size], className)}
    />
  );
}

/**
 * SpinnerPage — loading de tela cheia, centralizado.
 */
export function SpinnerPage({ label = 'Carregando...' }) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
      <Spinner size="lg" />
      {label && <p className="text-slate-500 text-sm">{label}</p>}
    </div>
  );
}

/**
 * SpinnerInline — spinner inline para botões e células de tabela.
 */
export function SpinnerInline({ size = 'sm', className }) {
  return <Spinner size={size} className={cn('mr-2', className)} />;
}
