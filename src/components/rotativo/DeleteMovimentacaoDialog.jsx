import React, { useState } from 'react';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { ROTATIVO_CHARGE_TYPES } from '@/utils/financeConstants';

export default function DeleteMovimentacaoDialog({ open, onClose, movimentacao, creditoRotativo, allMovimentacoes, onSuccess }) {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    if (!movimentacao) return;
    setIsDeleting(true);
    try {
      const valorMov = parseFloat(movimentacao.valor) || 0;
      const isCharge = ROTATIVO_CHARGE_TYPES.includes(movimentacao?.tipo);
      const novoSaldo = isCharge ? (parseFloat(creditoRotativo.saldo_devedor) || 0) : (parseFloat(creditoRotativo.saldo_devedor) || 0) - valorMov;

      if (movimentacao.lancamento_id) {
        await base44.entities.Lancamento.delete(movimentacao.lancamento_id);
      }

      // If deleting a liberação, also find and delete the associated pending devolução
      if (movimentacao.tipo === 'liberacao') {
        const lancamentosRotativo = await base44.entities.Lancamento.filter({ credito_rotativo_id: creditoRotativo.id });
        const devolucoesPendentes = lancamentosRotativo
          .filter(l => l.tipo === 'saida' && l.status === 'pendente' && l.descricao?.startsWith('Devolução Rotativo'));
        
        // Find the devolução with matching valor (same amount as the liberação being deleted)
        const valorLib = Math.abs(valorMov);
        const devMatch = devolucoesPendentes.find(d => Math.abs(parseFloat(d.valor) - valorLib) < 0.01);
        if (devMatch) {
          await base44.entities.Lancamento.delete(devMatch.id);
        }
      }

      const sorted = [...allMovimentacoes].sort((a, b) => {
        const d = new Date(a.data_movimentacao) - new Date(b.data_movimentacao);
        return d !== 0 ? d : new Date(a.created_at) - new Date(b.created_at);
      });

      const idx = sorted.findIndex(m => m.id === movimentacao.id);
      if (idx >= 0) {
        const saldoAntes = idx > 0 ? (parseFloat(sorted[idx - 1].saldo_devedor) || 0) : 0;
        let runSaldo = saldoAntes;
        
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

      await base44.entities.MovimentacaoRotativo.delete(movimentacao.id);

      await base44.entities.CreditoRotativo.update(creditoRotativo.id, {
        saldo_devedor: Number(novoSaldo.toFixed(2)),
      });

      toast.success('Movimentação excluída!');
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error('Erro ao excluir: ' + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onClose}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Excluir Movimentação?</AlertDialogTitle>
          <AlertDialogDescription>
            A movimentação e o lançamento vinculado (contas a pagar/receber) serão excluídos. O saldo devedor será recalculado.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleDelete} disabled={isDeleting} className="bg-red-600 hover:bg-red-700">
            {isDeleting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Excluir
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}