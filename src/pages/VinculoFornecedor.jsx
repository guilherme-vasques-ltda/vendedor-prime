import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Search, Plus, Pencil, Trash2, Link2, ChevronLeft, ChevronRight, Loader2, Package, AlertTriangle, CheckCircle2, X } from 'lucide-react';

const PAGE_SIZE = 50;

function InlineEditFator({ value, tipo, onSave }) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [editTipo, setEditTipo] = useState('multiplicar');
  const inputRef = React.useRef(null);

  const numVal = Number(value) || 1;
  const currentTipo = tipo || 'multiplicar';
  const isNoConversion = numVal === 1;

  const startEdit = (e) => {
    e.stopPropagation();
    setEditValue(value ? String(Number(value)) : '1');
    setEditTipo(currentTipo);
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 50);
  };

  const save = () => {
    const trimmed = editValue.trim();
    if (!trimmed || trimmed === '0') {
      onSave(1, editTipo);
      setEditing(false);
      return;
    }
    const num = parseFloat(trimmed.replace(',', '.'));
    if (isNaN(num) || num <= 0) {
      toast.error('O fator deve ser um número maior que zero');
      return;
    }
    onSave(num, editTipo);
    setEditing(false);
  };

  const cancel = () => setEditing(false);

  if (editing) {
    return (
      <div className="flex flex-col items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setEditTipo(editTipo === 'multiplicar' ? 'dividir' : 'multiplicar')}
            className={`w-7 h-7 rounded text-sm font-bold flex items-center justify-center transition-colors ${
              editTipo === 'multiplicar'
                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
            }`}
            title={editTipo === 'multiplicar'
              ? '× Multiplicar: Fornecedor manda 1, você recebe [fator] (ex: 1 caixa com 12 → 12 unidades)'
              : '÷ Dividir: Fornecedor manda [fator], você recebe 1 (ex: 48 unidades → 6 kits de 8)'}
          >
            {editTipo === 'multiplicar' ? '×' : '÷'}
          </button>
          <input
            ref={inputRef}
            type="text"
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save();
              if (e.key === 'Escape') cancel();
            }}
            onBlur={save}
            className="w-16 px-1.5 py-0.5 text-sm border border-blue-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-400 text-center"
            autoFocus
          />
        </div>
        <div className="text-[10px] text-slate-400 max-w-[140px] text-center leading-tight">
          {editTipo === 'multiplicar' ? '1 → muitas un' : 'muitas → 1 kit'}
        </div>
      </div>
    );
  }

  const selectTipo = (newTipo, e) => {
    e.stopPropagation();
    if (newTipo !== currentTipo) {
      onSave(numVal, newTipo);
    }
  };

  const tipoButtons = (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        onClick={(e) => selectTipo('multiplicar', e)}
        className={`w-6 h-6 rounded-l text-xs font-bold flex items-center justify-center transition-colors ${
          currentTipo === 'multiplicar'
            ? 'bg-emerald-500 text-white'
            : 'bg-slate-100 text-slate-400 hover:bg-emerald-100 hover:text-emerald-600'
        }`}
        title="× Multiplicar: 1 caixa → várias unidades"
      >
        ×
      </button>
      <button
        type="button"
        onClick={(e) => selectTipo('dividir', e)}
        className={`w-6 h-6 rounded-r text-xs font-bold flex items-center justify-center transition-colors ${
          currentTipo === 'dividir'
            ? 'bg-blue-500 text-white'
            : 'bg-slate-100 text-slate-400 hover:bg-blue-100 hover:text-blue-600'
        }`}
        title="÷ Dividir: várias unidades → 1 kit"
      >
        ÷
      </button>
    </div>
  );

  if (isNoConversion) {
    return (
      <div className="flex items-center justify-center gap-1.5">
        {tipoButtons}
        <span
          onClick={startEdit}
          className="cursor-pointer hover:bg-blue-50 px-1.5 py-0.5 rounded text-sm text-slate-400 inline-block min-w-[2rem] text-center"
          title="Clique para editar o fator"
        >
          1
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center gap-1.5">
        {tipoButtons}
        <span
          onClick={startEdit}
          className={`cursor-pointer hover:bg-blue-50 px-1.5 py-0.5 rounded text-sm font-semibold ${
            currentTipo === 'multiplicar' ? 'text-emerald-600' : 'text-blue-600'
          }`}
          title="Clique para editar o fator"
        >
          {numVal.toLocaleString('pt-BR')}
        </span>
      </div>
      <span className="text-[10px] text-slate-400">
        {currentTipo === 'multiplicar' ? `1 → ${numVal} un` : `${numVal} → 1 kit`}
      </span>
    </div>
  );
}

