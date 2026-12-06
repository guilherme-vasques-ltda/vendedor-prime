import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { ROTATIVO_TIPO_LABELS as tipoLabels, ROTATIVO_NEGATIVE_TYPES as negativeTypes, ROTATIVO_CHARGE_TYPES } from '@/utils/financeConstants';

export default function EditMovimentacaoDialog({ open, onClose, movimentacao, creditoRotativo, allMovimentacoes, onSuccess }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState({
    data_movimentacao: movimentacao?.data_movimentacao || '',
    valor: Math.abs(movimentacao?.valor || 0).toString(),
  });

  const isNegative = negativeTypes.includes(movimentacao?.tipo);
  const oldValorAbs = Math.abs(parseFloat(movimentacao?.valor) || 0);
  const newValorAbs = Number(form.valor) || 0;

  const handleSave = async () => {
    if (!form.data_movimentacao || !newValorAbs) {
      toast.error('Preencha data e valor');
      return;
    }

    setIsSubmitting(true);
    try {
      const newValorFinal = isNegative ? -newValorAbs : newValorAbs;

      const isCharge = ROTATIVO_CHARGE_TYPES.includes(movimentacao?.tipo);

      const valorDiff = newValorFinal - (parseFloat(movimentacao.valor) || 0);

      await base44.entities.MovimentacaoRotativo.update(movimentacao.id, {
        data_movimentacao: form.data_movimentacao,
        valor: newValorFinal,
        saldo_devedor: isCharge ? (parseFloat(movimentacao.saldo_devedor) || 0) : (parseFloat(movimentacao.saldo_devedor) || 0) + valorDiff,
      });

      if (!isCharge) {
        const novoSaldo = (parseFloat(creditoRotativo.saldo_devedor) || 0) + valorDiff;
        await base44.entities.CreditoRotativo.update(creditoRotativo.id, {
          saldo_devedor: Number(novoSaldo.toFixed(2)),
        });
      }

      if (movimentacao.lancamento_id) {
        await base44.entities.Lancamento.update(movimentacao.lancamento_id, {
          valor: newValorAbs,
          data_vencimento: form.data_movimentacao,
          data_competencia: form.data_movimentacao,
        });
      }

      // If editing a liberação, also update the associated pending devolução
      if (movimentacao.tipo === 'liberacao') {
        const lancamentosRotativo = await base44.entities.Lancamento.filter({ credito_rotativo_id: creditoRotativo.id });
        const devolucoesPendentes = lancamentosRotativo
          .filter(l => l.tipo === 'saida' && l.status === 'pendente' && l.descricao?.startsWith('Devolução Rotativo'));
        
        // Find the devolução with matching old valor
        const devMatch = devolucoesPendentes.find(d => Math.abs(parseFloat(d.valor) - oldValorAbs) < 0.01);
        if (devMatch) {
          await base44.entities.Lancamento.update(devMatch.id, {
            valor: newValorAbs,
          });
        }
      }

      if (!isCharge) {
        const sorted = [...allMovimentacoes].sort((a, b) => {
          const d = new Date(a.data_movimentacao) - new Date(b.data_movimentacao);
          return d !== 0 ? d : new Date(a.created_at) - new Date(b.created_at);
        });
        
        const idx = sorted.findIndex(m => m.id === movimentacao.id);
        if (idx >= 0 && idx < sorted.length - 1) {
          let runSaldo = (parseFloat(movimentacao.saldo_devedor) || 0) + valorDiff;
          for (let i = idx + 1; i < sorted.length; i++) {
            const isSubsequentCharge = ROTATIVO_CHARGE_TYPES.includes(sorted[i].tipo);
            if (!isSubsequentCharge) {
              runSaldo = runSaldo + (parseFloat(sorted[i].valor) || 0);
            }
            await base44.entities.MovimentacaoRotativo.update(sorted[i].id, {
              saldo_devedor: Number(runSaldo.toFixed(2)),
            });
          }
        }
      }

      toast.success('Movimentação atualizada!');
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error('Erro ao atualizar: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Editar Movimentação</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="bg-slate-50 rounded-lg p-3 text-sm border">
            <div className="flex justify-between">
              <span className="text-slate-500">Tipo</span>
              <span className="font-medium">{tipoLabels[movimentacao?.tipo] || movimentacao?.tipo}</span>
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-slate-500">Descrição</span>
              <span className="font-medium text-right max-w-[200px] truncate">{movimentacao?.descricao}</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Data *</Label>
            <Input
              type="date"
              value={form.data_movimentacao}
              onChange={e => setForm(prev => ({ ...prev, data_movimentacao: e.target.value }))}
            />
          </div>

          <div className="space-y-2">
            <Label>Valor (R$) *</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={form.valor}
              onChange={e => setForm(prev => ({ ...prev, valor: e.target.value }))}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSave} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}