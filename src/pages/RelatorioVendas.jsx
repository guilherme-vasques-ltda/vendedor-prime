import React, { useState, useCallback } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Download, Loader2, TrendingUp, TrendingDown, DollarSign, BarChart3, ShoppingCart, Search, Package, Store, ChevronLeft, ChevronRight, Filter, Calendar } from 'lucide-react';
import { startOfMonth, endOfMonth, format, getDaysInMonth } from 'date-fns';
import { formatCurrency as fmt } from '@/lib/formatters';

const PAGE_SIZE = 50;
const MONTHS = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

function Pagination({ currentPage, totalPages, totalItems, onPageChange }) {
  if (totalPages <= 1) return null;
  const startItem = (currentPage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(currentPage * PAGE_SIZE, totalItems);

  return (
    <div className="flex items-center justify-between border-t pt-4 mt-4">
      <span className="text-sm text-slate-500">
        {startItem}-{endItem} de {totalItems}
      </span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
          let page;
          if (totalPages <= 7) {
            page = i + 1;
          } else if (currentPage <= 4) {
            page = i + 1;
          } else if (currentPage >= totalPages - 3) {
            page = totalPages - 6 + i;
          } else {
            page = currentPage - 3 + i;
          }
          return (
            <Button key={page} variant={page === currentPage ? 'default' : 'outline'} size="sm" className="w-9" onClick={() => onPageChange(page)}>
              {page}
            </Button>
          );
        })}
        <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => onPageChange(currentPage + 1)}>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}

function getYearRange() {
  const current = new Date().getFullYear();
  const years = [];
  for (let y = current - 5; y <= current + 1; y++) years.push(y);
  return years;
}

