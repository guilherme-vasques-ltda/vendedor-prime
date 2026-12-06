import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ChevronDown, ChevronRight, TrendingUp, TrendingDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export default function FluxoCaixaTable({ data }) {
  const [expandedRows, setExpandedRows] = useState([]);

  const toggleRow = (date) => {
    if (expandedRows.includes(date)) {
      setExpandedRows(expandedRows.filter(d => d !== date));
    } else {
      setExpandedRows([...expandedRows, date]);
    }
  };

  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>Detalhamento Diário</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead className="w-[50px]"></TableHead>
                <TableHead>Data</TableHead>
                <TableHead className="text-right">Saldo Inicial</TableHead>
                <TableHead className="text-right text-emerald-600">Entradas</TableHead>
                <TableHead className="text-right text-red-600">Saídas</TableHead>
                <TableHead className="text-right font-bold">Saldo Final</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center h-24 text-slate-500">
                    Nenhum dado no período.
                  </TableCell>
                </TableRow>
              ) : (
                data.map((day) => (
                  <React.Fragment key={day.date}>
                    <TableRow 
                      className="cursor-pointer hover:bg-slate-50 transition-colors"
                      onClick={() => toggleRow(day.date)}
                    >
                      <TableCell>
                        {expandedRows.includes(day.date) ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </TableCell>
                      <TableCell className="font-medium">
                        {format(new Date(day.date), "dd 'de' MMM", { locale: ptBR })}
                        <span className="text-slate-400 text-xs ml-2">
                           {format(new Date(day.date), "EEEE", { locale: ptBR })}
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-slate-600">{formatCurrency(day.saldoInicial)}</TableCell>
                      <TableCell className="text-right text-emerald-600 font-medium">
                        {day.entradas > 0 ? `+${formatCurrency(day.entradas)}` : '-'}
                      </TableCell>
                      <TableCell className="text-right text-red-600 font-medium">
                        {day.saidas > 0 ? `-${formatCurrency(day.saidas)}` : '-'}
                      </TableCell>
                      <TableCell className={`text-right font-bold ${day.saldoFinal >= 0 ? 'text-slate-800' : 'text-red-600'}`}>
                        {formatCurrency(day.saldoFinal)}
                      </TableCell>
                    </TableRow>
                    
                    {expandedRows.includes(day.date) && (
                      <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                        <TableCell colSpan={6} className="p-0">
                          <div className="p-4 pl-12 border-b border-slate-100">
                            {day.lancamentos.length === 0 ? (
                              <p className="text-sm text-slate-500 italic">Sem movimentações neste dia.</p>
                            ) : (
                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Movimentações do Dia</p>
                                {day.lancamentos.map(l => (
                                  <div key={l.id} className="flex justify-between items-center text-sm border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                                    <div className="flex items-center gap-3">
                                      {l.tipo === 'entrada' ? <TrendingUp className="w-4 h-4 text-emerald-500" /> : <TrendingDown className="w-4 h-4 text-red-500" />}
                                      <span className="text-slate-700">{l.descricao}</span>
                                      {l.observacoes && <span className="text-xs text-slate-400 truncate max-w-[200px]">- {l.observacoes}</span>}
                                    </div>
                                    <div className="flex items-center gap-4">
                                       <Badge variant="outline" className="text-xs font-normal text-slate-500">
                                          {/* We would need categories map here ideally, simplifying */}
                                          {l.tipo === 'entrada' ? 'Receita' : 'Despesa'}
                                       </Badge>
                                       <span className={`font-medium ${l.tipo === 'entrada' ? 'text-emerald-600' : 'text-red-600'}`}>
                                          {l.tipo === 'entrada' ? '+' : '-'}{formatCurrency(l.valor)}
                                       </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}