import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyReconciliation, detectInternalTransfer } from './reconciliation.js';

const tx = {
  id: 'oft-1',
  externalTransactionId: 'tx-1',
  openfinanceAccountId: 'ofa-1',
  localContaId: 'conta-1',
  amount: 100,
  direction: 'saida',
  transactionDate: '2026-05-30',
  normalizedDescription: 'PIX FORNECEDOR',
};

test('classifies exact candidate as matched when confidence is high', () => {
  const result = classifyReconciliation({
    transaction: tx,
    candidates: [{
      id: 'lan-1',
      conta_id: 'conta-1',
      valor: 100,
      tipo: 'saida',
      data_pagamento: '2026-05-30',
      data_vencimento: '2026-05-30',
      descricao: 'PIX Fornecedor',
    }],
    existingLinks: [],
  });

  assert.equal(result.status, 'matched');
  assert.equal(result.matchedLancamentoId, 'lan-1');
  assert.ok(result.score >= 95);
});

test('classifies medium confidence as candidate', () => {
  const result = classifyReconciliation({
    transaction: tx,
    candidates: [{
      id: 'lan-1',
      conta_id: 'conta-1',
      valor: 100,
      tipo: 'saida',
      data_vencimento: '2026-05-31',
      descricao: 'Pagamento registrado',
    }],
    existingLinks: [],
  });

  assert.equal(result.status, 'candidate');
  assert.deepEqual(result.candidateLancamentoIds, ['lan-1']);
});

test('classifies already linked candidate as conflict', () => {
  const result = classifyReconciliation({
    transaction: tx,
    candidates: [{
      id: 'lan-1',
      conta_id: 'conta-1',
      valor: 100,
      tipo: 'saida',
      data_pagamento: '2026-05-30',
      descricao: 'PIX Fornecedor',
    }],
    existingLinks: [{ lancamento_id: 'lan-1', openfinance_transaction_id: 'other-tx' }],
  });

  assert.equal(result.status, 'conflict');
  assert.equal(result.matchedLancamentoId, null);
});

test('classifies no candidates as new', () => {
  const result = classifyReconciliation({ transaction: tx, candidates: [], existingLinks: [] });
  assert.equal(result.status, 'new');
  assert.equal(result.score, 0);
});

test('detects internal transfer pair', () => {
  const transfer = detectInternalTransfer({
    transaction: { ...tx, direction: 'saida' },
    oppositeTransactions: [{
      id: 'oft-2',
      amount: 100,
      direction: 'entrada',
      transactionDate: '2026-05-31',
      normalizedDescription: 'TRANSFERENCIA RECEBIDA',
    }],
  });

  assert.equal(transfer?.id, 'oft-2');
});
