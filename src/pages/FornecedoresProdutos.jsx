import React, { useState, useEffect, useCallback } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Search, Plus, Pencil, Trash2, Building2, AlertTriangle, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Loader2, Tags, Download, Package } from 'lucide-react';

const PAGE_SIZE = 50;

const ESTADOS = ['AC','AL','AM','AP','BA','CE','DF','ES','GO','MA','MG','MS','MT','PA','PB','PE','PI','PR','RJ','RN','RO','RR','RS','SC','SE','SP','TO'];

const TIPOS_FORNECEDOR = [
  'Mercadoria para Revenda',
  'Suprimentos',
  'Uso e Consumo',
  'Fullfilment',
  'Serviços',
  'Compra de Ativos',
  'Outras Compras',
  'A Padronizar',
];

const TIPO_COLORS = {
  'Mercadoria para Revenda': 'bg-blue-100 text-blue-700',
  'Suprimentos': 'bg-purple-100 text-purple-700',
  'Uso e Consumo': 'bg-teal-100 text-teal-700',
  'Fullfilment': 'bg-indigo-100 text-indigo-700',
  'Serviços': 'bg-cyan-100 text-cyan-700',
  'Compra de Ativos': 'bg-orange-100 text-orange-700',
  'Outras Compras': 'bg-gray-100 text-gray-700',
  'A Padronizar': 'bg-amber-100 text-amber-700',
};

const emptyForm = {
  cnpj: '',
  razao_social: '',
  nome_fantasia: '',
  ie: '',
  estado: '',
  pais: 'Brasil',
  tipo: 'A Padronizar',
  ativo: true,
};

function formatCNPJ(cnpj) {
  if (!cnpj) return '';
  if (/^\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}$/.test(cnpj)) return cnpj;
  if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(cnpj)) return cnpj;
  const digits = cnpj.replace(/\D/g, '');
  if (digits.length >= 12 && digits.length <= 14) {
    const padded = digits.padStart(14, '0');
    return padded.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
  if (digits.length >= 9 && digits.length <= 11) {
    const padded = digits.padStart(11, '0');
    return padded.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  }
  return cnpj;
}

function stripCNPJ(cnpj) {
  return (cnpj || '').replace(/\D/g, '');
}

const SORTABLE_COLS = {
  cnpj: 'cnpj',
  razao_social: 'razao_social',
  nome_fantasia: 'nome_fantasia',
};

