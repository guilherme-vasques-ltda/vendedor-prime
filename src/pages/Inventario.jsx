import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Plus, ClipboardList, CheckCircle, XCircle, AlertTriangle, Search, Package, ArrowLeft } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { INVENTARIO_STATUS_MAP, INVENTARIO_STATUS_COLORS } from '@/utils/inventarioConstants';
import { usePagination } from '@/hooks/usePagination';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { formatCurrency, formatDate, formatNumber } from '@/lib/formatters';

const PAGE_SIZE = 50;

export default function Inventario() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const empresaId = empresaSelecionada?.id;

  const [view, setView] = useState('list');
  const [selectedInventarioId, setSelectedInventarioId] = useState(null);
  const [filtroDeposito, setFiltroDeposito] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('');
  const [novoDialog, setNovoDialog] = useState(false);
  const [novoDepositoId, setNovoDepositoId] = useState('');
  const [novoObservacoes, setNovoObservacoes] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [contagens, setContagens] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [isApurando, setIsApurando] = useState(false);
  const [isFinalizando, setIsFinalizando] = useState(false);
  const [isCancelando, setIsCancelando] = useState(false);
  const [finalizarDialog, setFinalizarDialog] = useState(false);
  const [cancelarDialog, setCancelarDialog] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [focusedRow, setFocusedRow] = useState(null);
  const inputRefs = useRef({});

  const { data: depositos = [], isLoading: isLoadingDepositos } = useQuery({
    queryKey: ['depositos', empresaId],
    queryFn: () => base44.entities.EstoqueDeposito.filter({ empresa_id: empresaId, ativo: true }),
    enabled: !!empresaId,
  });

  const { data: inventarios = [], isLoading: isLoadingInventarios } = useQuery({
    queryKey: ['inventarios', empresaId, filtroDeposito, filtroStatus],
    queryFn: async () => {
      const params = { empresaId };
      if (filtroDeposito) params.depositoId = filtroDeposito;
      if (filtroStatus) params.status = filtroStatus;
      const { data } = await base44.functions.invoke('listarInventarios', params);
      return data || [];
    },
    enabled: !!empresaId && view === 'list',
  });

  const { data: detalhes, isLoading: isLoadingDetalhes } = useQuery({
    queryKey: ['inventario-detalhes', selectedInventarioId, empresaId],
    queryFn: async () => {
      const { data } = await base44.functions.invoke('getInventarioDetalhes', {
        inventarioId: selectedInventarioId,
        empresaId,
      });
      return data;
    },
    enabled: !!selectedInventarioId && !!empresaId && view === 'detail',
  });

  const inventario = detalhes?.inventario;
  const itens = detalhes?.itens || [];

  useEffect(() => {
    if (itens.length > 0 && (inventario?.status === 'rascunho' || inventario?.status === 'em_contagem')) {
      const initial = {};
      itens.forEach(item => {
        if (item.quantidade_contada !== null && item.quantidade_contada !== undefined) {
          initial[item.produto_id] = String(item.quantidade_contada);
        }
      });
      setContagens(prev => {
        const merged = { ...initial };
        Object.keys(prev).forEach(k => {
          if (prev[k] !== '' && prev[k] !== undefined) {
            merged[k] = prev[k];
          }
        });
        return merged;
      });
    }
  }, [itens, inventario?.status]);

  const depositoMap = useMemo(() => {
    const map = {};
    depositos.forEach(d => { map[d.id] = d.nome; });
    return map;
  }, [depositos]);

  const { pagedData: pagedInventarios, page: invPage, setPage: setInvPage, totalPages: invTotalPages, totalItems: invTotalItems } = usePagination(inventarios, PAGE_SIZE);

  const filteredItens = useMemo(() => {
    if (!searchFilter) return itens;
    const lower = searchFilter.toLowerCase();
    return itens.filter(item =>
      (item.produto_nome && item.produto_nome.toLowerCase().includes(lower)) ||
      (item.produto_sku && item.produto_sku.toLowerCase().includes(lower))
    );
  }, [itens, searchFilter]);

  const contagemStats = useMemo(() => {
    let totalItens = itens.length;
    let contados = 0;
    let divergentes = 0;
    let sobrasValor = 0;
    let faltasValor = 0;
    let sobrasCount = 0;
    let faltasCount = 0;

    itens.forEach(item => {
      const contado = contagens[item.produto_id] !== undefined && contagens[item.produto_id] !== ''
        ? Number(contagens[item.produto_id])
        : (item.quantidade_contada !== null && item.quantidade_contada !== undefined ? Number(item.quantidade_contada) : null);

      if (contado !== null && !isNaN(contado)) {
        contados++;
        const diff = contado - (item.quantidade_sistema || 0);
        if (diff !== 0) {
          divergentes++;
          const custoUnit = item.custo_medio_sistema || 0;
          if (diff > 0) {
            sobrasCount++;
            sobrasValor += diff * custoUnit;
          } else {
            faltasCount++;
            faltasValor += Math.abs(diff) * custoUnit;
          }
        }
      }
    });

    return { totalItens, contados, divergentes, sobrasValor, faltasValor, sobrasCount, faltasCount };
  }, [itens, contagens]);

  const allCounted = contagemStats.totalItens > 0 && contagemStats.contados === contagemStats.totalItens;

  const openDetail = (inv) => {
    setSelectedInventarioId(inv.id);
    setView('detail');
    setContagens({});
    setSearchFilter('');
  };

  const backToList = () => {
    setView('list');
    setSelectedInventarioId(null);
    setContagens({});
    setSearchFilter('');
    queryClient.invalidateQueries({ queryKey: ['inventarios'] });
  };

  const handleCriarInventario = async () => {
    if (!novoDepositoId) {
      toast.error('Selecione um depósito');
      return;
    }
    setIsCreating(true);
    try {
      const { data } = await base44.functions.invoke('criarInventario', {
        empresaId,
        depositoId: novoDepositoId,
        observacoes: novoObservacoes || undefined,
      });
      toast.success('Inventário criado com sucesso!');
      setNovoDialog(false);
      setNovoDepositoId('');
      setNovoObservacoes('');
      queryClient.invalidateQueries({ queryKey: ['inventarios'] });
      if (data?.id) {
        setSelectedInventarioId(data.id);
        setView('detail');
      }
    } catch (err) {
      toast.error('Erro ao criar inventário: ' + (err.data?.error || err.message || 'Erro desconhecido'));
    } finally {
      setIsCreating(false);
    }
  };

  const handleSalvarContagem = async () => {
    const contagensToSave = [];
    Object.entries(contagens).forEach(([produtoId, val]) => {
      if (val !== '' && val !== undefined && val !== null) {
        contagensToSave.push({ produtoId, quantidadeContada: Number(val) });
      }
    });

    if (contagensToSave.length === 0) {
      toast.error('Nenhuma contagem para salvar');
      return;
    }

    setIsSaving(true);
    try {
      await base44.functions.invoke('registrarContagem', {
        inventarioId: selectedInventarioId,
        empresaId,
        contagens: contagensToSave,
      });
      toast.success(`${contagensToSave.length} contagem(ns) salva(s) com sucesso!`);
      queryClient.invalidateQueries({ queryKey: ['inventario-detalhes', selectedInventarioId] });
    } catch (err) {
      toast.error('Erro ao salvar contagem: ' + (err.data?.error || err.message || 'Erro desconhecido'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleApurar = async () => {
    setIsApurando(true);
    try {
      const contagensToSave = [];
      Object.entries(contagens).forEach(([produtoId, val]) => {
        if (val !== '' && val !== undefined && val !== null) {
          contagensToSave.push({ produtoId, quantidadeContada: Number(val) });
        }
      });

      if (contagensToSave.length > 0) {
        await base44.functions.invoke('registrarContagem', {
          inventarioId: selectedInventarioId,
          empresaId,
          contagens: contagensToSave,
        });
      }

      await base44.functions.invoke('apurarInventario', {
        inventarioId: selectedInventarioId,
        empresaId,
      });
      toast.success('Inventário apurado com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['inventario-detalhes', selectedInventarioId] });
    } catch (err) {
      toast.error('Erro ao apurar inventário: ' + (err.data?.error || err.message || 'Erro desconhecido'));
    } finally {
      setIsApurando(false);
    }
  };

  const handleFinalizar = async () => {
    setIsFinalizando(true);
    try {
      await base44.functions.invoke('finalizarInventario', {
        inventarioId: selectedInventarioId,
        empresaId,
      });
      toast.success('Inventário finalizado! Ajustes de estoque foram gerados.');
      setFinalizarDialog(false);
      queryClient.invalidateQueries({ queryKey: ['inventario-detalhes', selectedInventarioId] });
      queryClient.invalidateQueries({ queryKey: ['estoque-visao-geral'] });
    } catch (err) {
      toast.error('Erro ao finalizar inventário: ' + (err.data?.error || err.message || 'Erro desconhecido'));
    } finally {
      setIsFinalizando(false);
    }
  };

  const handleCancelar = async () => {
    setIsCancelando(true);
    try {
      await base44.functions.invoke('cancelarInventario', {
        inventarioId: selectedInventarioId,
        empresaId,
      });
      toast.success('Inventário cancelado.');
      setCancelarDialog(false);
      queryClient.invalidateQueries({ queryKey: ['inventario-detalhes', selectedInventarioId] });
    } catch (err) {
      toast.error('Erro ao cancelar inventário: ' + (err.data?.error || err.message || 'Erro desconhecido'));
    } finally {
      setIsCancelando(false);
    }
  };

  const handleRowClick = (produtoId) => {
    setFocusedRow(produtoId);
    setTimeout(() => {
      if (inputRefs.current[produtoId]) {
        inputRefs.current[produtoId].focus();
      }
    }, 50);
  };

  const renderDiferenca = (item) => {
    const contado = contagens[item.produto_id] !== undefined && contagens[item.produto_id] !== ''
      ? Number(contagens[item.produto_id])
      : (item.quantidade_contada !== null && item.quantidade_contada !== undefined ? Number(item.quantidade_contada) : null);

    if (contado === null || isNaN(contado)) return <span className="text-slate-400">-</span>;

    const diff = contado - (item.quantidade_sistema || 0);

    if (diff > 0) return <span className="text-green-600 font-semibold">+{formatNumber(diff)}</span>;
    if (diff < 0) return <span className="text-red-600 font-semibold">{formatNumber(diff)}</span>;
    return <span className="text-slate-400">0</span>;
  };

  if (!empresaSelecionada) {
    return (
      <div className="p-6 lg:p-8">
        <p className="text-slate-500">Selecione uma empresa para continuar.</p>
      </div>
    );
  }

  if (view === 'detail') {
    const isCounting = inventario?.status === 'rascunho' || inventario?.status === 'em_contagem';
    const isApurado = inventario?.status === 'apurado';
    const isFinalizado = inventario?.status === 'finalizado';
    const isCancelado = inventario?.status === 'cancelado';
    const isReadOnly = isApurado || isFinalizado || isCancelado;
    const progressPercent = contagemStats.totalItens > 0 ? Math.round((contagemStats.contados / contagemStats.totalItens) * 100) : 0;

    return (
      <div className="p-6 lg:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={backToList} className="gap-1">
            <ArrowLeft className="w-4 h-4" /> Voltar
          </Button>
        </div>

        {isLoadingDetalhes ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-brand" />
          </div>
        ) : !inventario ? (
          <p className="text-slate-500">Inventário não encontrado.</p>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3">
                <ClipboardList className="w-7 h-7 text-blue-600" />
                <div>
                  <h1 className="text-2xl font-bold text-slate-800">
                    Inventário - {depositoMap[inventario.deposito_id] || inventario.deposito_nome || 'Depósito'}
                  </h1>
                  <div className="flex items-center gap-3 text-sm text-slate-500">
                    <span>{formatDate(inventario.created_date || inventario.data_criacao)}</span>
                    {inventario.observacoes && <span>• {inventario.observacoes}</span>}
                  </div>
                </div>
              </div>
              <Badge className={INVENTARIO_STATUS_COLORS[inventario.status] || 'bg-gray-100 text-gray-700'}>
                {INVENTARIO_STATUS_MAP[inventario.status] || inventario.status}
              </Badge>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardContent className="p-4">
                  <div className="text-sm text-slate-500">Total Itens</div>
                  <div className="text-2xl font-bold text-slate-800">{contagemStats.totalItens}</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-sm text-slate-500">Itens Contados</div>
                  <div className="text-2xl font-bold text-blue-600">{contagemStats.contados}</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-sm text-slate-500">Itens Divergentes</div>
                  <div className="text-2xl font-bold text-amber-600">{contagemStats.divergentes}</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <div className="text-sm text-slate-500">Sobras / Faltas</div>
                  <div className="text-sm">
                    <span className="text-green-600 font-semibold">{formatCurrency(contagemStats.sobrasValor)}</span>
                    {' / '}
                    <span className="text-red-600 font-semibold">{formatCurrency(contagemStats.faltasValor)}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {isApurado && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Card className="border-green-200 bg-green-50/50">
                  <CardContent className="p-4">
                    <div className="text-sm text-green-700 font-medium">Sobras</div>
                    <div className="text-lg font-bold text-green-700">{contagemStats.sobrasCount} itens</div>
                    <div className="text-sm text-green-600">{formatCurrency(contagemStats.sobrasValor)}</div>
                  </CardContent>
                </Card>
                <Card className="border-red-200 bg-red-50/50">
                  <CardContent className="p-4">
                    <div className="text-sm text-red-700 font-medium">Faltas</div>
                    <div className="text-lg font-bold text-red-700">{contagemStats.faltasCount} itens</div>
                    <div className="text-sm text-red-600">{formatCurrency(contagemStats.faltasValor)}</div>
                  </CardContent>
                </Card>
              </div>
            )}

            {isCounting && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm text-slate-600">
                  <span>Progresso da contagem</span>
                  <span>{contagemStats.contados} de {contagemStats.totalItens} itens ({progressPercent}%)</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2.5">
                  <div
                    className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  placeholder="Buscar por nome ou SKU..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="pl-9"
                />
              </div>
              <div className="flex items-center gap-2">
                {isCounting && (
                  <>
                    <Button
                      onClick={handleSalvarContagem}
                      disabled={isSaving}
                      variant="outline"
                      className="gap-1"
                    >
                      {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                      Salvar Contagem
                    </Button>
                    <Button
                      onClick={handleApurar}
                      disabled={!allCounted || isApurando}
                      className="gap-1"
                    >
                      {isApurando && <Loader2 className="w-4 h-4 animate-spin" />}
                      Apurar
                    </Button>
                  </>
                )}
                {isApurado && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => setCancelarDialog(true)}
                      className="gap-1 text-red-600 border-red-200 hover:bg-red-50"
                    >
                      <XCircle className="w-4 h-4" /> Cancelar Inventário
                    </Button>
                    <Button
                      onClick={() => setFinalizarDialog(true)}
                      className="gap-1"
                    >
                      <CheckCircle className="w-4 h-4" /> Finalizar Inventário
                    </Button>
                  </>
                )}
              </div>
            </div>

            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>SKU</TableHead>
                        <TableHead>Produto</TableHead>
                        <TableHead className="text-right">Qtd Sistema</TableHead>
                        <TableHead className="text-right">Qtd Contada</TableHead>
                        <TableHead className="text-right">Diferença</TableHead>
                        {isFinalizado && <TableHead className="text-center">Ajuste</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredItens.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={isFinalizado ? 6 : 5} className="text-center text-slate-500 py-8">
                            {searchFilter ? 'Nenhum item encontrado' : 'Nenhum item no inventário'}
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredItens.map(item => (
                          <TableRow
                            key={item.produto_id}
                            className={isCounting ? 'cursor-pointer hover:bg-slate-50' : ''}
                            onClick={() => isCounting && handleRowClick(item.produto_id)}
                          >
                            <TableCell className="text-sm text-slate-500">{item.produto_sku || '-'}</TableCell>
                            <TableCell className="font-medium">{item.produto_nome || '-'}</TableCell>
                            <TableCell className="text-right">{formatNumber(item.quantidade_sistema)}</TableCell>
                            <TableCell className="text-right">
                              {isCounting ? (
                                <Input
                                  ref={el => inputRefs.current[item.produto_id] = el}
                                  type="number"
                                  min="0"
                                  step="any"
                                  className="w-24 ml-auto text-right"
                                  value={contagens[item.produto_id] ?? ''}
                                  onChange={(e) => {
                                    setContagens(prev => ({
                                      ...prev,
                                      [item.produto_id]: e.target.value,
                                    }));
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                />
                              ) : (
                                formatNumber(item.quantidade_contada)
                              )}
                            </TableCell>
                            <TableCell className="text-right">{renderDiferenca(item)}</TableCell>
                            {isFinalizado && (
                              <TableCell className="text-center">
                                {item.movimentacao_id ? (
                                  <Badge className="bg-green-100 text-green-700">Ajustado</Badge>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </TableCell>
                            )}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </>
        )}

        <Dialog open={finalizarDialog} onOpenChange={setFinalizarDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Finalizar Inventário</DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5" />
                <div className="text-sm text-amber-800">
                  Ao finalizar o inventário, serão gerados ajustes automáticos de estoque para todos os itens
                  divergentes. Esta ação não pode ser desfeita.
                </div>
              </div>
              {contagemStats.divergentes > 0 && (
                <div className="mt-3 text-sm text-slate-600 space-y-1">
                  <p><strong>{contagemStats.divergentes}</strong> itens divergentes serão ajustados:</p>
                  <p className="text-green-600">Sobras: {contagemStats.sobrasCount} itens ({formatCurrency(contagemStats.sobrasValor)})</p>
                  <p className="text-red-600">Faltas: {contagemStats.faltasCount} itens ({formatCurrency(contagemStats.faltasValor)})</p>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setFinalizarDialog(false)}>Cancelar</Button>
              <Button onClick={handleFinalizar} disabled={isFinalizando} className="gap-1">
                {isFinalizando && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirmar Finalização
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={cancelarDialog} onOpenChange={setCancelarDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Cancelar Inventário</DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <p className="text-sm text-slate-600">
                Tem certeza que deseja cancelar este inventário? Todas as contagens realizadas serão descartadas.
              </p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCancelarDialog(false)}>Voltar</Button>
              <Button variant="destructive" onClick={handleCancelar} disabled={isCancelando} className="gap-1">
                {isCancelando && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirmar Cancelamento
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ClipboardList className="w-7 h-7 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Inventário / Contagem</h1>
            <p className="text-slate-500">Contagem e ajuste de estoque físico</p>
          </div>
        </div>
        <Button onClick={() => setNovoDialog(true)} className="gap-2">
          <Plus className="w-4 h-4" /> Novo Inventário
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <Select value={filtroDeposito} onValueChange={setFiltroDeposito}>
          <SelectTrigger className="w-full sm:w-[220px]">
            <SelectValue placeholder="Todos os depósitos" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os depósitos</SelectItem>
            {depositos.map(d => (
              <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filtroStatus} onValueChange={setFiltroStatus}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Todos os status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            {Object.entries(INVENTARIO_STATUS_MAP).map(([value, label]) => (
              <SelectItem key={value} value={value}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoadingInventarios ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-brand" />
            </div>
          ) : inventarios.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <Package className="w-10 h-10 mx-auto mb-3 text-slate-300" />
              <p>Nenhum inventário encontrado</p>
              <p className="text-sm mt-1">Clique em "Novo Inventário" para iniciar uma contagem</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Depósito</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total Itens</TableHead>
                    <TableHead className="text-right">Contados</TableHead>
                    <TableHead className="text-right">Divergentes</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedInventarios.map(inv => {
                    const status = inv.status || 'rascunho';
                    const isCounting = status === 'rascunho' || status === 'em_contagem';
                    const isApuradoRow = status === 'apurado';

                    return (
                      <TableRow key={inv.id}>
                        <TableCell>{formatDate(inv.created_date || inv.data_criacao)}</TableCell>
                        <TableCell>{depositoMap[inv.deposito_id] || inv.deposito_nome || '-'}</TableCell>
                        <TableCell>
                          <Badge className={INVENTARIO_STATUS_COLORS[status] || 'bg-gray-100 text-gray-700'}>
                            {INVENTARIO_STATUS_MAP[status] || status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">{inv.total_itens ?? '-'}</TableCell>
                        <TableCell className="text-right">{inv.itens_contados ?? '-'}</TableCell>
                        <TableCell className="text-right">{inv.itens_divergentes ?? '-'}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {isCounting && (
                              <>
                                <Button size="sm" variant="outline" onClick={() => openDetail(inv)} className="gap-1">
                                  <ClipboardList className="w-3.5 h-3.5" /> Contar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-red-500 hover:text-red-700"
                                  onClick={() => {
                                    setSelectedInventarioId(inv.id);
                                    setCancelarDialog(true);
                                  }}
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </Button>
                              </>
                            )}
                            {isApuradoRow && (
                              <>
                                <Button size="sm" variant="outline" onClick={() => openDetail(inv)} className="gap-1">
                                  <CheckCircle className="w-3.5 h-3.5" /> Finalizar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-red-500 hover:text-red-700"
                                  onClick={() => {
                                    setSelectedInventarioId(inv.id);
                                    setCancelarDialog(true);
                                  }}
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </Button>
                              </>
                            )}
                            {(status === 'finalizado' || status === 'cancelado') && (
                              <Button size="sm" variant="ghost" onClick={() => openDetail(inv)} className="gap-1">
                                Ver Detalhes
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <PaginationBar page={invPage} totalPages={invTotalPages} totalItems={invTotalItems} pageSize={PAGE_SIZE} onPageChange={setInvPage} />
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={novoDialog} onOpenChange={setNovoDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo Inventário</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Depósito *</Label>
              <Select value={novoDepositoId} onValueChange={setNovoDepositoId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um depósito" />
                </SelectTrigger>
                <SelectContent>
                  {isLoadingDepositos ? (
                    <div className="text-center text-sm text-slate-500 p-2">
                      <Loader2 className="w-4 h-4 animate-spin inline" />
                    </div>
                  ) : depositos.length === 0 ? (
                    <div className="text-center text-sm text-slate-500 p-2">Nenhum depósito ativo</div>
                  ) : (
                    depositos.map(d => (
                      <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Observações</Label>
              <Textarea
                placeholder="Observações sobre este inventário..."
                value={novoObservacoes}
                onChange={(e) => setNovoObservacoes(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNovoDialog(false)}>Cancelar</Button>
            <Button onClick={handleCriarInventario} disabled={isCreating || !novoDepositoId} className="gap-1">
              {isCreating && <Loader2 className="w-4 h-4 animate-spin" />}
              Criar Inventário
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
