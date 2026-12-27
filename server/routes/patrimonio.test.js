import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET ||= 'test-secret';
const { pool } = await import('../utils/db.js');
const { calculateDepreciation } = await import('../functions/patrimonio.js');

const body = { empresaId: 'empresa', _user: { email: 'teste@example.invalid' } };
const asset = {
  empresa_id: body.empresaId, inicio_depreciacao: '2019-12-15',
  valor_aquisicao: '110.00', valor_residual: '10.00', vida_util_meses: 3,
};

function mockLedger(t, assets, history) {
  const inserts = [];
  t.mock.method(pool, 'query', async (sql) => {
    if (sql.includes('user_empresas')) return { rows: [{ empresa_id: body.empresaId }] };
    if (sql.includes('patrimonio_ativos')) return { rows: assets };
    if (sql.includes('patrimonio_depreciacao')) return { rows: history };
    assert.fail(sql);
  });
  t.mock.method(pool, 'connect', async () => ({
    async query(sql, values) {
      if (sql.startsWith('INSERT')) inserts.push(...values);
    },
    release() {},
  }));
  return inserts;
}

test('depreciação preserva lacunas por ativo, ordem, virada do ano e centavo final', async t => {
  const inserts = mockLedger(t, [
    { ...asset, id: 'a' }, { ...asset, id: 'b' }, { ...asset, id: 'c', vida_util_meses: 0 },
  ], [
    { ativo_id: 'a', data_referencia: '2019-12-01T00:00:00' },
    { ativo_id: 'b', data_referencia: '2020-01-01T00:00:00' },
  ]);
  assert.deepEqual(await calculateDepreciation(body), { success: true, processed: 4 });
  assert.deepEqual(inserts, [
    'empresa', 'a', '2020-01-01', 33.33,
    'empresa', 'a', '2020-02-01', 33.34,
    'empresa', 'b', '2019-12-01', 33.33,
    'empresa', 'b', '2020-02-01', 33.34,
  ]);
});

test('recalcular uma carteira completa não revarre o histórico por ativo', async t => {
  const assets = Array.from({ length: 50 }, (_, i) => ({ ...asset, id: String(i) }));
  let reads = 0;
  const history = assets.flatMap(({ id }) =>
    ['2019-12-01', '2020-01-01', '2020-02-01'].map(date => ({
      get ativo_id() { reads++; return id; },
      data_referencia: date + 'T00:00:00',
    }))
  );
  const inserts = mockLedger(t, assets, history);
  assert.deepEqual(await calculateDepreciation(body), { success: true, processed: 0 });
  assert.deepEqual(inserts, []);
  // Verificar acessos ao histórico evita depender da velocidade do executor.
  assert.ok(reads <= 3 * history.length, `${reads} acessos para ${history.length} registros`);
});
