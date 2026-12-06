import { normalizeText } from './normalizers.js';

const AUTO_MATCH_SCORE = 95;
const REVIEW_SCORE = 75;

function asDate(value) {
  if (!value) return null;
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function daysBetween(a, b) {
  const da = asDate(a);
  const db = asDate(b);
  if (!da || !db) return Infinity;
  return Math.abs(Math.round((da.getTime() - db.getTime()) / 86400000));
}

function cents(value) {
  return Math.round(Number(value || 0) * 100);
}

function descriptionOverlap(a, b) {
  const left = new Set(normalizeText(a).split(' ').filter(part => part.length >= 4));
  const right = new Set(normalizeText(b).split(' ').filter(part => part.length >= 4));
  for (const part of left) {
    if (right.has(part)) return true;
  }
  return false;
}

function scoreCandidate({ transaction, candidate, existingLinks }) {
  const reasons = [];
  let score = 0;

  const linkedElsewhere = existingLinks.some(link =>
    link.lancamento_id === candidate.id && link.openfinance_transaction_id !== transaction.id
  );
  if (linkedElsewhere) {
    return { candidate, score: -100, reasons: ['already_linked_elsewhere'] };
  }

  if (transaction.localContaId && candidate.conta_id === transaction.localContaId) {
    score += 35;
    reasons.push('same_account');
  }
  if (cents(candidate.valor) === cents(transaction.amount)) {
    score += 30;
    reasons.push('same_amount');
  }
  if (candidate.tipo === transaction.direction) {
    score += 15;
    reasons.push('same_direction');
  }

  const dateDelta = Math.min(
    daysBetween(candidate.data_pagamento, transaction.transactionDate),
    daysBetween(candidate.data_vencimento, transaction.transactionDate),
    daysBetween(candidate.data_competencia, transaction.transactionDate)
  );
  if (dateDelta === 0) {
    score += 15;
    reasons.push('same_date');
  } else if (dateDelta <= 1) {
    score += 10;
    reasons.push('date_within_1_day');
  } else if (dateDelta <= 3) {
    score += 5;
    reasons.push('date_within_3_days');
  }

  if (descriptionOverlap(transaction.normalizedDescription, candidate.descricao || candidate.observacoes)) {
    score += 10;
    reasons.push('description_overlap');
  }
  if (candidate.ofx_id && candidate.ofx_id === transaction.externalTransactionId) {
    score += 10;
    reasons.push('external_id_match');
  }

  return { candidate, score, reasons };
}

function classifyReconciliation({ transaction, candidates, existingLinks = [] }) {
  const scored = candidates
    .map(candidate => scoreCandidate({ transaction, candidate, existingLinks }))
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return { status: 'new', score: 0, matchedLancamentoId: null, candidateLancamentoIds: [], reason: { reasons: [] } };
  }

  const conflicts = scored.filter(item => item.score < 0);
  if (conflicts.length > 0 && scored[0].score < AUTO_MATCH_SCORE) {
    return {
      status: 'conflict',
      score: scored[0].score,
      matchedLancamentoId: null,
      candidateLancamentoIds: scored.map(item => item.candidate.id),
      reason: { reasons: scored[0].reasons },
    };
  }

  const best = scored[0];
  const second = scored[1];
  const ambiguousHighMatch = second && best.score >= AUTO_MATCH_SCORE && second.score >= AUTO_MATCH_SCORE;
  if (ambiguousHighMatch) {
    return {
      status: 'conflict',
      score: best.score,
      matchedLancamentoId: null,
      candidateLancamentoIds: scored.filter(item => item.score >= REVIEW_SCORE).map(item => item.candidate.id),
      reason: { reasons: ['multiple_high_confidence_matches'] },
    };
  }

  if (best.score >= AUTO_MATCH_SCORE) {
    return {
      status: 'matched',
      score: best.score,
      matchedLancamentoId: best.candidate.id,
      candidateLancamentoIds: [best.candidate.id],
      reason: { reasons: best.reasons },
    };
  }

  if (best.score >= REVIEW_SCORE) {
    return {
      status: 'candidate',
      score: best.score,
      matchedLancamentoId: null,
      candidateLancamentoIds: scored.filter(item => item.score >= REVIEW_SCORE).map(item => item.candidate.id),
      reason: { reasons: best.reasons },
    };
  }

  return {
    status: 'new',
    score: best.score,
    matchedLancamentoId: null,
    candidateLancamentoIds: [],
    reason: { reasons: best.reasons },
  };
}

function detectInternalTransfer({ transaction, oppositeTransactions }) {
  return oppositeTransactions.find(other =>
    other.direction !== transaction.direction &&
    cents(other.amount) === cents(transaction.amount) &&
    daysBetween(other.transactionDate, transaction.transactionDate) <= 3 &&
    /TRANSFER|TED|PIX|DOC/.test(`${transaction.normalizedDescription} ${other.normalizedDescription}`)
  ) || null;
}

export { AUTO_MATCH_SCORE, REVIEW_SCORE, classifyReconciliation, detectInternalTransfer };
