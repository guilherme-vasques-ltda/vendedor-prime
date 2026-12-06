import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { TrendingUp, TrendingDown, DollarSign, AlertCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export default function StatsCards({ kpis, isLoading }) {
  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

  const cards = [
    {
      title: 'Receitas',
      value: kpis?.receitas?.value || 0,
      change: kpis?.receitas?.change,
      icon: TrendingUp,
      color: 'text-green-600',
      bgColor: 'bg-green-50',
      textColor: 'text-green-600'
    },
    {
      title: 'Despesas',
      value: kpis?.despesas?.value || 0,
      change: kpis?.despesas?.change,
      icon: TrendingDown,
      color: 'text-red-600',
      bgColor: 'bg-red-50',
      textColor: 'text-red-600'
    },
    {
      title: 'Resultado',
      value: kpis?.resultado?.value || 0,
      change: null, // No comparisons for result as per prompt requirement (or simple diff)
      icon: DollarSign,
      color: (kpis?.resultado?.value || 0) >= 0 ? 'text-green-600' : 'text-red-600',
      bgColor: (kpis?.resultado?.value || 0) >= 0 ? 'bg-green-50' : 'bg-red-50',
      textColor: (kpis?.resultado?.value || 0) >= 0 ? 'text-green-600' : 'text-red-600'
    },
    {
      title: 'Contas a Receber (Vencidas)',
      value: kpis?.overdue?.value || 0,
      change: null,
      icon: AlertCircle,
      color: 'text-orange-600',
      bgColor: 'bg-orange-50',
      textColor: 'text-orange-600'
    }
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card, index) => (
        <Card key={index} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-5">
            {isLoading ? (
              <div className="space-y-3">
                <div className="flex justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-10 w-10 rounded-xl" />
                </div>
                <Skeleton className="h-8 w-32" />
                <Skeleton className="h-4 w-16" />
              </div>
            ) : (
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">{card.title}</p>
                  <p className={cn("text-2xl font-bold mt-1", card.textColor)}>
                    {formatCurrency(card.value)}
                  </p>
                  {card.change !== null && card.change !== undefined && (
                    <p className={cn("text-xs font-medium mt-2 flex items-center gap-1", 
                      card.change >= 0 ? "text-green-600" : "text-red-600"
                    )}>
                      {card.change >= 0 ? "+" : ""}{card.change.toFixed(1)}%
                      <span className="text-slate-400 font-normal">vs período anterior</span>
                    </p>
                  )}
                </div>
                <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", card.bgColor)}>
                  <card.icon className={cn("w-5 h-5", card.color)} />
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}