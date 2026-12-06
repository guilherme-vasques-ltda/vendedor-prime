import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMAZON_HISTORICAL_START,
  buildBackfillCursorFrom,
  buildInitialBackfillCursor,
  getCurrentBackfillWindow,
  advanceBackfillCursor,
} from './backfillWindow.js';

test('buildInitialBackfillCursor starts Amazon history at 2023-01-01', () => {
  const cursor = buildInitialBackfillCursor({
    now: new Date('2026-05-31T18:00:00.000Z'),
  });

  assert.equal(AMAZON_HISTORICAL_START, '2023-01-01T00:00:00.000Z');
  assert.deepEqual(cursor, {
    mode: 'historical_backfill',
    phase: 'orders',
    windowStart: '2023-01-01T00:00:00.000Z',
    windowEnd: '2023-01-08T00:00:00.000Z',
    nextToken: null,
    completedWindows: 0,
    finalEnd: '2026-05-31T17:58:00.000Z',
  });
});

test('getCurrentBackfillWindow returns the active 7 day window', () => {
  const window = getCurrentBackfillWindow({
    cursor: {
      mode: 'historical_backfill',
      phase: 'orders',
      windowStart: '2023-02-01T00:00:00.000Z',
      windowEnd: '2023-02-08T00:00:00.000Z',
      nextToken: 'token-1',
      completedWindows: 4,
      finalEnd: '2023-03-01T00:00:00.000Z',
    },
  });

  assert.deepEqual(window, {
    phase: 'orders',
    windowStart: '2023-02-01T00:00:00.000Z',
    windowEnd: '2023-02-08T00:00:00.000Z',
    nextToken: 'token-1',
    done: false,
  });
});

test('buildBackfillCursorFrom starts a catch-up window from a prior finalEnd', () => {
  const cursor = buildBackfillCursorFrom({
    start: '2026-05-31T19:00:00.000Z',
    now: new Date('2026-05-31T20:10:00.000Z'),
  });

  assert.deepEqual(cursor, {
    mode: 'historical_backfill',
    phase: 'orders',
    windowStart: '2026-05-31T19:00:00.000Z',
    windowEnd: '2026-05-31T20:08:00.000Z',
    nextToken: null,
    completedWindows: 0,
    finalEnd: '2026-05-31T20:08:00.000Z',
  });
});

test('buildBackfillCursorFrom returns done when there is no safe catch-up interval', () => {
  const cursor = buildBackfillCursorFrom({
    start: '2026-05-31T20:08:00.000Z',
    now: new Date('2026-05-31T20:09:00.000Z'),
  });

  assert.equal(cursor.phase, 'done');
  assert.equal(cursor.finalEnd, '2026-05-31T20:08:00.000Z');
});

test('advanceBackfillCursor moves to finances after order windows finish', () => {
  const cursor = advanceBackfillCursor({
    cursor: {
      mode: 'historical_backfill',
      phase: 'orders',
      windowStart: '2023-01-01T00:00:00.000Z',
      windowEnd: '2023-01-08T00:00:00.000Z',
      nextToken: null,
      completedWindows: 0,
      finalEnd: '2023-01-08T00:00:00.000Z',
    },
  });

  assert.equal(cursor.phase, 'finances');
  assert.equal(cursor.windowStart, '2023-01-01T00:00:00.000Z');
  assert.equal(cursor.windowEnd, '2023-01-08T00:00:00.000Z');
  assert.equal(cursor.completedWindows, 0);
});

test('advanceBackfillCursor marks the finance phase complete', () => {
  const cursor = advanceBackfillCursor({
    cursor: {
      mode: 'historical_backfill',
      phase: 'finances',
      windowStart: '2023-01-01T00:00:00.000Z',
      windowEnd: '2023-01-08T00:00:00.000Z',
      nextToken: null,
      completedWindows: 0,
      finalEnd: '2023-01-08T00:00:00.000Z',
    },
  });

  assert.equal(cursor.phase, 'done');
  assert.equal(cursor.windowStart, '2023-01-08T00:00:00.000Z');
  assert.equal(cursor.completedWindows, 1);
});
