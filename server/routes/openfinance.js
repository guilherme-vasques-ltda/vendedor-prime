import express from 'express';
import { authMiddleware } from '../utils/auth.js';
import { safeErr } from '../utils/errors.js';
import { createOpenFinanceMcpClient, resolveOpenFinanceTransport } from '../services/openfinance/mcpClient.js';
import { createOpenFinanceRepository } from '../services/openfinance/repository.js';
import { listOpenFinancePreviewAccounts } from '../services/openfinance/listPreviewAccounts.js';
import { materializeOpenFinanceAccounts } from '../services/openfinance/materializeOpenFinanceAccounts.js';
import { syncOpenFinanceConnection } from '../services/openfinance/syncOpenFinance.js';

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function requireEmpresaId(req) {
  const empresaId = req.query?.empresaId
    || req.query?.empresa_id
    || req.body?.empresaId
    || req.body?.empresa_id;
  if (!empresaId) throw httpError(400, 'empresaId obrigatorio');
  return empresaId;
}

function sendError(res, err) {
  const status = err.status || 500;
  res.status(status).json({
    error: publicErrorMessage(err),
    connectUrl: err.connectUrl,
    checkoutUrls: err.checkoutUrls,
  });
}

function publicErrorMessage(err, fallback = safeErr(err)) {
  if (err.publicMessage) return err.publicMessage;
  const status = err.status || 500;
  return status < 500 ? err.message : fallback;
}

function defaultDateBefore(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function createOpenFinanceRouter({
  repository = createOpenFinanceRepository(),
  clientFactory = createOpenFinanceMcpClient,
} = {}) {
  const router = express.Router();
  router.use(authMiddleware);

  function getClient() {
    return clientFactory();
  }

  async function assertAccess(req) {
    const empresaId = requireEmpresaId(req);
    await repository.assertEmpresaAccess(req.user.email, empresaId);
    return empresaId;
  }

  router.get('/config/status', (req, res) => {
    const transport = resolveOpenFinanceTransport();
    res.json({
      ready: transport.ready,
      transport: transport.mode,
      baseUrl: transport.mode === 'mcp' ? transport.mcpUrl : transport.baseUrl,
    });
  });

  router.get('/connections', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      const client = getClient();
      const rawResult = await client.listConnections();
      const rawConnections = rawResult?.connections || rawResult?.results || rawResult?.data || [];
      const ownedItems = await repository.listIntegrationAccountItems({ empresaId });
      const ownedSet = new Set(ownedItems.map(r => r.external_account_id));
      const connections = rawConnections.filter(c => {
        const id = c.item_id || c.itemId;
        return id && ownedSet.has(id);
      });
      res.json({ ...rawResult, connections });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/sync', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      const connections = req.body.connections;
      if (!Array.isArray(connections) || connections.length === 0) {
        throw httpError(400, 'connections obrigatorio');
      }
      // Validar ownership: cada conexao deve pertencer a esta empresa ou ser nova (sem dono)
      for (const conn of connections) {
        const itemId = conn.item_id || conn.itemId;
        const connectorId = conn.connector_id || conn.connectorId;
        const owner = await repository.findIntegrationAccountOwner({ externalAccountId: itemId, marketplaceId: connectorId });
        if (owner && owner !== empresaId) {
          throw httpError(403, `Conexao "${conn.connector_name || conn.connectorName || itemId}" pertence a outra empresa`);
        }
      }
      const defaultDays = Number(process.env.OPENFINANCE_SYNC_DEFAULT_DAYS || 90);
      const from = req.body.from || defaultDateBefore(defaultDays);
      const to = req.body.to || new Date().toISOString().slice(0, 10);
      const client = getClient();
      const results = [];
      for (const connection of connections) {
        results.push(await syncOpenFinanceConnection({ empresaId, connection, client, repository, from, to }));
      }
      res.json({ results });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/disconnect', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      if (!req.body.item) throw httpError(400, 'item obrigatorio');
      await repository.assertItemBelongsToEmpresa({
        empresaId,
        itemId: req.body.item,
        connectorId: req.body.connectorId || req.body.connector_id,
      });
      const client = getClient();
      res.json(await client.disconnectBank({ item: req.body.item }));
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/accounts/refresh', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      const client = getClient();
      const accountType = req.body?.type || req.query?.type || 'BANK';
      const types = String(accountType).toUpperCase() === 'ALL' ? ['BANK', 'CREDIT'] : [String(accountType).toUpperCase()];
      if (!types.every(type => ['BANK', 'CREDIT'].includes(type))) throw httpError(400, 'type invalido');
      res.json(await materializeOpenFinanceAccounts({ empresaId, client, repository, accountTypes: types }));
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/accounts/preview', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      const client = getClient();
      res.json(await listOpenFinancePreviewAccounts({ empresaId, client, repository }));
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/accounts', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      const accountType = req.query.type ? String(req.query.type).toUpperCase() : 'BANK';
      if (!['BANK', 'CREDIT', 'ALL'].includes(accountType)) throw httpError(400, 'type invalido');
      const accounts = await repository.listAccountsForLinking({
        empresaId,
        accountType: accountType === 'ALL' ? null : accountType,
      });
      res.json({ accounts });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/accounts/:accountId/link-conta', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      const localContaId = req.body.contaId || req.body.conta_id;
      if (!localContaId) throw httpError(400, 'contaId obrigatorio');
      const account = await repository.linkAccountToConta({
        empresaId,
        openfinanceAccountId: req.params.accountId,
        localContaId,
        userEmail: req.user.email,
      });
      res.json({ account });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/accounts/:accountId/unlink-conta', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      const account = await repository.unlinkAccountFromConta({
        empresaId,
        openfinanceAccountId: req.params.accountId,
        userEmail: req.user.email,
      });
      res.json({ account });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/reconciliation', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      const queue = await repository.listReconciliationQueue({
        empresaId,
        status: req.query.status,
        limit: Number(req.query.limit || 100),
      });
      res.json({ transactions: queue });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/reconciliation/:transactionId/link', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      if (!req.body.lancamentoId) throw httpError(400, 'lancamentoId obrigatorio');
      const transaction = await repository.manualLinkTransaction({
        empresaId,
        transactionId: req.params.transactionId,
        lancamentoId: req.body.lancamentoId,
        userEmail: req.user.email,
      });
      res.json({ transaction });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/reconciliation/:transactionId/create-lancamento', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      const result = await repository.manualCreateLancamento({
        empresaId,
        transactionId: req.params.transactionId,
        categoriaId: req.body.categoriaId || req.body.categoria_id || null,
        centroCustoId: req.body.centroCustoId || req.body.centro_custo_id || null,
        contatoId: req.body.contatoId || req.body.contato_id || null,
        userEmail: req.user.email,
      });
      res.status(201).json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/reconciliation/:transactionId/ignore', async (req, res) => {
    try {
      const empresaId = await assertAccess(req);
      const transaction = await repository.manualIgnoreTransaction({
        empresaId,
        transactionId: req.params.transactionId,
        userEmail: req.user.email,
      });
      res.json({ transaction });
    } catch (err) {
      sendError(res, err);
    }
  });

  return router;
}

export { createOpenFinanceRouter, publicErrorMessage, requireEmpresaId };
export default createOpenFinanceRouter();