export default function RelatorioVendas() {
  const { empresaSelecionada } = useEmpresa();
  const now = new Date();
  const [mesInicio, setMesInicio] = useState(now.getMonth());
  const [anoInicio, setAnoInicio] = useState(now.getFullYear());
  const [mesFim, setMesFim] = useState(now.getMonth());
  const [anoFim, setAnoFim] = useState(now.getFullYear());
  const [appliedFilter, setAppliedFilter] = useState(() => ({
    dataInicio: format(startOfMonth(now), 'yyyy-MM-dd'),
    dataFim: format(endOfMonth(now), 'yyyy-MM-dd'),
    canal: ''
  }));
  const [canalFiltro, setCanalFiltro] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('detalhado');
  const [pageDetalhado, setPageDetalhado] = useState(1);
  const [pageProduto, setPageProduto] = useState(1);

  const handleFiltrar = () => {
    const dInicio = `${anoInicio}-${String(mesInicio + 1).padStart(2, '0')}-01`;
    const lastDay = getDaysInMonth(new Date(anoFim, mesFim));
    const dFim = `${anoFim}-${String(mesFim + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    setAppliedFilter({ dataInicio: dInicio, dataFim: dFim, canal: canalFiltro });
    setPageDetalhado(1);
    setPageProduto(1);
  };

  const { data, isLoading } = useQuery({
    queryKey: ['relatorio-vendas', empresaSelecionada?.id, appliedFilter.dataInicio, appliedFilter.dataFim, appliedFilter.canal],
    queryFn: () => base44.functions.invoke('getRelatorioVendas', {
      empresaId: empresaSelecionada.id,
      dataInicio: appliedFilter.dataInicio,
      dataFim: appliedFilter.dataFim,
      canal: appliedFilter.canal || undefined
    }),
    enabled: !!empresaSelecionada?.id,
  });

  const reportData = data?.data || data || {};
  const kpis = reportData?.kpis || {};
  const itens = reportData?.itens || [];
  const porProduto = reportData?.porProduto || [];
  const porCanal = reportData?.porCanal || [];

  const fmtPct = (v) => `${Number(v || 0).toFixed(1)}%`;

  const exportCSV = () => {
    if (!itens?.length) return;
    const headers = ['NF-e', 'Serie', 'Data', 'Canal', 'Cliente', 'Codigo Produto', 'Descricao', 'Produto Interno', 'SKU', 'Quantidade', 'Valor Unitario', 'Receita', 'Desconto', 'Receita Liquida', 'Custo', 'Margem', 'Margem %'];
    const rows = itens.map(i => [
      i.nnf, i.serie, i.data_emissao, i.canal || '', i.cliente || '', i.codigo_produto || '',
      i.descricao_nfe || '', i.produto_interno || '', i.sku_interno || '',
      i.quantidade, i.valor_unitario, i.valor_total, i.desconto,
      i.receita_liquida, i.custo_total, i.margem, i.margem_percentual
    ]);
    const csv = [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_vendas_${appliedFilter.dataInicio}_${appliedFilter.dataFim}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredItens = itens.filter(item => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      item.descricao_nfe?.toLowerCase().includes(term) ||
      String(item.nnf)?.toLowerCase().includes(term) ||
      item.cliente?.toLowerCase().includes(term)
    );
  });

  const filteredPorProduto = [...porProduto]
    .filter(item => {
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      return (
        item.produto_nome?.toLowerCase().includes(term) ||
        item.sku?.toLowerCase().includes(term)
      );
    })
    .sort((a, b) => (Number(b.receita_liquida) || 0) - (Number(a.receita_liquida) || 0));

  const sortedPorCanal = [...porCanal]
    .sort((a, b) => (Number(b.receita_liquida) || 0) - (Number(a.receita_liquida) || 0));

  const totalPagesDetalhado = Math.ceil(filteredItens.length / PAGE_SIZE);
  const totalPagesProduto = Math.ceil(filteredPorProduto.length / PAGE_SIZE);
  const pagedItens = filteredItens.slice((pageDetalhado - 1) * PAGE_SIZE, pageDetalhado * PAGE_SIZE);
  const pagedProduto = filteredPorProduto.slice((pageProduto - 1) * PAGE_SIZE, pageProduto * PAGE_SIZE);

  const handleSearchChange = useCallback((e) => {
    setSearchTerm(e.target.value);
    setPageDetalhado(1);
    setPageProduto(1);
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Relatório de Vendas</h1>
          <p className="text-slate-500">Análise de rentabilidade por produto e canal</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200">
            <Calendar className="w-4 h-4 text-slate-400 ml-1" />
            <Select value={String(mesInicio)} onValueChange={v => setMesInicio(Number(v))}>
              <SelectTrigger className="w-[120px] h-8 border-none focus:ring-0 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((m, i) => <SelectItem key={i} value={String(i)}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={String(anoInicio)} onValueChange={v => setAnoInicio(Number(v))}>
              <SelectTrigger className="w-[80px] h-8 border-none focus:ring-0 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {getYearRange().map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
            <span className="text-slate-400 text-sm">até</span>
            <Select value={String(mesFim)} onValueChange={v => setMesFim(Number(v))}>
              <SelectTrigger className="w-[120px] h-8 border-none focus:ring-0 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((m, i) => <SelectItem key={i} value={String(i)}>{m}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={String(anoFim)} onValueChange={v => setAnoFim(Number(v))}>
              <SelectTrigger className="w-[80px] h-8 border-none focus:ring-0 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {getYearRange().map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {porCanal.length > 0 && (
            <Select value={canalFiltro} onValueChange={v => setCanalFiltro(v === 'todos' ? '' : v)}>
              <SelectTrigger className="w-44 h-9 bg-white">
                <SelectValue placeholder="Todos os canais" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os canais</SelectItem>
                {porCanal.map(c => (
                  <SelectItem key={c.canal || c.serie} value={c.canal || c.serie}>{c.canal || `Série ${c.serie}`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button onClick={handleFiltrar} className="gap-2 bg-slate-800 hover:bg-slate-700">
            <Filter className="w-4 h-4" /> Filtrar
          </Button>
          <Button variant="outline" onClick={exportCSV} className="gap-2">
            <Download className="w-4 h-4" /> Exportar CSV
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Receita Líquida</CardTitle>
            <DollarSign className="w-4 h-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-700">{fmt(kpis.totalReceitaLiquida)}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Custo Total</CardTitle>
            <Package className="w-4 h-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-700">{fmt(kpis.totalCusto)}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Margem Total</CardTitle>
            {Number(kpis.totalMargem || 0) >= 0
              ? <TrendingUp className="w-4 h-4 text-blue-500" />
              : <TrendingDown className="w-4 h-4 text-blue-500" />}
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-700">{fmt(kpis.totalMargem)}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Margem %</CardTitle>
            <BarChart3 className="w-4 h-4 text-purple-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-700">{fmtPct(kpis.margemPercentual)}</div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-4 text-sm text-slate-600">
        <div className="flex items-center gap-1">
          <ShoppingCart className="w-4 h-4" />
          <span><strong>{kpis.totalNFs || 0}</strong> NF-es emitidas</span>
        </div>
        <div className="flex items-center gap-1">
          <Package className="w-4 h-4" />
          <span><strong>{kpis.totalItens || 0}</strong> itens vendidos</span>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="detalhado">Detalhado</TabsTrigger>
          <TabsTrigger value="porProduto">Por Produto</TabsTrigger>
          <TabsTrigger value="porCanal">Por Canal</TabsTrigger>
        </TabsList>

        <TabsContent value="detalhado" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-slate-500" />
                <Input
                  placeholder="Buscar por produto, NF ou cliente..."
                  value={searchTerm}
                  onChange={handleSearchChange}
                  className="max-w-sm"
                />
              </div>
            </CardHeader>
            <CardContent>
              {filteredItens.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  Nenhuma venda encontrada no período selecionado
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>NF-e</TableHead>
                          <TableHead>Data</TableHead>
                          <TableHead>Canal</TableHead>
                          <TableHead>Cliente</TableHead>
                          <TableHead>Produto</TableHead>
                          <TableHead className="text-right">Qtd</TableHead>
                          <TableHead className="text-right">Receita</TableHead>
                          <TableHead className="text-right">Custo</TableHead>
                          <TableHead className="text-right">Margem</TableHead>
                          <TableHead className="text-right">Margem %</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pagedItens.map((item, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="font-mono text-xs">{item.nnf}/{item.serie}</TableCell>
                            <TableCell>{item.data_emissao ? new Date(item.data_emissao).toLocaleDateString('pt-BR') : '-'}</TableCell>
                            <TableCell>
                              {item.canal ? (
                                <Badge variant="outline">{item.canal}</Badge>
                              ) : '-'}
                            </TableCell>
                            <TableCell className="max-w-[200px] truncate">{item.cliente || '-'}</TableCell>
                            <TableCell className="max-w-[250px] truncate font-medium">{item.descricao_nfe || '-'}</TableCell>
                            <TableCell className="text-right">{item.quantidade}</TableCell>
                            <TableCell className="text-right">{fmt(item.receita_liquida)}</TableCell>
                            <TableCell className="text-right">
                              {Number(item.custo_total) === 0
                                ? <span className="text-slate-400">Sem custo</span>
                                : fmt(item.custo_total)}
                            </TableCell>
                            <TableCell className={`text-right font-medium ${Number(item.margem) >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                              {fmt(item.margem)}
                            </TableCell>
                            <TableCell className={`text-right ${Number(item.margem_percentual) >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                              {fmtPct(item.margem_percentual)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <Pagination currentPage={pageDetalhado} totalPages={totalPagesDetalhado} totalItems={filteredItens.length} onPageChange={setPageDetalhado} />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="porProduto" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-slate-500" />
                <Input
                  placeholder="Buscar por produto ou SKU..."
                  value={searchTerm}
                  onChange={handleSearchChange}
                  className="max-w-sm"
                />
              </div>
            </CardHeader>
            <CardContent>
              {filteredPorProduto.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  Nenhuma venda encontrada no período selecionado
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Produto</TableHead>
                          <TableHead>SKU</TableHead>
                          <TableHead className="text-right">Vendas</TableHead>
                          <TableHead className="text-right">Qtd Total</TableHead>
                          <TableHead className="text-right">Receita Líq.</TableHead>
                          <TableHead className="text-right">Custo Total</TableHead>
                          <TableHead className="text-right">Margem</TableHead>
                          <TableHead className="text-right">Margem %</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pagedProduto.map((item, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="font-medium max-w-[300px] truncate">{item.produto_nome || '-'}</TableCell>
                            <TableCell className="font-mono text-xs">{item.sku || '-'}</TableCell>
                            <TableCell className="text-right">{item.num_vendas}</TableCell>
                            <TableCell className="text-right">{item.quantidade_total}</TableCell>
                            <TableCell className="text-right">{fmt(item.receita_liquida)}</TableCell>
                            <TableCell className="text-right">{fmt(item.custo_total)}</TableCell>
                            <TableCell className={`text-right font-medium ${Number(item.margem) >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                              {fmt(item.margem)}
                            </TableCell>
                            <TableCell className={`text-right ${Number(item.margem_percentual) >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                              {fmtPct(item.margem_percentual)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <Pagination currentPage={pageProduto} totalPages={totalPagesProduto} totalItems={filteredPorProduto.length} onPageChange={setPageProduto} />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="porCanal" className="space-y-4">
          <Card>
            <CardContent className="pt-6">
              {sortedPorCanal.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  Nenhuma venda encontrada no período selecionado
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Canal</TableHead>
                        <TableHead>Série</TableHead>
                        <TableHead className="text-right">NF-es</TableHead>
                        <TableHead className="text-right">Itens</TableHead>
                        <TableHead className="text-right">Receita Líq.</TableHead>
                        <TableHead className="text-right">Custo Total</TableHead>
                        <TableHead className="text-right">Margem</TableHead>
                        <TableHead className="text-right">Margem %</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sortedPorCanal.map((item, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-2">
                              <Store className="w-4 h-4 text-slate-400" />
                              {item.canal || 'Sem canal'}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{item.serie || '-'}</TableCell>
                          <TableCell className="text-right">{item.num_nfs}</TableCell>
                          <TableCell className="text-right">{item.num_itens}</TableCell>
                          <TableCell className="text-right">{fmt(item.receita_liquida)}</TableCell>
                          <TableCell className="text-right">{fmt(item.custo_total)}</TableCell>
                          <TableCell className={`text-right font-medium ${Number(item.margem) >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {fmt(item.margem)}
                          </TableCell>
                          <TableCell className={`text-right ${Number(item.margem_percentual) >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                            {fmtPct(item.margem_percentual)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
