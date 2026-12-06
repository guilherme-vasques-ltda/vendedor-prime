import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Download } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d', '#ffc658', '#8dd1e1', '#a4de6c', '#d0ed57'];

export default function TabDespesasCategoria({ empresaId, dateRange }) {
  const { data: result = { data: [], total: 0 }, isLoading } = useQuery({
    queryKey: ['relatorioDespesas', empresaId, dateRange],
    queryFn: async () => {
      const res = await base44.functions.invoke('getRelatorioDespesasCategoria', {
        empresaId,
        startDate: dateRange.start,
        endDate: dateRange.end
      });
      return res.data;
    },
    enabled: !!empresaId
  });

  const report = result.data || [];
  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  const formatPercent = (val) => new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 1 }).format(val / 100);

  const exportCSV = () => {
    if (!report.length) return;
    const headers = ['Categoria', 'Valor', 'Percentual'];
    const rows = report.map(r => [r.name, r.value.toFixed(2), (r.percentage || 0).toFixed(2) + '%']);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'despesas_categoria.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (isLoading) {
    return <div className="h-64 flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-brand" /></div>;
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
           <CardTitle>Despesas por Categoria</CardTitle>
           <CardDescription>Distribuição de gastos (Regime de Caixa)</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={exportCSV} className="gap-2">
          <Download className="w-4 h-4" /> CSV
        </Button>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Chart */}
          <div className="h-[300px] w-full">
            {report.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                    <Pie
                    data={report}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                    >
                    {report.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                    </Pie>
                    <Tooltip formatter={(value) => formatCurrency(value)} />
                    <Legend layout="vertical" align="right" verticalAlign="middle" />
                </PieChart>
                </ResponsiveContainer>
            ) : (
                <div className="h-full flex items-center justify-center text-slate-400">Sem dados para exibir</div>
            )}
          </div>

          {/* Table */}
          <div className="border rounded-md overflow-hidden">
             <Table>
               <TableHeader>
                 <TableRow className="bg-slate-50">
                   <TableHead>Categoria</TableHead>
                   <TableHead className="text-right">Valor</TableHead>
                   <TableHead className="text-right">%</TableHead>
                 </TableRow>
               </TableHeader>
               <TableBody>
                 {report.length === 0 ? (
                     <TableRow><TableCell colSpan={3} className="text-center text-slate-500 py-8">Nenhuma despesa no período</TableCell></TableRow>
                 ) : (
                    report.map((row, index) => (
                        <TableRow key={index}>
                        <TableCell className="font-medium">
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                                {row.name}
                            </div>
                        </TableCell>
                        <TableCell className="text-right text-slate-700">{formatCurrency(row.value)}</TableCell>
                        <TableCell className="text-right text-slate-500">{formatPercent(row.percentage)}</TableCell>
                        </TableRow>
                    ))
                 )}
                 {report.length > 0 && (
                     <TableRow className="bg-slate-50 font-bold">
                         <TableCell>Total</TableCell>
                         <TableCell className="text-right">{formatCurrency(result.total)}</TableCell>
                         <TableCell className="text-right">100%</TableCell>
                     </TableRow>
                 )}
               </TableBody>
             </Table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}