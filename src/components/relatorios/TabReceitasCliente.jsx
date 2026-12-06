import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Download, Trophy } from 'lucide-react';

export default function TabReceitasCliente({ empresaId, dateRange }) {
  const { data: result = { data: [], total: 0 }, isLoading } = useQuery({
    queryKey: ['relatorioReceitas', empresaId, dateRange],
    queryFn: async () => {
      const res = await base44.functions.invoke('getRelatorioReceitasCliente', {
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
    const headers = ['Cliente', 'Valor Total', 'Participação'];
    const rows = report.map(r => [r.name, r.value.toFixed(2), (r.percentage || 0).toFixed(2) + '%']);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'receitas_clientes.csv');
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
           <CardTitle>Receitas por Cliente</CardTitle>
           <CardDescription>Ranking de clientes por faturamento (Regime de Caixa)</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={exportCSV} className="gap-2">
          <Download className="w-4 h-4" /> CSV
        </Button>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50">
              <TableHead className="w-[50px]"></TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead className="text-right">Valor Total</TableHead>
              <TableHead className="text-right w-[150px]">Participação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.length === 0 ? (
                <TableRow><TableCell colSpan={4} className="text-center text-slate-500 py-8">Nenhuma receita no período</TableCell></TableRow>
            ) : (
                report.map((row, index) => (
                    <TableRow key={index}>
                    <TableCell>
                        {index < 3 && <Trophy className={`w-4 h-4 ${index === 0 ? 'text-yellow-500' : index === 1 ? 'text-slate-400' : 'text-amber-700'}`} />}
                        {index >= 3 && <span className="text-slate-400 font-medium ml-1">{index + 1}º</span>}
                    </TableCell>
                    <TableCell className="font-medium text-slate-800">{row.name}</TableCell>
                    <TableCell className="text-right font-medium text-emerald-600">{formatCurrency(row.value)}</TableCell>
                    <TableCell className="text-right text-slate-500">{formatPercent(row.percentage)}</TableCell>
                    </TableRow>
                ))
            )}
            {report.length > 0 && (
                <TableRow className="bg-slate-50 font-bold border-t-2 border-slate-200">
                    <TableCell></TableCell>
                    <TableCell>Total Geral</TableCell>
                    <TableCell className="text-right">{formatCurrency(result.total)}</TableCell>
                    <TableCell className="text-right">100%</TableCell>
                </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}