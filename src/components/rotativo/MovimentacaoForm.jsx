import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Check, ChevronsUpDown } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ROTATIVO_TIPO_OPTIONS as tipoOptions, formatCurrency, ROTATIVO_CHARGE_TYPES } from '@/utils/financeConstants';

export default function MovimentacaoForm({ open, onClose, creditoRotativo, onSuccess }) {
  const { empresaSelecionada } = useEmpresa();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const categoriaPadrao = empresaSelecionada?.rotativo_categorias_padrao || {};

  const getInitialForm = () => ({
    data_movimentacao: new Date().toISOString().split('T')[0],
    tipo: 'liberacao',
    descricao: '',
    valor: '',
    numero_parcela: '',
    categoria_id: categoriaPadrao['liberacao'] || creditoRotativo?.categoria_id || '',
    centro_custo_id: creditoRotativo?.centro_custo_id || '',
  });

  const [form, setForm] = useState(getInitialForm);

  React.useEffect(() => {
    if (open) {
      setForm(getInitialForm());
    }
  }, [open, creditoRotativo?.id, empresaSelecionada?.id]);

  const { data: categorias = [] } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada,
  });

  const { data: centrosCusto = [] } = useQuery({
    queryKey: ['centrosCusto', empresaSelecionada?.id],
    queryFn: () => base44.entities.CentroCusto.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada,
  });

  const set = (field, value) => {
    if (field === 'tipo') {
      const newCategoriaId = categoriaPadrao[value] || creditoRotativo?.categoria_id || '';
      setForm(prev => ({ ...prev, tipo: value, categoria_id: newCategoriaId }));
      return;
    }
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const tipoInfo = tipoOptions.find(t => t.value === form.tipo);
  const isNegative = tipoInfo?.value !== 'liberacao';
  // Juros, CM, IOF NÃO alteram saldo devedor do rotativo - geram apenas contas a pagar
  const isChargeType = ROTATIVO_CHARGE_TYPES.includes(form.tipo);
  const valorNum = Number(form.valor) || 0;
  const saldoAtual = parseFloat(creditoRotativo?.saldo_devedor) || 0;
  const novoSaldo = isChargeType ? saldoAtual : (isNegative ? saldoAtual - valorNum : saldoAtual + valorNum);

  const limiteDisponivel = (parseFloat(creditoRotativo?.valor_limite) || 0) - saldoAtual;

  const handleSubmit = async () => {
    if (!form.data_movimentacao || !form.tipo || !valorNum) {
      toast.error('Preencha os campos obrigatórios');
      return;
    }
    if (form.tipo === 'liberacao' && valorNum > limiteDisponivel + 0.01) {
      toast.error(`Valor excede o limite disponível de ${formatCurrency(limiteDisponivel)}`);
      return;
    }
    setIsSubmitting(true);
    try {
      await base44.functions.invoke('manageRotativo', {
        action: 'create_movimentacao',
        payload: {
          empresa_id: creditoRotativo.empresa_id,
          credito_rotativo_id: creditoRotativo.id,
          data_movimentacao: form.data_movimentacao,
          tipo: form.tipo,
          descricao: form.descricao || tipoInfo.label,
          valor: valorNum,
          numero_parcela: form.numero_parcela || null,
          categoria_id: form.categoria_id || undefined,
          centro_custo_id: form.centro_custo_id || undefined,
        }
      });

      toast.success('Movimentação registrada!');
      onSuccess?.();
      onClose();
    } catch (err) {
      console.error('Erro ao registrar movimentação:', err);
      toast.error('Erro ao registrar movimentação: ' + (err?.message || ''));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nova Movimentação</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="bg-slate-50 rounded-lg p-3 text-sm border space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Saldo Devedor Atual</span>
              <span className="font-semibold">{formatCurrency(saldoAtual)}</span>
            </div>
            {valorNum > 0 && !isChargeType && (
              <div className="flex justify-between pt-1 border-t">
                <span className="text-slate-500">Novo Saldo</span>
                <span className={`font-semibold ${novoSaldo > saldoAtual ? 'text-red-600' : 'text-emerald-600'}`}>
                  {formatCurrency(novoSaldo)}
                </span>
              </div>
            )}
            {valorNum > 0 && isChargeType && (
              <div className="flex justify-between pt-1 border-t">
                <span className="text-slate-500">Saldo não altera</span>
                <span className="font-medium text-amber-600">Gera Conta a Pagar</span>
              </div>
            )}
            {form.tipo === 'liberacao' && (
              <div className="flex justify-between pt-1 border-t">
                <span className="text-slate-500">Limite Disponível</span>
                <span className={`font-semibold ${limiteDisponivel <= 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                  {formatCurrency(Math.max(0, limiteDisponivel))}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Tipo *</Label>
            <Select value={form.tipo} onValueChange={v => set('tipo', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {tipoOptions.map(t => (
                  <SelectItem key={t.value} value={t.value}>
                    <span className={t.color === 'green' ? 'text-emerald-700' : 'text-red-700'}>
                      {t.label}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Valor (R$) *</Label>
            <Input type="number" step="0.01" min="0" value={form.valor} onChange={e => set('valor', e.target.value)} placeholder="0,00" />
          </div>

          <div className="space-y-2">
            <Label>Data *</Label>
            <Input type="date" value={form.data_movimentacao} onChange={e => set('data_movimentacao', e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Descrição</Label>
            <Input value={form.descricao} onChange={e => set('descricao', e.target.value)} placeholder={tipoInfo?.label} />
          </div>

          <div className="space-y-2">
            <Label>Nº Parcela</Label>
            <Input value={form.numero_parcela} onChange={e => set('numero_parcela', e.target.value)} placeholder="Opcional" />
          </div>

          <div className="space-y-2">
            <Label>Categoria</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-between pl-3 text-left font-normal", !form.categoria_id && "text-muted-foreground")}>
                  {form.categoria_id ? categorias.find(c => c.id === form.categoria_id)?.nome : "Selecione..."}
                  <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[350px] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Buscar categoria..." />
                  <CommandList>
                    <CommandEmpty>Nenhuma encontrada.</CommandEmpty>
                    <CommandGroup>
                      {categorias.map(c => (
                        <CommandItem key={c.id} value={c.nome} onSelect={() => set('categoria_id', c.id)}>
                          <Check className={cn("mr-2 h-4 w-4", c.id === form.categoria_id ? "opacity-100" : "opacity-0")} />
                          {c.nome}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label>Centro de Custo</Label>
            <Select value={form.centro_custo_id} onValueChange={v => set('centro_custo_id', v)}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                {centrosCusto.map(cc => (
                  <SelectItem key={cc.id} value={cc.id}>{cc.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Registrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}