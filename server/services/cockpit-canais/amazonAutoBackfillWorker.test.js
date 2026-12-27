import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAmazonHistoricalBackfillWorker,
  readAmazonAutoBackfillConfig,
} from './amazonAutoBackfillWorker.js';

function createRepository(accounts) {
  return {
    async listHistoricalBackfillAccounts() {
      return accounts;
    },
  };
}

test('readAmazonAutoBackfillConfig enables the worker in production by default', () => {
  const config = readAmazonAutoBackfillConfig({ NODE_ENV: 'production' });

  assert.equal(config.enabled, true);
  assert.equal(config.intervalMs, 60_000);
  assert.equal(config.quotaBackoffMs, 300_000);
});

test('readAmazonAutoBackfillConfig allows disabling the worker explicitly', () => {
  const config = readAmazonAutoBackfillConfig({
    NODE_ENV: 'production',
    COCKPIT_CANAIS_AUTO_BACKFILL_ENABLED: 'false',
  });

  assert.equal(config.enabled, false);
});

test('worker processes active Amazon accounts in queue order', async () => {
  const calls = [];
  const worker = createAmazonHistoricalBackfillWorker({
    repository: createRepository([
      { id: 'account-1', empresa_id: 'empresa-1' },
      { id: 'account-2', empresa_id: 'empresa-2' },
    ]),
    env: { COCKPIT_CANAIS_AUTO_BACKFILL_ENABLED: 'true' },
    runBackfill: async input => {
      calls.push(input);
      return { status: 'partial', phase: 'orders' };
    },
    logger: { info() {}, warn() {}, error() {} },
  });

  await worker.runOnce();
  await worker.runOnce();

  assert.deepEqual(calls.map(call => [call.empresaId, call.integrationAccountId]), [
    ['empresa-1', 'account-1'],
    ['empresa-2', 'account-2'],
  ]);
});

test('worker skips a tick while another execution is still running', async () => {
  let release;
  const firstRun = new Promise(resolve => { release = resolve; });
  const worker = createAmazonHistoricalBackfillWorker({
    repository: createRepository([{ id: 'account-1', empresa_id: 'empresa-1' }]),
    env: { COCKPIT_CANAIS_AUTO_BACKFILL_ENABLED: 'true' },
    runBackfill: async () => {
      await firstRun;
      return { status: 'partial' };
    },
    logger: { info() {}, warn() {}, error() {} },
  });

  const running = worker.runOnce();
  const skipped = await worker.runOnce();
  release();
  await running;

  assert.deepEqual(skipped, { status: 'skipped', reason: 'already_running' });
});

test('worker applies quota backoff and moves to the next account', async () => {
  let nowMs = Date.parse('2026-05-31T20:00:00.000Z');
  const calls = [];
  const worker = createAmazonHistoricalBackfillWorker({
    repository: createRepository([
      { id: 'account-1', empresa_id: 'empresa-1' },
      { id: 'account-2', empresa_id: 'empresa-2' },
    ]),
    env: {
      COCKPIT_CANAIS_AUTO_BACKFILL_ENABLED: 'true',
      COCKPIT_CANAIS_AUTO_BACKFILL_QUOTA_BACKOFF_MS: '300000',
    },
    now: () => new Date(nowMs),
    runBackfill: async input => {
      calls.push(input.integrationAccountId);
      if (input.integrationAccountId === 'account-1') {
        return { status: 'partial', warning: 'Amazon quota limitada' };
      }
      return { status: 'partial' };
    },
    logger: { info() {}, warn() {}, error() {} },
  });

  await worker.runOnce();
  await worker.runOnce();
  nowMs += 301_000;
  await worker.runOnce();

  assert.deepEqual(calls, ['account-1', 'account-2', 'account-1']);
});

test('stop cancela o intervalo e aguarda a importação em andamento', async () => {
  let finish, started;
  const gate = new Promise(resolve => { finish = resolve; });
  const entered = new Promise(resolve => { started = resolve; });
  let cancelled = false;
  const worker = createAmazonHistoricalBackfillWorker({
    repository: createRepository([{ id: 'a', empresa_id: 'e' }]),
    env: { COCKPIT_CANAIS_AUTO_BACKFILL_ENABLED: 'true' },
    setIntervalFn: () => 7,
    clearIntervalFn: timer => { cancelled = timer === 7; },
    runBackfill: () => { started(); return gate; },
    logger: {},
  });
  worker.start();
  await entered;
  const pending = worker.stop();
  assert.equal(cancelled, true);
  finish({ status: 'success' });
  assert.equal((await pending).status, 'ran');
});
