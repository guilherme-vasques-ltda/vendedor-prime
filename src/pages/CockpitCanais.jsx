// @ts-nocheck
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgePercent,
  Calendar,
  DollarSign,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Store,
  TrendingUp,
} from 'lucide-react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/components/ui/use-toast';
import { createPageUrl } from '@/utils';
import {
  buildCockpitCanaisParams,
  formatDateTime,
  formatMoney,
  formatPercent,
  toIsoEndOfDay,
  toIsoStartOfDay,
} from './cockpitCanaisUtils';

const PAGE_SIZE = 50;

function todayInputValue() {
  return new Date().toISOString().slice(0, 10);
}

function monthStartInputValue() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
}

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

function providerLabel(provider) {
  if (provider === 'amazon_seller') return 'Amazon Seller';
  return provider || '-';
}

function profitBadgeClass(status) {
  if (status === 'closed') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === 'partial') return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-slate-200 bg-slate-50 text-slate-600';
}

function orderStatusClass(status = '') {
  const normalized = status.toLowerCase();
  if (normalized.includes('cancel')) return 'border-rose-200 bg-rose-50 text-rose-700';
  if (normalized.includes('ship') || normalized.includes('deliver')) return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (normalized.includes('pending')) return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-slate-200 bg-white text-slate-600';
}

function KpiCard({ title, value, icon: Icon, tone = 'slate', detail }) {
  const toneClasses = {
    emerald: 'text-emerald-700 bg-emerald-50 border-emerald-100',
    cyan: 'text-cyan-700 bg-cyan-50 border-cyan-100',
    amber: 'text-amber-700 bg-amber-50 border-amber-100',
    rose: 'text-rose-700 bg-rose-50 border-rose-100',
    slate: 'text-slate-700 bg-slate-50 border-slate-100',
  };

  return (
    <Card className="rounded-lg border-slate-200 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-slate-500">{title}</CardTitle>
        <span className={`inline-flex h-8 w-8 items-center justify-center rounded-md border ${toneClasses[tone]}`}>
          <Icon className="h-4 w-4" />
        </span>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold text-slate-900">{value}</div>
        {detail && <div className="mt-1 text-xs text-slate-500">{detail}</div>}
      </CardContent>
    </Card>
  );
}

function EmptyRows() {
  return (
    <TableRow>
      <TableCell colSpan={10} className="h-32 text-center text-slate-500">
        Nenhum pedido encontrado.
      </TableCell>
    </TableRow>
  );
}

