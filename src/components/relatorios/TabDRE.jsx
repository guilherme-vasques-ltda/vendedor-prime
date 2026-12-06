import React, { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, Download, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export default function TabDRE({ empresaId, year }) {
  const [collapsed, setCollapsed] = useState(new Set());

  const { data: report = [], isLoading } = useQuery({
    queryKey: ['relatorioDREMensal', empresaId, year],
    queryFn: async () => {
      const res = await base44.functions.invoke('getRelatorioDREMensal', {
        empresaId,
        year: year
      });
      return res.data;
    },
    enabled: !!empresaId
  });

  const toggleCollapse = useCallback((id) => {
    setCollapsed(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const allGroupIds = useMemo(() => {
    const ids = new Set();
    for (let i = 0; i < report.length; i++) {
      const row = report[i];
      if (i + 1 < report.length && report[i + 1].depth > row.depth && !row.isTotal) {
        ids.add(row.id);
      }
    }
    return ids;
  }, [report]);

  const collapseAll = useCallback(() => setCollapsed(new Set(allGroupIds)), [allGroupIds]);
  const expandAll = useCallback(() => setCollapsed(new Set()), []);

  const visibleRows = useMemo(() => {
    if (!report.length) return [];
    const result = [];
    const hiddenDepths = [];

    for (let i = 0; i < report.length; i++) {
      const row = report[i];

      if (hiddenDepths.length > 0 && row.depth > hiddenDepths[hiddenDepths.length - 1]) {
        continue;
      }

      while (hiddenDepths.length > 0 && row.depth <= hiddenDepths[hiddenDepths.length - 1]) {
        hiddenDepths.pop();
      }

      if (hiddenDepths.length > 0 && row.depth > hiddenDepths[hiddenDepths.length - 1]) {
        continue;
      }

      const hasChildren = i + 1 < report.length && report[i + 1].depth > row.depth && !row.isTotal;
      result.push({ ...row, hasChildren });

      if (hasChildren && collapsed.has(row.id)) {
        hiddenDepths.push(row.depth);
      }
    }
    return result;
  }, [report, collapsed]);

  const formatCurrency = (val) => {
    if (val === 0) return 'R$ 0';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(val);
  };

  const formatCurrencyFull = (val) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  };

  const formatPercent = (val) => {
    if (!val && val !== 0) return '';
    return new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(val / 100);
  };

  const exportCSV = () => {
    if (!report.length) return;
    const headers = ['Descrição', ...MONTHS, 'Total', '% AV'];
    const rows = report.map(r => {
      const monthly = r.monthly || {};
      return [
        ' '.repeat(r.depth * 4) + r.label,
        ...MONTHS.map((_, i) => (monthly[i + 1] || 0).toFixed(2)),
        (r.total || 0).toFixed(2),
        (r.percentage || 0).toFixed(2) + '%'
      ];
    });
    const csvContent = [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `dre_gerencial_${year || 'todos'}.csv`);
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
          <CardTitle>DRE Gerencial</CardTitle>
          <CardDescription>Demonstrativo de Resultado (Customizado) — {year ? year : 'Todos os anos'}</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={expandAll} className="gap-1" title="Expandir tudo">
            <ChevronsUpDown className="w-4 h-4" /> Expandir
          </Button>
          <Button variant="outline" size="sm" onClick={collapseAll} className="gap-1" title="Contrair tudo">
            <ChevronsDownUp className="w-4 h-4" /> Contrair
          </Button>
          <Button variant="outline" size="sm" onClick={exportCSV} className="gap-2">
            <Download className="w-4 h-4" /> CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto overflow-y-auto max-h-[75vh]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-20">
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="sticky left-0 z-30 bg-slate-50 text-left py-3 px-4 font-semibold text-slate-600 min-w-[280px] border-r border-slate-200">
                  Descrição
                </th>
                {MONTHS.map((m, i) => (
                  <th key={i} className="text-right py-3 px-2 font-semibold text-slate-600 min-w-[90px] whitespace-nowrap bg-slate-50">
                    {m}
                  </th>
                ))}
                <th className="text-right py-3 px-3 font-semibold text-slate-700 min-w-[110px] bg-slate-100 border-l border-slate-200">
                  Total
                </th>
                <th className="text-right py-3 px-3 font-semibold text-slate-600 min-w-[70px] bg-slate-50">
                  % AV
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={15} className="text-center py-8 text-slate-500">
                    Nenhum dado ou estrutura não definida.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, index) => {
                  const monthly = row.monthly || {};
                  const isGroupRow = row.isGroup && !row.isTotal;
                  const isTotalRow = row.isTotal;
                  const isCollapsed = collapsed.has(row.id);
                  
                  return (
                    <tr
                      key={row.id || index}
                      className={`border-b border-slate-100 transition-colors ${
                        isTotalRow ? 'bg-slate-100 font-bold border-t-2 border-slate-300' :
                        isGroupRow ? 'bg-slate-50/50 font-semibold' : ''
                      } ${row.hasChildren ? 'cursor-pointer hover:bg-slate-100/70' : 'hover:bg-slate-50/50'}`}
                      onClick={row.hasChildren ? () => toggleCollapse(row.id) : undefined}
                    >
                      <td className={`sticky left-0 z-10 py-2 px-4 border-r border-slate-200 ${
                        isTotalRow ? 'bg-slate-100' : isGroupRow ? 'bg-slate-50' : 'bg-white'
                      }`}>
                        <div style={{ paddingLeft: `${row.depth * 16}px` }} className="flex items-center gap-1">
                          {row.hasChildren ? (
                            isCollapsed ? (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                            )
                          ) : (
                            <span className="w-4 shrink-0" />
                          )}
                          {isTotalRow ? (
                            <span className={row.color || 'text-slate-900'}>{row.label}</span>
                          ) : (
                            <span className={isGroupRow ? 'text-slate-800' : 'text-slate-600'}>
                              {row.natureza === 'SAIDA' ? '(-)' : '(+)'} {row.label}
                            </span>
                          )}
                        </div>
                      </td>
                      {MONTHS.map((_, i) => {
                        const val = monthly[i + 1] || 0;
                        return (
                          <td
                            key={i}
                            className={`text-right py-2 px-2 tabular-nums ${
                              val < 0 ? 'text-red-600' : val > 0 ? 'text-slate-700' : 'text-slate-300'
                            }`}
                          >
                            {val === 0 ? '-' : formatCurrency(val)}
                          </td>
                        );
                      })}
                      <td className={`text-right py-2 px-3 tabular-nums font-semibold bg-slate-50/50 border-l border-slate-200 ${
                        isTotalRow ? (row.total >= 0 ? 'text-emerald-700' : 'text-red-600') :
                        (row.total || 0) < 0 ? 'text-red-600' : 'text-slate-800'
                      }`}>
                        {formatCurrencyFull(row.total || 0)}
                      </td>
                      <td className="text-right py-2 px-3 text-slate-500 tabular-nums">
                        {formatPercent(row.percentage)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
