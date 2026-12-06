import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { ArrowDownCircle, ArrowUpCircle, FileText, Calendar } from 'lucide-react';
import { format } from 'date-fns';

export default function OFXSummary({ ofxData, fileName }) {
  const { transactions = [], bankId, acctId, startDate, endDate } = ofxData;
  
  const totalEntradas = transactions
    .filter(t => t.tipo === 'entrada')
    .reduce((sum, t) => sum + t.amount, 0);
  
  const totalSaidas = transactions
    .filter(t => t.tipo === 'saida')
    .reduce((sum, t) => sum + t.amount, 0);

  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  const formatDate = (d) => d ? format(new Date(d + 'T12:00:00'), 'dd/MM/yyyy') : '-';

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
      <Card className="border-slate-200">
        <CardContent className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
            <FileText className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Arquivo</p>
            <p className="font-medium text-sm text-slate-700 truncate max-w-[150px]">{fileName}</p>
            {acctId && <p className="text-xs text-slate-400">Conta: {acctId}</p>}
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200">
        <CardContent className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-50 flex items-center justify-center">
            <Calendar className="w-5 h-5 text-slate-600" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Período</p>
            <p className="font-medium text-sm text-slate-700">{formatDate(startDate)} - {formatDate(endDate)}</p>
            <p className="text-xs text-slate-400">{transactions.length} transações</p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200">
        <CardContent className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center">
            <ArrowUpCircle className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Entradas</p>
            <p className="font-bold text-emerald-600">{formatCurrency(totalEntradas)}</p>
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200">
        <CardContent className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center">
            <ArrowDownCircle className="w-5 h-5 text-red-600" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Saídas</p>
            <p className="font-bold text-red-600">{formatCurrency(totalSaidas)}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}