import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, CalendarClock } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { formatCurrency } from '@/utils/financeConstants';

export default function PagarMovimentacaoDialog({ open, onClose, movimentacao, creditoRotativo, onSuccess }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dataPagamento, setDataPagamento] = useState('');

  useEffect(() => {
    if (open && movimentacao) {
      const dataOrigem = movimentacao.data_movimentacao || movimentacao.created_at;
      if (dataOrigem) {
        setDataPagamento(dataOrigem.split('T')[0]);
      } else {
        setDataPagamento(new Date().toISOString().split('T')[0]);
      }
    }
  }, [open, movimentacao]);

  const handleHoje = () => {
    setDataPagamento(new Date().toISOString().split('T')[0]);
  };

  const handlePagar = async () => {
    if (!dataPagamento) {
      toast.error('Informe a data de pagamento');
      return;
    }
    if (!movimentacao?.lancamento_id) {
      toast.error('Movimentação sem lançamento vinculado');
      return;
    }

    setIsSubmitting(true);
    try {
      await base44.entities.Lancamento.update(movimentacao.lancamento_id, {
        status: 'pago',
        data_pagamento: dataPagamento,
      });

      toast.success('Pagamento registrado!');
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error('Erro ao registrar pagamento: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Pagar Encargo</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="bg-slate-50 rounded-lg p-3 text-sm border space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Descrição</span>
              <span className="font-medium text-right max-w-[200px] truncate">{movimentacao?.descricao}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Valor</span>
              <span className="font-semibold text-red-600">{formatCurrency(Math.abs(movimentacao?.valor || 0))}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Conta</span>
              <span className="font-medium">{creditoRotativo?.conta_id ? 'Conta do Rotativo' : '—'}</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Data de Pagamento *</Label>
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={dataPagamento}
                onChange={e => setDataPagamento(e.target.value)}
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 text-xs gap-1"
                onClick={handleHoje}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Hoje
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handlePagar} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Confirmar Pagamento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
