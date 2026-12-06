import React, { useState } from 'react';
import { BRAND_COLOR } from '@/lib/brand';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { format, startOfMonth, endOfMonth, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronDown, ChevronRight, Loader2, Calendar as CalendarIcon, Filter } from 'lucide-react';
import { RegimeBadge } from '@/components/ui/RegimeBadge';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';

export default function RelatoriosFluxoCaixa() {
  const { empresaSelecionada } = useEmpresa();
  
  // State
  const [dateRange, setDateRange] = useState({
    start: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    end: format(endOfMonth(new Date()), 'yyyy-MM-dd')
  });
  const [selectedContas, setSelectedContas] = useState([]); // Empty = all
  const [expandedRows, setExpandedRows] = useState([]);

  // Fetch Data
  const { data: accountsData } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });
  const accounts = Array.isArray(accountsData) ? accountsData : [];

  const { data: categoriesData } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });
  const categories = Array.isArray(categoriesData) ? categoriesData : [];

  const { data: reportDataResult, isLoading } = useQuery({
    queryKey: ['fluxoCaixa', empresaSelecionada?.id, dateRange, selectedContas],
    queryFn: async () => {
      const res = await base44.functions.invoke('getFluxoCaixaReport', {
        empresaId: empresaSelecionada.id,
        startDate: dateRange.start,
        endDate: dateRange.end,
        contasIds: selectedContas.length > 0 ? selectedContas : undefined
      });
      return res.data;
    },
    enabled: !!empresaSelecionada
  });

  const reportData = Array.isArray(reportDataResult) ? reportDataResult : [];

  // Handlers
  const toggleRow = (date) => {
    if (expandedRows.includes(date)) {
      setExpandedRows(expandedRows.filter(d => d !== date));
    } else {
      setExpandedRows([...expandedRows, date]);
    }
  };

  const toggleAccount = (id) => {
    if (selectedContas.includes(id)) {
      setSelectedContas(selectedContas.filter(c => c !== id));
    } else {
      setSelectedContas([...selectedContas, id]);
    }
  };

  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

  const getCategoryName = (id) => categories.find(c => c.id === id)?.nome || '-';
  const getAccountName = (id) => accounts.find(a => a.id === id)?.nome || '-';

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Fluxo de Caixa</h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-slate-500 text-sm">Acompanhe a evolução do saldo diário</p>
            <RegimeBadge tipo="caixa" />
          </div>
        </div>
        
        <div className="flex flex-wrap gap-2 items-center bg-white p-2 rounded-lg border border-slate-200">
           {/* Date Filter */}
           <div className="flex items-center gap-2">
             <CalendarIcon className="w-4 h-4 text-slate-500" />
             <Input 
               type="date" 
               value={dateRange.start} 
               onChange={e => setDateRange({...dateRange, start: e.target.value})}
               className="w-36 h-9"
             />
             <span className="text-slate-400">até</span>
             <Input 
               type="date" 
               value={dateRange.end} 
               onChange={e => setDateRange({...dateRange, end: e.target.value})}
               className="w-36 h-9"
             />
           </div>

           {/* Account Filter */}
           <Popover>
             <PopoverTrigger asChild>
               <Button variant="outline" size="sm" className="h-9 gap-2 border-slate-200">
                 <Filter className="w-4 h-4" />
                 {selectedContas.length === 0 ? 'Todas as Contas' : `${selectedContas.length} Selecionadas`}
                 <ChevronDown className="w-3 h-3 opacity-50" />
               </Button>
             </PopoverTrigger>
             <PopoverContent className="w-60 p-0" align="end">
               <div className="p-2 border-b border-slate-100 font-medium text-sm">Filtrar Contas</div>
               <div className="p-2 max-h-60 overflow-y-auto space-y-1">
                 {accounts.map(account => (
                   <div key={account.id} className="flex items-center space-x-2 p-1 hover:bg-slate-50 rounded cursor-pointer" onClick={() => toggleAccount(account.id)}>
                     <Checkbox checked={selectedContas.includes(account.id)} />
                     <span className="text-sm truncate">{account.nome}</span>
                   </div>
                 ))}
               </div>
               <div className="p-2 border-t border-slate-100 flex justify-between">
                 <Button variant="ghost" size="xs" onClick={() => setSelectedContas([])} className="text-xs h-6">Limpar</Button>
               </div>
             </PopoverContent>
           </Popover>
        </div>
      </div>

      {isLoading ? (
        <div className="h-96 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-brand" />
        </div>
      ) : (
        <>
          {/* Chart */}
          <Card className="shadow-sm border-slate-200">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg font-medium text-slate-700">Evolução do Saldo</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[350px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={reportData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis 
                      dataKey="date" 
                      tickFormatter={(str) => format(parseISO(str), 'dd/MM')} 
                      stroke="#94a3b8"
                      fontSize={12}
                    />
                    <YAxis 
                      stroke="#94a3b8" 
                      fontSize={12}
                      tickFormatter={(val) => `R$ ${val/1000}k`}
                    />
                    <Tooltip 
                      formatter={(value) => [formatCurrency(value), 'Saldo']}
                      labelFormatter={(label) => format(parseISO(label), "dd 'de' MMMM", { locale: ptBR })}
                      contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                    />
                    <Legend />
                    <Line 
                      type="monotone" 
                      dataKey="saldoFinal" 
                      name="Saldo Acumulado"
                      stroke={BRAND_COLOR}
                      strokeWidth={3}
                      dot={false}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Table */}
          <Card className="shadow-sm border-slate-200">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg font-medium text-slate-700">Detalhamento Diário</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="w-[50px]"></TableHead>
                      <TableHead>Data</TableHead>
                      <TableHead className="text-right">Saldo Inicial</TableHead>
                      <TableHead className="text-right text-emerald-600">Entradas</TableHead>
                      <TableHead className="text-right text-red-600">Saídas</TableHead>
                      <TableHead className="text-right font-bold">Saldo Final</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reportData.map((day) => (
                      <React.Fragment key={day.date}>
                        <TableRow 
                          className="cursor-pointer hover:bg-slate-50 transition-colors"
                          onClick={() => toggleRow(day.date)}
                        >
                          <TableCell>
                            <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${expandedRows.includes(day.date) ? 'rotate-90' : ''}`} />
                          </TableCell>
                          <TableCell className="font-medium">
                            {format(parseISO(day.date), "dd/MM/yyyy")}
                          </TableCell>
                          <TableCell className="text-right text-slate-500">
                            {formatCurrency(day.saldoInicial)}
                          </TableCell>
                          <TableCell className="text-right text-emerald-600 font-medium">
                            +{formatCurrency(day.entradas)}
                          </TableCell>
                          <TableCell className="text-right text-red-600 font-medium">
                            -{formatCurrency(day.saidas)}
                          </TableCell>
                          <TableCell className={`text-right font-bold ${day.saldoFinal < 0 ? 'text-red-600' : 'text-brand'}`}>
                            {formatCurrency(day.saldoFinal)}
                          </TableCell>
                        </TableRow>
                        
                        {expandedRows.includes(day.date) && (
                          <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                            <TableCell colSpan={6} className="p-0">
                              <div className="px-12 py-4 border-l-4 border-slate-200 ml-4 mb-2 mr-4 bg-white rounded-r-md shadow-sm">
                                {(!day.transactions || day.transactions.length === 0) ? (
                                  <p className="text-sm text-slate-400 italic">Nenhuma movimentação neste dia.</p>
                                ) : (
                                  <div className="space-y-3">
                                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Lançamentos do Dia</h4>
                                    <div className="grid gap-2">
                                      {(day.transactions || []).map((t) => (
                                        <div key={t.id} className="flex justify-between items-center text-sm p-2 rounded hover:bg-slate-50 border border-transparent hover:border-slate-100">
                                          <div className="flex items-center gap-3">
                                            <Badge variant={t.tipo === 'entrada' ? 'default' : 'destructive'} className={t.tipo === 'entrada' ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100' : 'bg-red-100 text-red-700 hover:bg-red-100'}>
                                              {t.tipo === 'entrada' ? 'Receita' : 'Despesa'}
                                            </Badge>
                                            <span className="font-medium text-slate-700">{t.descricao}</span>
                                            <span className="text-xs text-slate-400">• {getCategoryName(t.categoria_id)}</span>
                                            <span className="text-xs text-slate-400">• {getAccountName(t.conta_id)}</span>
                                          </div>
                                          <span className={`font-semibold ${t.tipo === 'entrada' ? 'text-emerald-600' : 'text-red-600'}`}>
                                            {t.tipo === 'saida' ? '- ' : '+ '}{formatCurrency(t.valor)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </React.Fragment>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}