export default function CockpitCanais() {
  const { empresaSelecionada } = useEmpresa();
  const empresaId = empresaSelecionada?.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [filters, setFilters] = useState({
    provider: 'amazon_seller',
    integrationAccountId: 'all',
    profitStatus: 'all',
    orderStatus: '',
    dateFrom: monthStartInputValue(),
    dateTo: todayInputValue(),
    sku: '',
  });
  const [page, setPage] = useState(0);
  const [selectedOrderId, setSelectedOrderId] = useState(null);

  const queryFilters = useMemo(() => ({
    empresaId,
    provider: filters.provider === 'all' ? '' : filters.provider,
    integrationAccountId: filters.integrationAccountId === 'all' ? '' : filters.integrationAccountId,
    profitStatus: filters.profitStatus === 'all' ? '' : filters.profitStatus,
    orderStatus: filters.orderStatus,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
    sku: filters.sku,
  }), [empresaId, filters]);

  const configQuery = useQuery({
    queryKey: ['cockpit-canais', 'config-status'],
    queryFn: () => apiRequest('/api/cockpit-canais/config/status'),
  });

  const integrationsQuery = useQuery({
    queryKey: ['cockpit-canais', 'integrations', empresaId],
    queryFn: () => apiRequest(`/api/cockpit-canais/integrations?empresaId=${empresaId}`),
    enabled: !!empresaId,
  });

  const dashboardQuery = useQuery({
    queryKey: ['cockpit-canais', 'dashboard', queryFilters],
    queryFn: () => apiRequest(`/api/cockpit-canais/dashboard?${buildCockpitCanaisParams(queryFilters)}`),
    enabled: !!empresaId,
  });

  const ordersQuery = useQuery({
    queryKey: ['cockpit-canais', 'orders', queryFilters, page],
    queryFn: () => apiRequest(`/api/cockpit-canais/orders?${buildCockpitCanaisParams({
      ...queryFilters,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    })}`),
    enabled: !!empresaId,
  });

  const orderDetailQuery = useQuery({
    queryKey: ['cockpit-canais', 'order-detail', empresaId, selectedOrderId],
    queryFn: () => apiRequest(`/api/cockpit-canais/orders/${selectedOrderId}?empresaId=${empresaId}`),
    enabled: !!empresaId && !!selectedOrderId,
  });

  const accounts = integrationsQuery.data?.accounts || [];
  const amazonReady = configQuery.data?.amazonSeller?.ready;
  const missingConfig = configQuery.data?.amazonSeller?.missing || [];
  const syncAccountId = filters.integrationAccountId !== 'all'
    ? filters.integrationAccountId
    : accounts.length === 1 ? accounts[0].id : null;

  const syncMutation = useMutation({
    mutationFn: (syncType) => apiRequest('/api/cockpit-canais/sync/amazon-seller', {
      method: 'POST',
      body: JSON.stringify({
        empresaId,
        integrationAccountId: syncAccountId,
        syncType,
        createdAfter: toIsoStartOfDay(filters.dateFrom),
        createdBefore: toIsoEndOfDay(filters.dateTo),
        postedAfter: toIsoStartOfDay(filters.dateFrom),
        postedBefore: toIsoEndOfDay(filters.dateTo),
      }),
    }),
    onSuccess: (result, syncType) => {
      queryClient.invalidateQueries({ queryKey: ['cockpit-canais'] });
      if (result?.status === 'partial') {
        toast({
          title: 'Sincronização parcial',
          description: result.warning || 'A Amazon limitou a quota. Tente novamente em alguns minutos para continuar.',
        });
        return;
      }
      toast({ title: syncType === 'finances' ? 'Financeiro sincronizado' : 'Pedidos sincronizados' });
    },
    onError: (err) => {
      toast({ title: 'Erro na sincronização', description: err.data?.error || err.message, variant: 'destructive' });
    },
  });

  const dashboard = dashboardQuery.data?.dashboard || {};
  const rows = ordersQuery.data?.rows || [];
  const isLoading = dashboardQuery.isLoading || ordersQuery.isLoading || integrationsQuery.isLoading;
  const hasNextPage = rows.length === PAGE_SIZE;

  function updateFilter(key, value) {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(0);
  }

  if (!empresaId) {
    return (
      <div className="p-6 lg:p-8">
        <Alert>
          <Store className="h-4 w-4" />
          <AlertTitle>Empresa não selecionada</AlertTitle>
          <AlertDescription>Selecione uma empresa para abrir o Cockpit Canais.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 lg:p-8">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-700">
                <Store className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-semibold text-slate-900">Cockpit Canais</h1>
                <p className="text-sm text-slate-500">Amazon Seller primeiro, financeiro por pedido e lucro consolidado.</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              className="bg-white"
              disabled={!amazonReady || !syncAccountId || syncMutation.isPending}
              onClick={() => syncMutation.mutate('orders')}
            >
              {syncMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Pedidos
            </Button>
            <Button
              className="bg-slate-900 hover:bg-slate-800"
              disabled={!amazonReady || !syncAccountId || syncMutation.isPending}
              onClick={() => syncMutation.mutate('finances')}
            >
              {syncMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <DollarSign className="h-4 w-4" />}
              Tarifas
            </Button>
          </div>
        </div>

        {!amazonReady && (
          <Alert className="border-amber-200 bg-amber-50 text-amber-900">
            <Settings className="h-4 w-4" />
            <AlertTitle>Amazon SP-API incompleta</AlertTitle>
            <AlertDescription>
              Variáveis pendentes: {missingConfig.join(', ') || 'nenhuma'}.
            </AlertDescription>
          </Alert>
        )}

        {accounts.length === 0 && (
          <Alert className="border-cyan-200 bg-cyan-50 text-cyan-900">
            <Store className="h-4 w-4" />
            <AlertTitle>Nenhuma conta de canal vinculada</AlertTitle>
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>Configure as contas em Configurações &gt; Integrações antes de sincronizar vendas.</span>
              <Button asChild variant="outline" size="sm" className="w-fit bg-white">
                <Link to={createPageUrl('Integracoes')}>Abrir integrações</Link>
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard title="Pedidos" value={Number(dashboard.orders_count || 0).toLocaleString('pt-BR')} icon={ShoppingCart} tone="cyan" />
          <KpiCard title="Faturamento" value={formatMoney(dashboard.gross_amount)} icon={TrendingUp} tone="emerald" />
          <KpiCard title="Receita líquida" value={formatMoney(dashboard.net_revenue_amount)} icon={DollarSign} tone="slate" />
          <KpiCard title="Lucro" value={formatMoney(dashboard.profit_amount)} icon={BadgePercent} tone={Number(dashboard.profit_amount || 0) >= 0 ? 'emerald' : 'rose'} detail={formatPercent(dashboard.margin_percent)} />
        </div>

        <Card className="rounded-lg border-slate-200 shadow-sm">
          <CardContent className="p-4">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[170px_220px_150px_150px_1fr_150px_150px]">
              <Select value={filters.provider} onValueChange={value => updateFilter('provider', value)}>
                <SelectTrigger className="bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="amazon_seller">Amazon Seller</SelectItem>
                </SelectContent>
              </Select>

              <Select value={filters.integrationAccountId} onValueChange={value => updateFilter('integrationAccountId', value)}>
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Todas as contas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as contas</SelectItem>
                  {accounts.map(account => (
                    <SelectItem key={account.id} value={account.id}>{account.display_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filters.profitStatus} onValueChange={value => updateFilter('profitStatus', value)}>
                <SelectTrigger className="bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Lucro: todos</SelectItem>
                  <SelectItem value="estimated">Estimado</SelectItem>
                  <SelectItem value="partial">Parcial</SelectItem>
                  <SelectItem value="closed">Fechado</SelectItem>
                </SelectContent>
              </Select>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  value={filters.sku}
                  onChange={e => updateFilter('sku', e.target.value)}
                  placeholder="SKU ou produto"
                  className="bg-white pl-9"
                />
              </div>

              <Input
                value={filters.orderStatus}
                onChange={e => updateFilter('orderStatus', e.target.value)}
                placeholder="Status pedido"
                className="bg-white"
              />

              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  type="date"
                  value={filters.dateFrom}
                  onChange={e => updateFilter('dateFrom', e.target.value)}
                  className="bg-white pl-9"
                />
              </div>

              <Input
                type="date"
                value={filters.dateTo}
                onChange={e => updateFilter('dateTo', e.target.value)}
                className="bg-white"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-lg border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-base text-slate-900">
              <Package className="h-4 w-4 text-slate-500" />
              Pedidos
            </CardTitle>
            {isLoading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
          </CardHeader>
          <CardContent>
            {(dashboardQuery.error || ordersQuery.error || integrationsQuery.error) && (
              <Alert variant="destructive" className="mb-4">
                <AlertTitle>Erro ao carregar Cockpit Canais</AlertTitle>
                <AlertDescription>
                  {dashboardQuery.error?.data?.error || ordersQuery.error?.data?.error || integrationsQuery.error?.data?.error || 'Falha na consulta.'}
                </AlertDescription>
              </Alert>
            )}

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pedido</TableHead>
                    <TableHead>Canal</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Bruto</TableHead>
                    <TableHead className="text-right">Taxas</TableHead>
                    <TableHead className="text-right">Frete</TableHead>
                    <TableHead className="text-right">Ads</TableHead>
                    <TableHead className="text-right">Lucro</TableHead>
                    <TableHead className="text-right">Margem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.length === 0 && !isLoading ? <EmptyRows /> : rows.map(order => (
                    <TableRow
                      key={order.id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => setSelectedOrderId(order.id)}
                    >
                      <TableCell>
                        <div className="font-medium text-slate-900">{order.order_number || order.external_order_id}</div>
                        <div className="text-xs text-slate-500">{order.external_order_id}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-cyan-200 bg-cyan-50 text-cyan-700">
                          {providerLabel(order.provider)}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-slate-600">{formatDateTime(order.purchase_date)}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={orderStatusClass(order.order_status)}>
                          {order.order_status || '-'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium">{formatMoney(order.gross_amount)}</TableCell>
                      <TableCell className="text-right text-rose-700">{formatMoney(Number(order.marketplace_fee_amount || 0) + Number(order.payment_fee_amount || 0) + Number(order.fulfillment_fee_amount || 0))}</TableCell>
                      <TableCell className="text-right">
                        {formatMoney(Number(order.shipping_paid_amount || 0) || Number(order.shipping_charged_amount || 0))}
                        {Number(order.shipping_paid_amount || 0) === 0 && Number(order.shipping_charged_amount || 0) !== 0 && (
                          <div className="text-xs text-slate-400">cobrado</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">{formatMoney(order.ads_attributed_amount)}</TableCell>
                      <TableCell className={`text-right font-semibold ${Number(order.profit_amount || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {formatMoney(order.profit_amount)}
                        <div>
                          <Badge variant="outline" className={profitBadgeClass(order.profit_status)}>
                            {order.profit_status || 'estimated'}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">{formatPercent(order.margin_percent)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-sm text-slate-500">
                Página {page + 1}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(prev => Math.max(prev - 1, 0))}>
                  Anterior
                </Button>
                <Button variant="outline" size="sm" disabled={!hasNextPage} onClick={() => setPage(prev => prev + 1)}>
                  Próxima
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      <Sheet open={!!selectedOrderId} onOpenChange={open => !open && setSelectedOrderId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle>Pedido {orderDetailQuery.data?.order?.order_number || orderDetailQuery.data?.order?.external_order_id || ''}</SheetTitle>
          </SheetHeader>

          {orderDetailQuery.isLoading ? (
            <div className="flex h-40 items-center justify-center text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Carregando pedido
            </div>
          ) : orderDetailQuery.data?.order ? (
            <div className="mt-6 space-y-6">
              {(() => {
                const order = orderDetailQuery.data.order;
                const items = order.items || [];
                const events = order.financial_events || [];
                return (
                  <>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div><span className="text-slate-500">Canal</span><div className="font-medium">{providerLabel(order.provider)}</div></div>
                      <div><span className="text-slate-500">Status</span><div className="font-medium">{order.order_status || '-'}</div></div>
                      <div><span className="text-slate-500">Data</span><div className="font-medium">{formatDateTime(order.purchase_date)}</div></div>
                      <div><span className="text-slate-500">Lucro</span><div className="font-medium">{formatMoney(order.profit_amount)} · {formatPercent(order.margin_percent)}</div></div>
                    </div>

                    <Separator />

                    <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                      <div><span className="text-slate-500">Bruto</span><div className="font-semibold">{formatMoney(order.gross_amount)}</div></div>
                      <div><span className="text-slate-500">Taxas</span><div className="font-semibold text-rose-700">{formatMoney(Number(order.marketplace_fee_amount || 0) + Number(order.payment_fee_amount || 0) + Number(order.fulfillment_fee_amount || 0))}</div></div>
                      <div><span className="text-slate-500">Frete cobrado</span><div className="font-semibold">{formatMoney(order.shipping_charged_amount)}</div></div>
                      <div><span className="text-slate-500">Reembolso</span><div className="font-semibold text-rose-700">{formatMoney(order.refund_amount)}</div></div>
                      <div><span className="text-slate-500">Ads</span><div className="font-semibold">{formatMoney(order.ads_attributed_amount)}</div></div>
                      <div><span className="text-slate-500">CMV</span><div className="font-semibold">{formatMoney(order.cogs_amount)}</div></div>
                      <div><span className="text-slate-500">Impostos</span><div className="font-semibold">{formatMoney(order.tax_amount)}</div></div>
                      <div><span className="text-slate-500">Status lucro</span><div><Badge variant="outline" className={profitBadgeClass(order.profit_status)}>{order.profit_status}</Badge></div></div>
                    </div>

                    <Separator />

                    <div>
                      <h3 className="mb-3 text-sm font-semibold text-slate-900">Itens</h3>
                      <div className="overflow-x-auto rounded-md border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>SKU</TableHead>
                              <TableHead>Produto</TableHead>
                              <TableHead className="text-right">Qtd.</TableHead>
                              <TableHead className="text-right">Unit.</TableHead>
                              <TableHead className="text-right">Total</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {items.length === 0 ? (
                              <TableRow><TableCell colSpan={5} className="h-20 text-center text-slate-500">Sem itens salvos.</TableCell></TableRow>
                            ) : items.map(item => (
                              <TableRow key={item.id || item.external_item_id}>
                                <TableCell><div className="font-medium">{item.channel_sku || '-'}</div><div className="text-xs text-slate-500">{item.asin || '-'}</div></TableCell>
                                <TableCell>{item.product_name || '-'}</TableCell>
                                <TableCell className="text-right">{Number(item.quantity || 0).toLocaleString('pt-BR')}</TableCell>
                                <TableCell className="text-right">{formatMoney(item.unit_price)}</TableCell>
                                <TableCell className="text-right">{formatMoney(item.gross_amount)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>

                    <div>
                      <h3 className="mb-3 text-sm font-semibold text-slate-900">Eventos financeiros</h3>
                      <div className="space-y-2">
                        {events.length === 0 ? (
                          <div className="rounded-md border border-dashed p-4 text-sm text-slate-500">Sem eventos financeiros vinculados.</div>
                        ) : events.slice(0, 80).map(event => (
                          <div key={event.id} className="grid grid-cols-[1fr_auto] gap-3 rounded-md border p-3 text-sm">
                            <div>
                              <div className="font-medium text-slate-900">{event.event_type || '-'} · {event.fee_type || 'total'}</div>
                              <div className="text-xs text-slate-500">{event.event_status || '-'} · {formatDateTime(event.posted_at)} · {event.description || '-'}</div>
                            </div>
                            <div className={Number(event.amount || 0) < 0 ? 'font-semibold text-rose-700' : 'font-semibold text-emerald-700'}>
                              {formatMoney(event.amount)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <details className="rounded-md border bg-slate-50 p-3">
                      <summary className="cursor-pointer text-sm font-medium text-slate-700">Auditoria técnica</summary>
                      <pre className="mt-3 max-h-80 overflow-auto rounded bg-white p-3 text-xs text-slate-700">
                        {JSON.stringify({ order, events }, null, 2)}
                      </pre>
                    </details>
                  </>
                );
              })()}
            </div>
          ) : (
            <Alert variant="destructive" className="mt-6">
              <AlertTitle>Pedido não carregado</AlertTitle>
              <AlertDescription>{orderDetailQuery.error?.data?.error || 'Falha ao abrir detalhe do pedido.'}</AlertDescription>
            </Alert>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
