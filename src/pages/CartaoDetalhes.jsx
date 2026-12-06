import React, { useState, useMemo } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import FaturaList from '@/components/cartao/FaturaList';
import FaturaLancamentos from '@/components/cartao/FaturaLancamentos';
import GastoCartaoForm from '@/components/cartao/GastoCartaoForm';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { ArrowLeft, CreditCard, Loader2, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { formatCurrencyBRL } from '@/utils/cartaoConstants';

export default function CartaoDetalhes() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const urlParams = new URLSearchParams(window.location.search);
  const cartaoId = urlParams.get('id');

  const [selectedFaturaId, setSelectedFaturaId] = useState(null);
  const [showGastoForm, setShowGastoForm] = useState(false);
  const [editingLanc, setEditingLanc] = useState(null);
  const [deleteLanc, setDeleteLanc] = useState(null);
  const [pagarFaturaDialog, setPagarFaturaDialog] = useState(null); // fatura a pagar
  const [categoriaFatura, setCategoriaFatura] = useState('');

  const { data: detalhesData, isLoading: loadingDetalhes } = useQuery({
    queryKey: ['cartaoDetalhes', cartaoId],
    queryFn: async () => {
      const res = await base44.functions.invoke('getCartaoDetalhes', { cartaoId, empresaId: empresaSelecionada.id });
      return res.data || res;
    },
    enabled: !!empresaSelecionada && !!cartaoId
  });

  const cartao = detalhesData?.cartao;
  const faturas = detalhesData?.faturas || [];
  const lancamentos = detalhesData?.lancamentos || [];
  const limiteUsado = detalhesData?.limiteUsado || 0;

  const { data: categorias = [] } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const selectedFatura = faturas.find(f => f.id === selectedFaturaId);
  const selectedLancamentos = useMemo(() => lancamentos.filter(l => l.fatura_id === selectedFaturaId).sort((a, b) => new Date(a.data_competencia || a.data_vencimento) - new Date(b.data_competencia || b.data_vencimento)), [lancamentos, selectedFaturaId]);

  React.useEffect(() => {
    if (faturas.length > 0 && !selectedFaturaId) {
      setSelectedFaturaId(faturas[0].id);
    }
  }, [faturas, selectedFaturaId]);

  const createGastoMutation = useMutation({
    mutationFn: (data) => base44.functions.invoke('manageCartaoCredito', {
      action: 'createGasto',
      payload: {
        empresa_id: empresaSelecionada.id,
        cartao_id: cartaoId,
        descricao: data.descricao,
        valor: data.valor,
        data_competencia: data.data_competencia,
        categoria_id: data.categoria_id || null,
        contato_id: data.contato_id || null,
        parcelado: data.parcelado,
        total_parcelas: data.total_parcelas,
        dia_fechamento: cartao?.dia_fechamento,
        dia_vencimento: cartao?.dia_vencimento,
      }
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cartaoDetalhes'] });
      queryClient.invalidateQueries({ queryKey: ['cartoesResumo'] });
      setShowGastoForm(false);
      toast.success('Gasto registrado');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  const updateGastoMutation = useMutation({
    mutationFn: async (data) => {
      const { parcelado, total_parcelas, cartao_id, ...lancData } = data;
      await base44.entities.Lancamento.update(editingLanc.id, {
        descricao: lancData.descricao,
        valor: lancData.valor,
        data_competencia: lancData.data_competencia,
        data_vencimento: lancData.data_competencia,
        categoria_id: lancData.categoria_id || undefined,
        contato_id: lancData.contato_id || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cartaoDetalhes'] });
      queryClient.invalidateQueries({ queryKey: ['cartoesResumo'] });
      setShowGastoForm(false);
      setEditingLanc(null);
      toast.success('Gasto atualizado');
    }
  });

  const deleteGastoMutation = useMutation({
    mutationFn: (id) => base44.entities.Lancamento.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cartaoDetalhes'] });
      queryClient.invalidateQueries({ queryKey: ['cartoesResumo'] });
      setDeleteLanc(null);
      toast.success('Excluído');
    }
  });

  const pagarFaturaMutation = useMutation({
    mutationFn: ({ fatura, categoriaId }) => base44.functions.invoke('manageCartaoCredito', {
      action: 'pagarFatura',
      payload: {
        fatura_id: fatura.id,
        cartao_id: cartaoId,
        empresa_id: empresaSelecionada.id,
        conta_pagamento_id: cartao?.conta_pagamento_id,
        categoria_id: categoriaId || null,
      }
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cartaoDetalhes'] });
      queryClient.invalidateQueries({ queryKey: ['cartoesResumo'] });
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      queryClient.invalidateQueries({ queryKey: ['contas'] });
      setPagarFaturaDialog(null);
      setCategoriaFatura('');
      toast.success('Fatura paga com sucesso!');
    },
    onError: (err) => toast.error('Erro ao pagar: ' + err.message)
  });

  const handleConfirmarPagamento = () => {
    pagarFaturaMutation.mutate({ fatura: pagarFaturaDialog, categoriaId: categoriaFatura || null });
  };

  if (loadingDetalhes) {
    return <div className="flex h-96 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-brand" /></div>;
  }

  if (!cartao) {
    return (
      <div className="p-6 text-center">
        <p className="text-slate-500">Cartão não encontrado.</p>
        <Link to={createPageUrl('CartoesCredito')}><Button variant="link">Voltar</Button></Link>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Link to={createPageUrl('CartoesCredito')}>
          <Button variant="ghost" size="icon"><ArrowLeft className="w-5 h-5" /></Button>
        </Link>
        <div className="flex items-center gap-3">
          <div className="p-3 bg-slate-800 rounded-xl">
            <CreditCard className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">{cartao.nome}</h1>
            <div className="flex items-center gap-3 text-sm text-slate-500">
              <span>Limite: {formatCurrencyBRL(cartao.limite_total)}</span>
              <span>•</span>
              <span>Usado: <span className="text-red-600 font-medium">{formatCurrencyBRL(limiteUsado)}</span></span>
              <span>•</span>
              <span>Disponível: <span className="text-emerald-600 font-medium">{formatCurrencyBRL(cartao.limite_total - limiteUsado)}</span></span>
            </div>
          </div>
        </div>
        <div className="ml-auto">
          <Button onClick={() => { setEditingLanc(null); setShowGastoForm(true); }} className="bg-brand hover:bg-brand-hover text-white gap-2">
            <Plus className="w-4 h-4" /> Novo Gasto
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <h2 className="font-semibold text-slate-800 mb-3">Faturas</h2>
          <FaturaList
            faturas={faturas}
            lancamentos={lancamentos}
            selectedFaturaId={selectedFaturaId}
            onSelectFatura={setSelectedFaturaId}
            onPagarFatura={(f) => { setPagarFaturaDialog(f); setCategoriaFatura(''); }}
          />
        </div>
        <div className="lg:col-span-2">
          {selectedFatura ? (
            <FaturaLancamentos
              lancamentos={selectedLancamentos}
              categories={categorias}
              fatura={selectedFatura}
              onAdd={() => { setEditingLanc(null); setShowGastoForm(true); }}
              onEdit={(l) => { setEditingLanc(l); setShowGastoForm(true); }}
              onDelete={setDeleteLanc}
            />
          ) : (
            <div className="flex items-center justify-center h-64 text-slate-400 bg-white rounded-lg border border-dashed">
              Selecione uma fatura para ver os lançamentos
            </div>
          )}
        </div>
      </div>

      <GastoCartaoForm
        open={showGastoForm}
        onClose={() => { setShowGastoForm(false); setEditingLanc(null); }}
        lancamento={editingLanc}
        cartaoId={cartaoId}
        onSave={(data) => editingLanc ? updateGastoMutation.mutate(data) : createGastoMutation.mutate(data)}
        isLoading={createGastoMutation.isPending || updateGastoMutation.isPending}
      />

      <DeleteConfirmDialog
        open={!!deleteLanc}
        onClose={() => setDeleteLanc(null)}
        onConfirm={() => deleteGastoMutation.mutate(deleteLanc.id)}
        isLoading={deleteGastoMutation.isPending}
        title="Excluir Lançamento"
        description="Excluir este lançamento do cartão?"
      />

      <Dialog open={!!pagarFaturaDialog} onOpenChange={() => setPagarFaturaDialog(null)}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Pagar Fatura</DialogTitle>
          </DialogHeader>
          <div className="py-4 space-y-4">
            <p className="text-sm text-slate-600">
              Confirmar pagamento da fatura <strong>{pagarFaturaDialog?.mes_referencia}</strong>?
            </p>
            <div className="space-y-2">
              <Label>Categoria do pagamento (opcional)</Label>
              <Select value={categoriaFatura} onValueChange={setCategoriaFatura}>
                <SelectTrigger>
                  <SelectValue placeholder="Sem categoria" />
                </SelectTrigger>
                <SelectContent>
                  {categorias.filter(c => !c.parent_id || c.tipo === 'saida').map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPagarFaturaDialog(null)}>Cancelar</Button>
            <Button
              onClick={handleConfirmarPagamento}
              disabled={pagarFaturaMutation.isPending}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {pagarFaturaMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Confirmar Pagamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}