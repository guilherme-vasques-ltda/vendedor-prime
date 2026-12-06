import React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Lock, Unlock, CheckCircle2, CreditCard } from 'lucide-react';
import { FATURA_STATUS_CONFIG, formatCurrencyBRL } from '@/utils/cartaoConstants';

const STATUS_ICONS = {
  aberta: Unlock,
  fechada: Lock,
  paga: CheckCircle2,
};

export default function FaturaList({ faturas, lancamentos, onSelectFatura, selectedFaturaId, onPagarFatura }) {
  const getLancamentosByFatura = (faturaId) => lancamentos.filter(l => l.fatura_id === faturaId);

  return (
    <div className="space-y-3">
      {faturas.length === 0 && (
        <div className="text-center py-8 text-slate-400">
          <CreditCard className="w-10 h-10 mx-auto mb-2 opacity-50" />
          <p>Nenhuma fatura encontrada.</p>
        </div>
      )}
      {faturas.map(fatura => {
        const cfg = FATURA_STATUS_CONFIG[fatura.status] || FATURA_STATUS_CONFIG.aberta;
        const Icon = STATUS_ICONS[fatura.status] || STATUS_ICONS.aberta;
        const faturaLancs = getLancamentosByFatura(fatura.id);
        const valorCalculado = faturaLancs.reduce((sum, l) => sum + (l.valor || 0), 0);
        const isSelected = selectedFaturaId === fatura.id;
        const mesLabel = (() => {
          const [y, m] = fatura.mes_referencia.split('-');
          const d = new Date(parseInt(y), parseInt(m) - 1, 1);
          return format(d, 'MMMM yyyy', { locale: ptBR });
        })();

        return (
          <Card 
            key={fatura.id} 
            className={`cursor-pointer transition-all hover:shadow-md ${isSelected ? 'ring-2 ring-brand shadow-md' : ''} ${cfg.border}`}
            onClick={() => onSelectFatura(fatura.id)}
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${cfg.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 capitalize">{mesLabel}</p>
                    <div className="flex gap-3 text-xs text-slate-500 mt-0.5">
                      <span>Fecha: {format(new Date(fatura.data_fechamento + 'T12:00:00'), 'dd/MM')}</span>
                      <span>Vence: {format(new Date(fatura.data_vencimento + 'T12:00:00'), 'dd/MM')}</span>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-bold text-lg text-slate-800">{formatCurrencyBRL(valorCalculado)}</p>
                  <Badge className={cfg.color}>{cfg.label}</Badge>
                </div>
              </div>
              {fatura.status === 'fechada' && (
                <Button 
                  size="sm" 
                  className="w-full mt-3 bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={(e) => { e.stopPropagation(); onPagarFatura(fatura); }}
                >
                  <CheckCircle2 className="w-4 h-4 mr-1" /> Pagar Fatura
                </Button>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}