export default function VinculoFornecedor() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [deleteItem, setDeleteItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('todos');
  const [filterSupplierId, setFilterSupplierId] = useState('all');
  const [page, setPage] = useState(1);

  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [linkingItem, setLinkingItem] = useState(null);
  const [productSearch, setProductSearch] = useState('');
  const [debouncedProductSearch, setDebouncedProductSearch] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [newProduct, setNewProduct] = useState({ sku: '', nome: '', ean1: '', marca: '', unidade_padrao: 'UN' });

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(searchTerm); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => { setPage(1); }, [filterStatus, filterSupplierId]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedProductSearch(productSearch), 300);
    return () => clearTimeout(t);
  }, [productSearch]);

  const buildParams = useCallback(() => {
    const params = { empresa_id: empresaSelecionada?.id };
    if (filterStatus === 'vincular') params.status = 'vincular';
    else if (filterStatus === 'vinculado') params.status = 'vinculado';
    if (filterSupplierId !== 'all') params.supplier_id = filterSupplierId;
    return params;
  }, [empresaSelecionada?.id, filterStatus, filterSupplierId]);

  const { data: queryResult, isLoading } = useQuery({
    queryKey: ['item_fornecedor', empresaSelecionada?.id, page, debouncedSearch, filterStatus, filterSupplierId],
    queryFn: () => base44.entities.ItemFornecedor.paginate(
      buildParams(),
      { page, pageSize: PAGE_SIZE, search: debouncedSearch || undefined, searchFields: debouncedSearch ? 'supplier_item_code,supplier_ean,supplier_description' : undefined }
    ),
    enabled: !!empresaSelecionada,
    keepPreviousData: true,
  });

  const rawData = queryResult?.data || queryResult || [];
  const vinculos = Array.isArray(rawData) ? rawData : [];
  const totalRecords = queryResult?.total || vinculos.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / PAGE_SIZE));

  const { data: allStats } = useQuery({
    queryKey: ['item_fornecedor_stats', empresaSelecionada?.id],
    queryFn: async () => {
      const all = await base44.entities.ItemFornecedor.filter({ empresa_id: empresaSelecionada?.id });
      const list = Array.isArray(all) ? all : (all?.data || []);
      return {
        total: list.length,
        vinculados: list.filter(v => v.status === 'vinculado').length,
        vincular: list.filter(v => !v.status || v.status === 'vincular').length,
      };
    },
    enabled: !!empresaSelecionada,
  });

  const totalItens = allStats?.total || 0;
  const totalVinculados = allStats?.vinculados || 0;
  const totalVincular = allStats?.vincular || 0;

  const { data: fornecedoresRaw = [] } = useQuery({
    queryKey: ['fornecedores_mp_all', empresaSelecionada?.id],
    queryFn: () => base44.entities.Fornecedor_MP.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada,
  });
  const fornecedoresAll = Array.isArray(fornecedoresRaw) ? fornecedoresRaw : (fornecedoresRaw?.data || []);
  const fornecedores = fornecedoresAll.filter(f => f.tipo === 'Mercadoria para Revenda' || f.tipo === 'Suprimentos');
  const [supplierSearch, setSupplierSearch] = useState('');

  const fornecedorMap = useMemo(() => {
    const map = {};
    fornecedoresAll.forEach(f => { map[f.id] = f; });
    return map;
  }, [fornecedoresAll]);

  const filteredSuppliers = useMemo(() => {
    if (!supplierSearch) return fornecedores;
    const s = supplierSearch.toLowerCase();
    return fornecedores.filter(f => 
      (f.nome_fantasia || '').toLowerCase().includes(s) || 
      (f.razao_social || '').toLowerCase().includes(s)
    );
  }, [fornecedores, supplierSearch]);

  const { data: produtosForLinkRaw = [] } = useQuery({
    queryKey: ['produtos_link', empresaSelecionada?.id, debouncedProductSearch],
    queryFn: () => {
      const params = { empresa_id: empresaSelecionada?.id, ativo: 'true' };
      if (debouncedProductSearch) {
        return base44.entities.Produto.paginate(params, {
          page: 1, pageSize: 50, search: debouncedProductSearch,
          searchFields: 'sku,nome,ean1,ean2'
        });
      }
      return base44.entities.Produto.paginate(params, { page: 1, pageSize: 50 });
    },
    enabled: !!empresaSelecionada && showLinkDialog,
  });
  const produtosForLink = Array.isArray(produtosForLinkRaw) ? produtosForLinkRaw : (produtosForLinkRaw?.data || []);

  const { data: allProdutosRaw = [] } = useQuery({
    queryKey: ['produtos_all_map', empresaSelecionada?.id],
    queryFn: () => base44.entities.Produto.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada,
  });
  const allProdutos = Array.isArray(allProdutosRaw) ? allProdutosRaw : (allProdutosRaw?.data || []);

  const produtoMap = useMemo(() => {
    const map = {};
    allProdutos.forEach(p => { map[p.id] = p; });
    return map;
  }, [allProdutos]);

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.ItemFornecedor.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item_fornecedor'] });
      queryClient.invalidateQueries({ queryKey: ['item_fornecedor_stats'] });
      toast.success('Vínculo atualizado com sucesso');
    },
    onError: (err) => toast.error('Erro ao atualizar: ' + err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ItemFornecedor.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item_fornecedor'] });
      queryClient.invalidateQueries({ queryKey: ['item_fornecedor_stats'] });
      setDeleteItem(null);
      toast.success('Vínculo excluído com sucesso');
    },
    onError: (err) => toast.error('Erro ao excluir: ' + err.message),
  });

  const generateSku = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let sku = '';
    for (let i = 0; i < 8; i++) sku += chars[Math.floor(Math.random() * chars.length)];
    return sku;
  };

  const openLinkDialog = (item) => {
    setLinkingItem(item);
    setProductSearch('');
    setDebouncedProductSearch('');
    setShowCreateForm(false);
    setNewProduct({
      sku: generateSku(),
      nome: item.supplier_description || '',
      ean1: item.supplier_ean || '',
      marca: '',
      unidade_padrao: item.unidade_fornecedor || 'UN',
    });
    setShowLinkDialog(true);
  };

  const closeLinkDialog = () => {
    setShowLinkDialog(false);
    setLinkingItem(null);
    setProductSearch('');
    setShowCreateForm(false);
  };

  const handleCreateAndLink = async () => {
    if (!newProduct.sku.trim()) { toast.error('SKU é obrigatório'); return; }
    if (!newProduct.nome.trim()) { toast.error('Nome é obrigatório'); return; }
    setCreatingProduct(true);
    try {
      const created = await base44.entities.Produto.create({
        ...newProduct,
        sku: newProduct.sku.trim(),
        nome: newProduct.nome.trim(),
        marca: newProduct.marca.trim() || null,
        ean1: newProduct.ean1.trim() || null,
        empresa_id: empresaSelecionada.id,
        tipo: 'SIMPLES',
        ativo: true,
      });
      await base44.entities.ItemFornecedor.update(linkingItem.id, {
        product_id: created.id,
        status: 'vinculado',
      });
      queryClient.invalidateQueries({ queryKey: ['item_fornecedor'] });
      queryClient.invalidateQueries({ queryKey: ['item_fornecedor_stats'] });
      queryClient.invalidateQueries({ queryKey: ['produtos_all_map'] });
      queryClient.invalidateQueries({ queryKey: ['produtos_link'] });
      toast.success(`Produto "${created.sku}" criado e vinculado!`);
      closeLinkDialog();
    } catch (err) {
      toast.error('Erro ao criar produto: ' + err.message);
    } finally {
      setCreatingProduct(false);
    }
  };

  const handleSelectProduct = (product) => {
    if (!linkingItem) return;
    updateMutation.mutate({
      id: linkingItem.id,
      data: { product_id: product.id, status: 'vinculado' }
    }, {
      onSuccess: () => closeLinkDialog(),
    });
  };

  const handleUnlink = (item) => {
    updateMutation.mutate({
      id: item.id,
      data: { product_id: null, status: 'vincular' }
    });
  };

  return (
    <div className="p-6 lg:p-8">
      <div className="flex flex-col gap-6 mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
              <Link2 className="w-6 h-6" />
              Vínculo Fornecedor
            </h1>
            <p className="text-slate-500 mt-1">Gerencie o mapeamento entre produtos e itens de fornecedores</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-slate-100"><Package className="w-5 h-5 text-slate-600" /></div>
            <div>
              <p className="text-sm text-slate-500">Total de Itens</p>
              <p className="text-2xl font-bold text-slate-800">{totalItens}</p>
            </div>
          </div>
          <div
            className={`bg-white rounded-xl border p-4 flex items-center gap-4 cursor-pointer transition-all ${
              filterStatus === 'vinculado' ? 'border-green-400 ring-2 ring-green-200' : 'border-slate-200 hover:border-green-300'
            }`}
            onClick={() => setFilterStatus(filterStatus === 'vinculado' ? 'todos' : 'vinculado')}
          >
            <div className="p-3 rounded-lg bg-green-100"><CheckCircle2 className="w-5 h-5 text-green-600" /></div>
            <div>
              <p className="text-sm text-slate-500">Vinculados</p>
              <p className="text-2xl font-bold text-green-600">{totalVinculados}</p>
            </div>
          </div>
          <div
            className={`bg-white rounded-xl border p-4 flex items-center gap-4 cursor-pointer transition-all ${
              filterStatus === 'vincular' ? 'border-amber-400 ring-2 ring-amber-200' : 'border-slate-200 hover:border-amber-300'
            }`}
            onClick={() => setFilterStatus(filterStatus === 'vincular' ? 'todos' : 'vincular')}
          >
            <div className="p-3 rounded-lg bg-amber-100"><AlertTriangle className="w-5 h-5 text-amber-600" /></div>
            <div>
              <p className="text-sm text-slate-500">Pendentes (Vincular)</p>
              <p className="text-2xl font-bold text-amber-600">{totalVincular}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex gap-2 flex-wrap items-center">
            <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
              {[
                { key: 'todos', label: 'Todos' },
                { key: 'vincular', label: 'Vincular' },
                { key: 'vinculado', label: 'Vinculados' },
              ].map(f => (
                <button
                  key={f.key}
                  onClick={() => setFilterStatus(f.key)}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                    filterStatus === f.key ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <Select value={filterSupplierId} onValueChange={(v) => { setFilterSupplierId(v); setSupplierSearch(''); }}>
              <SelectTrigger className="w-[260px]">
                <SelectValue placeholder="Filtrar por fornecedor" />
              </SelectTrigger>
              <SelectContent>
                <div className="px-2 pb-2 pt-1">
                  <input
                    type="text"
                    placeholder="Buscar fornecedor..."
                    value={supplierSearch}
                    onChange={(e) => setSupplierSearch(e.target.value)}
                    onKeyDown={(e) => e.stopPropagation()}
                    className="w-full px-2 py-1.5 text-sm border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-400"
                  />
                </div>
                <SelectItem value="all">Todos os Fornecedores</SelectItem>
                {filteredSuppliers.map(f => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.nome_fantasia || f.razao_social}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar vínculos..."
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
                <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">Fornecedor</th>
                <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">Cód. Fornecedor</th>
                <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">EAN</th>
                <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">Descrição Fornecedor</th>
                <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">Unidade</th>
                <th className="text-center px-4 py-3 text-sm font-medium text-slate-600">Conversão</th>
                <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">Produto Vinculado</th>
                <th className="text-left px-4 py-3 text-sm font-medium text-slate-600">Status</th>
                <th className="text-right px-4 py-3 text-sm font-medium text-slate-600">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={9} className="text-center py-8 text-slate-400"><Loader2 className="w-5 h-5 animate-spin inline mr-2" />Carregando...</td></tr>
              ) : vinculos.length === 0 ? (
                <tr><td colSpan={9} className="text-center py-8 text-slate-400">Nenhum vínculo encontrado</td></tr>
              ) : (
                vinculos.map(item => {
                  const fornecedor = fornecedorMap[item.supplier_id];
                  const produto = item.product_id ? produtoMap[item.product_id] : null;
                  const status = item.status || 'vincular';
                  return (
                    <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-sm text-slate-700">
                        {fornecedor?.nome_fantasia || fornecedor?.razao_social || '-'}
                      </td>
                      <td className="px-4 py-3 text-sm font-mono text-slate-700">{item.supplier_item_code || '-'}</td>
                      <td className="px-4 py-3 text-sm font-mono text-slate-700">{item.supplier_ean || '-'}</td>
                      <td className="px-4 py-3 text-sm text-slate-700 max-w-[250px] truncate" title={item.supplier_description || ''}>{item.supplier_description || '-'}</td>
                      <td className="px-4 py-3 text-sm text-slate-700">{item.unidade_fornecedor || '-'}</td>
                      <td className="px-4 py-3 text-sm text-center">
                        <InlineEditFator
                          value={item.fator_conversao}
                          tipo={item.fator_tipo}
                          onSave={(val, tipo) => updateMutation.mutate({ id: item.id, data: { fator_conversao: val, fator_tipo: tipo } })}
                        />
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {produto ? (
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-800">{produto.sku}</span>
                            <span className="text-xs text-slate-500 truncate max-w-[200px]" title={produto.nome}>{produto.nome}</span>
                          </div>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openLinkDialog(item)}
                            className="border-amber-300 text-amber-700 hover:bg-amber-50"
                          >
                            <Link2 className="w-3.5 h-3.5 mr-1" />
                            Vincular
                          </Button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {status === 'vinculado' ? (
                          <Badge variant="secondary" className="bg-green-100 text-green-700 hover:bg-green-100">Vinculado</Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-amber-100 text-amber-700 hover:bg-amber-100">Vincular</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openLinkDialog(item)} className="h-8 w-8">
                            <Pencil className="w-4 h-4 text-slate-500" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setDeleteItem(item)} className="h-8 w-8">
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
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

      <Dialog open={showLinkDialog} onOpenChange={(open) => { if (!open) closeLinkDialog(); }}>
        <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Vincular Produto</DialogTitle>
          </DialogHeader>
          {linkingItem && (
            <div className="mb-3 p-3 bg-slate-50 rounded-lg border border-slate-200 text-sm">
              <p className="text-slate-500">Item do fornecedor:</p>
              <p className="font-medium text-slate-800">{linkingItem.supplier_description || linkingItem.supplier_item_code}</p>
              <div className="flex gap-4 mt-1 text-xs text-slate-500">
                <span>Cód: {linkingItem.supplier_item_code}</span>
                {linkingItem.supplier_ean && <span>EAN: {linkingItem.supplier_ean}</span>}
              </div>
            </div>
          )}

          {showCreateForm ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-700">Cadastro Rápido de Produto</h3>
                <Button variant="ghost" size="sm" onClick={() => setShowCreateForm(false)}>
                  <X className="w-4 h-4 mr-1" /> Voltar à busca
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">SKU *</Label>
                  <Input
                    placeholder="Ex: AR-SAMSUNG-12K"
                    value={newProduct.sku}
                    onChange={(e) => setNewProduct(p => ({ ...p, sku: e.target.value }))}
                    autoFocus
                  />
                </div>
                <div>
                  <Label className="text-xs">Nome *</Label>
                  <Input
                    placeholder="Nome do produto"
                    value={newProduct.nome}
                    onChange={(e) => setNewProduct(p => ({ ...p, nome: e.target.value }))}
                  />
                </div>
                <div>
                  <Label className="text-xs">EAN</Label>
                  <Input
                    placeholder="Código de barras"
                    value={newProduct.ean1}
                    onChange={(e) => setNewProduct(p => ({ ...p, ean1: e.target.value }))}
                  />
                </div>
                <div>
                  <Label className="text-xs">Marca</Label>
                  <Input
                    placeholder="Marca do produto"
                    value={newProduct.marca}
                    onChange={(e) => setNewProduct(p => ({ ...p, marca: e.target.value }))}
                  />
                </div>
                <div>
                  <Label className="text-xs">Unidade Padrão</Label>
                  <Select value={newProduct.unidade_padrao} onValueChange={(v) => setNewProduct(p => ({ ...p, unidade_padrao: v }))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['UN', 'CX', 'PC', 'KG', 'LT', 'MT', 'M2', 'M3', 'PAR', 'DZ', 'TON'].map(u => (
                        <SelectItem key={u} value={u}>{u}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setShowCreateForm(false)}>Cancelar</Button>
                <Button
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={creatingProduct || !newProduct.sku.trim() || !newProduct.nome.trim()}
                  onClick={handleCreateAndLink}
                >
                  {creatingProduct ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Plus className="w-4 h-4 mr-1" />}
                  Criar e Vincular
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex gap-2 mb-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <Input
                    placeholder="Buscar produto por SKU, nome ou EAN..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Button
                  variant="outline"
                  className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 shrink-0"
                  onClick={() => setShowCreateForm(true)}
                >
                  <Plus className="w-4 h-4 mr-1" />
                  Criar Novo
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto border border-slate-200 rounded-lg max-h-[450px]">
                <table className="w-full">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="text-left px-4 py-2 text-xs font-medium text-slate-500">SKU</th>
                      <th className="text-left px-4 py-2 text-xs font-medium text-slate-500">Nome</th>
                      <th className="text-left px-4 py-2 text-xs font-medium text-slate-500">Marca</th>
                      <th className="text-left px-4 py-2 text-xs font-medium text-slate-500">EAN</th>
                      <th className="text-left px-4 py-2 text-xs font-medium text-slate-500">Tipo</th>
                      <th className="px-4 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {produtosForLink.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8">
                          <p className="text-slate-400 text-sm mb-2">Nenhum produto encontrado</p>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                            onClick={() => setShowCreateForm(true)}
                          >
                            <Plus className="w-4 h-4 mr-1" />
                            Criar Novo Produto
                          </Button>
                        </td>
                      </tr>
                    ) : (
                      produtosForLink.map(p => (
                        <tr
                          key={p.id}
                          onClick={() => handleSelectProduct(p)}
                          className="border-b border-slate-100 hover:bg-blue-50 cursor-pointer transition-colors last:border-b-0"
                        >
                          <td className="px-4 py-2.5 font-mono text-sm font-medium text-brand whitespace-nowrap">{p.sku}</td>
                          <td className="px-4 py-2.5 text-sm text-slate-700">{p.nome || '-'}</td>
                          <td className="px-4 py-2.5 text-sm text-slate-500 whitespace-nowrap">{p.marca || '-'}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-400 whitespace-nowrap">{p.ean1 || '-'}</td>
                          <td className="px-4 py-2.5 text-xs text-slate-400 whitespace-nowrap">{p.tipo || '-'}</td>
                          <td className="px-4 py-2.5 text-right">
                            <Button variant="ghost" size="sm" className="text-brand hover:bg-brand/10">
                              Selecionar
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {linkingItem?.product_id && (
                <div className="mt-3 pt-3 border-t border-slate-200">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      handleUnlink(linkingItem);
                      closeLinkDialog();
                    }}
                    className="w-full border-red-200 text-red-600 hover:bg-red-50"
                  >
                    Desvincular Produto Atual
                  </Button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem.id)}
        isLoading={deleteMutation.isPending}
        title="Excluir Vínculo"
        description={`Deseja excluir o vínculo "${deleteItem?.supplier_item_code || ''}"?`}
      />
    </div>
  );
}
