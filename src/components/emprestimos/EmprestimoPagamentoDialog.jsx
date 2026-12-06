import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { formatCurrency, formatDate, TIPO_CONTA_LABELS as tipoLabels } from '@/utils/financeConstants';
import { normalizeDate } from '@/utils/financeConstants';

export default function EmprestimoPagamentoDialog({ open, onClose, lancamento, loan, contas, onSuccess }) {
  const [payData, setPayData] = useState({ data_pagamento: '', conta_id: '', valor_amortizacao: 0, valor_juros: 0, valor: 0 });
  const [isPaying, setIsPaying] = useState(false);

  useEffect(() => {
    if (open && lancamento) {
      const contaPadrao = lancamento.conta_id || loan?.conta_id || '';
      setPayData({
        data_pagamento: normalizeDate(lancamento.data_vencimento) || '',
        conta_id: contaPadrao,
        valor_amortizacao: lancamento.valor_amortizacao || 0,
        valor_juros: lancamento.valor_juros || 0,
        valor: lancamento.valor || 0,
      });
    }
  }, [open, lancamento]);

  const handlePayValueChange = (field, value) => {
    setPayData(prev => {
      const next = { ...prev, [field]: value };
      if (field === 'valor_amortizacao' || field === 'valor_juros') {
        next.valor = Number(Number(next.valor_amortizacao || 0) + Number(next.valor_juros || 0)).toFixed(2);
      }
      return next;
    });
  };

  const handlePay = async () => {
    setIsPaying(true);
    try {
      await base44.functions.invoke('manageEmprestimos', {
        action: 'pay_installment',
        payload: {
          lancamento_id: lancamento.id,
          empresa_id: loan?.empresa_id || lancamento.empresa_id,
          data_pagamento: payData.data_pagamento || lancamento.data_vencimento,
          conta_id: payData.conta_id || undefined,
          valor: Number(payData.valor),
          valor_amortizacao: Number(payData.valor_amortizacao),
          valor_juros: Number(payData.valor_juros),
        }
      });
      toast.success("Parcela baixada com sucesso!");
      onSuccess();
    } catch (error) {
      console.error(error);
      toast.error("Erro ao baixar parcela.");
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Baixar Pagamento</DialogTitle>
        </DialogHeader>
        {lancamento && (
          <div className="space-y-4 py-2">
            <div className="bg-slate-50 rounded-lg p-3 text-sm space-y-1">
              <p><span className="text-slate-500">Parcela:</span> {lancamento.parcela_atual}/{loan.numero_parcelas}</p>
              <p><span className="text-slate-500">Valor:</span> {formatCurrency(lancamento.valor)}</p>
              <p><span className="text-slate-500">Vencimento:</span> {formatDate(lancamento.data_vencimento)}</p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Amortização (R$)</Label>
                <Input
                  type="number" step="0.01"
                  value={payData.valor_amortizacao}
                  onChange={e => handlePayValueChange('valor_amortizacao', e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Juros (R$)</Label>
                <Input
                  type="number" step="0.01"
                  value={payData.valor_juros}
                  onChange={e => handlePayValueChange('valor_juros', e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Total (R$)</Label>
                <Input
                  type="number" step="0.01"
                  value={payData.valor}
                  onChange={e => setPayData({ ...payData, valor: e.target.value })}
                  className="font-semibold"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Data do Pagamento</Label>
              <Input
                type="date"
                value={payData.data_pagamento}
                onChange={e => setPayData({ ...payData, data_pagamento: e.target.value })}
              />
              <p className="text-[10px] text-muted-foreground">Se não informada, será usada a data de vencimento.</p>
            </div>
            <div className="space-y-2">
              <Label>Conta de Pagamento</Label>
              <Select value={payData.conta_id} onValueChange={v => setPayData({ ...payData, conta_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Manter conta atual" />
                </SelectTrigger>
                <SelectContent>
                  {contas.map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome} <span className="text-muted-foreground text-xs ml-1">({tipoLabels[c.tipo] || c.tipo})</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handlePay} disabled={isPaying} className="bg-emerald-600 hover:bg-emerald-700">
            {isPaying && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Confirmar Baixa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
