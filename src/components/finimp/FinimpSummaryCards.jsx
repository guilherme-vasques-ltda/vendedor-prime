import React from 'react';
import { Card } from '@/components/ui/card';
import { formatUSD, formatBRL, CHARGE_TYPES, findRelatedMov, getUsdFromObservacoes } from '@/utils/finimpConstants';

export default function FinimpSummaryCards({ lancamentos, movimentacoes, finimp }) {
  const isLibCambioEntrada = (l) => l.tipo === 'entrada' && (l.observacoes || '').toLowerCase().includes('crédito em conta');
  const totalPagoBRL = lancamentos.filter(l => l.status === 'pago' && !isLibCambioEntrada(l)).reduce((sum, l) => sum + Number(l.valor || 0), 0);
  const totalPendenteBRL = lancamentos.filter(l => l.status === 'pendente').reduce((sum, l) => sum + Number(l.valor || 0), 0);

  const totalAmortUSD = movimentacoes
    .filter(m => m.tipo_movimentacao === 'amortizacao')
    .reduce((sum, m) => sum + Math.abs(Number(m.valor_usd || 0)), 0);
  const principalAposAmort = Math.max(0, Number(finimp.valor_financiar || 0) - totalAmortUSD);
  const totalEncargosUSD = movimentacoes
    .filter(m => CHARGE_TYPES.includes(m.tipo_movimentacao))
    .reduce((sum, m) => sum + Number(m.valor_usd || 0), 0);

  const getUsdFromLanc = (l) => {
    const usd = getUsdFromObservacoes(l.observacoes);
    if (usd) return usd;
    const relMov = movimentacoes.find(m => m.lancamento_id === l.id);
    if (relMov) return Math.abs(Number(relMov.valor_usd || 0));
    return 0;
  };

  const principalPagoUSD = lancamentos
    .filter(l => l.status === 'pago')
    .reduce((sum, l) => {
      const relMov = findRelatedMov(l, movimentacoes);
      if (relMov && relMov.tipo_movimentacao === 'amortizacao') {
        return sum + Math.abs(Number(relMov.valor_usd || 0));
      }
      if (relMov && relMov.tipo_movimentacao === 'liberacao_cambio' && l.tipo === 'saida') {
        return sum + Math.abs(Number(relMov.valor_usd || 0));
      }
      return sum;
    }, 0);
  const principalRestante = Math.max(0, Number(finimp.valor_financiar || 0) - principalPagoUSD);

  const encargosPagoUSD = lancamentos
    .filter(l => l.status === 'pago')
    .reduce((sum, l) => {
      const relMov = findRelatedMov(l, movimentacoes);
      if (relMov && CHARGE_TYPES.includes(relMov.tipo_movimentacao)) {
        return sum + Math.abs(Number(relMov.valor_usd || 0));
      }
      return sum;
    }, 0);
  const encargosRestante = Math.max(0, totalEncargosUSD - encargosPagoUSD);

  const saldoDevedorUSD = principalRestante + encargosRestante;

  const totalPagoUSD = lancamentos
    .filter(l => l.status === 'pago' && !isLibCambioEntrada(l))
    .reduce((sum, l) => sum + getUsdFromLanc(l), 0);

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <Card className="p-3">
        <p className="text-xs font-medium text-slate-500 mb-1">Valor Financiado</p>
        <p className="text-lg font-bold truncate">{formatUSD(finimp.valor_financiar)}</p>
      </Card>
      <Card className="p-3">
        <p className="text-xs font-medium text-slate-500 mb-1">Principal Restante</p>
        <p className={`text-lg font-bold truncate ${principalRestante > 0 ? 'text-blue-600' : 'text-green-600'}`}>
          {formatUSD(principalRestante)}
        </p>
        {totalAmortUSD > 0 && (
          <p className="text-[10px] text-slate-400 mt-0.5">Após amort.: {formatUSD(principalAposAmort)}</p>
        )}
        {principalPagoUSD > 0 && (
          <p className="text-[10px] text-slate-400 mt-0.5">Pago: {formatUSD(principalPagoUSD)}</p>
        )}
      </Card>
      <Card className="p-3">
        <p className="text-xs font-medium text-slate-500 mb-1">Total Encargos</p>
        <p className="text-lg font-bold text-amber-600 truncate">{formatUSD(totalEncargosUSD)}</p>
      </Card>
      <Card className="p-3">
        <p className="text-xs font-medium text-slate-500 mb-1">Encargos Restantes</p>
        <p className={`text-lg font-bold truncate ${encargosRestante > 0 ? 'text-amber-600' : 'text-green-600'}`}>
          {formatUSD(encargosRestante)}
        </p>
      </Card>
      <Card className="p-3">
        <p className="text-xs font-medium text-slate-500 mb-1">Valor BRL (Contratação)</p>
        <p className="text-lg font-bold truncate">{formatBRL(finimp.valor_financiar_brl)}</p>
      </Card>
      <Card className="p-3">
        <p className="text-xs font-medium text-slate-500 mb-1">Saldo Devedor</p>
        <p className={`text-lg font-bold truncate ${saldoDevedorUSD > 0 ? 'text-red-600' : 'text-green-600'}`}>
          {formatUSD(saldoDevedorUSD)}
        </p>
        <p className="text-[10px] text-slate-400 mt-0.5">Pago: {formatUSD(totalPagoUSD)}</p>
      </Card>
      <Card className="p-3">
        <p className="text-xs font-medium text-slate-500 mb-1">Total Pago (R$)</p>
        <p className="text-lg font-bold text-green-600 truncate">{formatBRL(totalPagoBRL)}</p>
      </Card>
      <Card className="p-3">
        <p className="text-xs font-medium text-slate-500 mb-1">Falta Pagar (R$)</p>
        <p className="text-lg font-bold text-orange-600 truncate">{formatBRL(totalPendenteBRL)}</p>
      </Card>
    </div>
  );
}
