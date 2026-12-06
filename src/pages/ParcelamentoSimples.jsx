import React, { useState, useMemo } from 'react';
import { usePagination } from '@/hooks/usePagination';
import { PaginationBar } from '@/components/ui/PaginationBar';

const PAGE_SIZE = 20;
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Ban, DollarSign, Clock, ChevronDown, ChevronUp, Loader2, RotateCcw } from 'lucide-react';
import { formatCurrency, formatDate } from '@/lib/formatters';

const formatCurrencyInput = (value) => {
  if (!value && value !== 0) return '';
  const num = typeof value === 'string' ? value.replace(/\D/g, '') : String(Math.round(value * 100));
  if (!num || num === '0') return '';
  const cents = num.padStart(3, '0');
  const intPart = cents.slice(0, -2).replace(/^0+/, '') || '0';
  const decPart = cents.slice(-2);
  const formatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formatted},${decPart}`;
};

const parseCurrencyInput = (formatted) => {
  if (!formatted) return 0;
  const clean = formatted.replace(/\./g, '').replace(',', '.');
  return parseFloat(clean) || 0;
};

const handleCurrencyChange = (e, field, setFormData) => {
  const raw = e.target.value.replace(/[^\d]/g, '');
  if (raw === '') {
    setFormData(prev => ({ ...prev, [field]: '' }));
    return;
  }
  const cents = parseInt(raw, 10);
  const value = (cents / 100).toFixed(2);
  setFormData(prev => ({ ...prev, [field]: value }));
};

const handleCurrencyChangeArray = (e, index, field, setArr) => {
  const raw = e.target.value.replace(/[^\d]/g, '');
  if (raw === '') {
    setArr(prev => prev.map((item, i) => i === index ? { ...item, [field]: '' } : item));
    return;
  }
  const cents = parseInt(raw, 10);
  const value = (cents / 100).toFixed(2);
  setArr(prev => prev.map((item, i) => i === index ? { ...item, [field]: value } : item));
};

const emptyForm = {
  descricao: '',
  valor_total: '',
  qtd_parcelas: '',
  valor_entrada: '',
  data_entrada: '',
  valor_parcela: '',
  data_primeira_parcela: '',
  categoria_id: '',
  centro_custo_id: '',
  conta_id: '',
  observacoes: '',
};

const emptyDebito = {
  periodo_apuracao: '',
  data_vencimento: '',
  numero_processo: '',
  saldo_original: '',
  valor_atualizado: '',
};

export default function ParcelamentoSimples() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [cancelItem, setCancelItem] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [showPagarModal, setShowPagarModal] = useState(false);
  const [pagarParcela, setPagarParcela] = useState(null);
  const [pagarParcelamentoId, setPagarParcelamentoId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({ ...emptyForm });
  const [debitos, setDebitos] = useState([]);

  const [pagarData, setPagarData] = useState({
    data_pagamento: '',
    valor_pago: '',
    conta_id: '',
    categoria_id: '',
    centro_custo_id: '',
  });

  const { data: parcelamentos = [], isLoading } = useQuery({
    queryKey: ['parcelamentos-simples', empresaSelecionada?.id],
    queryFn: async () => {
      const res = await fetch(`/api/parcelamentos-simples?empresa_id=${empresaSelecionada.id}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao buscar parcelamentos');
      return res.json();
    },
    enabled: !!empresaSelecionada?.id,
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['parcelamento-detalhe', expandedId],
    queryFn: async () => {
      const res = await fetch(`/api/parcelamentos-simples/${expandedId}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao buscar detalhes');
      return res.json();
    },
    enabled: !!expandedId,
  });

  const { data: contas = [] } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada,
  });

  const { data: categorias = [] } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada,
  });

  const { data: centrosCusto = [] } = useQuery({
    queryKey: ['centros_custo', empresaSelecionada?.id],
    queryFn: () => base44.entities.CentroCusto.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada,
  });

  const categoryOptions = useMemo(() => {
    if (!categorias.length) return [];
    const catMap = new Map(categorias.map(c => [c.id, c]));
    const childIds = new Set(categorias.filter(c => c.parent_id).map(c => c.parent_id));
    const leaves = categorias.filter(c => !childIds.has(c.id));
    return leaves.map(c => {
      let hierarchy = c.nome;
      let current = c;
      while (current.parent_id && catMap.has(current.parent_id)) {
        current = catMap.get(current.parent_id);
        hierarchy = current.nome + ' > ' + hierarchy;
      }
      return { value: c.id, label: hierarchy };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }, [categorias]);

  const kpis = useMemo(() => {
    const ativos = parcelamentos.filter(p => p.status === 'ativo');
    const totalParcelado = ativos.reduce((s, p) => s + (parseFloat(p.valor_total) || 0), 0);
    const totalPago = parcelamentos.reduce((s, p) => s + (parseFloat(p.total_pago) || 0), 0);
    const saldoPendente = totalParcelado - totalPago;
    const parcelasPendentes = parcelamentos.reduce((s, p) => {
      return s + (parseInt(p.parcelas_pendentes) || 0);
    }, 0);
    return { totalParcelado, totalPago, saldoPendente, parcelasPendentes };
  }, [parcelamentos]);

  const { pagedData: pagedParcelamentos, page, setPage, totalPages, totalItems } = usePagination(parcelamentos, PAGE_SIZE);

  const openAddForm = () => {
    setEditingItem(null);
    setFormData({ ...emptyForm });
    setDebitos([]);
    setShowForm(true);
  };

  const openEditForm = (item) => {
    setEditingItem(item);
    setFormData({
      descricao: item.descricao || '',
      valor_total: String(item.valor_total || ''),
      qtd_parcelas: String(item.qtd_parcelas || ''),
      valor_entrada: String(item.valor_entrada || ''),
      data_entrada: item.data_entrada || '',
      valor_parcela: String(item.valor_parcela || ''),
      data_primeira_parcela: item.data_primeira_parcela || '',
      categoria_id: item.categoria_id ? String(item.categoria_id) : '',
      centro_custo_id: item.centro_custo_id ? String(item.centro_custo_id) : '',
      conta_id: item.conta_id ? String(item.conta_id) : '',
      observacoes: item.observacoes || '',
    });
    const existingDebitos = item.debitos || detailData?.debitos || [];
    setDebitos(existingDebitos.map(d => ({
      id: d.id,
      periodo_apuracao: d.periodo_apuracao || '',
      data_vencimento: d.data_vencimento || '',
      numero_processo: d.numero_processo || '',
      saldo_original: String(d.saldo_original || ''),
      valor_atualizado: String(d.valor_atualizado || ''),
    })));
    setShowForm(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        empresa_id: empresaSelecionada.id,
        descricao: formData.descricao,
        valor_total: parseFloat(formData.valor_total) || 0,
        qtd_parcelas: parseInt(formData.qtd_parcelas) || 0,
        valor_entrada: parseFloat(formData.valor_entrada) || 0,
        data_entrada: formData.data_entrada || null,
        valor_parcela: parseFloat(formData.valor_parcela) || 0,
        data_primeira_parcela: formData.data_primeira_parcela || null,
        categoria_id: formData.categoria_id || null,
        centro_custo_id: formData.centro_custo_id || null,
        conta_id: formData.conta_id || null,
        observacoes: formData.observacoes || null,
        debitos: debitos.map(d => ({
          ...(d.id ? { id: d.id } : {}),
          periodo_apuracao: d.periodo_apuracao || null,
          data_vencimento: d.data_vencimento || null,
          numero_processo: d.numero_processo || null,
          saldo_original: parseFloat(d.saldo_original) || 0,
          valor_atualizado: parseFloat(d.valor_atualizado) || 0,
        })),
      };

      const url = editingItem ? `/api/parcelamentos-simples/${editingItem.id}` : '/api/parcelamentos-simples';
      const method = editingItem ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Erro ao salvar');
      }

      toast.success(editingItem ? 'Parcelamento atualizado' : 'Parcelamento criado');
      queryClient.invalidateQueries({ queryKey: ['parcelamentos-simples'] });
      queryClient.invalidateQueries({ queryKey: ['parcelamento-detalhe'] });
      setShowForm(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteItem) return;
    try {
      const res = await fetch(`/api/parcelamentos-simples/${deleteItem.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Erro ao excluir');
      toast.success('Parcelamento excluído');
      queryClient.invalidateQueries({ queryKey: ['parcelamentos-simples'] });
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      setDeleteItem(null);
      if (expandedId === deleteItem.id) setExpandedId(null);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleCancel = async () => {
    if (!cancelItem) return;
    try {
      const res = await fetch(`/api/parcelamentos-simples/${cancelItem.id}/cancelar`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Erro ao cancelar');
      toast.success('Parcelamento cancelado');
      queryClient.invalidateQueries({ queryKey: ['parcelamentos-simples'] });
      queryClient.invalidateQueries({ queryKey: ['parcelamento-detalhe'] });
      setCancelItem(null);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openPagarModal = (parcela, parcelamentoId) => {
    setPagarParcela(parcela);
    setPagarParcelamentoId(parcelamentoId);
    setPagarData({
      data_pagamento: new Date().toISOString().split('T')[0],
      valor_pago: String(parcela.valor || ''),
      conta_id: '',
      categoria_id: '',
      centro_custo_id: '',
    });
    setShowPagarModal(true);
  };

  const handlePagar = async () => {
    if (!pagarParcela || !pagarParcelamentoId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/parcelamentos-simples/${pagarParcelamentoId}/parcelas/${pagarParcela.id}/pagar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          data_pagamento: pagarData.data_pagamento,
          valor_pago: parseFloat(pagarData.valor_pago) || 0,
          conta_id: pagarData.conta_id || null,
          categoria_id: pagarData.categoria_id || null,
          centro_custo_id: pagarData.centro_custo_id || null,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Erro ao pagar');
      }
      toast.success('Parcela paga com sucesso');
      queryClient.invalidateQueries({ queryKey: ['parcelamentos-simples'] });
      queryClient.invalidateQueries({ queryKey: ['parcelamento-detalhe'] });
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      setShowPagarModal(false);
      setPagarParcela(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEstornar = async (parcelamentoId, parcelaId) => {
    try {
      const res = await fetch(`/api/parcelamentos-simples/${parcelamentoId}/parcelas/${parcelaId}/estornar`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Erro ao estornar');
      toast.success('Pagamento estornado');
      queryClient.invalidateQueries({ queryKey: ['parcelamentos-simples'] });
      queryClient.invalidateQueries({ queryKey: ['parcelamento-detalhe'] });
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const statusBadge = (status) => {
    switch (status) {
      case 'ativo':
        return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Ativo</Badge>;
      case 'cancelado':
        return <Badge className="bg-red-100 text-red-700 hover:bg-red-100">Cancelado</Badge>;
      case 'quitado':
        return <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100">Quitado</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const parcelaStatusBadge = (status) => {
    switch (status) {
      case 'paga':
        return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Paga</Badge>;
      case 'pendente':
        return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Pendente</Badge>;
      case 'cancelada':
        return <Badge className="bg-red-100 text-red-700 hover:bg-red-100">Cancelada</Badge>;
      case 'vencida':
        return <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-100">Vencida</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const addDebito = () => {
    setDebitos(prev => [...prev, { ...emptyDebito }]);
  };

  const removeDebito = (index) => {
    setDebitos(prev => prev.filter((_, i) => i !== index));
  };

  if (!empresaSelecionada) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">Selecione uma empresa para continuar.</p>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-800">Parcelamento Simples</h1>
          <p className="text-slate-500 mt-1">Gerencie seus parcelamentos tributários.</p>
        </div>
        <Button onClick={openAddForm} className="gap-2">
          <Plus className="w-4 h-4" /> Novo Parcelamento
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="border-slate-100 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Total Parcelado</CardTitle>
            <DollarSign className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">{formatCurrency(kpis.totalParcelado)}</div>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Total Pago</CardTitle>
            <DollarSign className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{formatCurrency(kpis.totalPago)}</div>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Saldo Pendente</CardTitle>
            <DollarSign className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{formatCurrency(kpis.saldoPendente)}</div>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Parcelas Pendentes</CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{kpis.parcelasPendentes}</div>
          </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-brand" />
        </div>
      ) : parcelamentos.length === 0 ? (
        <div className="text-center py-12 text-slate-500 bg-white rounded-lg border border-dashed border-slate-300">
          Nenhum parcelamento encontrado. Clique em "Novo Parcelamento" para adicionar.
        </div>
      ) : (
        <div className="space-y-4">
          {pagedParcelamentos.map((p) => {
            const isExpanded = expandedId === p.id;
            const qtd = parseInt(p.qtd_parcelas) || 0;
            const pagas = parseInt(p.parcelas_pagas) || 0;
            const progress = qtd > 0 ? (pagas / qtd) * 100 : 0;

            return (
              <Card key={p.id} className="border-slate-100 shadow-sm cursor-pointer hover:border-slate-200 transition-colors" onClick={() => setExpandedId(isExpanded ? null : p.id)}>
                <CardContent className="p-4">
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-3">
                    <div className="flex-1 space-y-2">
                      <div className="flex items-center gap-3">
                        <h3 className="text-lg font-semibold text-slate-800">{p.descricao || 'Sem descrição'}</h3>
                        {statusBadge(p.status)}
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-1 text-sm text-slate-600">
                        <div>
                          <span className="text-slate-400">Valor total:</span>{' '}
                          <span className="font-medium">{formatCurrency(p.valor_total)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Parcelas:</span>{' '}
                          <span className="font-medium">{qtd}</span>
                        </div>
                        <div>
                          <span className="text-slate-400">Valor parcela:</span>{' '}
                          <span className="font-medium">{formatCurrency(p.valor_parcela)}</span>
                        </div>
                        {p.proxima_parcela && (
                          <div>
                            <span className="text-slate-400">Próxima:</span>{' '}
                            <span className="font-medium">{formatDate(p.proxima_parcela)}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-3 max-w-md">
                        <Progress value={progress} className="h-2 flex-1" />
                        <span className="text-xs text-slate-500 whitespace-nowrap">{pagas}/{qtd} pagas</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditForm(p)} title="Editar">
                        <Pencil className="w-4 h-4" />
                      </Button>
                      {p.status === 'ativo' && (
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-amber-600 hover:text-amber-700" onClick={() => setCancelItem(p)} title="Cancelar">
                          <Ban className="w-4 h-4" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-600" onClick={() => setDeleteItem(p)} title="Excluir">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t" onClick={(e) => e.stopPropagation()}>
                      {detailLoading ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader2 className="w-5 h-5 animate-spin text-brand" />
                        </div>
                      ) : detailData ? (
                        <Tabs defaultValue="parcelas" className="w-full">
                          <TabsList>
                            <TabsTrigger value="debitos">Débitos</TabsTrigger>
                            <TabsTrigger value="parcelas">Parcelas</TabsTrigger>
                          </TabsList>
                          <TabsContent value="debitos">
                            {(detailData.debitos || []).length === 0 ? (
                              <p className="text-sm text-slate-500 py-4">Nenhum débito vinculado.</p>
                            ) : (
                              <div className="overflow-x-auto">
                                <Table>
                                  <TableHeader>
                                    <TableRow>
                                      <TableHead>Período Apuração</TableHead>
                                      <TableHead>Vencimento</TableHead>
                                      <TableHead className="text-right">Saldo Original</TableHead>
                                      <TableHead className="text-right">Valor Atualizado</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {(detailData.debitos || []).map((d, idx) => (
                                      <TableRow key={d.id || idx}>
                                        <TableCell>{d.periodo_apuracao || '-'}</TableCell>
                                        <TableCell>{formatDate(d.data_vencimento)}</TableCell>
                                        <TableCell className="text-right">{formatCurrency(d.saldo_original)}</TableCell>
                                        <TableCell className="text-right">{formatCurrency(d.valor_atualizado)}</TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              </div>
                            )}
                          </TabsContent>
                          <TabsContent value="parcelas">
                            {(detailData.parcelas || []).length === 0 ? (
                              <p className="text-sm text-slate-500 py-4">Nenhuma parcela encontrada.</p>
                            ) : (
                              <div className="overflow-x-auto">
                                <Table>
                                  <TableHeader>
                                    <TableRow>
                                      <TableHead>Nº</TableHead>
                                      <TableHead>Tipo</TableHead>
                                      <TableHead>Vencimento</TableHead>
                                      <TableHead className="text-right">Valor</TableHead>
                                      <TableHead>Status</TableHead>
                                      <TableHead>Dt. Pagamento</TableHead>
                                      <TableHead className="text-right">Valor Pago</TableHead>
                                      <TableHead className="text-center">Ações</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {(detailData.parcelas || []).map((parcela) => (
                                      <TableRow key={parcela.id}>
                                        <TableCell>{parcela.numero}</TableCell>
                                        <TableCell>{parcela.tipo === 'entrada' ? 'Entrada' : 'Parcela'}</TableCell>
                                        <TableCell>{formatDate(parcela.data_vencimento)}</TableCell>
                                        <TableCell className="text-right">{formatCurrency(parcela.valor)}</TableCell>
                                        <TableCell>{parcelaStatusBadge(parcela.status)}</TableCell>
                                        <TableCell>{formatDate(parcela.data_pagamento)}</TableCell>
                                        <TableCell className="text-right">{parcela.valor_pago ? formatCurrency(parcela.valor_pago) : '-'}</TableCell>
                                        <TableCell>
                                          <div className="flex items-center justify-center gap-1">
                                            {parcela.status === 'pendente' && (
                                              <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-7 text-emerald-600 hover:text-emerald-700 text-xs"
                                                onClick={() => openPagarModal(parcela, p.id)}
                                              >
                                                <DollarSign className="w-3 h-3 mr-1" /> Pagar
                                              </Button>
                                            )}
                                            {parcela.status === 'pago' && (
                                              <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-7 text-amber-600 hover:text-amber-700 text-xs"
                                                onClick={() => handleEstornar(p.id, parcela.id)}
                                              >
                                                <RotateCcw className="w-3 h-3 mr-1" /> Despagar
                                              </Button>
                                            )}
                                          </div>
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              </div>
                            )}
                          </TabsContent>
                        </Tabs>
                      ) : null}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
          <PaginationBar page={page} totalPages={totalPages} totalItems={totalItems} pageSize={PAGE_SIZE} onPageChange={setPage} className="mt-2" />
        </div>
      )}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Editar Parcelamento' : 'Novo Parcelamento'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input
                value={formData.descricao}
                onChange={(e) => setFormData(prev => ({ ...prev, descricao: e.target.value }))}
                placeholder="Ex: Parcelamento ICMS 2024"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Valor Total</Label>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={formatCurrencyInput(formData.valor_total)}
                  onChange={(e) => handleCurrencyChange(e, 'valor_total', setFormData)}
                  placeholder="0,00"
                />
              </div>
              <div className="space-y-2">
                <Label>Qtd Parcelas</Label>
                <Input
                  type="number"
                  value={formData.qtd_parcelas}
                  onChange={(e) => setFormData(prev => ({ ...prev, qtd_parcelas: e.target.value }))}
                  placeholder="12"
                />
              </div>
              <div className="space-y-2">
                <Label>Valor Parcela</Label>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={formatCurrencyInput(formData.valor_parcela)}
                  onChange={(e) => handleCurrencyChange(e, 'valor_parcela', setFormData)}
                  placeholder="0,00"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Valor Entrada</Label>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={formatCurrencyInput(formData.valor_entrada)}
                  onChange={(e) => handleCurrencyChange(e, 'valor_entrada', setFormData)}
                  placeholder="0,00"
                />
              </div>
              {parseFloat(formData.valor_entrada) > 0 && (
                <div className="space-y-2">
                  <Label>Data Entrada</Label>
                  <Input
                    type="date"
                    value={formData.data_entrada}
                    onChange={(e) => setFormData(prev => ({ ...prev, data_entrada: e.target.value }))}
                  />
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label>Data Primeira Parcela</Label>
              <Input
                type="date"
                value={formData.data_primeira_parcela}
                onChange={(e) => setFormData(prev => ({ ...prev, data_primeira_parcela: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Categoria</Label>
                <Select value={formData.categoria_id} onValueChange={(v) => setFormData(prev => ({ ...prev, categoria_id: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nenhuma">Nenhuma</SelectItem>
                    {categoryOptions.map(opt => (
                      <SelectItem key={opt.value} value={String(opt.value)}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Centro de Custo</Label>
                <Select value={formData.centro_custo_id} onValueChange={(v) => setFormData(prev => ({ ...prev, centro_custo_id: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nenhum">Nenhum</SelectItem>
                    {centrosCusto.filter(c => c.ativo !== false).map(c => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Conta</Label>
                <Select value={formData.conta_id} onValueChange={(v) => setFormData(prev => ({ ...prev, conta_id: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nenhuma">Nenhuma</SelectItem>
                    {contas.filter(c => c.ativa !== false).map(c => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Observações</Label>
              <Textarea
                value={formData.observacoes}
                onChange={(e) => setFormData(prev => ({ ...prev, observacoes: e.target.value }))}
                rows={3}
              />
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <Label className="text-base font-semibold">Débitos</Label>
                <Button type="button" variant="outline" size="sm" onClick={addDebito} className="gap-1">
                  <Plus className="w-3 h-3" /> Adicionar Débito
                </Button>
              </div>
              {debitos.length > 0 && (
                <div className="overflow-x-auto border rounded-lg">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Período Apuração</TableHead>
                        <TableHead>Vencimento</TableHead>
                        <TableHead>Nº Processo</TableHead>
                        <TableHead>Saldo Original</TableHead>
                        <TableHead>Valor Atualizado</TableHead>
                        <TableHead className="w-10"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {debitos.map((d, idx) => (
                        <TableRow key={idx}>
                          <TableCell>
                            <Input
                              value={d.periodo_apuracao}
                              onChange={(e) => setDebitos(prev => prev.map((item, i) => i === idx ? { ...item, periodo_apuracao: e.target.value } : item))}
                              placeholder="01/2024"
                              className="h-8"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="date"
                              value={d.data_vencimento}
                              onChange={(e) => setDebitos(prev => prev.map((item, i) => i === idx ? { ...item, data_vencimento: e.target.value } : item))}
                              className="h-8"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              value={d.numero_processo}
                              onChange={(e) => setDebitos(prev => prev.map((item, i) => i === idx ? { ...item, numero_processo: e.target.value } : item))}
                              placeholder="Nº processo"
                              className="h-8"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="text"
                              inputMode="numeric"
                              value={formatCurrencyInput(d.saldo_original)}
                              onChange={(e) => handleCurrencyChangeArray(e, idx, 'saldo_original', setDebitos)}
                              placeholder="0,00"
                              className="h-8"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="text"
                              inputMode="numeric"
                              value={formatCurrencyInput(d.valor_atualizado)}
                              onChange={(e) => handleCurrencyChangeArray(e, idx, 'valor_atualizado', setDebitos)}
                              placeholder="0,00"
                              className="h-8"
                            />
                          </TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => removeDebito(idx)}>
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving || !formData.descricao}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {editingItem ? 'Salvar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showPagarModal} onOpenChange={setShowPagarModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pagar Parcela</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {pagarParcela && (
              <div className="bg-slate-50 rounded-lg p-3 text-sm space-y-1">
                <p>Parcela nº <strong>{pagarParcela.numero}</strong></p>
                <p>Valor: <strong>{formatCurrency(pagarParcela.valor)}</strong></p>
              </div>
            )}
            <div className="space-y-2">
              <Label>Data de Pagamento</Label>
              <Input
                type="date"
                value={pagarData.data_pagamento}
                onChange={(e) => setPagarData(prev => ({ ...prev, data_pagamento: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Valor Pago</Label>
              <Input
                type="text"
                inputMode="numeric"
                value={formatCurrencyInput(pagarData.valor_pago)}
                onChange={(e) => handleCurrencyChange(e, 'valor_pago', setPagarData)}
                placeholder="0,00"
              />
            </div>
            <div className="space-y-2">
              <Label>Conta</Label>
              <Select value={pagarData.conta_id} onValueChange={(v) => setPagarData(prev => ({ ...prev, conta_id: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a conta" />
                </SelectTrigger>
                <SelectContent>
                  {contas.filter(c => c.ativa !== false).map(c => {
                    const tipoLabel = { corrente: 'Conta Corrente', poupanca: 'Poupança', caixa: 'Caixa', carteira_digital: 'Carteira Digital', investimento: 'Investimento' }[c.tipo] || c.tipo || '';
                    return <SelectItem key={c.id} value={String(c.id)}>{c.nome}{tipoLabel ? ` - ${tipoLabel}` : ''}</SelectItem>;
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Categoria (opcional)</Label>
              <SearchableSelect
                value={pagarData.categoria_id}
                onValueChange={(v) => setPagarData(prev => ({ ...prev, categoria_id: v }))}
                options={[{ value: 'nenhuma', label: 'Nenhuma' }, ...categoryOptions.map(opt => ({ value: String(opt.value), label: opt.label }))]}
                placeholder="Selecione a categoria"
              />
            </div>
            <div className="space-y-2">
              <Label>Centro de Custo (opcional)</Label>
              <Select value={pagarData.centro_custo_id} onValueChange={(v) => setPagarData(prev => ({ ...prev, centro_custo_id: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhum">Nenhum</SelectItem>
                  {centrosCusto.filter(c => c.ativo !== false).map(c => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPagarModal(false)}>Cancelar</Button>
            <Button onClick={handlePagar} disabled={saving || !pagarData.conta_id || !pagarData.data_pagamento} className="bg-emerald-600 hover:bg-emerald-700">
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Confirmar Pagamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!cancelItem} onOpenChange={(open) => !open && setCancelItem(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar Parcelamento</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja cancelar este parcelamento? As parcelas já pagas serão mantidas, mas as parcelas pendentes serão canceladas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancel} className="bg-amber-600 hover:bg-amber-700">
              Cancelar Parcelamento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteItem} onOpenChange={(open) => !open && setDeleteItem(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Parcelamento</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir este parcelamento? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
