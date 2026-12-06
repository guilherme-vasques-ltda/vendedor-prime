import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { format, parseISO } from 'date-fns';
import { UploadCloud, FileText, Trash2, Loader2, Search, X, FileUp, Truck, ChevronLeft, ChevronRight, Ban } from 'lucide-react';
import { formatCurrency as formatBRL } from '@/lib/formatters';

const MONTH_NAMES = ['Todos', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const PAGE_SIZE = 50;

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const d = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    return format(d, 'dd/MM/yyyy');
  } catch { return dateStr; }
};

const formatCNPJ = (value) => {
  if (!value) return '-';
  const clean = value.replace(/\D/g, '');
  if (clean.length === 14) return clean.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (clean.length === 11) return clean.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return value;
};

const MODAL_LABELS = { 1: 'Rodoviário', 2: 'Aéreo', 3: 'Aquaviário', 4: 'Ferroviário', 5: 'Dutoviário', 6: 'Multimodal' };
const TP_CTE_LABELS = { 0: 'Normal', 1: 'Complementar', 2: 'Anulação', 3: 'Substituto' };
const TP_SERV_LABELS = { 0: 'Normal', 1: 'Subcontratação', 2: 'Redespacho', 3: 'Redesp.Intermediário', 4: 'Serv.Vinculado Multimodal' };
const TOMA_LABELS = { 0: 'Remetente', 1: 'Expedidor', 2: 'Recebedor', 3: 'Destinatário' };

const formatChaveNFe = (chave) => {
  if (!chave) return '-';
  const clean = chave.replace(/\D/g, '');
  if (clean.length <= 20) return clean;
  return clean.substring(0, 10) + '...' + clean.substring(clean.length - 10);
};

