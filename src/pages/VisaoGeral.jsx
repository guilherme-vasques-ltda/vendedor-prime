import React, { useState, useMemo } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import LancamentosTable from '@/components/lancamentos/LancamentosTable';
import LancamentoForm from '@/components/lancamentos/LancamentoForm';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { Plus, TrendingUp, TrendingDown, Clock, ArrowUpRight, ArrowDownRight, Wallet, ChevronDown, ChevronUp } from 'lucide-react';
import { startOfMonth, endOfMonth, format, parseISO, eachDayOfInterval } from 'date-fns';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { formatCurrency } from '@/lib/formatters';

export default function VisaoGeral() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [chartExpanded, setChartExpanded] = useState(false);

  const [filters, setFilters] = useLocalStorage('vp_filters_lancamentos', {
    startDate: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    endDate: format(endOfMonth(new Date()), 'yyyy-MM-dd'),
    status: 'all',
    conta_id: 'all',
    tipo: 'all'
  });

  const { data: rawData = [], isLoading } = useQuery({
    queryKey: ['lancamentos', empresaSelecionada?.id, 'all'],
    queryFn: () => base44.entities.Lancamento.filter({ empresa_id: empresaSelecionada?.id }),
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
      if (filters.tipo !== 'all' && item.tipo !== filters.tipo) return false;
      if (filters.categoria_id === '__none__') { if (item.categoria_id) return false; }
      else if (filters.categoria_id && filters.categoria_id !== 'all' && item.categoria_id !== filters.categoria_id) return false;
      if (filters.centro_custo_id === '__none__') { if (item.centro_custo_id) return false; }
      else if (filters.centro_custo_id && filters.centro_custo_id !== 'all' && item.centro_custo_id !== filters.centro_custo_id) return false;

      return true;
    }).sort((a, b) => new Date(a.data_vencimento) - new Date(b.data_vencimento));
  }, [rawData, filters]);

  // Calculations for Dashboard Cards
  const summary = useMemo(() => {
    let entradas = 0;
    let saidas = 0;
    let pendente = 0;

    filteredData.forEach(item => {
      const valor = parseFloat(item.valor) || 0;
      if (item.tipo === 'entrada') entradas += valor;
      if (item.tipo === 'saida') saidas += valor;
      if (item.status !== 'pago') pendente += valor;
    });

    return {
      entradas,
      saidas,
      saldo: entradas - saidas,
      pendente
    };
  }, [filteredData]);

  // Chart Data Preparation
  const chartData = useMemo(() => {
    if (!filters.startDate || !filters.endDate) return [];

    const start = parseISO(filters.startDate);
    const end = parseISO(filters.endDate);

    // Safety check just in case dates are invalid
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return [];

    const days = eachDayOfInterval({ start, end });

    return days.map(day => {
      const dayStr = format(day, 'yyyy-MM-dd');
      let entrada = 0;
      let saida = 0;

      filteredData.forEach(item => {
        if (item.data_vencimento.startsWith(dayStr)) {
          const valor = parseFloat(item.valor) || 0;
          if (item.tipo === 'entrada') entrada += valor;
          if (item.tipo === 'saida') saida += valor;
        }
      });

      return {
        date: format(day, 'dd/MM'),
        fullDate: dayStr,
        receita: entrada,
        despesa: saida,
        saldo: entrada - saida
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
      toast.success('Lançamento(s) criado(s) com sucesso');
    },
    onError: (err) => toast.error('Erro ao criar: ' + err.message)
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Lancamento.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      setShowForm(false);
      setEditingItem(null);
      toast.success('Atualizado com sucesso');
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
      toast.success('Lançamentos marcados como pago');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids) => base44.functions.invoke('manageLancamentos', {
      action: 'bulkDelete',
      payload: { ids },
      empresa_id: empresaSelecionada?.id
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      toast.success('Lançamentos excluídos');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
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
      toast.success('Excluído com sucesso');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  const handleSave = (payload) => {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data: payload.data });
    } else {
      createMutation.mutate(payload);
    }
  };

  const chartConfig = {
    receita: {
      label: "Receitas",
      color: "hsl(var(--chart-1))",
    },
    despesa: {
      label: "Despesas",
      color: "hsl(var(--chart-2))",
    },
  };

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Visão Geral</h1>
          <p className="text-slate-500 mt-1">Acompanhe o desempenho financeiro da sua empresa.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => { setEditingItem(null); setShowForm(true); }} className="bg-slate-900 hover:bg-slate-800 text-white gap-2 shadow-lg hover:shadow-xl transition-all">
            <Plus className="w-4 h-4" /> Novo Lançamento
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-slate-100 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Receitas Totais</CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">{formatCurrency(summary.entradas)}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
              <span className="text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded flex items-center">
                <ArrowUpRight className="w-3 h-3 mr-0.5" /> Entradas
              </span>
              no período selecionado
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Despesas Totais</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">{formatCurrency(summary.saidas)}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
              <span className="text-red-600 bg-red-50 px-1 py-0.5 rounded flex items-center">
                <ArrowDownRight className="w-3 h-3 mr-0.5" /> Saídas
              </span>
              no período selecionado
            </p>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Saldo Atual</CardTitle>
            <Wallet className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${summary.saldo >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
              {formatCurrency(summary.saldo)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Balanço do período</p>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Pendente</CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{formatCurrency(summary.pendente)}</div>
            <p className="text-xs text-muted-foreground mt-1">Valores a processar</p>
          </CardContent>
        </Card>
      </div>

      {/* Chart */}
      <Card className="border-slate-100 shadow-sm">
        <CardHeader
          className="flex flex-row items-center justify-between space-y-0 cursor-pointer select-none"
          onClick={() => setChartExpanded(!chartExpanded)}
        >
          <div>
            <CardTitle>Fluxo Financeiro</CardTitle>
            <CardDescription>Movimentação diária de receitas e despesas no período.</CardDescription>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-slate-500 hover:text-slate-700"
            title={chartExpanded ? 'Recolher gráfico' : 'Expandir gráfico'}
            onClick={(e) => { e.stopPropagation(); setChartExpanded(!chartExpanded); }}
          >
            {chartExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </CardHeader>
        {chartExpanded && (
          <CardContent>
            <div className="h-[400px] w-full">
              <ChartContainer config={chartConfig} className="h-full w-full">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fillReceita" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-receita)" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="var(--color-receita)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="fillDespesa" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-despesa)" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="var(--color-despesa)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                    fontSize={12}
                    stroke="#888"
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => `R$${value / 1000}k`}
                    fontSize={12}
                    stroke="#888"
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Area
                    type="monotone"
                    dataKey="receita"
                    stroke="var(--color-receita)"
                    fillOpacity={1}
                    fill="url(#fillReceita)"
                    strokeWidth={2}
                    name="Receita"
                  />
                  <Area
                    type="monotone"
                    dataKey="despesa"
                    stroke="var(--color-despesa)"
                    fillOpacity={1}
                    fill="url(#fillDespesa)"
                    strokeWidth={2}
                    name="Despesa"
                  />
                </AreaChart>
              </ChartContainer>
            </div>
          </CardContent>
        )}
      </Card>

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
          onBulkDelete={(ids) => bulkDeleteMutation.mutate(ids)}
          onBulkEdit={(ids, updateData) => bulkEditMutation.mutate({ ids, updateData })}
          pageKey="lancamentos"
          showSummary={false}
        />
      </div>

      {/* Forms & Dialogs */}
      <LancamentoForm
        open={showForm}
        onClose={() => setShowForm(false)}
        lancamento={editingItem}
        onSave={handleSave}
        isLoading={createMutation.isPending || updateMutation.isPending}
      />

      <DeleteConfirmDialog
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem.id)}
        isLoading={deleteMutation.isPending}
        title="Excluir Lançamento"
        description="Tem certeza? Essa ação não pode ser desfeita."
      />
    </div>
  );
}
