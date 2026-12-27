import {
  AMAZON_SELLER_PROVIDER,
  defaultRepository,
} from './cockpitRepository.js';
import { runAmazonHistoricalBackfill } from './amazonHistoricalBackfill.js';

const DEFAULT_INTERVAL_MS = 60_000;
const DEFAULT_QUOTA_BACKOFF_MS = 5 * 60_000;
const DEFAULT_ERROR_BACKOFF_MS = 2 * 60_000;
const DEFAULT_DONE_BACKOFF_MS = 60 * 60_000;

function boolFromEnv(value, defaultValue) {
  if (value === undefined || value === null || value === '') return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function positiveInt(value, defaultValue) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

function readAmazonAutoBackfillConfig(env = process.env) {
  return {
    enabled: boolFromEnv(
      env.COCKPIT_CANAIS_AUTO_BACKFILL_ENABLED,
      env.NODE_ENV === 'production'
    ),
    intervalMs: positiveInt(env.COCKPIT_CANAIS_AUTO_BACKFILL_INTERVAL_MS, DEFAULT_INTERVAL_MS),
    quotaBackoffMs: positiveInt(env.COCKPIT_CANAIS_AUTO_BACKFILL_QUOTA_BACKOFF_MS, DEFAULT_QUOTA_BACKOFF_MS),
    errorBackoffMs: positiveInt(env.COCKPIT_CANAIS_AUTO_BACKFILL_ERROR_BACKOFF_MS, DEFAULT_ERROR_BACKOFF_MS),
    doneBackoffMs: positiveInt(env.COCKPIT_CANAIS_AUTO_BACKFILL_DONE_BACKOFF_MS, DEFAULT_DONE_BACKOFF_MS),
  };
}

function isQuotaLimited(result) {
  return /quota|rate limit|limite|limitada|limitou/i.test(result?.warning || result?.errorMessage || '');
}

function accountKey(account) {
  return `${account.empresa_id}:${account.id}`;
}

function createAmazonHistoricalBackfillWorker({
  repository = defaultRepository,
  runBackfill = runAmazonHistoricalBackfill,
  env = process.env,
  logger = console,
  now = () => new Date(),
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
} = {}) {
  const config = readAmazonAutoBackfillConfig(env);
  const backoffUntil = new Map();
  let running = null;
  let nextIndex = 0;
  let timer = null;

  function isInBackoff(account, currentTimeMs) {
    return (backoffUntil.get(accountKey(account)) || 0) > currentTimeMs;
  }

  function setBackoff(account, durationMs) {
    backoffUntil.set(accountKey(account), now().getTime() + durationMs);
  }

  function clearBackoff(account) {
    backoffUntil.delete(accountKey(account));
  }

  function pickNextAccount(accounts, currentTimeMs) {
    if (accounts.length === 0) return null;
    for (let attempt = 0; attempt < accounts.length; attempt++) {
      const index = (nextIndex + attempt) % accounts.length;
      const account = accounts[index];
      if (!isInBackoff(account, currentTimeMs)) {
        nextIndex = (index + 1) % accounts.length;
        return account;
      }
    }
    return null;
  }

  async function runOnce() {
    if (!config.enabled) return { status: 'disabled' };
    if (running) return { status: 'skipped', reason: 'already_running' };

    running = processNextAccount();
    try {
      return await running;
    } finally {
      running = null;
    }
  }

  async function processNextAccount() {
    let account = null;
    try {
      const accounts = await repository.listHistoricalBackfillAccounts({
        provider: AMAZON_SELLER_PROVIDER,
      });
      account = pickNextAccount(accounts, now().getTime());
      if (!account) {
        return { status: accounts.length === 0 ? 'idle' : 'backoff' };
      }

      const result = await runBackfill({
        empresaId: account.empresa_id,
        integrationAccountId: account.id,
        env,
        repository,
      });

      if (isQuotaLimited(result)) {
        setBackoff(account, config.quotaBackoffMs);
      } else if (result?.status === 'success' && result?.phase === 'done') {
        setBackoff(account, config.doneBackoffMs);
      } else if (result?.status !== 'running') {
        clearBackoff(account);
      }

      return { status: 'ran', accountId: account.id, result };
    } catch (err) {
      if (account) setBackoff(account, config.errorBackoffMs);
      logger.warn?.(`[cockpit-canais] Auto backfill falhou: ${err.message}`);
      return { status: 'error', error: err.message };
    }
  }

  function start() {
    if (!config.enabled) {
      logger.info?.('[cockpit-canais] Auto backfill desabilitado');
      return null;
    }
    if (timer) return timer;
    logger.info?.(`[cockpit-canais] Auto backfill ativo a cada ${config.intervalMs}ms`);
    timer = setIntervalFn(() => {
      runOnce().catch(err => logger.error?.('[cockpit-canais] Auto backfill erro inesperado', err));
    }, config.intervalMs);
    runOnce().catch(err => logger.error?.('[cockpit-canais] Auto backfill erro inicial', err));
    return timer;
  }

  function stop() {
    if (timer) clearIntervalFn(timer);
    timer = null;
    return running;
  }

  return { runOnce, start, stop, config };
}

let defaultWorker = null;

function startAmazonHistoricalBackfillWorker(options = {}) {
  if (defaultWorker) return defaultWorker;
  defaultWorker = createAmazonHistoricalBackfillWorker(options);
  defaultWorker.start();
  return defaultWorker;
}

export {
  createAmazonHistoricalBackfillWorker,
  readAmazonAutoBackfillConfig,
  startAmazonHistoricalBackfillWorker,
};
