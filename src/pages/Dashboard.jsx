import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { startOfMonth, endOfMonth, format } from 'date-fns';
import { Building2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import DashboardFilter from '@/components/dashboard/DashboardFilter';
import { RegimeBadge } from '@/components/ui/RegimeBadge';
import StatsCards from '@/components/dashboard/StatsCards';
import CashFlowChart from '@/components/dashboard/CashFlowChart';
import { APP_NAME } from '@/lib/branding';

export default function Dashboard() {
  const { empresaSelecionada, empresas, isLoading: loadingContext } = useEmpresa();
  const [dateRange, setDateRange] = useState({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });

  const { data: dashboardData, isLoading: loadingData } = useQuery({
    queryKey: ['dashboard', empresaSelecionada?.id, dateRange],
    queryFn: async () => {
      if (!empresaSelecionada) return null;
      const response = await base44.functions.invoke('getDashboardData', {
        empresaId: empresaSelecionada.id,
        startDate: format(dateRange.from, 'yyyy-MM-dd'),
        endDate: format(dateRange.to, 'yyyy-MM-dd')
      });
      return response.data;
    },
    enabled: !!empresaSelecionada && !!dateRange.from && !!dateRange.to,
  });

  if (loadingContext) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-pulse text-slate-500">Carregando...</div>
      </div>
    );
  }

  if (!empresaSelecionada || empresas.length === 0) {
    return (
      <div className="flex items-center justify-center h-full p-6">
        <div className="text-center max-w-md">
          <div className="w-20 h-20 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center mb-6">
            <Building2 className="w-10 h-10 text-slate-400" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 mb-3">Bem-vindo ao {APP_NAME}</h2>
          <p className="text-slate-500 mb-6">
            Para começar a usar o sistema, você precisa cadastrar sua primeira empresa.
          </p>
          <Link to={createPageUrl('Empresas')}>
            <Button className="bg-brand hover:bg-brand-hover text-white">
              Cadastrar Empresa
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-8">
      {/* Header & Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Dashboard</h1>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <p className="text-slate-500">
              Visão geral financeira de <span className="font-medium text-slate-700">{empresaSelecionada.nome}</span>
            </p>
            <RegimeBadge tipo="caixa" />
          </div>
        </div>
        <DashboardFilter onFilterChange={setDateRange} />
      </div>

      {/* KPI Cards */}
      <StatsCards kpis={dashboardData?.kpis} isLoading={loadingData} />

      {/* Charts */}
      <CashFlowChart data={dashboardData?.chartData} isLoading={loadingData} />
    </div>
  );
}