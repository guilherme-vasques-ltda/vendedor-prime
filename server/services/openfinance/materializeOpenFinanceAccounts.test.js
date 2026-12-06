import test from 'node:test';
import assert from 'node:assert/strict';
import { materializeOpenFinanceAccounts } from './materializeOpenFinanceAccounts.js';

test('materializeOpenFinanceAccounts upserts bank accounts and returns linkable rows', async () => {
  const upserted = [];
  const repository = {
    getEmpresa: async () => ({ id: 'emp-1', cnpj: '39634307000180' }),
    findIntegrationAccountOwner: async () => null,
    upsertOpenFinanceIntegrationAccount: async () => ({ id: 'ia-1' }),
    upsertAccount: async (payload) => {
      upserted.push(payload);
      return { id: `ofa-${upserted.length}`, ...payload.account, local_conta_id: null };
    },
    upsertBalance: async () => {},
    listAccountsForLinking: async () => upserted.map((row, index) => ({
      id: `ofa-${index + 1}`,
      display_name: row.account.displayName,
      connector_name: row.account.connectorName,
      account_number: row.account.accountNumber,
      local_conta_id: null,
      status: 'active',
    })),
  };
  const client = {
    listConnections: async () => ({
      connections: [{ connector_name: 'Inter Empresas', item_id: 'item-1', status: 'UPDATED' }],
    }),
    listAccounts: async () => ({
      results: [{
        id: 'pluggy-acc-1',
        type: 'BANK',
        subtype: 'CHECKING_ACCOUNT',
        name: 'BANCO INTER',
        number: '28906727-8',
        balance: '100',
        taxNumber: '39634307000180',
        bankData: { transferNumber: '077/0001/28906727-8' },
      }],
    }),
  };

  const result = await materializeOpenFinanceAccounts({
    empresaId: 'emp-1',
    client,
    repository,
    accountTypes: ['BANK'],
  });

  assert.equal(result.materialized, 1);
  assert.equal(result.accounts.length, 1);
  assert.equal(result.accounts[0].account_number, '28906727-8');
});
