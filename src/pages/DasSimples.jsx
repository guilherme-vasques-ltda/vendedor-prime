import React, { useState, useMemo } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, DollarSign, TrendingUp, Percent, Clock, Loader2, CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';

const MESES = ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const formatCurrency = (value) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);
};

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

export default function DasSimples() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();

  const [anoFilter, setAnoFilter] = useState(String(new Date().getFullYear()));
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [showPagarModal, setShowPagarModal] = useState(false);
  const [pagarItem, setPagarItem] = useState(null);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    mes: '', ano: '', valor_das: '', status: 'pendente', observacoes: ''
  });

  const [pagarData, setPagarData] = useState({
    conta_id: '', data_pagamento: '', categoria_id: ''
  });

  const { data: response, isLoading } = useQuery({
    queryKey: ['das-simples', empresaSelecionada?.id, anoFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ empresa_id: empresaSelecionada.id });
      if (anoFilter && anoFilter !== 'todos') params.append('ano', anoFilter);
      const res = await fetch(`/api/das-simples?${params}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao buscar dados');
      return res.json();
    },
    enabled: !!empresaSelecionada?.id,
  });

  const rows = response?.rows || [];
  const kpis = response?.kpis || {};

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

  const openAddForm = () => {
    setEditingItem(null);
    setFormData({
      mes: String(new Date().getMonth() + 1),
      ano: String(new Date().getFullYear()),
      valor_das: '',
      status: 'pendente',
      observacoes: ''
    });
    setShowForm(true);
  };

  const openEditForm = (item) => {
    setEditingItem(item);
    setFormData({
      mes: String(item.mes),
      ano: String(item.ano),
      valor_das: String(item.valor_das || ''),
      status: item.status || 'pendente',
      observacoes: item.observacoes || ''
    });
    setShowForm(true);
  };

  const handleGerarAno = async () => {
    if (!anoFilter || anoFilter === 'todos') {
      toast.error('Selecione um ano específico para gerar os meses.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/das-simples/auto-gerar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ empresa_id: empresaSelecionada.id, ano: parseInt(anoFilter) }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Erro ao gerar meses');
      }
      const data = await res.json();
      if (data.created > 0) {
        toast.success(`${data.created} meses criados para ${anoFilter}`);
      } else if (data.updated > 0) {
        toast.success(`Faturamento atualizado para ${data.updated} meses de ${anoFilter}`);
      } else {
        toast.info('Todos os meses já estão criados e atualizados.');
      }
      queryClient.invalidateQueries({ queryKey: ['das-simples'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        empresa_id: empresaSelecionada.id,
        mes: parseInt(formData.mes),
        ano: parseInt(formData.ano),
        valor_das: parseFloat(formData.valor_das) || 0,
        status: formData.status,
        observacoes: formData.observacoes || null,
      };

      const url = editingItem ? `/api/das-simples/${editingItem.id}` : '/api/das-simples';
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

      toast.success(editingItem ? 'Registro atualizado' : 'Registro criado');
      queryClient.invalidateQueries({ queryKey: ['das-simples'] });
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
      const res = await fetch(`/api/das-simples/${deleteItem.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Erro ao excluir');
      toast.success('Registro excluído');
      queryClient.invalidateQueries({ queryKey: ['das-simples'] });
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      setDeleteItem(null);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openPagarModal = (item) => {
    setPagarItem(item);
    setPagarData({ conta_id: '', data_pagamento: new Date().toISOString().split('T')[0], categoria_id: '' });
    setShowPagarModal(true);
  };

  const handlePagar = async () => {
    if (!pagarItem) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/das-simples/${pagarItem.id}/pagar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(pagarData),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Erro ao pagar');
      }
      toast.success('DAS pago e lançamento criado');
      queryClient.invalidateQueries({ queryKey: ['das-simples'] });
      queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      setShowPagarModal(false);
      setPagarItem(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const statusBadge = (status) => {
    switch (status) {
      case 'pago':
        return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Pago</Badge>;
      case 'pendente':
        return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Pendente</Badge>;
      case 'parcelado':
        return <Badge className="bg-red-100 text-red-700 hover:bg-red-100">Parcelado</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const currentYear = new Date().getFullYear();
  const years = [];
  for (let y = currentYear + 1; y >= currentYear - 5; y--) {
    years.push(y);
  }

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
          <h1 className="text-2xl font-bold tracking-tight text-slate-800">DAS Simples Nacional</h1>
          <p className="text-slate-500 mt-1">Controle de faturamento e DAS mensal.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center border rounded-lg overflow-hidden">
            <Button
              variant="ghost"
              size="sm"
              className="rounded-none px-2 h-9"
              onClick={() => setAnoFilter(anoFilter === 'todos' ? String(new Date().getFullYear()) : String(parseInt(anoFilter) - 1))}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              variant={anoFilter === 'todos' ? 'secondary' : 'ghost'}
              size="sm"
              className="rounded-none px-3 h-9 text-xs font-medium"
              onClick={() => setAnoFilter('todos')}
            >
              Todos
            </Button>
            <span className="px-3 text-sm font-semibold min-w-[52px] text-center">{anoFilter === 'todos' ? '—' : anoFilter}</span>
            <Button
              variant="ghost"
              size="sm"
              className="rounded-none px-2 h-9"
              onClick={() => setAnoFilter(anoFilter === 'todos' ? String(new Date().getFullYear()) : String(parseInt(anoFilter) + 1))}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <Button variant="outline" onClick={handleGerarAno} disabled={saving || !anoFilter || anoFilter === 'todos'} className="gap-2">
            <CalendarPlus className="w-4 h-4" /> Gerar Ano
          </Button>
          <Button onClick={openAddForm} className="gap-2">
            <Plus className="w-4 h-4" /> Novo Mês
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="border-slate-100 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Faturamento no Ano</CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">{formatCurrency(kpis.total_faturamento_ano)}</div>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">DAS no Ano</CardTitle>
            <DollarSign className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{formatCurrency(kpis.total_das_ano)}</div>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">% Médio DAS</CardTitle>
            <Percent className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{kpis.perc_medio_ano || '0.00'}%</div>
          </CardContent>
        </Card>
        <Card className="border-slate-100 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Pendentes</CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{kpis.pendentes || 0}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-brand" />
            </div>
          ) : rows.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              Nenhum registro encontrado. Clique em "Novo Mês" para adicionar.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mês</TableHead>
                    <TableHead>Ano</TableHead>
                    <TableHead className="text-right">Faturamento</TableHead>
                    <TableHead className="text-right">DAS</TableHead>
                    <TableHead className="text-right">% DAS</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-center">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-medium">{MESES[row.mes]}</TableCell>
                      <TableCell>{row.ano}</TableCell>
                      <TableCell className="text-right">{formatCurrency(row.faturamento)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(row.valor_das)}</TableCell>
                      <TableCell className="text-right">{row.perc_das}%</TableCell>
                      <TableCell>{statusBadge(row.status)}</TableCell>
                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditForm(row)}>
                            <Pencil className="w-4 h-4" />
                          </Button>
                          {row.status !== 'pago' && (
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-emerald-600 hover:text-emerald-700" onClick={() => openPagarModal(row)}>
                              <DollarSign className="w-4 h-4" />
                            </Button>
                          )}
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-600" onClick={() => setDeleteItem(row)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Editar Registro' : 'Novo Registro DAS'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Mês</Label>
                <Select value={formData.mes} onValueChange={(v) => setFormData(prev => ({ ...prev, mes: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Mês" />
                  </SelectTrigger>
                  <SelectContent>
                    {MESES.slice(1).map((m, i) => (
                      <SelectItem key={i + 1} value={String(i + 1)}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Ano</Label>
                <Input
                  type="number"
                  value={formData.ano}
                  onChange={(e) => setFormData(prev => ({ ...prev, ano: e.target.value }))}
                />
              </div>
            </div>
            {editingItem && parseFloat(editingItem.faturamento) > 0 && (
              <div className="space-y-2">
                <Label className="text-slate-500">Faturamento (NF-e) — calculado automaticamente</Label>
                <div className="bg-slate-50 rounded-md border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700">
                  {formatCurrency(editingItem.faturamento)}
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label>Valor DAS</Label>
              <Input
                type="text"
                inputMode="numeric"
                value={formatCurrencyInput(formData.valor_das)}
                onChange={(e) => handleCurrencyChange(e, 'valor_das', setFormData)}
                placeholder="0,00"
              />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={formData.status} onValueChange={(v) => setFormData(prev => ({ ...prev, status: v }))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pendente">Pendente</SelectItem>
                  <SelectItem value="pago">Pago</SelectItem>
                  <SelectItem value="parcelado">Parcelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Observações</Label>
              <Textarea
                value={formData.observacoes}
                onChange={(e) => setFormData(prev => ({ ...prev, observacoes: e.target.value }))}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving || !formData.mes || !formData.ano}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {editingItem ? 'Salvar' : 'Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showPagarModal} onOpenChange={setShowPagarModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pagar DAS - {pagarItem ? `${MESES[pagarItem.mes]}/${pagarItem.ano}` : ''}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {pagarItem && (
              <div className="bg-slate-50 rounded-lg p-3 text-sm">
                <p>Valor DAS: <strong>{formatCurrency(pagarItem.valor_das)}</strong></p>
              </div>
            )}
            <div className="space-y-2">
              <Label>Conta</Label>
              <Select value={pagarData.conta_id} onValueChange={(v) => setPagarData(prev => ({ ...prev, conta_id: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a conta" />
                </SelectTrigger>
                <SelectContent>
                  {contas.filter(c => c.ativa !== false).map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Data de Pagamento</Label>
              <Input
                type="date"
                value={pagarData.data_pagamento}
                onChange={(e) => setPagarData(prev => ({ ...prev, data_pagamento: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Categoria (opcional)</Label>
              <Select value={pagarData.categoria_id} onValueChange={(v) => setPagarData(prev => ({ ...prev, categoria_id: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhuma">Nenhuma</SelectItem>
                  {categoryOptions.map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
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

      <AlertDialog open={!!deleteItem} onOpenChange={(open) => !open && setDeleteItem(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Registro</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o registro de {deleteItem ? `${MESES[deleteItem.mes]}/${deleteItem.ano}` : ''}?
              {deleteItem?.lancamento_id && ' O lançamento vinculado também será excluído.'}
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
