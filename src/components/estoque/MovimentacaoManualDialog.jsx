import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, ArrowDownToLine, ArrowUpFromLine } from 'lucide-react';
import { toast } from 'sonner';

export default function MovimentacaoManualDialog({ open, onOpenChange, empresaId, onSuccess }) {
  const [actionType, setActionType] = useState('entrada');
  const [produtoId, setProdutoId] = useState('');
  const [depositoId, setDepositoId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [custoUnitario, setCustoUnitario] = useState('');
  const [tipo, setTipo] = useState('entrada_manual');
  const [dataMovimento, setDataMovimento] = useState(new Date().toISOString().split('T')[0]);
  const [referencia, setReferencia] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [produtoFilter, setProdutoFilter] = useState('');

  const { data: produtos = [], isLoading: isLoadingProdutos } = useQuery({
    queryKey: ['produtos', empresaId],
    queryFn: () => base44.entities.Produto.filter({ empresa_id: empresaId }),
    enabled: !!empresaId && open,
  });

  const { data: depositos = [], isLoading: isLoadingDepositos } = useQuery({
    queryKey: ['depositos', empresaId],
    queryFn: () => base44.entities.EstoqueDeposito.filter({ empresa_id: empresaId, ativo: true }),
    enabled: !!empresaId && open,
  });

  const filteredProdutos = useMemo(() => {
    if (!produtoFilter) return produtos;
    const filterLower = produtoFilter.toLowerCase();
    return produtos.filter(p =>
      (p.nome && p.nome.toLowerCase().includes(filterLower)) ||
      (p.sku && p.sku.toLowerCase().includes(filterLower))
    );
  }, [produtos, produtoFilter]);

  const handleReset = () => {
    setProdutoId('');
    setDepositoId('');
    setQuantidade('');
    setCustoUnitario('');
    setReferencia('');
    setDataMovimento(new Date().toISOString().split('T')[0]);
    setProdutoFilter('');
    setTipo(actionType === 'entrada' ? 'entrada_manual' : 'venda');
  };

  const handleActionTypeChange = (newType) => {
    setActionType(newType);
    handleReset();
  };

  const handleSubmit = async () => {
    if (!produtoId) {
      toast.error('Selecione um produto');
      return;
    }
    if (!depositoId) {
      toast.error('Selecione um depósito');
      return;
    }
    if (!quantidade || Number(quantidade) <= 0) {
      toast.error('Quantidade deve ser maior que 0');
      return;
    }
    if (actionType === 'entrada' && (!custoUnitario || Number(custoUnitario) < 0)) {
      toast.error('Custo unitário é obrigatório para entradas');
      return;
    }

    setIsSubmitting(true);
    try {
      await base44.functions.invoke('manageEstoqueMovimento', {
        action: actionType,
        empresaId,
        depositoId,
        produtoId,
        quantidade: Number(quantidade),
        custoUnitario: actionType === 'entrada' ? Number(custoUnitario) : null,
        tipo,
        dataMovimento,
        referencia: referencia || null,
      });

      toast.success('Movimentação registrada com sucesso!');
      onSuccess?.();
      onOpenChange(false);
      handleReset();
    } catch (err) {
      toast.error('Erro ao registrar movimentação: ' + (err.message || 'Erro desconhecido'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const entradaTipos = [
    { value: 'entrada_manual', label: 'Entrada Manual' },
    { value: 'ajuste_positivo', label: 'Ajuste Positivo' },
  ];

  const saidaTipos = [
    { value: 'venda', label: 'Venda' },
    { value: 'perda', label: 'Perda' },
    { value: 'ajuste_negativo', label: 'Ajuste Negativo' },
  ];

  const tiposDisponiveis = actionType === 'entrada' ? entradaTipos : saidaTipos;

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {actionType === 'entrada' ? (
              <>
                <ArrowDownToLine className="w-5 h-5" />
                Entrada Manual
              </>
            ) : (
              <>
                <ArrowUpFromLine className="w-5 h-5" />
                Saída Manual
              </>
            )}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="flex gap-2">
            <Button
              variant={actionType === 'entrada' ? 'default' : 'outline'}
              className="flex-1"
              onClick={() => handleActionTypeChange('entrada')}
            >
              <ArrowDownToLine className="w-4 h-4 mr-2" />
              Entrada
            </Button>
            <Button
              variant={actionType === 'saida' ? 'default' : 'outline'}
              className="flex-1"
              onClick={() => handleActionTypeChange('saida')}
            >
              <ArrowUpFromLine className="w-4 h-4 mr-2" />
              Saída
            </Button>
          </div>

          <div className="space-y-2">
            <Label>Produto *</Label>
            <Input
              placeholder="Buscar por nome ou SKU..."
              value={produtoFilter}
              onChange={(e) => setProdutoFilter(e.target.value)}
              className="mb-2"
            />
            <Select value={produtoId} onValueChange={setProdutoId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um produto" />
              </SelectTrigger>
              <SelectContent>
                {isLoadingProdutos ? (
                  <div className="text-center text-sm text-slate-500 p-2">
                    <Loader2 className="w-4 h-4 animate-spin inline" />
                  </div>
                ) : filteredProdutos.length === 0 ? (
                  <div className="text-center text-sm text-slate-500 p-2">
                    Nenhum produto encontrado
                  </div>
                ) : (
                  filteredProdutos.map(p => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nome} {p.sku ? `(${p.sku})` : ''}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Depósito *</Label>
            <Select value={depositoId} onValueChange={setDepositoId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um depósito" />
              </SelectTrigger>
              <SelectContent>
                {isLoadingDepositos ? (
                  <div className="text-center text-sm text-slate-500 p-2">
                    <Loader2 className="w-4 h-4 animate-spin inline" />
                  </div>
                ) : depositos.length === 0 ? (
                  <div className="text-center text-sm text-slate-500 p-2">
                    Nenhum depósito ativo
                  </div>
                ) : (
                  depositos.map(d => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.nome}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Quantidade *</Label>
            <Input
              type="number"
              placeholder="0"
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value)}
              step="0.01"
              min="0"
            />
          </div>

          {actionType === 'entrada' && (
            <div className="space-y-2">
              <Label>Custo Unitário *</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={custoUnitario}
                onChange={(e) => setCustoUnitario(e.target.value)}
                step="0.01"
                min="0"
              />
            </div>
          )}

          <div className="space-y-2">
            <Label>Tipo de Movimentação *</Label>
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {tiposDisponiveis.map(t => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Data do Movimento</Label>
            <Input
              type="date"
              value={dataMovimento}
              onChange={(e) => setDataMovimento(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Referência</Label>
            <Input
              placeholder="Opcional"
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
              handleReset();
            }}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || isLoadingProdutos || isLoadingDepositos}
            className="gap-2"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Registrar Movimentação
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
