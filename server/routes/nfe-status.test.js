import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { QueryClient } from '@tanstack/react-query';
import express from 'express';
import pg from 'pg';
import { consultaStatusNFe } from '../../src/components/nfe/statusNotas.js';

test('a consulta acompanha a página e o diálogo sem perder a invalidação após alterações', async t => {
  const empresa = randomUUID();
  const ids = Array.from({ length: 50 }, () => randomUUID());
  const aberta = randomUUID();
  const consulta = (pagina, id) => consultaStatusNFe('lancamentos', empresa, pagina, id);
  assert.equal(consulta([]).enabled, false);
  assert.equal(consultaStatusNFe('estoque', null, ids).enabled, false);
  assert.deepEqual(consulta(ids).queryKey, consulta([...ids].reverse(), ids[0]).queryKey);
  assert.notDeepEqual(consulta(ids).queryKey, consultaStatusNFe('lancamentos', randomUUID(), ids).queryKey);

  const cliente = new QueryClient();
  const pagina1 = consulta(ids);
  const pagina2 = consulta([aberta]);
  cliente.setQueryData(pagina1.queryKey, { [ids[0]]: { total: 1, pagos: 1 } });
  cliente.setQueryData(pagina2.queryKey, {});
  assert.deepEqual(cliente.getQueryData(consulta(ids).queryKey)[ids[0]], { total: 1, pagos: 1 });
  await cliente.invalidateQueries({ queryKey: ['nfe-lancamentos-map'] });
  for (const pagina of [pagina1, pagina2]) assert.ok(cliente.getQueryState(pagina.queryKey).isInvalidated);

  t.mock.method(globalThis, 'fetch', async url => {
    assert.ok(url.length < 2048);
    const params = new URL(url, 'http://localhost').searchParams;
    assert.equal(params.get('empresa_id'), empresa);
    assert.deepEqual(params.get('ids').split(',').sort(), [...ids, aberta].sort());
    return Response.json({});
  });
  await cliente.fetchQuery(consulta(ids, aberta));
  cliente.clear();
});

test('os três mapas filtrados equivalem ao recorte dos mapas completos no PostgreSQL',
  { skip: !process.env.TEST_DATABASE_URL }, async t => {
    const { pool } = await import('../utils/db.js');
    const { generateToken } = await import('../utils/auth.js');
    const { default: router } = await import('./nfe-status.js');
    const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
    await db.connect();
    t.after(() => db.end());
    t.mock.method(pool, 'query', db.query.bind(db));
    await db.query(`
      CREATE TEMP TABLE user_empresas (empresa_id text, user_email text);
      CREATE TEMP TABLE lancamentos (empresa_id text, nota_fiscal_id text, status text);
      CREATE TEMP TABLE patrimonio_ativos (empresa_id text, nota_fiscal_id text);
      CREATE TEMP TABLE estoque_movimentacoes (empresa_id text, nota_fiscal_id text, tipo text);
      INSERT INTO user_empresas VALUES ('A', 'teste@example.invalid');
      INSERT INTO lancamentos VALUES ('A','n1','pago'),('A','n1','pendente'),('A','n2','pago'),('B','n1','pago');
      INSERT INTO patrimonio_ativos VALUES ('A','n1'),('A','n1'),('A','n2'),('B','n1');
      INSERT INTO estoque_movimentacoes VALUES ('A','n1','entrada'),('A','n1','entrada'),
        ('A','n1','saida_nfe'),('A','n2','entrada_devolucao'),('B','n1','transferencia_saida');
    `);
    const app = express();
    const token = generateToken({ id: 'teste', email: 'teste@example.invalid' });
    app.use((req, res, next) => { req.cookies = { token }; next(); }, router);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const esperado = {
      lancamentos: { total: 2, pagos: 1 },
      patrimonio: 2,
      estoque: { entrada: true, saida_nfe: true },
    };
    for (const [tipo, n1] of Object.entries(esperado)) {
      const url = `http://127.0.0.1:${server.address().port}/nfe-${tipo}-status?empresa_id=`;
      const ler = async filtros => (await fetch(url + filtros)).json();
      const completo = await ler('A');
      assert.equal(Object.keys(completo).length, 2);
      assert.deepEqual(completo.n1, n1);
      assert.deepEqual(await ler('A&ids=n1,n1,n3'), { n1 });
      assert.deepEqual(await ler('A&ids=n2'), { n2: completo.n2 });
      assert.deepEqual(await ler('A&ids=n3'), {});
      assert.equal((await fetch(url + 'B&ids=n1')).status, 403);
      assert.equal((await fetch(url + 'A&ids=')).status, 400);
      assert.equal((await fetch(url + 'A&ids=' + Array(101).fill('n1').join(','))).status, 400);
    }
  });
