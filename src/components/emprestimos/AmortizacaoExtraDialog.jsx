import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Loader2 } from 'lucide-react';

const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

const tipoLabels = {
  corrente: 'Conta Corrente',
  poupanca: 'Poupança',
  investimento: 'Investimento',
  carteira_digital: 'Carteira Digital',
  caixa: 'Caixa',
  cartao_credito: 'Cartão de Crédito'
};

export default function AmortizacaoExtraDialog({ open, onClose, loan, contas = [], saldoDevedor, onConfirm }) {
  const [valor, setValor] = useState('');
  const [data, setData] = useState(new Date().toISOString().split('T')[0]);
  const [contaId, setContaId] = useState(loan?.conta_id || '');
  const [modo, setModo] = useState('reduzir_valor'); // reduzir_valor | reduzir_prazo
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    const valorNum = Number(valor);
    if (!valorNum || valorNum <= 0) return;
    setIsSubmitting(true);
    try {
      await onConfirm({
        valor: valorNum,
        data,
        conta_id: contaId,
        modo
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const valorNum = Number(valor) || 0;
  const novoSaldo = Math.max(0, (saldoDevedor || 0) - valorNum);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Amortização Extraordinária</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="bg-slate-50 rounded-lg p-3 text-sm space-y-1 border">
            <div className="flex justify-between">
              <span className="text-slate-500">Saldo Devedor Atual</span>
              <span className="font-semibold text-red-600">{formatCurrency(saldoDevedor)}</span>
            </div>
            {valorNum > 0 && (
              <div className="flex justify-between pt-1 border-t">
                <span className="text-slate-500">Novo Saldo Devedor</span>
                <span className="font-semibold text-emerald-600">{formatCurrency(novoSaldo)}</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Valor da Amortização (R$)</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              max={saldoDevedor}
              value={valor}
              onChange={e => setValor(e.target.value)}
              placeholder="0,00"
            />
          </div>

          <div className="space-y-2">
            <Label>Data do Pagamento</Label>
            <Input
              type="date"
              value={data}
              onChange={e => setData(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Conta de Pagamento</Label>
            <Select value={contaId} onValueChange={setContaId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a conta" />
              </SelectTrigger>
              <SelectContent>
                {contas.map(c => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome} ({tipoLabels[c.tipo] || c.tipo})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <Label>O que fazer com as parcelas restantes?</Label>
            <RadioGroup value={modo} onValueChange={setModo} className="space-y-2">
              <div className="flex items-start gap-3 p-3 rounded-lg border hover:bg-slate-50 cursor-pointer" onClick={() => setModo('reduzir_valor')}>
                <RadioGroupItem value="reduzir_valor" id="reduzir_valor" className="mt-0.5" />
                <div>
                  <label htmlFor="reduzir_valor" className="text-sm font-medium cursor-pointer">Reduzir valor das parcelas</label>
                  <p className="text-xs text-muted-foreground">Mantém o prazo, mas reduz o valor de cada parcela pendente proporcionalmente.</p>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 rounded-lg border hover:bg-slate-50 cursor-pointer" onClick={() => setModo('reduzir_prazo')}>
                <RadioGroupItem value="reduzir_prazo" id="reduzir_prazo" className="mt-0.5" />
                <div>
                  <label htmlFor="reduzir_prazo" className="text-sm font-medium cursor-pointer">Reduzir prazo</label>
                  <p className="text-xs text-muted-foreground">Mantém o valor das parcelas e elimina as últimas parcelas necessárias.</p>
                </div>
              </div>
            </RadioGroup>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button 
            onClick={handleSubmit} 
            disabled={isSubmitting || !valorNum || valorNum <= 0 || !data}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Confirmar Amortização
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}