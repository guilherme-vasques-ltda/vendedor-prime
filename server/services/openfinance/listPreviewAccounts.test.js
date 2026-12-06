import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPreviewAccount, listOpenFinancePreviewAccounts } from './listPreviewAccounts.js';

test('formatPreviewAccount extracts agency, account number and balance', () => {
  const row = formatPreviewAccount({
    connection: { connector_name: 'Inter Empresas', status: 'UPDATED', item_id: 'item-1' },
    payload: {
      id: 'acc-1',
      type: 'BANK',
      subtype: 'CHECKING_ACCOUNT',
      name: 'BANCO INTER',
      number: '28906727-8',
      balance: '916.09',
      bankData: {
        transferNumber: '077/0001/28906727-8',
        closingBalance: '916.09',
      },
      taxNumber: '39.634.307/0001-80',
    },
  });

  assert.equal(row.connector_name, 'Inter Empresas');
  assert.equal(row.account_number, '28906727-8');
  assert.equal(row.agency, '0001');
  assert.equal(row.balance, 916.09);
  assert.equal(row.transfer_number, '077/0001/28906727-8');
});

test('listOpenFinancePreviewAccounts aggregates accounts across connections', async () => {
  const empresaId = 'empresa-1';
  const repository = {
    getEmpresa: async () => ({ cnpj: '39.634.307/0001-80' }),
  };
  const client = {
    listConnections: async () => ({
      count: 1,
      connections: [{ connector_name: 'Nubank', item_id: 'item-1', status: 'UPDATED' }],
    }),
    listAccounts: async ({ type }) => ({
      results: type === 'BANK'
        ? [{ id: 'a1', type: 'BANK', subtype: 'CHECKING_ACCOUNT', name: 'Nu', number: '123', balance: '10', taxNumber: '39634307000180' }]
        : [],
    }),
  };

  const result = await listOpenFinancePreviewAccounts({ empresaId, client, repository, types: ['BANK', 'CREDIT'] });
  assert.equal(result.count, 1);
  assert.equal(result.accounts[0].display_name, 'Nu');
  assert.equal(result.accounts[0].account_number, '123');
});

test('listOpenFinancePreviewAccounts descarta contas de outros tenants (owner divergente)', async () => {
  const empresaId = 'empresa-1';
  const repository = {
    getEmpresa: async () => ({ cnpj: '11.222.333/0001-81' }),
  };
  const client = {
    listConnections: async () => ({
      connections: [
        { connector_name: 'Nubank', item_id: 'item-proprio', status: 'UPDATED' },
        { connector_name: 'Banco Alheio', item_id: 'item-tenant-b', status: 'UPDATED' },
      ],
    }),
    listAccounts: async ({ item }) => {
      if (item === 'item-proprio') {
        return { results: [{ id: 'proprio', type: 'BANK', number: '1', balance: '10', taxNumber: '11222333000181' }] };
      }
      return { results: [{ id: 'alheio', type: 'BANK', number: '2', balance: '9999', taxNumber: '99888777000166' }] };
    },
  };

  const result = await listOpenFinancePreviewAccounts({ empresaId, client, repository, types: ['BANK'] });
  assert.equal(result.count, 1);
  assert.equal(result.accounts[0].external_account_id, 'proprio');
  assert.equal(result.filtered_out, 1);
});

test('listOpenFinancePreviewAccounts exige empresaId e repository', async () => {
  await assert.rejects(() => listOpenFinancePreviewAccounts({ client: {} }), /empresaId obrigatorio/);
  await assert.rejects(
    () => listOpenFinancePreviewAccounts({ empresaId: 'e1', client: {} }),
    /repository obrigatorio/
  );
});