export default function ImportarCTe() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [ano, setAno] = useState(new Date().getFullYear());
  const [mes, setMes] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterCategoriaId, setFilterCategoriaId] = useState('');
  const [filterEmitNome, setFilterEmitNome] = useState('');

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadSummary, setUploadSummary] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [selectedCTes, setSelectedCTes] = useState(new Set());
  const [bulkCategoriaId, setBulkCategoriaId] = useState('');
  const [bulkApplying, setBulkApplying] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const [removeCanceladosOpen, setRemoveCanceladosOpen] = useState(false);
  const [removingCancelados, setRemovingCancelados] = useState(false);

  const [detailCte, setDetailCte] = useState(null);
  const [reprocessingRefs, setReprocessingRefs] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchText), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedCTes(new Set());
  }, [ano, mes, debouncedSearch, filterCategoriaId, filterEmitNome]);

  const queryParams = useMemo(() => {
    const params = new URLSearchParams();
    if (empresaSelecionada?.id) params.append('empresa_id', empresaSelecionada.id);
    params.append('ano', ano);
    if (mes > 0) params.append('mes', mes);
    if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
    if (filterCategoriaId) params.append('categoria_id', filterCategoriaId);
    if (filterEmitNome) params.append('emit_nome', filterEmitNome);
    params.append('page', currentPage);
    params.append('limit', PAGE_SIZE);
    return params.toString();
  }, [empresaSelecionada?.id, ano, mes, debouncedSearch, filterCategoriaId, filterEmitNome, currentPage]);

  const { data: responseData, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['ctes', queryParams],
    queryFn: async () => {
      const res = await fetch(`/api/functions/getCTes?${queryParams}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao buscar CT-es');
      return res.json();
    },
    enabled: !!empresaSelecionada?.id,
    keepPreviousData: true,
  });

  const ctes = responseData?.data || [];
  const kpis = responseData?.kpis || { total: 0, valorFrete: 0, icmsTotal: 0, semCategoria: 0, cancelados: 0 };
  const pagination = responseData?.pagination || { total: 0, page: 1, totalPages: 1, limit: PAGE_SIZE };
  const emitentes = useMemo(() => (responseData?.emitentes || []).filter(Boolean).sort(), [responseData]);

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
      return { value: c.id, label: hierarchy, searchLabel: c.nome };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }, [categorias]);

  const handleUpload = useCallback(async (files) => {
    if (!files.length || !empresaSelecionada?.id) return;
    setUploading(true);
    setUploadProgress({ message: 'Iniciando importação...', current: 0, total: files.length });
    setUploadSummary(null);

    try {
      const formData = new FormData();
      files.forEach(f => formData.append('files', f));
      formData.append('empresa_id', empresaSelecionada.id);

      const response = await fetch('/api/cte/import', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      if (!response.ok) {
        const err = await response.text();
        throw new Error(err || 'Erro na importação');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const event = JSON.parse(line.substring(6));
              if (event.type === 'phase' || event.type === 'extracting_progress') {
                setUploadProgress({ message: event.message || 'Processando...', current: event.current || 0, total: event.total || 0 });
              }
              if (event.type === 'progress') {
                setUploadProgress({ message: `Processando ${event.current}/${event.total}...`, current: event.current || 0, total: event.total || 0 });
              }
              if (event.type === 'done') {
                setUploadSummary({ imported: event.importados || 0, duplicates: event.duplicados || 0, errors: event.erros || 0, detalhes_erros: event.detalhes_erros || [] });
                setUploadProgress(null);
                if (event.importados > 0) {
                  toast.success(`Importação concluída: ${event.importados} CT-es importados`);
                } else if (event.erros > 0) {
                  toast.warning(`Importação concluída: ${event.erros} erros, ${event.duplicados || 0} duplicados`);
                } else {
                  toast.info(`Importação concluída: ${event.duplicados || 0} duplicados`);
                }
                refetch();
              }
              if (event.type === 'error') {
                toast.error(event.message || 'Erro na importação');
                setUploadProgress(null);
              }
            } catch {}
          }
        }
      }
    } catch (err) {
      toast.error('Erro ao importar: ' + err.message);
      setUploadProgress(null);
    } finally {
      setUploading(false);
    }
  }, [empresaSelecionada?.id, refetch]);

  const handleFileSelect = useCallback((e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) handleUpload(files);
    e.target.value = '';
  }, [handleUpload]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files).filter(f =>
      f.name.toLowerCase().endsWith('.xml') || f.name.toLowerCase().endsWith('.zip')
    );
    if (files.length) handleUpload(files);
  }, [handleUpload]);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
  }, []);

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/cte/${deleteTarget.id}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao excluir');
      toast.success('CT-e excluído com sucesso');
      setSelectedCTes(prev => {
        const next = new Set(prev);
        next.delete(deleteTarget.id);
        return next;
      });
      refetch();
    } catch (err) {
      toast.error('Erro ao excluir: ' + err.message);
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }, [deleteTarget, refetch]);

  const handleUpdateCategoria = useCallback(async (cteId, categoriaId) => {
    try {
      const res = await fetch(`/api/cte/${cteId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ categoria_id: categoriaId }),
      });
      if (!res.ok) throw new Error('Erro ao atualizar');
      toast.success('Categoria atualizada');
      refetch();
    } catch (err) {
      toast.error('Erro ao atualizar categoria');
    }
  }, [refetch]);

  const handleToggleCancelado = useCallback(async (cteId, currentCancelado) => {
    try {
      const res = await fetch(`/api/cte/${cteId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ cancelado: !currentCancelado }),
      });
      if (!res.ok) throw new Error('Erro ao atualizar');
      toast.success(!currentCancelado ? 'CT-e marcado como cancelado' : 'CT-e desmarcado como cancelado');
      refetch();
    } catch (err) {
      toast.error('Erro ao atualizar status: ' + err.message);
    }
  }, [refetch]);

  const handleBulkCategory = useCallback(async () => {
    if (!bulkCategoriaId || selectedCTes.size === 0) return;
    setBulkApplying(true);
    try {
      const res = await fetch('/api/cte/bulk-category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ids: Array.from(selectedCTes), categoria_id: bulkCategoriaId, empresa_id: empresaSelecionada.id }),
      });
      if (!res.ok) throw new Error('Erro ao aplicar categoria em lote');
      toast.success(`Categoria aplicada a ${selectedCTes.size} CT-es`);
      setSelectedCTes(new Set());
      setBulkCategoriaId('');
      refetch();
    } catch (err) {
      toast.error('Erro ao aplicar categoria: ' + err.message);
    } finally {
      setBulkApplying(false);
    }
  }, [bulkCategoriaId, selectedCTes, empresaSelecionada?.id, refetch]);

  const handleBulkDelete = useCallback(async () => {
    setBulkDeleting(true);
    try {
      const ids = Array.from(selectedCTes);
      for (const id of ids) {
        await fetch(`/api/cte/${id}`, { method: 'DELETE', credentials: 'include' });
      }
      toast.success(`${ids.length} CT-es excluídos`);
      setSelectedCTes(new Set());
      setBulkDeleteOpen(false);
      refetch();
    } catch (err) {
      toast.error('Erro ao excluir: ' + err.message);
    } finally {
      setBulkDeleting(false);
    }
  }, [selectedCTes, refetch]);

  const toggleSelectAll = useCallback(() => {
    if (selectedCTes.size === ctes.length) {
      setSelectedCTes(new Set());
    } else {
      setSelectedCTes(new Set(ctes.map(ct => ct.id)));
    }
  }, [ctes, selectedCTes.size]);

  const toggleSelect = useCallback((id) => {
    setSelectedCTes(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleRemoveCancelados = useCallback(async () => {
    setRemovingCancelados(true);
    try {
      const res = await fetch(`/api/cte/cancelados/bulk?empresa_id=${empresaSelecionada.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Erro ao remover cancelados');
      const result = await res.json();
      toast.success(`${result.removidos || 0} CT-es cancelados removidos`);
      setRemoveCanceladosOpen(false);
      refetch();
    } catch (err) {
      toast.error('Erro ao remover cancelados: ' + err.message);
    } finally {
      setRemovingCancelados(false);
    }
  }, [empresaSelecionada?.id, refetch]);

  const handleReprocessRefs = useCallback(async () => {
    setReprocessingRefs(true);
    try {
      const res = await fetch('/api/cte/reprocessar-nfe-refs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ empresa_id: empresaSelecionada.id }),
      });
      if (!res.ok) throw new Error('Erro ao reprocessar');
      const result = await res.json();
      toast.success(`Reprocessado! ${result.refsInseridas} referências NF-e encontradas em ${result.processados} CT-es`);
      refetch();
    } catch (err) {
      toast.error('Erro ao reprocessar: ' + err.message);
    } finally {
      setReprocessingRefs(false);
    }
  }, [empresaSelecionada?.id, refetch]);

  if (!empresaSelecionada) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">Selecione uma empresa para continuar.</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Conhecimento de Transporte</h1>
          <p className="text-sm text-slate-500 mt-1">CT-e - Importação e Gestão</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleReprocessRefs}
            disabled={reprocessingRefs}
            className="gap-2"
          >
            {reprocessingRefs ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            Vincular NF-e
          </Button>
          {kpis.cancelados > 0 && (
            <Button
              variant="destructive"
              onClick={() => setRemoveCanceladosOpen(true)}
              className="gap-2"
            >
              <Ban className="w-4 h-4" />
              Remover {kpis.cancelados} Cancelado{kpis.cancelados !== 1 ? 's' : ''}
            </Button>
          )}
        </div>
      </div>

      <div
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
          dragOver ? 'border-blue-400 bg-blue-50' : 'border-slate-300 bg-slate-50 hover:border-slate-400'
        }`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        {uploading && uploadProgress ? (
          <div className="space-y-3">
            <Loader2 className="w-10 h-10 mx-auto text-blue-500 animate-spin" />
            <p className="text-sm text-slate-600">{uploadProgress.message}</p>
            {uploadProgress.total > 0 && (
              <div className="w-64 mx-auto bg-slate-200 rounded-full h-2">
                <div
                  className="bg-blue-500 h-2 rounded-full transition-all"
                  style={{ width: `${Math.round((uploadProgress.current / uploadProgress.total) * 100)}%` }}
                />
              </div>
            )}
          </div>
        ) : uploadSummary ? (
          <div className="space-y-3">
            <FileText className="w-10 h-10 mx-auto text-emerald-500" />
            <p className="text-sm font-medium text-slate-700">Importação Concluída</p>
            <div className="flex items-center justify-center gap-4 text-sm">
              <span className="text-emerald-600 font-medium">{uploadSummary.imported || 0} importados</span>
              {(uploadSummary.duplicates > 0) && <span className="text-amber-600">{uploadSummary.duplicates} duplicados</span>}
              {(uploadSummary.errors > 0) && <span className="text-red-600">{uploadSummary.errors} erros</span>}
            </div>
            <Button variant="outline" size="sm" onClick={() => setUploadSummary(null)}>
              <X className="w-4 h-4 mr-1" /> Fechar
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <UploadCloud className="w-10 h-10 mx-auto text-slate-400" />
            <div>
              <p className="text-sm text-slate-600">Arraste arquivos XML ou ZIP aqui</p>
              <p className="text-xs text-slate-400 mt-1">ou clique para selecionar</p>
            </div>
            <Button variant="outline" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
              <FileUp className="w-4 h-4 mr-2" /> Selecionar Arquivos
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xml,.zip"
              multiple
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 bg-slate-50 rounded-lg px-2 py-1">
          <button onClick={() => setAno(y => y - 1)} className="p-1 rounded hover:bg-slate-200 transition-colors">
            <ChevronLeft className="w-4 h-4 text-slate-500" />
          </button>
          <span className="text-sm font-medium text-slate-700 min-w-[3rem] text-center">{ano}</span>
          <button onClick={() => setAno(y => y + 1)} className="p-1 rounded hover:bg-slate-200 transition-colors">
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <div className="flex items-center gap-1 bg-slate-50 rounded-lg px-2 py-1">
          <button onClick={() => setMes(m => m <= 0 ? 12 : m - 1)} className="p-1 rounded hover:bg-slate-200 transition-colors">
            <ChevronLeft className="w-4 h-4 text-slate-500" />
          </button>
          <span className="text-sm font-medium text-slate-700 min-w-[5rem] text-center">{MONTH_NAMES[mes]}</span>
          <button onClick={() => setMes(m => m >= 12 ? 0 : m + 1)} className="p-1 rounded hover:bg-slate-200 transition-colors">
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Buscar por nome, chave CT-e, chave NF-e..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="pl-9"
          />
          {searchText && (
            <button onClick={() => setSearchText('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <Select value={filterCategoriaId} onValueChange={setFilterCategoriaId}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Todas categorias" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas categorias</SelectItem>
            {categoryOptions.map(opt => (
              <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filterEmitNome} onValueChange={setFilterEmitNome}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Todos emitentes" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos emitentes</SelectItem>
            {emitentes.map(nome => (
              <SelectItem key={nome} value={nome}>
                {nome.length > 30 ? nome.substring(0, 30) + '...' : nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Total de CT-es</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{kpis.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Valor Total Frete</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{formatBRL(kpis.valorFrete)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Total ICMS</p>
            <p className="text-2xl font-bold text-blue-600 mt-1">{formatBRL(kpis.icmsTotal)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Sem Categoria</p>
            <p className="text-2xl font-bold text-amber-600 mt-1">{kpis.semCategoria}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Cancelados</p>
            <p className={`text-2xl font-bold mt-1 ${kpis.cancelados > 0 ? 'text-red-600' : 'text-slate-400'}`}>{kpis.cancelados}</p>
          </CardContent>
        </Card>
      </div>

      {selectedCTes.size > 0 && (
        <div className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-lg px-4 py-3">
          <span className="text-sm font-medium text-blue-700">{selectedCTes.size} selecionado(s)</span>
          <div className="flex items-center gap-2 ml-auto">
            <SearchableSelect
              value={bulkCategoriaId}
              onValueChange={setBulkCategoriaId}
              options={categoryOptions}
              placeholder="Categoria..."
              className="text-xs h-8 w-56"
            />
            <Button
              size="sm"
              onClick={handleBulkCategory}
              disabled={!bulkCategoriaId || bulkApplying}
            >
              {bulkApplying ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Aplicar
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setBulkDeleteOpen(true)}
            >
              <Trash2 className="w-4 h-4 mr-1" />
              Excluir {selectedCTes.size} selecionados
            </Button>
          </div>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 animate-spin text-brand" />
              <span className="ml-2 text-slate-500">Carregando CT-es...</span>
            </div>
          ) : ctes.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <Truck className="w-12 h-12 mb-3" />
              <p className="text-sm">Nenhum CT-e encontrado</p>
              <p className="text-xs mt-1">Importe arquivos XML ou ZIP para começar</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <Checkbox
                          checked={selectedCTes.size === ctes.length && ctes.length > 0}
                          onCheckedChange={toggleSelectAll}
                        />
                      </TableHead>
                      <TableHead className="w-20">Número</TableHead>
                      <TableHead className="w-28">Data</TableHead>
                      <TableHead>Emitente</TableHead>
                      <TableHead>Remetente</TableHead>
                      <TableHead>Destinatário</TableHead>
                      <TableHead>Tomador</TableHead>
                      <TableHead className="w-24">Rota</TableHead>
                      <TableHead className="w-24">NF-e Refs</TableHead>
                      <TableHead className="text-right w-28">Valor</TableHead>
                      <TableHead className="text-right w-24">ICMS</TableHead>
                      <TableHead className="w-48">Categoria</TableHead>
                      <TableHead className="w-12">Status</TableHead>
                      <TableHead className="w-16">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ctes.map((cte) => {
                      const nfeRefs = Array.isArray(cte.nfe_refs) ? cte.nfe_refs : [];
                      const isCancelado = cte.cancelado === true;

                      return (
                        <TableRow key={cte.id} className={`cursor-pointer hover:bg-slate-50 ${isCancelado ? 'bg-red-50' : ''}`} onClick={() => setDetailCte(cte)}>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedCTes.has(cte.id)}
                              onCheckedChange={() => toggleSelect(cte.id)}
                            />
                          </TableCell>
                          <TableCell className={`font-medium ${isCancelado ? 'text-slate-400 line-through' : ''}`}>{cte.numero || '-'}</TableCell>
                          <TableCell className={isCancelado ? 'text-slate-400 line-through' : ''}>{formatDate(cte.dh_emi)}</TableCell>
                          <TableCell className={`max-w-[150px] truncate ${isCancelado ? 'text-slate-400 line-through' : ''}`} title={cte.emit_nome}>{cte.emit_nome || '-'}</TableCell>
                          <TableCell className={`max-w-[150px] truncate ${isCancelado ? 'text-slate-400 line-through' : ''}`} title={cte.rem_nome}>{cte.rem_nome || '-'}</TableCell>
                          <TableCell className={`max-w-[150px] truncate ${isCancelado ? 'text-slate-400 line-through' : ''}`} title={cte.dest_nome}>{cte.dest_nome || '-'}</TableCell>
                          <TableCell className={`max-w-[150px] truncate ${isCancelado ? 'text-slate-400 line-through' : ''}`} title={
                            cte.toma === 0 ? cte.rem_nome : cte.toma === 3 ? cte.dest_nome : cte.toma === 1 ? 'Expedidor' : cte.toma === 2 ? 'Recebedor' : '-'
                          }>
                            {(() => {
                              const tomaMap = { 0: cte.rem_nome, 1: 'Expedidor', 2: 'Recebedor', 3: cte.dest_nome };
                              const tomaLabel = { 0: 'Rem', 1: 'Exp', 2: 'Rec', 3: 'Dest' };
                              const nome = tomaMap[cte.toma];
                              const label = tomaLabel[cte.toma];
                              if (nome && label) return <><Badge variant="outline" className="text-[10px] mr-1 px-1 py-0">{label}</Badge>{nome}</>;
                              return '-';
                            })()}
                          </TableCell>
                          <TableCell className={isCancelado ? 'text-slate-400 line-through' : ''}>
                            {cte.uf_ini && cte.uf_fim ? (
                              <span className="text-xs font-medium">{cte.uf_ini} → {cte.uf_fim}</span>
                            ) : '-'}
                          </TableCell>
                          <TableCell>
                            {nfeRefs.length > 0 ? (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <button>
                                    <Badge variant="outline" className={`cursor-pointer ${isCancelado ? 'opacity-50' : 'hover:bg-slate-100'}`}>
                                      {nfeRefs.length} NF-e{nfeRefs.length > 1 ? 's' : ''}
                                    </Badge>
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent className="w-80 p-3" align="start">
                                  <p className="text-xs font-semibold text-slate-700 mb-2">Chaves NF-e Referenciadas</p>
                                  <div className="space-y-1 max-h-40 overflow-y-auto">
                                    {nfeRefs.map((ref, idx) => {
                                      const chave = typeof ref === 'string' ? ref : ref.chave_nfe;
                                      return (
                                        <p key={idx} className="text-xs font-mono text-slate-500" title={chave}>
                                          {formatChaveNFe(chave)}
                                        </p>
                                      );
                                    })}
                                  </div>
                                </PopoverContent>
                              </Popover>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </TableCell>
                          <TableCell className={`text-right font-medium ${isCancelado ? 'text-slate-400 line-through' : ''}`}>{formatBRL(cte.v_total_prestacao)}</TableCell>
                          <TableCell className={`text-right text-sm ${isCancelado ? 'text-slate-400 line-through' : ''}`}>{formatBRL(cte.v_icms)}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <SearchableSelect
                              value={cte.categoria_id || ''}
                              onValueChange={(val) => handleUpdateCategoria(cte.id, val)}
                              options={categoryOptions}
                              placeholder="Selecionar..."
                              className="text-xs h-8"
                              disabled={isCancelado}
                            />
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Button
                              variant={isCancelado ? 'default' : 'ghost'}
                              size="icon"
                              className={`h-8 w-8 ${isCancelado ? 'text-red-600 hover:text-red-700' : 'text-slate-400 hover:text-slate-600'}`}
                              onClick={() => handleToggleCancelado(cte.id, isCancelado)}
                              title={isCancelado ? 'Desmarcar como cancelado' : 'Marcar como cancelado'}
                            >
                              <Ban className="w-4 h-4" />
                            </Button>
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-slate-400 hover:text-red-500"
                              onClick={() => setDeleteTarget(cte)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {pagination.totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t">
                  <p className="text-sm text-slate-500">
                    {((pagination.page - 1) * pagination.limit) + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} de {pagination.total} CT-e{pagination.total !== 1 ? 's' : ''}
                  </p>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(1)}
                      disabled={currentPage === 1 || isFetching}
                      className="h-8 px-2"
                    >
                      <ChevronLeft className="w-4 h-4" /><ChevronLeft className="w-4 h-4 -ml-2" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1 || isFetching}
                      className="h-8 px-2"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <span className="text-sm text-slate-700 px-3 font-medium">
                      {pagination.page} / {pagination.totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(p => Math.min(pagination.totalPages, p + 1))}
                      disabled={currentPage >= pagination.totalPages || isFetching}
                      className="h-8 px-2"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(pagination.totalPages)}
                      disabled={currentPage >= pagination.totalPages || isFetching}
                      className="h-8 px-2"
                    >
                      <ChevronRight className="w-4 h-4" /><ChevronRight className="w-4 h-4 -ml-2" />
                    </Button>
                  </div>
                  {isFetching && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir CT-e</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o CT-e {deleteTarget?.numero || ''}? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleting ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir CT-es Selecionados</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir {selectedCTes.size} CT-e(s)? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDelete}
              disabled={bulkDeleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {bulkDeleting ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Excluir {selectedCTes.size} CT-es
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={removeCanceladosOpen} onOpenChange={setRemoveCanceladosOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover CT-es Cancelados</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover {kpis.cancelados} CT-e(s) cancelado(s)? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removingCancelados}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemoveCancelados}
              disabled={removingCancelados}
              className="bg-red-600 hover:bg-red-700"
            >
              {removingCancelados ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Remover {kpis.cancelados} Cancelado{kpis.cancelados !== 1 ? 's' : ''}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!detailCte} onOpenChange={(open) => !open && setDetailCte(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              CT-e Nº {detailCte?.numero || '-'}
              {detailCte?.cancelado && <Badge variant="destructive">Cancelado</Badge>}
            </DialogTitle>
          </DialogHeader>

          {detailCte && (() => {
            const cte = detailCte;
            const nfeRefs = Array.isArray(cte.nfe_refs) ? cte.nfe_refs : [];
            const tomaLabel = TOMA_LABELS[cte.toma] || '-';
            const tomaName = cte.toma === 0 ? cte.rem_nome : cte.toma === 3 ? cte.dest_nome : tomaLabel;

            return (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Dados Gerais</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><p className="text-xs text-slate-500">Número</p><p className="text-sm text-slate-800 font-medium">{cte.numero || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Série</p><p className="text-sm text-slate-800 font-medium">{cte.serie || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Data Emissão</p><p className="text-sm text-slate-800 font-medium">{formatDate(cte.dh_emi)}</p></div>
                  <div><p className="text-xs text-slate-500">CFOP</p><p className="text-sm text-slate-800 font-medium">{cte.cfop || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Natureza da Operação</p><p className="text-sm text-slate-800 font-medium">{cte.nat_op || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Modal</p><p className="text-sm text-slate-800 font-medium">{MODAL_LABELS[cte.modal] || cte.modal || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Tipo CT-e</p><p className="text-sm text-slate-800 font-medium">{TP_CTE_LABELS[cte.tp_cte] ?? cte.tp_cte ?? '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Tipo Serviço</p><p className="text-sm text-slate-800 font-medium">{TP_SERV_LABELS[cte.tp_serv] ?? cte.tp_serv ?? '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Protocolo</p><p className="text-sm text-slate-800 font-medium">{cte.n_prot || '-'}</p></div>
                </div>
                <div className="mt-2">
                  <p className="text-xs text-slate-500">Chave de Acesso</p>
                  <p className="text-sm text-slate-800 font-medium font-mono break-all">{cte.chave_acesso || '-'}</p>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Emitente</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div className="col-span-2"><p className="text-xs text-slate-500">Nome</p><p className="text-sm text-slate-800 font-medium">{cte.emit_nome || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">CNPJ</p><p className="text-sm text-slate-800 font-medium">{formatCNPJ(cte.emit_cnpj)}</p></div>
                  <div><p className="text-xs text-slate-500">UF</p><p className="text-sm text-slate-800 font-medium">{cte.emit_uf || '-'}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Remetente</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div className="col-span-2"><p className="text-xs text-slate-500">Nome</p><p className="text-sm text-slate-800 font-medium">{cte.rem_nome || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">CNPJ</p><p className="text-sm text-slate-800 font-medium">{formatCNPJ(cte.rem_cnpj)}</p></div>
                  <div><p className="text-xs text-slate-500">UF</p><p className="text-sm text-slate-800 font-medium">{cte.rem_uf || '-'}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Destinatário</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div className="col-span-2"><p className="text-xs text-slate-500">Nome</p><p className="text-sm text-slate-800 font-medium">{cte.dest_nome || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">CNPJ/CPF</p><p className="text-sm text-slate-800 font-medium">{formatCNPJ(cte.dest_cnpj_cpf)}</p></div>
                  <div><p className="text-xs text-slate-500">UF</p><p className="text-sm text-slate-800 font-medium">{cte.dest_uf || '-'}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Tomador</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><p className="text-xs text-slate-500">Tipo</p><p className="text-sm text-slate-800 font-medium">{tomaLabel}</p></div>
                  <div><p className="text-xs text-slate-500">Nome</p><p className="text-sm text-slate-800 font-medium">{tomaName || '-'}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Rota</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><p className="text-xs text-slate-500">UF Início → UF Fim</p><p className="text-sm text-slate-800 font-medium">{cte.uf_ini || '-'} → {cte.uf_fim || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Município Início → Município Fim</p><p className="text-sm text-slate-800 font-medium">{cte.mun_ini || '-'} → {cte.mun_fim || '-'}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Valores</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><p className="text-xs text-slate-500">Valor Total Prestação</p><p className="text-sm text-slate-800 font-medium">{formatBRL(cte.v_total_prestacao)}</p></div>
                  <div><p className="text-xs text-slate-500">Valor a Receber</p><p className="text-sm text-slate-800 font-medium">{formatBRL(cte.v_receber)}</p></div>
                  <div><p className="text-xs text-slate-500">ICMS</p><p className="text-sm text-slate-800 font-medium">{formatBRL(cte.v_icms)}</p></div>
                  <div><p className="text-xs text-slate-500">Valor Carga</p><p className="text-sm text-slate-800 font-medium">{formatBRL(cte.v_carga)}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Mercadoria</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><p className="text-xs text-slate-500">Produto Predominante</p><p className="text-sm text-slate-800 font-medium">{cte.pro_pred || '-'}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">NF-e Referenciadas</h3>
                {nfeRefs.length > 0 ? (
                  <div className="space-y-1">
                    {nfeRefs.map((ref, idx) => {
                      const chave = typeof ref === 'string' ? ref : ref.chave_nfe;
                      return <p key={idx} className="text-sm text-slate-800 font-medium font-mono break-all">{chave || '-'}</p>;
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">Nenhuma NF-e referenciada</p>
                )}

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Categoria</h3>
                <p className="text-sm text-slate-800 font-medium">{cte.categoria_nome || 'Sem categoria'}</p>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Datas</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><p className="text-xs text-slate-500">Data de criação</p><p className="text-sm text-slate-800 font-medium">{formatDate(cte.created_at)}</p></div>
                  <div><p className="text-xs text-slate-500">Data de atualização</p><p className="text-sm text-slate-800 font-medium">{formatDate(cte.updated_at)}</p></div>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
