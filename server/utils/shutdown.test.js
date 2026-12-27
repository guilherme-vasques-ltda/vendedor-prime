import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, get, Agent } from 'node:http';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setImmediate } from 'node:timers/promises';
import { createShutdown } from './shutdown.js';

test('o pré-carregamento retém SIGTERM antes da inicialização do servidor', () => {
  const module = new URL('./stopSignal.js', import.meta.url).href;
  const child = spawnSync(process.execPath, ['--import', module, '--input-type=module', '-e', `
    process.emit('SIGTERM');
    const { stopSignal } = await import('${module}');
    if (!stopSignal.aborted) process.exitCode = 1;
  `], { timeout: 3000, encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
});

async function listen(t) {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return server;
}

test('shutdown durante migração não inicia o worker nem fecha o pool antes da hora', async t => {
  const server = await listen(t);
  let finish;
  const migration = new Promise(resolve => { finish = resolve; });
  let ends = 0;
  const close = createShutdown(server, { end: () => ends++ }, migration, () => assert.fail('worker iniciado'));
  const draining = close();
  assert.equal(close(), draining);
  assert.equal(server.listening, false);
  await setImmediate();
  assert.equal(ends, 0);
  finish(true);
  await draining;
  assert.equal(ends, 1);
});

test('shutdown preserva a resposta em curso e aguarda o worker antes do pool', { timeout: 3000 }, async t => {
  const server = await listen(t);
  const agent = new Agent({ keepAlive: true });
  t.after(() => agent.destroy());
  let release;
  const active = new Promise(resolve => { release = resolve; });
  const calls = [];
  const close = createShutdown(server, { end: () => calls.push('pool') }, Promise.resolve(true), () => ({
    stop() { calls.push('worker'); return active; },
  }));
  const request = get({ host: '127.0.0.1', port: server.address().port, agent });
  const incoming = once(request, 'response');
  const [, response] = await once(server, 'request');
  const drained = close();
  assert.deepEqual(calls, ['worker']);
  response.end('salvo');
  const [remote] = await incoming;
  let result = '';
  for await (const chunk of remote) result += chunk;
  assert.equal(result, 'salvo');
  assert.deepEqual(calls, ['worker']);
  release();
  await drained;
  assert.deepEqual(calls, ['worker', 'pool']);
});

test('cliente desconectado não deixa o encerramento aguardando finish', { timeout: 3000 }, async t => {
  const server = await listen(t);
  let ended = false;
  const close = createShutdown(server, { end: () => { ended = true; } }, Promise.resolve(false),
    () => assert.fail('worker não pode iniciar após falha de migração'));
  const request = get({ host: '127.0.0.1', port: server.address().port });
  request.on('error', error => assert.equal(error.code, 'ECONNRESET'));
  await once(server, 'request');
  const drained = close();
  await setImmediate();
  assert.equal(ended, false);
  request.destroy();
  await drained;
  assert.equal(ended, true);
});
