import React, { useState, useMemo, useEffect } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2, Package, Boxes, DollarSign, Search, ArrowRightLeft, ChevronLeft, ChevronRight, ArrowUpDown, Filter } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import MovimentacaoManualDialog from '@/components/estoque/MovimentacaoManualDialog';
import TransferenciaEstoqueDialog from '@/components/estoque/TransferenciaEstoqueDialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function EstoqueVisaoGeral() {
  const { empresaSelecionada } = useEmpresa();
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState('produto_nome');
  const [sortDir, setSortDir] = useState('asc');
  const [filtroMarca, setFiltroMarca] = useState('');
  const [filtroDeposito, setFiltroDeposito] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 50;

  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
  const formatNumber = (val) => new Intl.NumberFormat('pt-BR').format(val || 0);

  const { data: visaoGeralData, isLoading: isLoadingVisaoGeral } = useQuery({
    queryKey: ['estoque-visao-geral', empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada) return null;
      const res = await fetch(`/api/estoque/visao-geral?empresa_id=${empresaSelecionada.id}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch inventory overview');
      return res.json();
    },
    enabled: !!empresaSelecionada
  });

  const queryClient = useQueryClient();
  const [showMovDialog, setShowMovDialog] = useState(false);
  const [showTransfDialog, setShowTransfDialog] = useState(false);

  const saldos = visaoGeralData?.saldos || [];

  const marcas = useMemo(() => {
    const uniqueMarcas = [...new Set(saldos.map(s => s.marca).filter(Boolean))].sort();
    return uniqueMarcas;
  }, [saldos]);

  const depositos = useMemo(() => {
    const uniqueDepositos = [...new Set(saldos.map(s => s.deposito_nome).filter(Boolean))].sort();
    return uniqueDepositos;
  }, [saldos]);

  const processedSaldos = useMemo(() => {
    let result = saldos;

    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(item =>
        item.produto_nome?.toLowerCase().includes(term) ||
        item.sku?.toLowerCase().includes(term)
      );
    }

    if (filtroMarca) {
      result = result.filter(item => item.marca === filtroMarca);
    }

    if (filtroDeposito) {
      result = result.filter(item => item.deposito_nome === filtroDeposito);
    }

    result = [...result].sort((a, b) => {
      let valA, valB;
      switch (sortField) {
        case 'produto_nome':
          valA = (a.produto_nome || '').toLowerCase();
          valB = (b.produto_nome || '').toLowerCase();
          return sortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
        case 'quantidade':
          valA = Number(a.quantidade) || 0;
          valB = Number(b.quantidade) || 0;
          return sortDir === 'asc' ? valA - valB : valB - valA;
        case 'valor_total':
          valA = Number(a.valor_total) || 0;
          valB = Number(b.valor_total) || 0;
          return sortDir === 'asc' ? valA - valB : valB - valA;
        default:
          return 0;
      }
    });

    return result;
  }, [saldos, searchTerm, filtroMarca, filtroDeposito, sortField, sortDir]);

  const totalPages = Math.ceil(processedSaldos.length / PAGE_SIZE);
  const paginatedSaldos = processedSaldos.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => { setCurrentPage(1); }, [searchTerm, filtroMarca, filtroDeposito, sortField, sortDir]);

  const filteredKpis = useMemo(() => {
    const totalProdutos = processedSaldos.length;
    const totalItens = processedSaldos.reduce((sum, s) => sum + (Number(s.quantidade) || 0), 0);
    const totalValor = processedSaldos.reduce((sum, s) => sum + (Number(s.valor_total) || 0), 0);
    return { total_produtos: totalProdutos, total_itens: totalItens, total_valor: totalValor };
  }, [processedSaldos]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const isLoading = isLoadingVisaoGeral;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Visão Geral do Estoque</h1>
          <p className="text-slate-500">Saldos e movimentações de inventário</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowTransfDialog(true)} className="gap-2">
            <ArrowRightLeft className="w-4 h-4" /> Transferir
          </Button>
          <Button onClick={() => setShowMovDialog(true)} className="gap-2">
            Nova Movimentação
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Produtos em Estoque</CardTitle>
            <Package className="w-4 h-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{filteredKpis.total_produtos || 0}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Total de Itens</CardTitle>
            <Boxes className="w-4 h-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(filteredKpis.total_itens || 0)}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Valor em Estoque</CardTitle>
            <DollarSign className="w-4 h-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(filteredKpis.total_valor || 0)}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-500" />
                  <Input
                    placeholder="Buscar por produto ou SKU..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="max-w-sm"
                  />
                </div>
                {depositos.length > 1 && (
                  <Select value={filtroDeposito} onValueChange={(v) => setFiltroDeposito(v === '__all__' ? '' : v)}>
                    <SelectTrigger className="w-[200px]">
                      <div className="flex items-center gap-2">
                        <Filter className="w-3 h-3" />
                        <SelectValue placeholder="Filtrar por Depósito" />
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">Todos os Depósitos</SelectItem>
                      {depositos.map(d => (
                        <SelectItem key={d} value={d}>{d}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {marcas.length > 0 && (
                  <Select value={filtroMarca} onValueChange={(v) => setFiltroMarca(v === '__all__' ? '' : v)}>
                    <SelectTrigger className="w-[200px]">
                      <div className="flex items-center gap-2">
                        <Filter className="w-3 h-3" />
                        <SelectValue placeholder="Filtrar por Marca" />
                      </div>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__all__">Todas as Marcas</SelectItem>
                      {marcas.map(m => (
                        <SelectItem key={m} value={m}>{m}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <span className="text-sm text-slate-500">{processedSaldos.length} itens</span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>SKU</TableHead>
                      <TableHead>
                        <button onClick={() => handleSort('produto_nome')} className="flex items-center gap-1 hover:text-slate-900">
                          Produto <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </TableHead>
                      <TableHead>Marca</TableHead>
                      <TableHead>Depósito</TableHead>
                      <TableHead className="text-right">
                        <button onClick={() => handleSort('quantidade')} className="flex items-center gap-1 ml-auto hover:text-slate-900">
                          Quantidade <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </TableHead>
                      <TableHead className="text-right">Custo Médio (R$)</TableHead>
                      <TableHead className="text-right">
                        <button onClick={() => handleSort('valor_total')} className="flex items-center gap-1 ml-auto hover:text-slate-900">
                          Valor Total (R$) <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedSaldos.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-6 text-slate-500">
                          {searchTerm ? 'Nenhum resultado encontrado' : 'Nenhum saldo cadastrado'}
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedSaldos.map((item, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-mono text-xs">{item.sku || '-'}</TableCell>
                          <TableCell className="font-medium">
                            <Link to={createPageUrl('EstoqueProdutoDetalhes') + '?id=' + item.produto_id} className="text-blue-600 hover:underline">
                              {item.produto_nome || '-'}
                            </Link>
                          </TableCell>
                          <TableCell className="text-sm text-slate-600">{item.marca || '-'}</TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium">{item.deposito_nome || '-'}</div>
                              <div className="text-xs text-slate-500">{item.deposito_tipo || '-'}</div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right">{formatNumber(item.quantidade || 0)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(item.custo_medio || 0)}</TableCell>
                          <TableCell className="text-right font-bold">{formatCurrency(item.valor_total || 0)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-4 border-t mt-4">
                  <span className="text-sm text-slate-500">
                    Página {currentPage} de {totalPages} ({processedSaldos.length} itens)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setCurrentPage(p => p - 1)}>
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)}>
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

      <MovimentacaoManualDialog
        open={showMovDialog}
        onOpenChange={setShowMovDialog}
        empresaId={empresaSelecionada?.id}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['estoque-visao-geral'] });
          queryClient.invalidateQueries({ queryKey: ['estoque-movimentacoes'] });
        }}
      />

      <TransferenciaEstoqueDialog
        open={showTransfDialog}
        onOpenChange={setShowTransfDialog}
        empresaId={empresaSelecionada?.id}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['estoque-visao-geral'] });
          queryClient.invalidateQueries({ queryKey: ['estoque-movimentacoes'] });
        }}
      />
    </div>
  );
}
