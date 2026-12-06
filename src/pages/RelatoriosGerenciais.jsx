import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { startOfMonth, endOfMonth, format } from 'date-fns';
import TabDRE from '@/components/relatorios/TabDRE';
import { RegimeBadge } from '@/components/ui/RegimeBadge';
import TabDespesasCategoria from '@/components/relatorios/TabDespesasCategoria';
import TabReceitasCliente from '@/components/relatorios/TabReceitasCliente';

export default function RelatoriosGerenciais() {
  const { empresaSelecionada } = useEmpresa();
  const [activeTab, setActiveTab] = useState('dre');
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [showAllYears, setShowAllYears] = useState(false);
  const [dateRange, setDateRange] = useState({
    start: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    end: format(endOfMonth(new Date()), 'yyyy-MM-dd')
  });

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Relatórios Gerenciais</h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-slate-500 text-sm">Análise estratégica e desempenho financeiro</p>
            <RegimeBadge tipo="competencia" />
          </div>
        </div>
        
        {activeTab === 'dre' ? (
          <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200">
            <Button
              variant={showAllYears ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowAllYears(!showAllYears)}
              className="text-xs"
            >
              Todos
            </Button>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => { setSelectedYear(y => y - 1); setShowAllYears(false); }}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className={`text-sm font-semibold min-w-[50px] text-center ${showAllYears ? 'text-slate-400' : 'text-slate-800'}`}>
                {selectedYear}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => { setSelectedYear(y => y + 1); setShowAllYears(false); }}
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200">
            <CalendarIcon className="w-4 h-4 text-slate-500" />
            <Input 
              type="date" 
              value={dateRange.start} 
              onChange={e => setDateRange({...dateRange, start: e.target.value})}
              className="w-36 h-9 border-none focus-visible:ring-0"
            />
            <span className="text-slate-400">até</span>
            <Input 
              type="date" 
              value={dateRange.end} 
              onChange={e => setDateRange({...dateRange, end: e.target.value})}
              className="w-36 h-9 border-none focus-visible:ring-0"
            />
          </div>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="dre">DRE Gerencial</TabsTrigger>
          <TabsTrigger value="despesas">Despesas por Categoria</TabsTrigger>
          <TabsTrigger value="receitas">Receitas por Cliente</TabsTrigger>
        </TabsList>

        <TabsContent value="dre">
          <TabDRE 
            empresaId={empresaSelecionada?.id} 
            year={showAllYears ? null : selectedYear}
          />
        </TabsContent>

        <TabsContent value="despesas">
          <TabDespesasCategoria 
            empresaId={empresaSelecionada?.id} 
            dateRange={dateRange} 
          />
        </TabsContent>

        <TabsContent value="receitas">
          <TabReceitasCliente 
            empresaId={empresaSelecionada?.id} 
            dateRange={dateRange} 
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
