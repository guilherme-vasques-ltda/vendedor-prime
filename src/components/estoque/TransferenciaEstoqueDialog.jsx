import React, { useState, useMemo, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, ArrowRightLeft, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

export default function TransferenciaEstoqueDialog({ open, onOpenChange, empresaId, onSuccess }) {
  const [produtoId, setProdutoId] = useState('');
  const [depositoOrigemId, setDepositoOrigemId] = useState('');
  const [depositoDestinoId, setDepositoDestinoId] = useState('');
  const [quantidade, setQuantidade] = useState('');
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

  const { data: saldos = [] } = useQuery({
    queryKey: ['estoque-saldos-produto', empresaId, produtoId],
    queryFn: async () => {
      if (!empresaId || !produtoId) return [];
      const res = await fetch(`/api/estoque/produto/${produtoId}?empresa_id=${empresaId}`, { credentials: 'include' });
      if (!res.ok) return [];
      const data = await res.json();
      return data.saldos || [];
    },
    enabled: !!empresaId && !!produtoId && open,
  });

  const saldoOrigem = useMemo(() => {
    if (!depositoOrigemId || !saldos.length) return null;
    return saldos.find(s => s.deposito_id === depositoOrigemId);
  }, [saldos, depositoOrigemId]);

  const depositosDestino = useMemo(() => {
    return depositos.filter(d => d.id !== depositoOrigemId);
  }, [depositos, depositoOrigemId]);

  const filteredProdutos = useMemo(() => {
    if (!produtoFilter) return produtos;
    const filterLower = produtoFilter.toLowerCase();
    return produtos.filter(p =>
      (p.nome && p.nome.toLowerCase().includes(filterLower)) ||
      (p.sku && p.sku.toLowerCase().includes(filterLower))
    );
  }, [produtos, produtoFilter]);

  useEffect(() => {
    if (depositoOrigemId === depositoDestinoId) {
      setDepositoDestinoId('');
    }
  }, [depositoOrigemId]);

  const handleReset = () => {
    setProdutoId('');
    setDepositoOrigemId('');
    setDepositoDestinoId('');
    setQuantidade('');
    setReferencia('');
    setDataMovimento(new Date().toISOString().split('T')[0]);
    setProdutoFilter('');
  };

  const qtdDisponivel = saldoOrigem ? Number(saldoOrigem.quantidade) : 0;
  const custoMedioOrigem = saldoOrigem ? Number(saldoOrigem.custo_medio) : 0;
  const qtdNum = Number(quantidade) || 0;
  const excedeSaldo = qtdNum > qtdDisponivel;

  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
  const formatNumber = (val) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 }).format(val || 0);

  const handleSubmit = async () => {
    if (!produtoId) { toast.error('Selecione um produto'); return; }
    if (!depositoOrigemId) { toast.error('Selecione o depósito de origem'); return; }
    if (!depositoDestinoId) { toast.error('Selecione o depósito de destino'); return; }
    if (depositoOrigemId === depositoDestinoId) { toast.error('Depósito de origem e destino devem ser diferentes'); return; }
    if (!quantidade || qtdNum <= 0) { toast.error('Quantidade deve ser maior que 0'); return; }

    setIsSubmitting(true);
    try {
      await base44.functions.invoke('transferirEstoque', {
        empresaId,
        produtoId,
        depositoOrigemId,
        depositoDestinoId,
        quantidade: qtdNum,
        dataMovimento,
        referencia: referencia || null,
      });

      toast.success('Transferência realizada com sucesso!');
      onSuccess?.();
      onOpenChange(false);
      handleReset();
    } catch (err) {
      toast.error('Erro na transferência: ' + (err.data?.error || err.message || 'Erro desconhecido'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5" />
            Transferência entre Depósitos
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Produto *</Label>
            <Input
              placeholder="Buscar por nome ou SKU..."
              value={produtoFilter}
              onChange={(e) => setProdutoFilter(e.target.value)}
              className="mb-2"
            />
            <Select value={produtoId} onValueChange={(val) => { setProdutoId(val); setDepositoOrigemId(''); setDepositoDestinoId(''); setQuantidade(''); }}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um produto" />
              </SelectTrigger>
              <SelectContent>
                {isLoadingProdutos ? (
                  <div className="text-center text-sm text-slate-500 p-2">
                    <Loader2 className="w-4 h-4 animate-spin inline" />
                  </div>
                ) : filteredProdutos.length === 0 ? (
                  <div className="text-center text-sm text-slate-500 p-2">Nenhum produto encontrado</div>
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
            <Label>Depósito de Origem *</Label>
            <Select value={depositoOrigemId} onValueChange={setDepositoOrigemId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a origem" />
              </SelectTrigger>
              <SelectContent>
                {isLoadingDepositos ? (
                  <div className="text-center text-sm text-slate-500 p-2">
                    <Loader2 className="w-4 h-4 animate-spin inline" />
                  </div>
                ) : depositos.length === 0 ? (
                  <div className="text-center text-sm text-slate-500 p-2">Nenhum depósito ativo</div>
                ) : (
                  depositos.map(d => {
                    const saldoDep = saldos.find(s => s.deposito_id === d.id);
                    const qtdDep = saldoDep ? Number(saldoDep.quantidade) : 0;
                    return (
                      <SelectItem key={d.id} value={d.id}>
                        {d.nome} {produtoId ? `(${formatNumber(qtdDep)} un)` : ''}
                      </SelectItem>
                    );
                  })
                )}
              </SelectContent>
            </Select>
            {saldoOrigem && (
              <div className="text-xs text-slate-500 flex justify-between px-1">
                <span>Disponível: {formatNumber(qtdDisponivel)} un</span>
                <span>Custo médio: {formatCurrency(custoMedioOrigem)}</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Depósito de Destino *</Label>
            <Select value={depositoDestinoId} onValueChange={setDepositoDestinoId} disabled={!depositoOrigemId}>
              <SelectTrigger>
                <SelectValue placeholder={depositoOrigemId ? "Selecione o destino" : "Selecione a origem primeiro"} />
              </SelectTrigger>
              <SelectContent>
                {depositosDestino.length === 0 ? (
                  <div className="text-center text-sm text-slate-500 p-2">Nenhum outro depósito disponível</div>
                ) : (
                  depositosDestino.map(d => (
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
              max={qtdDisponivel}
              className={excedeSaldo ? 'border-yellow-500' : ''}
            />
            {excedeSaldo && (
              <div className="flex items-center gap-1 text-xs text-yellow-600">
                <AlertTriangle className="w-3 h-3" />
                Atenção: saldo ficará negativo ({formatNumber(qtdDisponivel - qtdNum)})
              </div>
            )}
            {qtdNum > 0 && !excedeSaldo && custoMedioOrigem > 0 && (
              <div className="text-xs text-slate-500 px-1">
                Valor da transferência: {formatCurrency(qtdNum * custoMedioOrigem)}
              </div>
            )}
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
          <Button variant="outline" onClick={() => { onOpenChange(false); handleReset(); }}>
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || isLoadingProdutos || isLoadingDepositos}
            className="gap-2"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Transferir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
