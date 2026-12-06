import React from 'react';

const REGIMES = {
  competencia: {
    label: 'Regime de Competência',
    tooltip: 'Considera a data em que o evento econômico ocorreu, independente do pagamento (NBC TG 26)',
    color: 'bg-blue-100 text-blue-700 border-blue-200'
  },
  caixa: {
    label: 'Regime de Caixa',
    tooltip: 'Considera apenas movimentos financeiros efetivamente pagos ou recebidos (data_pagamento)',
    color: 'bg-green-100 text-green-700 border-green-200'
  },
  vencimento: {
    label: 'Por Vencimento',
    tooltip: 'Considera a data de vencimento da obrigação (data_vencimento)',
    color: 'bg-amber-100 text-amber-700 border-amber-200'
  }
};

export function RegimeBadge({ tipo }) {
  const regime = REGIMES[tipo];
  if (!regime) return null;
  return (
    <span
      title={regime.tooltip}
      className={`inline-flex items-center text-xs px-2 py-0.5 rounded-full font-medium border cursor-help ${regime.color}`}
    >
      {regime.label}
    </span>
  );
}
