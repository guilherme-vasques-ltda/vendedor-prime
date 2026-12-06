// @ts-nocheck
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  History,
  Landmark,
  Loader2,
  PlugZap,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/components/ui/use-toast';
import { formatCurrency } from '@/lib/formatters';
import { createPageUrl } from '@/utils';
import { formatDateTime } from './cockpitCanaisUtils';
import { getIntegrationProviderStatus, maskIdentifier } from './integracoesUtils';

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    credentials: 'include',
    ...options,
  });
  if (!res.ok) {
    const error = new Error(`API error: ${res.status}`);
    try {
      error.data = await res.json();
    } catch {}
    throw error;
  }
  return res.json();
}

function statusClass(tone) {
  if (tone === 'success') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (tone === 'warning') return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-cyan-200 bg-cyan-50 text-cyan-700';
}

function openFinanceAccountTypeLabel(account) {
  if (account.account_type === 'CREDIT') return 'Cartão';
  if (account.account_subtype === 'SAVINGS_ACCOUNT') return 'Poupança';
  if (account.account_subtype === 'CHECKING_ACCOUNT') return 'Corrente';
  return account.account_subtype || account.account_type || '-';
}

function openFinanceBankingLabel(account) {
  if (account.account_type === 'CREDIT') {
    const parts = [];
    if (account.account_number) parts.push(`Final ${account.account_number}`);
    if (account.credit_brand) parts.push(account.credit_brand);
    return parts.join(' • ') || '—';
  }
  const parts = [];
  if (account.bank_code) parts.push(`Banco ${account.bank_code}`);
  if (account.agency) parts.push(`Ag. ${account.agency}`);
  if (account.account_number) parts.push(`Conta ${account.account_number}`);
  if (parts.length > 0) return parts.join(' • ');
  if (account.transfer_number) return account.transfer_number;
  return '—';
}

function formatOwnerDocument(doc) {
  if (!doc) return '';
  const digits = String(doc).replace(/\D/g, '');
  if (digits.length === 11) return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (digits.length === 14) return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return doc;
}

const futureProviders = [
  { name: 'Amazon Ads', detail: 'Depois do Seller, para atribuição de anúncios por venda.' },
  { name: 'Mercado Livre', detail: 'Pedidos, tarifas, fretes e reembolsos.' },
  { name: 'Shopee', detail: 'Pedidos, comissões e repasses.' },
  { name: 'Olist', detail: 'Consolidação multi-marketplace.' },
];

