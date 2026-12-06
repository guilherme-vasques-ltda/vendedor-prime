import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpenFinanceRepository } from './repository.js';

test('upsertTransaction uses the deterministic hash as the primary idempotency key', async () => {
  const calls = [];
  const pool = {
    query: async (sql, values) => {
      calls.push({ sql, values });
      return { rows: [{ id: values[0], reconciliation_status: 'new', inserted: true }] };
    },
  };
  const repo = createOpenFinanceRepository({ pool, uuid: () => 'uuid-1' });

  await repo.upsertTransaction({
    empresaId: 'emp-1',
    openfinanceAccountId: 'ofa-1',
    transaction: {
      externalTransactionId: 'tx-1',
      transactionHash: 'hash-1',
      amount: 10,
      direction: 'entrada',
      description: 'PIX',
      normalizedDescription: 'PIX',
      transactionDate: '2026-05-30',
      postedAt: null,
      categoryExternalId: null,
      rawPayload: { id: 'tx-1' },
    },
  });

  assert.match(calls[0].sql, /INSERT INTO openfinance_transactions/);
  assert.match(calls[0].sql, /ON CONFLICT \(openfinance_account_id, transaction_hash\)/);
});

test('findCandidateLancamentos searches same empresa, amount direction and date window', async () => {
  const calls = [];
  const pool = {
    query: async (sql, values) => {
      calls.push({ sql, values });
      return { rows: [] };
    },
  };
  const repo = createOpenFinanceRepository({ pool });

  await repo.findCandidateLancamentos({
    empresaId: 'emp-1',
    localContaId: 'conta-1',
    amount: 100,
    direction: 'saida',
    transactionDate: '2026-05-30',
  });

  assert.match(calls[0].sql, /FROM lancamentos/);
  assert.match(calls[0].sql, /empresa_id = \$1/);
  assert.match(calls[0].sql, /ABS\(valor - \$2\) < 0.01/);
});

test('upsertAccount is idempotent per empresa and external account id', async () => {
  const calls = [];
  const pool = {
    query: async (sql, values) => {
      calls.push({ sql, values });
      return { rows: [{ id: values[0], external_account_id: values[3] }] };
    },
  };
  const repo = createOpenFinanceRepository({ pool, uuid: () => 'ofa-1' });

  await repo.upsertAccount({
    empresaId: 'emp-1',
    integrationAccountId: 'ia-1',
    account: {
      externalAccountId: 'acc-1',
      itemId: 'item-1',
      connectorId: '612',
      connectorName: 'Nubank',
      accountType: 'BANK',
      accountSubtype: 'CHECKING_ACCOUNT',
      displayName: 'Conta',
      ownerName: 'Empresa',
      ownerDocument: '12345678000190',
      ownerDocumentType: 'CNPJ',
      bankCode: '260',
      agency: '0001',
      accountNumber: '12345-6',
      currency: 'BRL',
      localContaId: 'conta-1',
      status: 'active',
      rawPayload: {},
    },
  });

  assert.match(calls[0].sql, /ON CONFLICT \(empresa_id, external_account_id\)/);
  assert.match(calls[0].sql, /local_conta_id = COALESCE/);
});

