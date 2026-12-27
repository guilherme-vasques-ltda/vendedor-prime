import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import pg from 'pg';
import { selecaoCompleta } from '../../src/components/nfe/selecaoNotas.js';

test('a seleção aceita os dois formatos da API e não confirma lotes incompletos', () => {
  const ids = ['a', 'b'];
  assert.deepEqual(selecaoCompleta({ ids, total: 2 }), new Set(ids));
  assert.deepEqual(selecaoCompleta({ data: ids.map(id => ({ id })), total: 2 }), new Set(ids));
  assert.deepEqual(selecaoCompleta({ ids: [], total: 0 }), new Set());
  assert.equal(selecaoCompleta({ ids, total: 3 }), null);
  assert.equal(selecaoCompleta({ ids: ['a', 'a'], total: 2 }), null);
});

test('GET /nfe mantém filtros, ordem, empresa e contagem no modo ids_only',
  { skip: !process.env.TEST_DATABASE_URL }, async t => {
    const { pool, ALLOWED_COLUMNS } = await import('../utils/db.js');
    const { generateToken } = await import('../utils/auth.js');
    const { default: router } = await import('./nfe.js');
    const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL });
    await db.connect();
    t.after(() => db.end());
    t.mock.method(pool, 'query', db.query.bind(db));
    const tipos = { dh_emi: 'timestamptz', total_vnf: 'numeric' };
    const colunas = ALLOWED_COLUMNS.notas_fiscais.map(nome => `"${nome}" ${tipos[nome] || 'text'}`);
    await db.query(`
      CREATE TEMP TABLE user_empresas (empresa_id text, user_email text);
      CREATE TEMP TABLE notas_fiscais (${colunas.join(', ')});
      CREATE TEMP TABLE notas_fiscais_itens (nota_fiscal_id text, c_prod text, x_prod text, cfop text, sku_vinculado text);
      CREATE TEMP TABLE item_fornecedor (supplier_id text, empresa_id text, supplier_item_code text, product_id text);
      CREATE TEMP TABLE fornecedores (id text, empresa_id text, cnpj_digits text);
      CREATE TEMP TABLE nf_series (id text, empresa_id text, serie text);
      CREATE TEMP TABLE produto_sku_canal (empresa_id text, serie_id text, codigo_canal text, produto_id text);
      CREATE TEMP TABLE produtos (id text, tipo text);
      CREATE TEMP TABLE lancamentos (nota_fiscal_id text);
      INSERT INTO user_empresas VALUES ('A','teste@example.invalid');
      INSERT INTO notas_fiscais(id,empresa_id,classificacao,dh_emi,total_vnf,tag_status,serie) VALUES
       ('n2','A','entrada','2025-02-01 01:00+00',10,NULL,'1'),
       ('n1','A','entrada','2025-02-01 01:00+00',20,'Aguarda','1'),
       ('n3','A','saida','2025-02-01 04:00+00',30,'Conferido','2'),
       ('n4','B','entrada','2025-02-01 01:00+00',40,NULL,'1');
      INSERT INTO notas_fiscais_itens(nota_fiscal_id,c_prod) VALUES ('n2','SKU');
      INSERT INTO lancamentos VALUES ('n1');
    `);
    const app = express();
    const token = generateToken({ id: 'teste', email: 'teste@example.invalid' });
    app.use((req, res, next) => { req.cookies = { token }; next(); }, router);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}/nfe?`;
    const conferir = async (filtros, esperados, total) => {
      const base = url + 'empresa_id=A&' + filtros;
      const normal = await (await fetch(base)).json();
      const leve = await (await fetch(base + '&ids_only=true')).json();
      assert.deepEqual(normal.data.map(n => n.id), esperados);
      assert.deepEqual(leve.ids, esperados);
      assert.equal(leve.total, total);
      assert.ok(!('data' in leve));
      for (const campo of ['total', 'limit', 'page', 'totalPages']) assert.equal(leve[campo], normal[campo]);
    };
    await conferir('_year=2025&_month=1&classificacao=entrada&tag_status=Aguarda&serie=1', ['n1', 'n2'], 2);
    await conferir('_sort=total_vnf&_limit=1&_page=2', ['n1'], 3);
    await conferir('_sort=-dh_emi&_limit=1&_page=7', [], 3);
    await conferir('nao_lancado=true&classificacao=entrada,saida', ['n3', 'n2'], 2);
    await conferir('search=sku', ['n2'], 1);
    await conferir('search=inexistente', [], 0);
    assert.equal((await fetch(url + 'empresa_id=B&ids_only=true')).status, 403);
    assert.equal((await fetch(url + 'empresa_id=A&ids_only=true&_sort=incorreto')).status, 400);
    await db.query(`INSERT INTO notas_fiscais(id,empresa_id)
                    SELECT 'extra-' || n, 'A' FROM generate_series(1, 99997) n`);
    const base = url + 'empresa_id=A&ids_only=true&_limit=150000';
    const primeira = await (await fetch(base)).json();
    const ultima = await (await fetch(base + '&_page=2')).json();
    assert.equal(primeira.limit, 99999);
    assert.equal(primeira.ids.length, 99999);
    assert.equal(primeira.total, 100000);
    assert.equal(primeira.totalPages, 2);
    assert.equal(selecaoCompleta(primeira), null);
    assert.equal(ultima.ids.length, 1);
    assert.equal(new Set([...primeira.ids, ...ultima.ids]).size, 100000);
  });
