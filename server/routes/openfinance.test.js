import test from 'node:test';
import assert from 'node:assert/strict';
import { publicErrorMessage, requireEmpresaId } from './openfinance.js';

test('requireEmpresaId accepts query or body variants', () => {
  assert.equal(requireEmpresaId({ query: { empresaId: 'emp-1' }, body: {} }), 'emp-1');
  assert.equal(requireEmpresaId({ query: {}, body: { empresa_id: 'emp-2' } }), 'emp-2');
});

test('requireEmpresaId rejects missing empresa id', () => {
  assert.throws(() => requireEmpresaId({ query: {}, body: {} }), /empresaId obrigatorio/);
});

test('publicErrorMessage exposes explicit public upstream messages', () => {
  assert.equal(
    publicErrorMessage({ status: 424, publicMessage: 'Open Finance MCP sem credenciais Pluggy configuradas', message: 'internal' }),
    'Open Finance MCP sem credenciais Pluggy configuradas'
  );
});

test('publicErrorMessage keeps generic messages for internal server errors', () => {
  assert.equal(
    publicErrorMessage({ status: 500, message: 'secret stack detail' }, 'Erro interno do servidor'),
    'Erro interno do servidor'
  );
});
