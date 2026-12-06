import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Printer, Filter, Calendar } from 'lucide-react';
import { RegimeBadge } from '@/components/ui/RegimeBadge';
import { getDaysInMonth } from 'date-fns';
import { formatCurrency as fmt } from '@/lib/formatters';

const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

function getYearRange() {
  const current = new Date().getFullYear();
  const years = [];
  for (let y = current - 5; y <= current + 1; y++) years.push(y);
  return years;
}

export default function BalancoPatrimonial() {
  const { empresaSelecionada } = useEmpresa();
  const now = new Date();
  const [mesSel, setMesSel] = useState(now.getMonth());
  const [anoSel, setAnoSel] = useState(now.getFullYear());
  const [appliedDate, setAppliedDate] = useState(null);

  const handleFiltrar = () => {
    const lastDay = getDaysInMonth(new Date(anoSel, mesSel));
    const dateStr = `${anoSel}-${String(mesSel + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    setAppliedDate(dateStr);
  };

  const { data, isLoading } = useQuery({
    queryKey: ['balancoPatrimonialReport', empresaSelecionada?.id, appliedDate],
    queryFn: async () => {
      if (!empresaSelecionada) return null;
      const params = { empresaId: empresaSelecionada.id };
      if (appliedDate) params.dataReferencia = appliedDate;
      return base44.functions.invoke('getBalancoPatrimonial', params);
    },
    enabled: !!empresaSelecionada
  });

  if (isLoading) return <div className="min-h-screen flex flex-col items-center justify-center gap-3"><Loader2 className="w-8 h-8 animate-spin text-brand" /><p className="text-slate-500 text-sm">Carregando...</p></div>;

  const bp = data || {};
  const ac = bp.ativoCirculante || {};
  const anc = bp.ativoNaoCirculante || {};
  const pc = bp.passivoCirculante || {};
  const pnc = bp.passivoNaoCirculante || {};
  const pl = bp.patrimonioLiquido || {};
  const consistencia = bp.consistencia || { ok: true, diferenca: 0 };

  const dataRef = bp.dataReferencia || new Date().toISOString().split('T')[0];
  const dataRefFormatted = new Date(dataRef + 'T12:00:00').toLocaleDateString('pt-BR');

  const LineItem = ({ label, value, indent = 0, bold = false, bg = '', border = '', textColor = '' }) => (
    <div className={`flex justify-between items-center py-1.5 px-3 ${bg} ${border} ${bold ? 'font-bold' : ''}`}>
      <span className={`text-sm ${textColor || 'text-slate-700'}`} style={{ paddingLeft: indent * 16 }}>{label}</span>
      <span className={`text-sm font-mono ${textColor || (value < 0 ? 'text-red-600' : 'text-slate-800')} ${bold ? 'font-bold' : ''}`}>{fmt(value)}</span>
    </div>
  );

  const SectionHeader = ({ title, className = '' }) => (
    <div className={`bg-slate-100 px-3 py-2 border-b border-slate-200 ${className}`}>
      <span className="font-bold text-sm text-slate-800 uppercase tracking-wide">{title}</span>
    </div>
  );

  const SubHeader = ({ title }) => (
    <div className="px-3 py-1.5 border-b border-slate-100">
      <span className="font-semibold text-sm text-slate-600">{title}</span>
    </div>
  );

  const TotalLine = ({ label, value, level = 0 }) => {
    const styles = level === 0
      ? 'bg-slate-800 text-white font-bold border-t-2 border-slate-900'
      : level === 1
        ? 'bg-slate-200 font-bold border-t border-slate-300'
        : 'bg-slate-50 font-semibold border-t border-slate-200';
    return (
      <div className={`flex justify-between items-center py-2 px-3 ${styles}`}>
        <span className={`text-sm ${level === 0 ? 'text-white' : 'text-slate-800'}`}>{label}</span>
        <span className={`text-sm font-mono ${level === 0 ? 'text-white' : value < 0 ? 'text-red-600' : 'text-slate-800'}`}>{fmt(value)}</span>
      </div>
    );
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 bg-white min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Balanço Patrimonial</h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-sm text-slate-500">Posição patrimonial consolidada</p>
            <RegimeBadge tipo="competencia" />
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200">
            <Calendar className="w-4 h-4 text-slate-400 ml-1" />
            <Select value={String(mesSel)} onValueChange={v => setMesSel(Number(v))}>
              <SelectTrigger className="w-[120px] h-8 border-none focus:ring-0 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((m, i) => <SelectItem key={i} value={String(i)}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={String(anoSel)} onValueChange={v => setAnoSel(Number(v))}>
              <SelectTrigger className="w-[80px] h-8 border-none focus:ring-0 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {getYearRange().map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleFiltrar} className="gap-2 bg-slate-800 hover:bg-slate-700">
            <Filter className="w-4 h-4" /> Filtrar
          </Button>
          <Button variant="outline" onClick={() => window.print()} className="gap-2">
            <Printer className="w-4 h-4" /> Imprimir
          </Button>
        </div>
      </div>

      <div className="border border-slate-300 rounded-lg overflow-hidden shadow-sm">
        <div className="bg-slate-50 p-5 border-b border-slate-200 text-center">
          <h2 className="text-lg font-bold text-slate-800">{empresaSelecionada?.nome}</h2>
          <p className="text-sm text-slate-500">Posição em {dataRefFormatted}</p>
        </div>

        <div className="divide-y divide-slate-200">
          <div>
            <SectionHeader title="ATIVO" />

            <SubHeader title="Ativo Circulante" />

            <div className="px-1 py-1">
              <LineItem label="Caixa e Equivalentes de Caixa" value={ac.caixa?.total || 0} indent={1} />
              <LineItem label="Estoques" value={ac.estoques?.total || 0} indent={1} />
              <LineItem label="Contas a Receber" value={ac.contasReceber?.total || 0} indent={1} />
            </div>

            <TotalLine label="Total Ativo Circulante" value={ac.total || 0} level={1} />

            <SubHeader title="Ativo Não Circulante" />

            <div className="px-1 py-1">
              <LineItem label="Imobilizado (Custo)" value={anc.imobilizado?.totalBruto || 0} indent={1} />
              <LineItem label="(-) Depreciação Acumulada" value={-(anc.imobilizado?.totalDepreciacao || 0)} indent={1} />
              {(anc.recebiveisLP?.total || 0) > 0 && (
                <LineItem label="Recebíveis (Longo Prazo)" value={anc.recebiveisLP?.total || 0} indent={1} />
              )}
            </div>

            <TotalLine label="Total Ativo Não Circulante" value={anc.total || 0} level={1} />
          </div>

          <TotalLine label="TOTAL DO ATIVO" value={bp.totalAtivo || 0} level={0} />

          <div>
            <SectionHeader title="PASSIVO E PATRIMÔNIO LÍQUIDO" />

            <SubHeader title="Passivo Circulante" />

            <div className="px-1 py-1">
              <LineItem label="Contas a Pagar" value={pc.contasPagar?.total || 0} indent={1} />
              <LineItem label="Cartões de Crédito a Pagar" value={pc.faturasCartao?.total || 0} indent={1} />
              <LineItem label="Empréstimos (Curto Prazo)" value={pc.emprestimosCP?.total || 0} indent={1} />
              <LineItem label="Crédito Rotativo" value={pc.creditoRotativo?.total || 0} indent={1} />
              {(pc.finimpCP?.total || 0) > 0 && (
                <LineItem label="FINIMP (Curto Prazo)" value={pc.finimpCP?.total || 0} indent={1} />
              )}
            </div>

            <TotalLine label="Total Passivo Circulante" value={pc.total || 0} level={1} />

            <SubHeader title="Passivo Não Circulante" />

            <div className="px-1 py-1">
              <LineItem label="Empréstimos (Longo Prazo)" value={pnc.emprestimosLP?.total || 0} indent={1} />
              <LineItem label="FINIMP (Longo Prazo)" value={pnc.finimp?.total || 0} indent={1} />
            </div>

            <TotalLine label="Total Passivo Não Circulante" value={pnc.total || 0} level={1} />

            <SubHeader title="Patrimônio Líquido" />

            <div className="px-1 py-1">
              {(pl.capitalSocial || 0) > 0 && (
                <LineItem label="Capital Social" value={pl.capitalSocial || 0} indent={1} />
              )}
              <LineItem label="Resultado Acumulado" value={pl.resultadoAcumulado || 0} indent={1} />
            </div>

            <TotalLine label="Total Patrimônio Líquido" value={pl.total || 0} level={1} />
          </div>

          <TotalLine label="TOTAL PASSIVO + PL" value={bp.totalPassivoEPL || 0} level={0} />

          {!consistencia.ok && (
            <div className="mx-4 my-3 p-3 bg-amber-50 border border-amber-300 rounded-lg flex items-start gap-2">
              <span className="text-amber-600 font-bold text-sm mt-0.5">⚠</span>
              <div>
                <p className="text-sm font-semibold text-amber-800">Balanço inconsistente</p>
                <p className="text-xs text-amber-700">
                  A equação Ativo = Passivo + PL apresenta diferença de {fmt(Math.abs(consistencia.diferenca))}.
                  O PL foi calculado via resultado acumulado do DRE. Considere configurar o capital social da empresa.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
