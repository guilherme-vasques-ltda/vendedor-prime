const AMAZON_HISTORICAL_START = '2023-01-01T00:00:00.000Z';
const BACKFILL_WINDOW_DAYS = 7;
const AMAZON_DATA_DELAY_MS = 2 * 60 * 1000;

function iso(date) {
  return date.toISOString();
}

function addDays(value, days) {
  const date = new Date(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function minDate(a, b) {
  return a.getTime() <= b.getTime() ? a : b;
}

function safeFinalEnd(now = new Date()) {
  return new Date(now.getTime() - AMAZON_DATA_DELAY_MS);
}

function nextWindowEnd(windowStart, finalEnd) {
  return minDate(addDays(windowStart, BACKFILL_WINDOW_DAYS), new Date(finalEnd));
}

function buildInitialBackfillCursor({ now = new Date() } = {}) {
  const finalEnd = iso(safeFinalEnd(now));
  return {
    mode: 'historical_backfill',
    phase: 'orders',
    windowStart: AMAZON_HISTORICAL_START,
    windowEnd: iso(nextWindowEnd(AMAZON_HISTORICAL_START, finalEnd)),
    nextToken: null,
    completedWindows: 0,
    finalEnd,
  };
}

function buildBackfillCursorFrom({ start, phase = 'orders', now = new Date() } = {}) {
  const finalEndDate = safeFinalEnd(now);
  const startDate = new Date(start || AMAZON_HISTORICAL_START);
  if (startDate.getTime() >= finalEndDate.getTime()) {
    const finalEnd = iso(startDate);
    return {
      mode: 'historical_backfill',
      phase: 'done',
      windowStart: finalEnd,
      windowEnd: finalEnd,
      nextToken: null,
      completedWindows: 0,
      finalEnd,
    };
  }

  const finalEnd = iso(finalEndDate);
  return {
    mode: 'historical_backfill',
    phase,
    windowStart: iso(startDate),
    windowEnd: iso(nextWindowEnd(startDate, finalEnd)),
    nextToken: null,
    completedWindows: 0,
    finalEnd,
  };
}

function normalizeBackfillCursor({ cursor, now = new Date() } = {}) {
  if (cursor?.mode === 'historical_backfill') return cursor;
  return buildInitialBackfillCursor({ now });
}

function getCurrentBackfillWindow({ cursor }) {
  const normalized = normalizeBackfillCursor({ cursor });
  return {
    phase: normalized.phase,
    windowStart: normalized.windowStart,
    windowEnd: normalized.windowEnd,
    nextToken: normalized.nextToken || null,
    done: normalized.phase === 'done',
  };
}

function advanceBackfillCursor({ cursor, nextToken = null } = {}) {
  const current = normalizeBackfillCursor({ cursor });
  if (current.phase === 'done') return current;
  if (nextToken) return { ...current, nextToken };

  const currentWindowEnd = new Date(current.windowEnd);
  const finalEnd = new Date(current.finalEnd);
  const completedWindows = Number(current.completedWindows || 0) + 1;

  if (currentWindowEnd.getTime() < finalEnd.getTime()) {
    const windowStart = iso(currentWindowEnd);
    return {
      ...current,
      windowStart,
      windowEnd: iso(nextWindowEnd(windowStart, current.finalEnd)),
      nextToken: null,
      completedWindows,
    };
  }

  if (current.phase === 'orders') {
    return {
      ...current,
      phase: 'finances',
      windowStart: AMAZON_HISTORICAL_START,
      windowEnd: iso(nextWindowEnd(AMAZON_HISTORICAL_START, current.finalEnd)),
      nextToken: null,
      completedWindows: 0,
    };
  }

  return {
    ...current,
    phase: 'done',
    windowStart: current.windowEnd,
    windowEnd: current.windowEnd,
    nextToken: null,
    completedWindows,
  };
}

export {
  AMAZON_HISTORICAL_START,
  BACKFILL_WINDOW_DAYS,
  buildBackfillCursorFrom,
  buildInitialBackfillCursor,
  normalizeBackfillCursor,
  getCurrentBackfillWindow,
  advanceBackfillCursor,
};