test('findLocalContaForOpenFinanceAccount matches account number and agency safely', async () => {
  const calls = [];
  const pool = {
    query: async (sql, values) => {
      calls.push({ sql, values });
      return { rows: [{ id: 'conta-1' }] };
    },
  };
  const repo = createOpenFinanceRepository({ pool });

  const contaId = await repo.findLocalContaForOpenFinanceAccount({
    empresaId: 'emp-1',
    account: {
      accountType: 'BANK',
      agency: '0001',
      accountNumber: '12345-6',
    },
  });

  assert.equal(contaId, 'conta-1');
  assert.match(calls[0].sql, /regexp_replace\(COALESCE\(numero_conta/);
  assert.deepEqual(calls[0].values, ['emp-1', '123456', '0001']);
});

test('upsertBalance records a snapshot and updates account last balance', async () => {
  const calls = [];
  const pool = {
    connect: async () => ({
      query: async (sql, values) => {
        calls.push({ sql, values });
        if (/INSERT INTO openfinance_balances/.test(sql)) {
          return { rows: [{ id: values[0], balance_amount: values[3] }] };
        }
        return { rows: [] };
      },
      release: () => {},
    }),
  };
  const repo = createOpenFinanceRepository({ pool, uuid: () => 'bal-1' });

  await repo.upsertBalance({
    empresaId: 'emp-1',
    openfinanceAccountId: 'ofa-1',
    balance: {
      balanceAmount: 100,
      availableAmount: 90,
      currency: 'BRL',
      capturedAt: '2026-05-31T12:00:00.000Z',
      rawPayload: { balance: 100 },
    },
  });

  assert.ok(calls.some(call => /INSERT INTO openfinance_balances/.test(call.sql)));
  assert.ok(calls.some(call => /UPDATE openfinance_accounts/.test(call.sql)));
});

test('manual link marks pending lancamento as paid before matching transaction', async () => {
  const calls = [];
  const pool = {
    connect: async () => ({
      query: async (sql, values) => {
        calls.push({ sql, values });
        if (/SELECT \* FROM openfinance_transactions/.test(sql)) {
          return { rows: [{ id: 'oft-1', empresa_id: 'emp-1', transaction_date: '2026-05-30', openfinance_account_id: 'ofa-1' }] };
        }
        if (/SELECT \* FROM lancamentos/.test(sql)) {
          return { rows: [{ id: 'lan-1', empresa_id: 'emp-1', status: 'pendente', conta_id: null }] };
        }
        if (/SELECT local_conta_id/.test(sql)) {
          return { rows: [{ local_conta_id: 'conta-1' }] };
        }
        if (/UPDATE lancamentos/.test(sql)) {
          return { rows: [{ id: 'lan-1', status: 'pago', conta_id: 'conta-1' }] };
        }
        if (/UPDATE openfinance_transactions/.test(sql)) {
          return { rows: [{ id: 'oft-1', reconciliation_status: 'matched' }] };
        }
        return { rows: [] };
      },
      release: () => {},
    }),
  };
  const repo = createOpenFinanceRepository({ pool, uuid: () => 'audit-1' });

  await repo.manualLinkTransaction({
    empresaId: 'emp-1',
    transactionId: 'oft-1',
    lancamentoId: 'lan-1',
    userEmail: 'user@example.com',
  });

  assert.ok(calls.some(call => /UPDATE lancamentos/.test(call.sql)));
  assert.ok(calls.some(call => /UPDATE openfinance_transactions/.test(call.sql)));
});

test('manual ignore marks transaction ignored and audits the action', async () => {
  const calls = [];
  const pool = {
    connect: async () => ({
      query: async (sql, values) => {
        calls.push({ sql, values });
        if (/SELECT \* FROM openfinance_transactions/.test(sql)) {
          return { rows: [{ id: 'oft-1', empresa_id: 'emp-1' }] };
        }
        if (/UPDATE openfinance_transactions/.test(sql)) {
          return { rows: [{ id: 'oft-1', reconciliation_status: 'ignored' }] };
        }
        return { rows: [] };
      },
      release: () => {},
    }),
  };
  const repo = createOpenFinanceRepository({ pool, uuid: () => 'audit-1' });

  await repo.manualIgnoreTransaction({
    empresaId: 'emp-1',
    transactionId: 'oft-1',
    userEmail: 'user@example.com',
  });

  assert.ok(calls.some(call => /UPDATE openfinance_transactions/.test(call.sql)));
  assert.ok(calls.some(call => /openfinance_reconciliation_audit/.test(call.sql)));
});

test('manual create inserts a paid lancamento and marks transaction posted', async () => {
  const calls = [];
  const pool = {
    connect: async () => ({
      query: async (sql, values) => {
        calls.push({ sql, values });
        if (/SELECT oft\.\*, ofa\.local_conta_id/.test(sql)) {
          return {
            rows: [{
              id: 'oft-1',
              empresa_id: 'emp-1',
              amount: '80.50',
              direction: 'saida',
              description: 'PIX FORNECEDOR',
              transaction_date: '2026-05-30',
              local_conta_id: 'conta-1',
            }],
          };
        }
        if (/INSERT INTO lancamentos/.test(sql)) {
          return { rows: [{ id: 'lan-1', empresa_id: 'emp-1', status: 'pago' }] };
        }
        if (/UPDATE openfinance_transactions/.test(sql)) {
          return { rows: [{ id: 'oft-1', reconciliation_status: 'posted', matched_lancamento_id: 'lan-1' }] };
        }
        return { rows: [] };
      },
      release: () => {},
    }),
  };
  const repo = createOpenFinanceRepository({ pool, uuid: () => 'new-id' });

  await repo.manualCreateLancamento({
    empresaId: 'emp-1',
    transactionId: 'oft-1',
    categoriaId: 'cat-1',
    centroCustoId: 'cc-1',
    contatoId: 'contato-1',
    userEmail: 'user@example.com',
  });

  assert.ok(calls.some(call => /INSERT INTO lancamentos/.test(call.sql)));
  assert.ok(calls.some(call => /reconciliation_status = 'posted'/.test(call.sql)));
});

test('listAccountsForLinking returns Open Finance accounts with local conta metadata', async () => {
  const calls = [];
  const pool = {
    query: async (sql, values) => {
      calls.push({ sql, values });
      return {
        rows: [{
          id: 'ofa-1',
          display_name: 'Nubank PJ',
          local_conta_id: 'conta-1',
          local_conta_nome: 'Nubank',
          integration_display_name: 'Nubank',
        }],
      };
    },
  };
  const repo = createOpenFinanceRepository({ pool });

  const accounts = await repo.listAccountsForLinking({ empresaId: 'emp-1', accountType: 'BANK' });

  assert.equal(accounts[0].local_conta_nome, 'Nubank');
  assert.match(calls[0].sql, /LEFT JOIN contas/);
  assert.match(calls[0].sql, /JOIN integration_accounts/);
  assert.deepEqual(calls[0].values, ['emp-1', 'BANK']);
});

test('linkAccountToConta rejects owner mismatch accounts', async () => {
  const calls = [];
  const client = {
    query: async (sql, values) => {
      calls.push({ sql, values });
      if (/SELECT \* FROM openfinance_accounts/.test(sql)) {
        return { rows: [{ id: 'ofa-1', empresa_id: 'emp-1', account_type: 'BANK', status: 'owner_mismatch' }] };
      }
      return { rows: [] };
    },
    release: () => {},
  };
  const pool = { connect: async () => client };
  const repo = createOpenFinanceRepository({ pool });

  await assert.rejects(
    () => repo.linkAccountToConta({ empresaId: 'emp-1', openfinanceAccountId: 'ofa-1', localContaId: 'conta-1' }),
    /Titular da conta Open Finance diverge/
  );

  assert.ok(calls.some(call => call.sql === 'BEGIN'));
  assert.ok(calls.some(call => call.sql === 'ROLLBACK'));
  assert.ok(!calls.some(call => /UPDATE openfinance_accounts/.test(call.sql)));
});

test('linkAccountToConta rejects duplicate local conta links', async () => {
  const calls = [];
  const client = {
    query: async (sql, values) => {
      calls.push({ sql, values });
      if (/SELECT \* FROM openfinance_accounts/.test(sql)) {
        return { rows: [{ id: 'ofa-1', empresa_id: 'emp-1', account_type: 'BANK', status: 'active' }] };
      }
      if (/SELECT \* FROM contas/.test(sql)) {
        return { rows: [{ id: 'conta-1', empresa_id: 'emp-1', tipo: 'corrente' }] };
      }
      if (/local_conta_id = \$2/.test(sql)) {
        return { rows: [{ id: 'ofa-2' }] };
      }
      return { rows: [] };
    },
    release: () => {},
  };
  const pool = { connect: async () => client };
  const repo = createOpenFinanceRepository({ pool });

  await assert.rejects(
    () => repo.linkAccountToConta({ empresaId: 'emp-1', openfinanceAccountId: 'ofa-1', localContaId: 'conta-1' }),
    /Conta local ja vinculada/
  );

  assert.ok(calls.some(call => call.sql === 'ROLLBACK'));
  assert.ok(!calls.some(call => /SET local_conta_id = \$1/.test(call.sql)));
});

test('linkAccountToConta updates the Open Finance account link', async () => {
  const calls = [];
  const client = {
    query: async (sql, values) => {
      calls.push({ sql, values });
      if (/SELECT \* FROM openfinance_accounts/.test(sql)) {
        return { rows: [{ id: 'ofa-1', empresa_id: 'emp-1', account_type: 'BANK', status: 'active' }] };
      }
      if (/SELECT \* FROM contas/.test(sql)) {
        return { rows: [{ id: 'conta-1', empresa_id: 'emp-1', tipo: 'poupanca' }] };
      }
      if (/local_conta_id = \$2/.test(sql)) {
        return { rows: [] };
      }
      if (/UPDATE openfinance_accounts/.test(sql)) {
        return { rows: [{ id: 'ofa-1', local_conta_id: values[0] }] };
      }
      return { rows: [] };
    },
    release: () => {},
  };
  const pool = { connect: async () => client };
  const repo = createOpenFinanceRepository({ pool });

  const account = await repo.linkAccountToConta({
    empresaId: 'emp-1',
    openfinanceAccountId: 'ofa-1',
    localContaId: 'conta-1',
  });

  assert.equal(account.local_conta_id, 'conta-1');
  assert.ok(calls.some(call => call.sql === 'COMMIT'));
});

test('unlinkAccountFromConta clears only the local conta link', async () => {
  const calls = [];
  const client = {
    query: async (sql, values) => {
      calls.push({ sql, values });
      if (/SELECT \* FROM openfinance_accounts/.test(sql)) {
        return { rows: [{ id: 'ofa-1', empresa_id: 'emp-1', local_conta_id: 'conta-1' }] };
      }
      if (/UPDATE openfinance_accounts/.test(sql)) {
        return { rows: [{ id: 'ofa-1', local_conta_id: null }] };
      }
      return { rows: [] };
    },
    release: () => {},
  };
  const pool = { connect: async () => client };
  const repo = createOpenFinanceRepository({ pool });

  const account = await repo.unlinkAccountFromConta({ empresaId: 'emp-1', openfinanceAccountId: 'ofa-1' });

  assert.equal(account.local_conta_id, null);
  assert.ok(calls.some(call => /SET local_conta_id = NULL/.test(call.sql)));
  assert.ok(!calls.some(call => /openfinance_transactions/.test(call.sql)));
});
