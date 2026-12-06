import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import FluxoCaixaChart from '@/components/relatorios/FluxoCaixaChart';
import FluxoCaixaTable from '@/components/relatorios/FluxoCaixaTable';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RegimeBadge } from '@/components/ui/RegimeBadge';
import { Filter, Loader2, Calendar as CalendarIcon, AlertCircle } from 'lucide-react';
import { startOfMonth, endOfMonth, format } from 'date-fns';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { formatCurrency as fmt } from '@/lib/formatters';

export default function FluxoCaixa() {
  const { empresaSelecionada } = useEmpresa();
  const [filters, setFilters] = useState({
    startDate: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    endDate: format(endOfMonth(new Date()), 'yyyy-MM-dd'),
    accountIds: []
  });
  const [horizonte, setHorizonte] = useState('90');

  const { data: accounts = [] } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  // Histórico
  const { data: reportData = [], isLoading } = useQuery({
    queryKey: ['fluxoCaixa', empresaSelecionada?.id, filters],
    queryFn: async () => {
      const res = await base44.functions.invoke('getFluxoCaixaReport', {
        empresaId: empresaSelecionada?.id,
        startDate: filters.startDate,
        endDate: filters.endDate,
        accountIds: filters.accountIds.length > 0 ? filters.accountIds : null
      });
      return res.data;
    },
    enabled: !!empresaSelecionada
  });

  // Projeção
  const { data: projecaoData, isLoading: loadingProjecao } = useQuery({
    queryKey: ['projecaoFluxoCaixa', empresaSelecionada?.id, horizonte],
    queryFn: () => base44.functions.invoke('getProjecaoFluxoCaixa', {
      empresaId: empresaSelecionada?.id,
      horizonte: Number(horizonte)
    }),
    enabled: !!empresaSelecionada
  });

  const toggleAccount = (id) => {
    if (filters.accountIds.includes(id)) {
      setFilters(prev => ({ ...prev, accountIds: prev.accountIds.filter(x => x !== id) }));
    } else {
      setFilters(prev => ({ ...prev, accountIds: [...prev.accountIds, id] }));
    }
  };

  const projecao = projecaoData?.projecao || [];
  const alertas = projecaoData?.alertas || [];
  const chartData = projecao.map(p => ({
    name: new Date(p.periodo + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
    Entradas: p.entradas,
    'Saídas': p.saidas,
    'Saldo Projetado': p.saldo_projetado
  }));

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Fluxo de Caixa</h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-slate-500 text-sm">Acompanhe a evolução do saldo e movimentações</p>
            <RegimeBadge tipo="caixa" />
          </div>
        </div>

        {/* Filtros histórico */}
        <div className="flex items-center gap-2 bg-white p-2 rounded-lg border shadow-sm">
          <div className="flex items-center gap-2 px-2">
            <CalendarIcon className="w-4 h-4 text-slate-500" />
            <Input
              type="date"
              className="w-auto border-0 p-0 h-auto focus-visible:ring-0 text-sm"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
            />
            <span className="text-slate-400">-</span>
            <Input
              type="date"
              className="w-auto border-0 p-0 h-auto focus-visible:ring-0 text-sm"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
            />
          </div>
          <div className="h-6 w-px bg-slate-200 mx-2" />
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="gap-2 text-slate-600">
                <Filter className="w-4 h-4" />
                {filters.accountIds.length === 0 ? 'Todas as Contas' : `${filters.accountIds.length} Contas`}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-3" align="end">
              <div className="space-y-2">
                <h4 className="font-medium text-sm text-slate-900 mb-2">Filtrar Contas</h4>
                {accounts.map(acc => (
                  <div key={acc.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={`acc-${acc.id}`}
                      checked={filters.accountIds.includes(acc.id)}
                      onCheckedChange={() => toggleAccount(acc.id)}
                    />
                    <label htmlFor={`acc-${acc.id}`} className="text-sm text-slate-600 cursor-pointer">{acc.nome}</label>
                  </div>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full mt-2 text-xs h-8"
                  onClick={() => setFilters(prev => ({ ...prev, accountIds: [] }))}
                >
                  Limpar Filtros
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <Tabs defaultValue="historico">
        <TabsList className="mb-6">
          <TabsTrigger value="historico">Histórico</TabsTrigger>
          <TabsTrigger value="projecao">Projeção</TabsTrigger>
        </TabsList>

        {/* Aba Histórico */}
        <TabsContent value="historico">
          {isLoading ? (
            <div className="flex h-96 items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-brand" />
            </div>
          ) : (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <FluxoCaixaChart data={reportData} />
              <FluxoCaixaTable data={reportData} />
            </div>
          )}
        </TabsContent>

        {/* Aba Projeção */}
        <TabsContent value="projecao">
          <div className="flex items-center gap-3 mb-6">
            <span className="text-sm text-slate-600 font-medium">Horizonte:</span>
            <Select value={horizonte} onValueChange={setHorizonte}>
              <SelectTrigger className="w-32 h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="30">30 dias</SelectItem>
                <SelectItem value="60">60 dias</SelectItem>
                <SelectItem value="90">90 dias</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loadingProjecao ? (
            <div className="flex h-64 items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-brand" />
            </div>
          ) : (
            <div className="space-y-6">
              {/* Alertas de caixa negativo */}
              {alertas.length > 0 && (
                <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
                  <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold text-red-800 text-sm">Atenção: saldo projetado negativo</p>
                    <ul className="mt-1 space-y-0.5">
                      {alertas.map((a, i) => (
                        <li key={i} className="text-xs text-red-700">
                          Semana de {new Date(a.periodo + 'T12:00:00').toLocaleDateString('pt-BR')}: {fmt(a.saldo_projetado)}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* KPIs */}
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-white rounded-lg border p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Saldo Atual</p>
                  <p className="text-lg font-bold text-slate-900">{fmt(projecaoData?.saldo_atual)}</p>
                </div>
                <div className="bg-white rounded-lg border p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Entradas Previstas</p>
                  <p className="text-lg font-bold text-emerald-600">{fmt(projecaoData?.total_entradas_previstas)}</p>
                </div>
                <div className="bg-white rounded-lg border p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Saídas Previstas</p>
                  <p className="text-lg font-bold text-red-600">{fmt(projecaoData?.total_saidas_previstas)}</p>
                </div>
              </div>

              {/* Gráfico */}
              {chartData.length > 0 ? (
                <div className="bg-white rounded-lg border p-4">
                  <h3 className="text-sm font-semibold text-slate-700 mb-4">Fluxo Projetado por Semana</h3>
                  <ResponsiveContainer width="100%" height={280}>
                    <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                      <Tooltip formatter={(val, name) => [fmt(val), name]} />
                      <Legend />
                      <Bar dataKey="Entradas" fill="#10b981" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="Saídas" fill="#ef4444" radius={[3, 3, 0, 0]} />
                      <Line type="monotone" dataKey="Saldo Projetado" stroke="#3b82f6" strokeWidth={2} dot={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="text-center py-16 text-slate-400 text-sm bg-white rounded-lg border">
                  Nenhum lançamento pendente nos próximos {horizonte} dias.
                </div>
              )}

              {/* Tabela de períodos */}
              {projecao.length > 0 && (
                <div className="bg-white rounded-lg border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 border-b">
                      <tr>
                        <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Período</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Entradas</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Saídas</th>
                        <th className="text-right px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Saldo Projetado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {projecao.map((p, i) => (
                        <tr
                          key={i}
                          className={`border-b last:border-0 ${p.negativo ? 'bg-red-50' : i % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}
                        >
                          <td className="px-4 py-2.5 text-slate-700">
                            {new Date(p.periodo + 'T12:00:00').toLocaleDateString('pt-BR')}
                            {' – '}
                            {new Date(p.periodo_fim + 'T12:00:00').toLocaleDateString('pt-BR')}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-emerald-600">{fmt(p.entradas)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-red-600">{fmt(p.saidas)}</td>
                          <td className={`px-4 py-2.5 text-right font-mono font-semibold ${p.negativo ? 'text-red-700' : 'text-slate-900'}`}>
                            {fmt(p.saldo_projetado)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
