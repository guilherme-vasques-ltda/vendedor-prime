import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import CartaoForm from '@/components/cartao/CartaoForm';
import CartaoCard from '@/components/cartao/CartaoCard';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { Plus, CreditCard, Loader2 } from 'lucide-react';
import { formatCurrencyBRL } from '@/utils/cartaoConstants';

export default function CartoesCredito() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);

  const { data: resumoData, isLoading } = useQuery({
    queryKey: ['cartoesResumo', empresaSelecionada?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('getCartoesResumo', { empresaId: empresaSelecionada.id });
      return res.data || res;
    },
    enabled: !!empresaSelecionada
  });

  const cartoes = resumoData?.cartoes || [];
  const totalLimite = resumoData?.totalLimite || 0;
  const totalUsado = resumoData?.totalUsado || 0;

  const createMutation = useMutation({
    mutationFn: (data) => base44.functions.invoke('manageCartaoCredito', {
      action: 'create', payload: { ...data, empresa_id: empresaSelecionada.id }
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cartoesResumo'] });
      queryClient.invalidateQueries({ queryKey: ['contas'] });
      setShowForm(false);
      toast.success('Cartão criado com sucesso');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.functions.invoke('manageCartaoCredito', {
      action: 'update', payload: { id, empresa_id: empresaSelecionada.id, ...data }
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cartoesResumo'] });
      queryClient.invalidateQueries({ queryKey: ['contas'] });
      setShowForm(false);
      setEditingItem(null);
      toast.success('Cartão atualizado');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.functions.invoke('manageCartaoCredito', {
      action: 'delete', payload: { id, empresa_id: empresaSelecionada.id }
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cartoesResumo'] });
      queryClient.invalidateQueries({ queryKey: ['contas'] });
      setDeleteItem(null);
      toast.success('Cartão excluído');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  if (isLoading) {
    return <div className="flex h-96 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-brand" /></div>;
  }

  return (
    <div className="p-6 lg:p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Cartões de Crédito</h1>
          <p className="text-slate-500 mt-1">Gerencie seus cartões, faturas e limites</p>
        </div>
        <Button onClick={() => { setEditingItem(null); setShowForm(true); }} className="bg-brand hover:bg-brand-hover text-white gap-2">
          <Plus className="w-4 h-4" /> Novo Cartão
        </Button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <Card className="bg-gradient-to-r from-slate-800 to-slate-700 text-white border-none">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-slate-300 text-sm">Limite Total</p>
              <p className="text-2xl font-bold">{formatCurrencyBRL(totalLimite)}</p>
            </div>
            <CreditCard className="w-8 h-8 text-slate-400" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-slate-500 text-sm">Limite Usado</p>
            <p className="text-2xl font-bold text-red-600">{formatCurrencyBRL(totalUsado)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-slate-500 text-sm">Limite Disponível</p>
            <p className="text-2xl font-bold text-emerald-600">{formatCurrencyBRL(totalLimite - totalUsado)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {cartoes.length === 0 ? (
          <div className="col-span-full py-12 text-center text-slate-500 bg-white rounded-xl border border-dashed border-slate-300">
            <CreditCard className="w-12 h-12 mx-auto mb-3 text-slate-300" />
            <p>Nenhum cartão cadastrado.</p>
            <Button variant="link" onClick={() => setShowForm(true)}>Cadastrar primeiro cartão</Button>
          </div>
        ) : (
          cartoes.map(c => (
            <CartaoCard
              key={c.id}
              cartao={c}
              limiteUsado={c.limite_usado}
              onEdit={() => { setEditingItem(c); setShowForm(true); }}
              onDelete={() => setDeleteItem(c)}
            />
          ))
        )}
      </div>

      <CartaoForm open={showForm} onClose={() => setShowForm(false)} cartao={editingItem} onSave={d => editingItem ? updateMutation.mutate({ id: editingItem.id, data: d }) : createMutation.mutate(d)} isLoading={createMutation.isPending || updateMutation.isPending} />
      <DeleteConfirmDialog open={!!deleteItem} onClose={() => setDeleteItem(null)} onConfirm={() => deleteMutation.mutate(deleteItem.id)} isLoading={deleteMutation.isPending} title="Excluir Cartão" description={`Excluir o cartão ${deleteItem?.nome}? As faturas e lançamentos vinculados serão mantidos.`} />
    </div>
  );
}