export default function Integracoes() {
  const { empresaSelecionada } = useEmpresa();
  const empresaId = empresaSelecionada?.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState('Amazon Seller BR');

  const configQuery = useQuery({
    queryKey: ['cockpit-canais', 'config-status'],
    queryFn: () => apiRequest('/api/cockpit-canais/config/status'),
  });

  const integrationsQuery = useQuery({
    queryKey: ['cockpit-canais', 'integrations', empresaId],
    queryFn: () => apiRequest(`/api/cockpit-canais/integrations?empresaId=${empresaId}`),
    enabled: !!empresaId,
  });

  const openFinanceConfigQuery = useQuery({
    queryKey: ['openfinance', 'config-status'],
    queryFn: () => apiRequest('/api/openfinance/config/status'),
  });

  const openFinanceConnectionsQuery = useQuery({
    queryKey: ['openfinance', 'connections', empresaId],
    queryFn: () => apiRequest(`/api/openfinance/connections?empresaId=${empresaId}`),
    enabled: !!empresaId && Boolean(openFinanceConfigQuery.data?.ready),
  });

  const openFinanceAccountsPreviewQuery = useQuery({
    queryKey: ['openfinance', 'accounts-preview', empresaId],
    queryFn: () => apiRequest(`/api/openfinance/accounts/preview?empresaId=${empresaId}`),
    enabled: !!empresaId && Boolean(openFinanceConfigQuery.data?.ready),
    staleTime: 60_000,
  });

  const bootstrapMutation = useMutation({
    mutationFn: () => apiRequest('/api/cockpit-canais/integrations/amazon-seller/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ empresaId, displayName }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cockpit-canais'] });
      toast({ title: 'Conta Amazon Seller vinculada' });
    },
    onError: (err) => {
      toast({ title: 'Erro ao vincular Amazon', description: err.data?.error || err.message, variant: 'destructive' });
    },
  });

  const accounts = integrationsQuery.data?.accounts || [];
  const amazonAccounts = accounts.filter(account => account.provider === 'amazon_seller');
  const backfillStatusQueries = useQueries({
    queries: amazonAccounts.map(account => ({
      queryKey: ['cockpit-canais', 'historical-backfill', empresaId, account.id],
      queryFn: () => apiRequest(`/api/cockpit-canais/integrations/${account.id}/historical-backfill?empresaId=${empresaId}`),
      enabled: !!empresaId && !!account.id,
    })),
  });
  const amazonSeller = configQuery.data?.amazonSeller || {};
  const amazonStatus = getIntegrationProviderStatus({
    ready: Boolean(amazonSeller.ready),
    accountCount: amazonAccounts.length,
  });
  const openFinanceReady = Boolean(openFinanceConfigQuery.data?.ready);
  const openFinanceConnections = openFinanceConnectionsQuery.data?.connections || [];
  const openFinancePreviewAccounts = openFinanceAccountsPreviewQuery.data?.accounts || [];

  const historicalBackfillMutation = useMutation({
    mutationFn: (accountId) => apiRequest(`/api/cockpit-canais/integrations/${accountId}/historical-backfill`, {
      method: 'POST',
      body: JSON.stringify({ empresaId }),
    }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['cockpit-canais'] });
      toast({
        title: result?.status === 'success' ? 'Histórico importado' : 'Importação histórica parcial',
        description: result?.warning || 'Os dados lidos foram salvos. Continue até concluir todo o período desde 2023.',
      });
    },
    onError: (err) => {
      toast({ title: 'Erro na importação histórica', description: err.data?.error || err.message, variant: 'destructive' });
    },
  });

  const openFinanceSyncMutation = useMutation({
    mutationFn: (connections) => apiRequest('/api/openfinance/sync', {
      method: 'POST',
      body: JSON.stringify({ empresaId, connections }),
    }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['openfinance'] });
      queryClient.invalidateQueries({ queryKey: ['contas'] });
      const totals = (result?.results || []).reduce((acc, item) => ({
        matched: acc.matched + Number(item.matched || 0),
        candidates: acc.candidates + Number(item.candidates || 0),
        conflicts: acc.conflicts + Number(item.conflicts || 0),
        newItems: acc.newItems + Number(item.new || 0),
      }), { matched: 0, candidates: 0, conflicts: 0, newItems: 0 });
      toast({
        title: 'Open Finance sincronizado',
        description: `${totals.matched} vinculados, ${totals.candidates} para revisar, ${totals.conflicts} conflitos, ${totals.newItems} novos.`,
      });
    },
    onError: (err) => {
      toast({ title: 'Erro no Open Finance', description: err.data?.error || err.message, variant: 'destructive' });
    },
  });

  function backfillForAccount(accountId) {
    const index = amazonAccounts.findIndex(account => account.id === accountId);
    return backfillStatusQueries[index]?.data?.backfill || null;
  }

  if (!empresaId) {
    return (
      <div className="p-6 lg:p-8">
        <Alert>
          <Store className="h-4 w-4" />
          <AlertTitle>Empresa não selecionada</AlertTitle>
          <AlertDescription>Selecione uma empresa para configurar integrações.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 lg:p-8">
      <div className="mx-auto max-w-[1400px] space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700">
              <Settings className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Integrações</h1>
              <p className="text-sm text-slate-500">Configurações de canais e contas conectadas por CNPJ.</p>
            </div>
          </div>

          <Button asChild variant="outline" className="w-fit bg-white">
            <Link to={createPageUrl('CockpitCanais')}>
              <ExternalLink className="h-4 w-4" />
              Abrir Cockpit Canais
            </Link>
          </Button>
        </div>

        {configQuery.error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Erro ao ler configuração</AlertTitle>
            <AlertDescription>{configQuery.error?.data?.error || 'Não foi possível carregar o status das integrações.'}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_380px]">
          <Card className="rounded-lg border-slate-200 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <span className="flex items-center gap-2 text-slate-900">
                  <Store className="h-4 w-4 text-cyan-700" />
                  Amazon Seller
                </span>
                <Badge variant="outline" className={statusClass(amazonStatus.tone)}>
                  {amazonStatus.label}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-xs text-slate-500">Marketplace</div>
                  <div className="mt-1 font-medium text-slate-900">{amazonSeller.config?.marketplaceCountry || 'BR'} · {amazonSeller.config?.marketplaceId || '-'}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-xs text-slate-500">Client ID</div>
                  <div className="mt-1 font-medium text-slate-900">{maskIdentifier(amazonSeller.config?.clientId)}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="text-xs text-slate-500">Refresh token bootstrap</div>
                  <div className="mt-1 flex items-center gap-2 font-medium text-slate-900">
                    {amazonSeller.bootstrapRefreshTokenConfigured ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertCircle className="h-4 w-4 text-amber-600" />}
                    {amazonSeller.bootstrapRefreshTokenConfigured ? 'Configurado' : 'Ausente'}
                  </div>
                </div>
              </div>

              {!amazonSeller.ready && (
                <Alert className="border-amber-200 bg-amber-50 text-amber-900">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Configuração Amazon pendente</AlertTitle>
                  <AlertDescription>Variáveis ausentes: {(amazonSeller.missing || []).join(', ') || 'nenhuma'}.</AlertDescription>
                </Alert>
              )}

              <Separator />

              <div className="flex flex-col gap-3 md:flex-row md:items-center">
                <Input
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  className="bg-white md:max-w-sm"
                  placeholder="Nome da conta"
                />
                <Button
                  className="w-fit bg-slate-900 hover:bg-slate-800"
                  disabled={!amazonSeller.ready || bootstrapMutation.isPending}
                  onClick={() => bootstrapMutation.mutate()}
                >
                  {bootstrapMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Vincular Amazon Seller
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg border-slate-200 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base text-slate-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                Separação de áreas
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-600">
              <p>Use esta página para vincular contas e conferir configuração técnica.</p>
              <p>Use o Cockpit Canais apenas para vendas, filtros, sincronização e lucro por pedido.</p>
            </CardContent>
          </Card>
        </div>

        <Card className="rounded-lg border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-base text-slate-900">
              <PlugZap className="h-4 w-4 text-slate-500" />
              Contas conectadas
            </CardTitle>
            {integrationsQuery.isFetching && <RefreshCw className="h-4 w-4 animate-spin text-slate-400" />}
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Canal</TableHead>
                    <TableHead>Marketplace</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Criada em</TableHead>
                    <TableHead>Histórico</TableHead>
                    <TableHead>Última sincronização</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center text-slate-500">
                        Nenhuma conta vinculada neste CNPJ.
                      </TableCell>
                    </TableRow>
                  ) : accounts.map(account => (
                    <TableRow key={account.id}>
                      <TableCell className="font-medium text-slate-900">{account.display_name}</TableCell>
                      <TableCell>Amazon Seller</TableCell>
                      <TableCell>{account.country_code || '-'} · {account.marketplace_id || '-'}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
                          {account.status || 'active'}
                        </Badge>
                      </TableCell>
                      <TableCell>{formatDateTime(account.created_at)}</TableCell>
                      <TableCell>
                        {account.provider === 'amazon_seller' ? (
                          <div className="flex flex-col gap-2">
                            <div className="text-xs text-slate-500">
                              {(() => {
                                const backfill = backfillForAccount(account.id);
                                if (!backfill || backfill.status === 'not_started') return 'Desde 2023 pendente';
                                if (backfill.status === 'success') return 'Histórico completo';
                                return `${backfill.phase || 'orders'} · ${backfill.windowStart ? formatDateTime(backfill.windowStart) : '-'}`;
                              })()}
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              className="w-fit bg-white"
                              disabled={historicalBackfillMutation.isPending}
                              onClick={() => historicalBackfillMutation.mutate(account.id)}
                            >
                              {historicalBackfillMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <History className="h-4 w-4" />}
                              {backfillForAccount(account.id)?.status === 'not_started' || !backfillForAccount(account.id) ? 'Importar histórico' : 'Continuar importação'}
                            </Button>
                          </div>
                        ) : '-'}
                      </TableCell>
                      <TableCell>{formatDateTime(account.last_sync_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-lg border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-base text-slate-900">
              <Landmark className="h-4 w-4 text-cyan-700" />
              Open Finance
            </CardTitle>
            <Badge variant="outline" className={openFinanceReady ? statusClass('success') : statusClass('warning')}>
              {openFinanceReady
                ? (openFinanceConfigQuery.data?.transport === 'mcp' ? 'MCP HTTP' : 'API REST')
                : 'Key ausente'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            {!openFinanceReady && (
              <Alert className="border-amber-200 bg-amber-50 text-amber-900">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Open Finance pendente</AlertTitle>
                <AlertDescription>Configure MCP_OPENFINANCE_API_KEY no ambiente do servidor para conectar bancos.</AlertDescription>
              </Alert>
            )}

            {openFinanceConnectionsQuery.error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Erro ao listar bancos</AlertTitle>
                <AlertDescription>{openFinanceConnectionsQuery.error?.data?.error || 'Não foi possível carregar conexões Open Finance.'}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {openFinanceConnectionsQuery.data?.add_connection_url && (
                <Button asChild className="bg-slate-900 hover:bg-slate-800">
                  <a href={openFinanceConnectionsQuery.data.add_connection_url} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4" />
                    Conectar banco
                  </a>
                </Button>
              )}
              <Button
                variant="outline"
                className="bg-white"
                disabled={!openFinanceReady || openFinanceAccountsPreviewQuery.isFetching}
                onClick={() => {
                  openFinanceConnectionsQuery.refetch();
                  openFinanceAccountsPreviewQuery.refetch();
                }}
              >
                {openFinanceAccountsPreviewQuery.isFetching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Atualizar contas
              </Button>
              <Button
                variant="outline"
                className="bg-white"
                disabled={!openFinanceReady || openFinanceConnections.length === 0 || openFinanceSyncMutation.isPending}
                onClick={() => openFinanceSyncMutation.mutate(openFinanceConnections)}
              >
                {openFinanceSyncMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                Sincronizar e conciliar
              </Button>
              <Button asChild variant="outline" className="bg-white">
                <Link to={createPageUrl('ConciliacaoBancaria')}>Revisar conciliação</Link>
              </Button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Banco</TableHead>
                    <TableHead>Connector</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Item</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {openFinanceConnections.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="h-20 text-center text-slate-500">
                        {openFinanceReady ? 'Nenhum banco conectado.' : 'Configure a key para listar conexões.'}
                      </TableCell>
                    </TableRow>
                  ) : openFinanceConnections.map(connection => (
                    <TableRow key={connection.item_id || connection.connector_id || connection.connector_name}>
                      <TableCell className="font-medium text-slate-900">{connection.connector_name || '-'}</TableCell>
                      <TableCell>{connection.connector_id || '-'}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={connection.status === 'UPDATED' ? statusClass('success') : statusClass('warning')}>
                          {connection.status || '-'}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[260px] truncate text-xs text-slate-500">{connection.item_id || '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800">Contas no Open Finance</p>
                {openFinancePreviewAccounts.length > 0 && (
                  <span className="text-xs text-slate-500">{openFinancePreviewAccounts.length} conta(s)</span>
                )}
              </div>

              {openFinanceAccountsPreviewQuery.error && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Erro ao carregar contas</AlertTitle>
                  <AlertDescription>
                    {openFinanceAccountsPreviewQuery.error?.data?.error || 'Não foi possível buscar contas no MCP.'}
                  </AlertDescription>
                </Alert>
              )}

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Banco</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Nome / identificação</TableHead>
                      <TableHead>Agência / conta</TableHead>
                      <TableHead>Titular</TableHead>
                      <TableHead className="text-right">Saldo MCP</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {openFinanceAccountsPreviewQuery.isLoading ? (
                      <TableRow>
                        <TableCell colSpan={6} className="h-20 text-center text-slate-500">
                          <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                          Carregando contas no MCP...
                        </TableCell>
                      </TableRow>
                    ) : openFinancePreviewAccounts.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="h-20 text-center text-slate-500">
                          {openFinanceReady ? 'Nenhuma conta retornada pelos bancos conectados.' : 'Configure o Open Finance para listar contas.'}
                        </TableCell>
                      </TableRow>
                    ) : openFinancePreviewAccounts.map(account => (
                      <TableRow key={`${account.item_id}-${account.external_account_id}`}>
                        <TableCell className="font-medium text-slate-900">{account.connector_name || '-'}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700">
                            {openFinanceAccountTypeLabel(account)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <p className="font-medium text-slate-800">{account.display_name}</p>
                          {account.account_number && account.account_type !== 'CREDIT' && (
                            <p className="text-xs text-slate-500">Nº {account.account_number}</p>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-slate-600">{openFinanceBankingLabel(account)}</TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {account.owner_document ? formatOwnerDocument(account.owner_document) : '—'}
                        </TableCell>
                        <TableCell className="text-right font-medium text-slate-900">
                          {account.balance != null ? formatCurrency(account.balance) : '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {futureProviders.map(provider => (
            <Card key={provider.name} className="rounded-lg border-slate-200 bg-white/70 shadow-sm">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="font-medium text-slate-900">{provider.name}</div>
                  <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-500">Em breve</Badge>
                </div>
                <p className="mt-2 text-sm text-slate-500">{provider.detail}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
