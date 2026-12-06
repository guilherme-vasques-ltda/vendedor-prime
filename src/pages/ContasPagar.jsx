import React, { useState, useCallback, useMemo } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import LancamentosTable from '@/components/lancamentos/LancamentosTable';
import LancamentoForm from '@/components/lancamentos/LancamentoForm';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { Plus, TrendingDown, Clock, Wallet } from 'lucide-react';
import { startOfMonth, endOfMonth, format, parseISO, eachDayOfInterval } from 'date-fns';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { formatCurrency } from '@/lib/formatters';

export default function ContasPagar() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [chartExpanded, setChartExpanded] = useState(true);

  const [filters, setFiltersRaw] = useLocalStorage('vp_filters_contas_pagar', {
    startDate: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    endDate: format(endOfMonth(new Date()), 'yyyy-MM-dd'),
    status: 'all',
    conta_id: 'all',
    tipo: 'saida'
  });

  const setFilters = useCallback((updater) => {
    setFiltersRaw(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      return { ...next, tipo: 'saida' };
    });
  }, [setFiltersRaw]);

  const { data: rawData = [], isLoading } = useQuery({
    queryKey: ['lancamentos', empresaSelecionada?.id, 'saida'],
    queryFn: () => base44.entities.Lancamento.filter({ empresa_id: empresaSelecionada?.id, tipo: 'saida' }),
    enabled: !!empresaSelecionada
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const { data: costCenters = [] } = useQuery({
    queryKey: ['centros_custo', empresaSelecionada?.id],
    queryFn: () => base44.entities.CentroCusto.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const filteredData = useMemo(() => {
    return rawData.filter(item => {
      if (filters.startDate && filters.endDate) {
        const itemDate = new Date(item.data_vencimento);
        const start = new Date(filters.startDate);
        const end = new Date(filters.endDate);
        end.setHours(23, 59, 59, 999);
        if (itemDate < start || itemDate > end) return false;
      }
      if (filters.status !== 'all' && item.status !== filters.status) return false;
      if (filters.conta_id === '__none__') { if (item.conta_id) return false; }
      else if (filters.conta_id !== 'all' && item.conta_id !== filters.conta_id) return false;
      if (filters.categoria_id === '__none__') { if (item.categoria_id) return false; }
      else if (filters.categoria_id && filters.categoria_id !== 'all' && item.categoria_id !== filters.categoria_id) return false;
      if (filters.centro_custo_id === '__none__') { if (item.centro_custo_id) return false; }
      else if (filters.centro_custo_id && filters.centro_custo_id !== 'all' && item.centro_custo_id !== filters.centro_custo_id) return false;
      if (filters.descricao && filters.descricao.trim()) {
        const q = filters.descricao.toLowerCase();
        if (!(item.descricao || '').toLowerCase().includes(q)) return false;
      }
      return true;
    }).sort((a, b) => new Date(a.data_vencimento) - new Date(b.data_vencimento));
  }, [rawData, filters]);

  // Calculations for Dashboard Cards
  const summary = useMemo(() => {
    let saidas = 0;
    let pago = 0;
    let pendente = 0;

    filteredData.forEach(item => {
      const valor = parseFloat(item.valor) || 0;
      saidas += valor;
      if (item.status === 'pago') pago += valor;
      else pendente += valor;
    });

    return {
      saidas,
      pago,
      pendente
    };
  }, [filteredData]);

  // Chart Data Preparation
  const chartData = useMemo(() => {
    if (!filters.startDate || !filters.endDate) return [];

    const start = parseISO(filters.startDate);
    const end = parseISO(filters.endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) return [];

    const days = eachDayOfInterval({ start, end });

    return days.map(day => {
      const dayStr = format(day, 'yyyy-MM-dd');
      let saida = 0;

      filteredData.forEach(item => {
        if (item.data_vencimento.startsWith(dayStr)) {
          const valor = parseFloat(item.valor) || 0;
          saida += valor;
        }
      });

      return {
        date: format(day, 'dd/MM'),
        fullDate: dayStr,
        despesa: saida
      };
    });
  }, [filteredData, filters.startDate, filters.endDate]);

  const createMutation = useMutation({
    mutationFn: (payload) => base44.functions.invoke('manageLancamentos', {
      action: 'create',
      payload: { ...payload, data: { ...payload.data, empresa_id: empresaSelecionada.id } }
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      setShowForm(false);
      toast.success('Criado com sucesso');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Lancamento.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      setShowForm(false);
      setEditingItem(null);
      toast.success('Atualizado');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  const bulkPayMutation = useMutation({
    mutationFn: (ids) => base44.functions.invoke('manageLancamentos', {
      action: 'bulkUpdate',
      payload: { ids, updateData: { status: 'pago', data_pagamento: new Date().toISOString().split('T')[0] } },
      empresa_id: empresaSelecionada?.id
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      toast.success('Marcado como pago');
    }
  });

  const bulkEditMutation = useMutation({
    mutationFn: ({ ids, updateData }) => base44.functions.invoke('manageLancamentos', {
      action: 'bulkUpdate',
      payload: { ids, updateData },
      empresa_id: empresaSelecionada?.id
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      toast.success('Lançamentos atualizados com sucesso');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Lancamento.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      setDeleteItem(null);
      toast.success('Excluído');
    }
  });

  const chartConfig = {
    despesa: {
      label: "Despesas",
      color: "hsl(var(--chart-2))", // Using chart-2 for expenses (usually red/orange)
    },
  };

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-red-700">Contas a Pagar</h1>
          <p className="text-slate-500 mt-1">Gerencie suas despesas e saídas financeiras.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => { setEditingItem(null); setShowForm(true); }} className="bg-red-600 hover:bg-red-700 text-white gap-2 shadow-lg hover:shadow-xl transition-all">
            <Plus className="w-4 h-4" /> Nova Despesa
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border-slate-100 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Despesas Totais</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">{formatCurrency(summary.saidas)}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
              Total lançado no período
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Pago</CardTitle>
            <Wallet className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {formatCurrency(summary.pago)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Valores já pagos</p>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Pendente</CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{formatCurrency(summary.pendente)}</div>
            <p className="text-xs text-muted-foreground mt-1">Valores a pagar</p>
          </CardContent>
        </Card>
      </div>

      {/* Chart */}


      {/* Main Table */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-slate-800">Detalhamento</h2>
        </div>
        <LancamentosTable
          data={filteredData}
          filters={filters}
          setFilters={setFilters}
          categories={categories}
          accounts={accounts}
          costCenters={costCenters}
          onEdit={(item) => { setEditingItem(item); setShowForm(true); }}
          onDelete={setDeleteItem}
          onBulkPay={(ids) => bulkPayMutation.mutate(ids)}
          onBulkDelete={(ids) => deleteMutation.mutate(ids)} // Assuming bulk delete is not implemented yet or separate
          onBulkEdit={(ids, updateData) => bulkEditMutation.mutate({ ids, updateData })}
          pageKey="contas_pagar"
          showSummary={false}
        />
      </div>

      <LancamentoForm
        open={showForm}
        onClose={() => setShowForm(false)}
        lancamento={editingItem}
        onSave={(data) => {
          if (editingItem) updateMutation.mutate({ id: editingItem.id, data: data.data });
          else createMutation.mutate(data);
        }}
        isLoading={createMutation.isPending || updateMutation.isPending}
      />

      <DeleteConfirmDialog
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem.id)}
        isLoading={deleteMutation.isPending}
        title="Excluir"
        description="Confirmar exclusão?"
      />
    </div>
  );
}