export default function FornecedoresProdutos() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterType, setFilterType] = useState('todos');
  const [filterTipo, setFilterTipo] = useState('todos');
  const [formData, setFormData] = useState(emptyForm);
  const [page, setPage] = useState(1);
  const [sortCol, setSortCol] = useState('razao_social');
  const [sortDir, setSortDir] = useState('asc');

  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showBulkTipo, setShowBulkTipo] = useState(false);
  const [bulkTipo, setBulkTipo] = useState('');
  const [bulkLoading, setBulkLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(searchTerm); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => { setPage(1); }, [filterType, filterTipo]);

  const buildParams = useCallback(() => {
    const params = { empresa_id: empresaSelecionada?.id };
    if (filterType === 'ativos') params.ativo = 'true';
    else if (filterType === 'inativos') params.ativo = 'false';
    if (filterTipo !== 'todos') {
      params.tipo = filterTipo === 'a_padronizar' ? 'A Padronizar' : filterTipo;
    }
    return params;
  }, [empresaSelecionada?.id, filterType, filterTipo]);

  const sortParam = sortDir === 'desc' ? `-${sortCol}` : sortCol;

  const { data: queryResult, isLoading } = useQuery({
    queryKey: ['fornecedores_mp', empresaSelecionada?.id, page, sortParam, debouncedSearch, filterType, filterTipo],
    queryFn: () => base44.entities.Fornecedor_MP.paginate(
      buildParams(),
      { page, pageSize: PAGE_SIZE, sort: sortParam, search: debouncedSearch || undefined, searchFields: debouncedSearch ? 'razao_social,nome_fantasia,cnpj' : undefined }
    ),
    enabled: !!empresaSelecionada,
    keepPreviousData: true,
  });

  const fornecedores = queryResult?.data || [];
  const totalRecords = queryResult?.total || 0;
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));

  const { data: allStats } = useQuery({
    queryKey: ['fornecedores_mp_stats', empresaSelecionada?.id],
    queryFn: async () => {
      const all = await base44.entities.Fornecedor_MP.filter({ empresa_id: empresaSelecionada?.id });
      return {
        total: all.length,
        ativos: all.filter(f => f.ativo !== false).length,
        aPadronizar: all.filter(f => !f.tipo || f.tipo === 'A Padronizar' || f.tipo === 'Nacional').length,
        revenda: all.filter(f => f.tipo === 'Mercadoria para Revenda').length,
      };
    },
    enabled: !!empresaSelecionada,
  });

  const totalFornecedores = allStats?.total || 0;
  const totalAtivos = allStats?.ativos || 0;
  const totalAPadronizar = allStats?.aPadronizar || 0;
  const totalRevenda = allStats?.revenda || 0;

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Fornecedor_MP.create({ ...data, empresa_id: empresaSelecionada.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fornecedores_mp'] });
      queryClient.invalidateQueries({ queryKey: ['fornecedores_mp_stats'] });
      closeForm();
      toast.success('Fornecedor criado com sucesso');
    },
    onError: (err) => toast.error('Erro ao criar: ' + err.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Fornecedor_MP.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fornecedores_mp'] });
      queryClient.invalidateQueries({ queryKey: ['fornecedores_mp_stats'] });
      closeForm();
      toast.success('Fornecedor atualizado com sucesso');
    },
    onError: (err) => toast.error('Erro ao atualizar: ' + err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Fornecedor_MP.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fornecedores_mp'] });
      queryClient.invalidateQueries({ queryKey: ['fornecedores_mp_stats'] });
      setDeleteItem(null);
      toast.success('Fornecedor excluído com sucesso');
    },
    onError: (err) => toast.error('Erro ao excluir: ' + err.message),
  });

  const closeForm = () => { setShowForm(false); setEditingItem(null); setFormData(emptyForm); };
  const openCreate = () => { setEditingItem(null); setFormData(emptyForm); setShowForm(true); };
  const openEdit = (item) => {
    setEditingItem(item);
    setFormData({
      cnpj: item.cnpj || '',
      razao_social: item.razao_social || '',
      nome_fantasia: item.nome_fantasia || '',
      ie: item.ie || '',
      estado: item.estado || '',
      pais: item.pais || 'Brasil',
      tipo: item.tipo || 'A Padronizar',
      ativo: item.ativo !== undefined ? item.ativo : true,
    });
    setShowForm(true);
  };

  const handleSave = () => {
    let cnpjDigits = stripCNPJ(formData.cnpj);
    if (cnpjDigits.length >= 12 && cnpjDigits.length <= 14) {
      cnpjDigits = cnpjDigits.padStart(14, '0');
    } else if (cnpjDigits.length >= 9 && cnpjDigits.length <= 11) {
      cnpjDigits = cnpjDigits.padStart(11, '0');
    } else {
      toast.error('CPF/CNPJ inválido.');
      return;
    }
    if (!formData.razao_social.trim()) {
      toast.error('Razão Social é obrigatória.');
      return;
    }
    const formattedCnpj = formatCNPJ(cnpjDigits);
    const payload = { ...formData, cnpj: formattedCnpj };
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const toggleSort = (col) => {
    if (sortCol === col) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortCol(col);
      setSortDir('asc');
    }
    setPage(1);
  };

  const SortIcon = ({ col }) => {
    if (sortCol !== col) return <ChevronUp className="w-3 h-3 text-slate-300" />;
    return sortDir === 'asc'
      ? <ChevronUp className="w-3 h-3 text-brand" />
      : <ChevronDown className="w-3 h-3 text-brand" />;
  };

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === fornecedores.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(fornecedores.map(f => f.id)));
    }
  };

  const handleBulkTipo = async () => {
    if (!bulkTipo || selectedIds.size === 0) return;
    setBulkLoading(true);
    try {
      const ids = Array.from(selectedIds);
      await Promise.all(ids.map(id =>
        base44.entities.Fornecedor_MP.update(id, { tipo: bulkTipo })
      ));
      queryClient.invalidateQueries({ queryKey: ['fornecedores_mp'] });
      queryClient.invalidateQueries({ queryKey: ['fornecedores_mp_stats'] });
      toast.success(`${ids.length} fornecedor(es) atualizado(s) para "${bulkTipo}"`);
      setSelectedIds(new Set());
      setShowBulkTipo(false);
      setBulkTipo('');
    } catch (err) {
      toast.error('Erro ao atualizar: ' + err.message);
    } finally {
      setBulkLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      const all = await base44.entities.Fornecedor_MP.filter({ empresa_id: empresaSelecionada?.id });
      const headers = ['CNPJ', 'Razão Social', 'Nome Fantasia', 'Categoria', 'IE', 'UF', 'País', 'Status'];
      const rows = all.map(f => [
        formatCNPJ(f.cnpj),
        f.razao_social || '',
        f.nome_fantasia || '',
        f.tipo || 'A Padronizar',
        f.ie || '',
        f.estado || '',
        f.pais || '',
        f.ativo !== false ? 'Ativo' : 'Inativo',
      ]);
      const csvContent = [headers, ...rows]
        .map(row => row.map(cell => `"${(cell || '').replace(/"/g, '""')}"`).join(';'))
        .join('\n');
      const BOM = '\uFEFF';
      const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fornecedores_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`${all.length} fornecedores exportados`);
    } catch (err) {
      toast.error('Erro ao exportar: ' + err.message);
    }
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const allSelected = fornecedores.length > 0 && selectedIds.size === fornecedores.length;

  return (
    <div className="p-6 lg:p-8">
      <div className="flex flex-col gap-6 mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Fornecedores</h1>
            <p className="text-slate-500 mt-1">Gerencie os fornecedores de produtos</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleExport}>
              <Download className="w-4 h-4 mr-2" />
              Exportar
            </Button>
            <Button onClick={openCreate} className="bg-brand hover:bg-brand-hover text-white">
              <Plus className="w-4 h-4 mr-2" />
              Adicionar Fornecedor
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-slate-100"><Building2 className="w-5 h-5 text-slate-600" /></div>
            <div>
              <p className="text-sm text-slate-500">Total Fornecedores</p>
              <p className="text-2xl font-bold text-slate-800">{totalFornecedores}</p>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-green-100"><Building2 className="w-5 h-5 text-green-600" /></div>
            <div>
              <p className="text-sm text-slate-500">Ativos</p>
              <p className="text-2xl font-bold text-green-600">{totalAtivos}</p>
            </div>
          </div>
          <div
            className={`bg-white rounded-xl border p-4 flex items-center gap-4 cursor-pointer transition-all ${
              filterTipo === 'Mercadoria para Revenda' ? 'border-blue-400 ring-2 ring-blue-200' : 'border-slate-200 hover:border-blue-300'
            }`}
            onClick={() => setFilterTipo(filterTipo === 'Mercadoria para Revenda' ? 'todos' : 'Mercadoria para Revenda')}
          >
            <div className="p-3 rounded-lg bg-blue-100"><Package className="w-5 h-5 text-blue-600" /></div>
            <div>
              <p className="text-sm text-slate-500">Mercadoria p/ Revenda</p>
              <p className="text-2xl font-bold text-blue-600">{totalRevenda}</p>
            </div>
          </div>
          <div
            className={`bg-white rounded-xl border p-4 flex items-center gap-4 cursor-pointer transition-all ${
              filterTipo === 'a_padronizar' ? 'border-amber-400 ring-2 ring-amber-200' : 'border-slate-200 hover:border-amber-300'
            }`}
            onClick={() => setFilterTipo(filterTipo === 'a_padronizar' ? 'todos' : 'a_padronizar')}
          >
            <div className="p-3 rounded-lg bg-amber-100"><AlertTriangle className="w-5 h-5 text-amber-600" /></div>
            <div>
              <p className="text-sm text-slate-500">A Padronizar</p>
              <p className="text-2xl font-bold text-amber-600">{totalAPadronizar}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex gap-2 flex-wrap items-center">
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              {['todos', 'ativos', 'inativos'].map(ft => (
                <button key={ft} onClick={() => setFilterType(ft)}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                    filterType === ft ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {ft === 'todos' ? 'Todos' : ft === 'ativos' ? 'Ativos' : 'Inativos'}
                </button>
              ))}
            </div>
            <Select value={filterTipo} onValueChange={(v) => setFilterTipo(v)}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Filtrar por tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os tipos</SelectItem>
                {TIPOS_FORNECEDOR.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>

            {selectedIds.size > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => { setBulkTipo(''); setShowBulkTipo(true); }}
                className="border-amber-300 text-amber-700 hover:bg-amber-50"
              >
                <Tags className="w-4 h-4 mr-1" />
                Categorizar {selectedIds.size} selecionado(s)
              </Button>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por razão social, CNPJ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="px-3 py-3 w-10">
                  <Checkbox checked={allSelected} onCheckedChange={toggleSelectAll} />
                </th>
                {[
                  { key: 'cnpj', label: 'CNPJ' },
                  { key: 'razao_social', label: 'Razão Social' },
                  { key: 'nome_fantasia', label: 'Nome Fantasia' },
                ].map(({ key, label }) => (
                  <th key={key}
                    className="text-left px-4 py-3 text-sm font-medium text-slate-600 cursor-pointer select-none hover:text-slate-900"
                    onClick={() => toggleSort(key)}
                  >
                    <div className="flex items-center gap-1">
                      {label}
                      <SortIcon col={key} />
                    </div>
                  </th>
                ))}
                <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">Categoria</th>
                <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">UF</th>
                <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">Status</th>
                <th className="text-right px-4 py-3 text-sm font-medium text-slate-600">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={8} className="text-center py-8 text-slate-400"><Loader2 className="w-5 h-5 animate-spin inline mr-2" />Carregando...</td></tr>
              ) : fornecedores.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-8 text-slate-400">Nenhum fornecedor encontrado</td></tr>
              ) : (
                fornecedores.map(item => {
                  const tipo = item.tipo || 'A Padronizar';
                  const displayTipo = tipo === 'Nacional' ? 'A Padronizar' : tipo;
                  const colorClass = TIPO_COLORS[displayTipo] || 'bg-slate-100 text-slate-700';
                  return (
                    <tr key={item.id} className={`border-b border-slate-100 hover:bg-slate-50 transition-colors ${selectedIds.has(item.id) ? 'bg-blue-50/50' : ''}`}>
                      <td className="px-3 py-3">
                        <Checkbox checked={selectedIds.has(item.id)} onCheckedChange={() => toggleSelect(item.id)} />
                      </td>
                      <td className="px-4 py-3 text-sm font-mono text-slate-700 whitespace-nowrap">{formatCNPJ(item.cnpj)}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{item.razao_social}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{item.nome_fantasia || '-'}</td>
                      <td className="px-4 py-3">
                        <Badge variant="secondary" className={`${colorClass} hover:opacity-90`}>{displayTipo}</Badge>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-700">{item.estado || '-'}</td>
                      <td className="px-4 py-3">
                        {item.ativo !== false
                          ? <Badge variant="secondary" className="bg-green-100 text-green-700 hover:bg-green-100">Ativo</Badge>
                          : <Badge variant="secondary" className="bg-red-100 text-red-700 hover:bg-red-100">Inativo</Badge>
                        }
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(item)} className="h-8 w-8"><Pencil className="w-4 h-4 text-slate-500" /></Button>
                          <Button variant="ghost" size="icon" onClick={() => setDeleteItem(item)} className="h-8 w-8"><Trash2 className="w-4 h-4 text-red-500" /></Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50">
            <p className="text-sm text-slate-500">
              Mostrando {Math.min((page - 1) * PAGE_SIZE + 1, totalRecords)}-{Math.min(page * PAGE_SIZE, totalRecords)} de {totalRecords}
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-sm text-slate-600">Página {page} de {totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <Dialog open={showBulkTipo} onOpenChange={setShowBulkTipo}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Categorizar {selectedIds.size} fornecedor(es)</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Label>Selecione a categoria</Label>
            <Select value={bulkTipo} onValueChange={setBulkTipo}>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="Selecione o tipo" />
              </SelectTrigger>
              <SelectContent>
                {TIPOS_FORNECEDOR.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBulkTipo(false)} disabled={bulkLoading}>Cancelar</Button>
            <Button onClick={handleBulkTipo} disabled={!bulkTipo || bulkLoading} className="bg-brand hover:bg-brand-hover text-white">
              {bulkLoading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Atualizando...</> : 'Aplicar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showForm} onOpenChange={(open) => { if (!open) closeForm(); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Editar Fornecedor' : 'Novo Fornecedor'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="cnpj">CNPJ *</Label>
              <Input id="cnpj" value={formData.cnpj} onChange={(e) => setFormData({ ...formData, cnpj: e.target.value })} placeholder="00.000.000/0000-00" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="razao_social">Razão Social *</Label>
              <Input id="razao_social" value={formData.razao_social} onChange={(e) => setFormData({ ...formData, razao_social: e.target.value })} placeholder="Razão Social da empresa" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="nome_fantasia">Nome Fantasia</Label>
              <Input id="nome_fantasia" value={formData.nome_fantasia} onChange={(e) => setFormData({ ...formData, nome_fantasia: e.target.value })} placeholder="Nome Fantasia" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="tipo">Categoria *</Label>
              <Select value={formData.tipo} onValueChange={(value) => setFormData({ ...formData, tipo: value })}>
                <SelectTrigger><SelectValue placeholder="Selecione o tipo" /></SelectTrigger>
                <SelectContent>
                  {TIPOS_FORNECEDOR.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ie">Inscrição Estadual</Label>
              <Input id="ie" value={formData.ie} onChange={(e) => setFormData({ ...formData, ie: e.target.value })} placeholder="Inscrição Estadual" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="estado">Estado</Label>
                <Select value={formData.estado} onValueChange={(value) => setFormData({ ...formData, estado: value })}>
                  <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {ESTADOS.map(uf => <SelectItem key={uf} value={uf}>{uf}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="pais">País</Label>
                <Input id="pais" value={formData.pais} onChange={(e) => setFormData({ ...formData, pais: e.target.value })} placeholder="País" />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Switch id="ativo" checked={formData.ativo} onCheckedChange={(checked) => setFormData({ ...formData, ativo: checked })} />
              <Label htmlFor="ativo">Ativo</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeForm} disabled={isSaving}>Cancelar</Button>
            <Button onClick={handleSave} disabled={isSaving} className="bg-brand hover:bg-brand-hover text-white">
              {isSaving ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem.id)}
        isLoading={deleteMutation.isPending}
        title="Excluir Fornecedor"
        description={`Deseja excluir o fornecedor ${deleteItem?.razao_social}?`}
      />
    </div>
  );
}
