import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { format, parseISO } from 'date-fns';
import { UploadCloud, FileText, Trash2, Loader2, Search, X, FileUp, Ban, ChevronLeft, ChevronRight } from 'lucide-react';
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

const formatCompetencia = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const d = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    return format(d, 'MM/yyyy');
  } catch { return dateStr; }
};

const formatCNPJ = (cnpj) => {
  if (!cnpj) return '-';
  const digits = cnpj.replace(/\D/g, '').padStart(14, '0');
  return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
};

export default function ImportarNFSe() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [classificacao, setClassificacao] = useState('todas');
  const [ano, setAno] = useState(new Date().getFullYear());
  const [mes, setMes] = useState(0);
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [uploadSummary, setUploadSummary] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [deletingCancelados, setDeletingCancelados] = useState(false);
  const [showDeleteCanceladosConfirm, setShowDeleteCanceladosConfirm] = useState(false);
  const [detailNota, setDetailNota] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchText), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    setCurrentPage(1);
  }, [classificacao, ano, mes, debouncedSearch]);

  const queryParams = useMemo(() => {
    const params = new URLSearchParams();
    if (empresaSelecionada?.id) params.append('empresa_id', empresaSelecionada.id);
    if (classificacao !== 'todas') params.append('classificacao', classificacao === 'tomadas' ? 'tomada' : 'prestada');
    if (mes > 0) params.append('mes', mes);
    params.append('ano', ano);
    if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
    params.append('page', currentPage);
    params.append('limit', PAGE_SIZE);
    return params.toString();
  }, [empresaSelecionada?.id, classificacao, ano, mes, debouncedSearch, currentPage]);

  const { data: responseData, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['notas-servico', queryParams],
    queryFn: async () => {
      const res = await fetch(`/api/functions/getNotasServico?${queryParams}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao buscar notas');
      return res.json();
    },
    enabled: !!empresaSelecionada?.id,
    keepPreviousData: true,
  });

  const notas = responseData?.data || [];
  const kpis = responseData?.kpis || { total: 0, valorTotal: 0, issTotal: 0, cancelados: 0 };
  const pagination = responseData?.pagination || { total: 0, page: 1, totalPages: 1, limit: PAGE_SIZE };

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

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => currentYear - i);

  const handleUpload = useCallback(async (files) => {
    if (!files.length || !empresaSelecionada?.id) return;
    setUploading(true);
    setUploadProgress({ message: 'Iniciando importação...', current: 0, total: files.length });
    setUploadSummary(null);

    try {
      const formData = new FormData();
      files.forEach(f => formData.append('files', f));
      formData.append('empresa_id', empresaSelecionada.id);

      const response = await fetch('/api/nfse/import', {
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
                  toast.success(`Importação concluída: ${event.importados} notas importadas`);
                } else if (event.erros > 0) {
                  toast.warning(`Importação concluída: ${event.erros} erros, ${event.duplicados || 0} duplicadas`);
                } else {
                  toast.info(`Importação concluída: ${event.duplicados || 0} duplicadas`);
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
      const res = await fetch(`/api/nfse/${deleteTarget.id}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao excluir');
      toast.success('Nota excluída com sucesso');
      refetch();
    } catch (err) {
      toast.error('Erro ao excluir: ' + err.message);
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }, [deleteTarget, refetch]);

  const handleUpdateCategoria = useCallback(async (notaId, categoriaId) => {
    try {
      const res = await fetch(`/api/nfse/${notaId}`, {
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

  const handleToggleCancelado = useCallback(async (notaId, currentCancelado) => {
    try {
      const res = await fetch(`/api/nfse/${notaId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ cancelado: !currentCancelado }),
      });
      if (!res.ok) throw new Error('Erro ao atualizar');
      toast.success(currentCancelado ? 'Nota reativada' : 'Nota cancelada');
      refetch();
    } catch (err) {
      toast.error('Erro ao atualizar nota');
    }
  }, [refetch]);

  const handleDeleteCancelados = useCallback(async () => {
    if (kpis.cancelados === 0 || !empresaSelecionada?.id) return;
    setDeletingCancelados(true);
    try {
      const res = await fetch(`/api/nfse/cancelados/bulk?empresa_id=${empresaSelecionada.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Erro ao deletar');
      const result = await res.json();
      toast.success(`${result.deleted || kpis.cancelados} notas canceladas removidas`);
      refetch();
    } catch (err) {
      toast.error('Erro ao remover cancelados: ' + err.message);
    } finally {
      setDeletingCancelados(false);
    }
  }, [kpis.cancelados, empresaSelecionada?.id, refetch]);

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
          <h1 className="text-2xl font-bold text-slate-800">Notas de Serviço</h1>
          <p className="text-sm text-slate-500 mt-1">NFS-e - Importação e Gestão</p>
        </div>
        {kpis.cancelados > 0 && (
          <Button
            variant="destructive"
            onClick={() => setShowDeleteCanceladosConfirm(true)}
            disabled={deletingCancelados}
          >
            {deletingCancelados && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Remover {kpis.cancelados} Cancelados
          </Button>
        )}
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
              <span className="text-emerald-600 font-medium">{uploadSummary.imported || 0} importadas</span>
              {(uploadSummary.duplicates > 0) && <span className="text-amber-600">{uploadSummary.duplicates} duplicadas</span>}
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
        <Tabs value={classificacao} onValueChange={setClassificacao}>
          <TabsList>
            <TabsTrigger value="todas">Todas</TabsTrigger>
            <TabsTrigger value="tomadas">Tomadas</TabsTrigger>
            <TabsTrigger value="prestadas">Prestadas</TabsTrigger>
          </TabsList>
        </Tabs>

        <Select value={String(ano)} onValueChange={(v) => setAno(Number(v))}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {years.map(y => (
              <SelectItem key={y} value={String(y)}>{y}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={String(mes)} onValueChange={(v) => setMes(Number(v))}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MONTH_NAMES.map((name, idx) => (
              <SelectItem key={idx} value={String(idx)}>{name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Buscar por nome, CNPJ, descrição..."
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
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Total de Notas</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{kpis.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Valor Total</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{formatBRL(kpis.valorTotal)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Total ISS</p>
            <p className="text-2xl font-bold text-blue-600 mt-1">{formatBRL(kpis.issTotal)}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 animate-spin text-brand" />
              <span className="ml-2 text-slate-500">Carregando notas...</span>
            </div>
          ) : notas.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <FileText className="w-12 h-12 mb-3" />
              <p className="text-sm">Nenhuma nota de serviço encontrada</p>
              <p className="text-xs mt-1">Importe arquivos XML ou ZIP para começar</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-20">Número</TableHead>
                      <TableHead className="w-28">Emissão</TableHead>
                      <TableHead className="w-24">Competência</TableHead>
                      <TableHead className="w-24">Tipo</TableHead>
                      <TableHead>Nome</TableHead>
                      <TableHead className="w-40">CNPJ</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead className="text-right w-28">Valor</TableHead>
                      <TableHead className="text-right w-24">ISS</TableHead>
                      <TableHead className="w-48">Categoria</TableHead>
                      <TableHead className="w-16 text-center">Cancelado</TableHead>
                      <TableHead className="w-16">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {notas.map((nota) => {
                      const isTomada = nota.classificacao === 'tomada';
                      const nome = isTomada ? nota.prest_nome : nota.toma_nome;
                      const cnpj = isTomada ? nota.prest_cnpj : nota.toma_cnpj;
                      const descTruncated = nota.descricao_servico
                        ? nota.descricao_servico.length > 60
                          ? nota.descricao_servico.substring(0, 60) + '...'
                          : nota.descricao_servico
                        : '-';
                      const isCancelado = nota.cancelado;

                      return (
                        <TableRow
                          key={nota.id}
                          className={`cursor-pointer hover:bg-slate-50 transition-colors ${isCancelado ? 'bg-red-50' : ''}`}
                          onClick={() => setDetailNota(nota)}
                        >
                          <TableCell className={`font-medium ${isCancelado ? 'line-through text-slate-400' : ''}`}>{nota.numero || '-'}</TableCell>
                          <TableCell className={isCancelado ? 'line-through text-slate-400' : ''}>{formatDate(nota.dh_emi)}</TableCell>
                          <TableCell className={isCancelado ? 'line-through text-slate-400' : ''}>{formatCompetencia(nota.d_compet)}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={isTomada ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}>
                              {isTomada ? 'Tomada' : 'Prestada'}
                            </Badge>
                          </TableCell>
                          <TableCell className={`max-w-[180px] truncate ${isCancelado ? 'line-through text-slate-400' : ''}`} title={nome}>{nome || '-'}</TableCell>
                          <TableCell className={`text-xs font-mono ${isCancelado ? 'line-through text-slate-400' : ''}`}>{formatCNPJ(cnpj)}</TableCell>
                          <TableCell className={`max-w-[200px] text-xs ${isCancelado ? 'line-through text-slate-400' : 'text-slate-500'}`} title={nota.descricao_servico}>{descTruncated}</TableCell>
                          <TableCell className={`text-right font-medium ${isCancelado ? 'line-through text-slate-400' : ''}`}>{formatBRL(nota.v_servico)}</TableCell>
                          <TableCell className={`text-right text-sm ${isCancelado ? 'line-through text-slate-400' : ''}`}>{formatBRL(nota.v_issqn)}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <SearchableSelect
                              value={nota.categoria_id || ''}
                              onValueChange={(val) => handleUpdateCategoria(nota.id, val)}
                              options={categoryOptions}
                              placeholder="Selecionar..."
                              className="text-xs h-8"
                              disabled={isCancelado}
                            />
                          </TableCell>
                          <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`h-8 w-8 ${isCancelado ? 'text-red-600 hover:text-red-700' : 'text-slate-400 hover:text-slate-600'}`}
                              onClick={() => handleToggleCancelado(nota.id, isCancelado)}
                            >
                              <Ban className="w-4 h-4" fill={isCancelado ? 'currentColor' : 'none'} />
                            </Button>
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-slate-400 hover:text-red-500"
                              onClick={() => setDeleteTarget(nota)}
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
                    {((pagination.page - 1) * pagination.limit) + 1}–{Math.min(pagination.page * pagination.limit, pagination.total)} de {pagination.total} nota{pagination.total !== 1 ? 's' : ''}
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
            <AlertDialogTitle>Excluir Nota de Serviço</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir a nota {deleteTarget?.numero || ''}? Esta ação não pode ser desfeita.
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

      <AlertDialog open={showDeleteCanceladosConfirm} onOpenChange={(open) => !open && setShowDeleteCanceladosConfirm(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover Notas Canceladas</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover {kpis.cancelados} nota(s) cancelada(s)? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingCancelados}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                handleDeleteCancelados();
                setShowDeleteCanceladosConfirm(false);
              }}
              disabled={deletingCancelados}
              className="bg-red-600 hover:bg-red-700"
            >
              {deletingCancelados ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!detailNota} onOpenChange={(open) => !open && setDetailNota(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              NFS-e Nº {detailNota?.numero || '-'}
              {detailNota?.cancelado && <Badge variant="destructive">Cancelado</Badge>}
              <Badge variant="outline" className={detailNota?.classificacao === 'tomada' ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}>
                {detailNota?.classificacao === 'tomada' ? 'Tomada' : 'Prestada'}
              </Badge>
            </DialogTitle>
          </DialogHeader>

          {detailNota && (() => {
            const nota = detailNota;
            const categoriaNome = categorias.find(c => c.id === nota.categoria_id)?.nome || 'Sem categoria';

            return (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Dados Gerais</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><p className="text-xs text-slate-500">Número</p><p className="text-sm text-slate-800 font-medium">{nota.numero || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Série</p><p className="text-sm text-slate-800 font-medium">{nota.serie || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Nº DPS</p><p className="text-sm text-slate-800 font-medium">{nota.n_dps || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Data Emissão</p><p className="text-sm text-slate-800 font-medium">{formatDate(nota.dh_emi)}</p></div>
                  <div><p className="text-xs text-slate-500">Competência</p><p className="text-sm text-slate-800 font-medium">{formatCompetencia(nota.d_compet)}</p></div>
                  <div><p className="text-xs text-slate-500">Data Processamento</p><p className="text-sm text-slate-800 font-medium">{formatDate(nota.dh_proc)}</p></div>
                </div>
                <div className="mt-2">
                  <p className="text-xs text-slate-500">Chave de Acesso</p>
                  <p className="text-sm text-slate-800 font-medium font-mono break-all">{nota.chave_acesso || '-'}</p>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Prestador</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div className="col-span-2"><p className="text-xs text-slate-500">Nome</p><p className="text-sm text-slate-800 font-medium">{nota.prest_nome || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">CNPJ</p><p className="text-sm text-slate-800 font-medium">{formatCNPJ(nota.prest_cnpj)}</p></div>
                  <div><p className="text-xs text-slate-500">Inscrição Municipal</p><p className="text-sm text-slate-800 font-medium">{nota.prest_im || '-'}</p></div>
                  <div className="col-span-2"><p className="text-xs text-slate-500">Endereço</p><p className="text-sm text-slate-800 font-medium">{nota.prest_endereco || '-'}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Tomador</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div className="col-span-2"><p className="text-xs text-slate-500">Nome</p><p className="text-sm text-slate-800 font-medium">{nota.toma_nome || '-'}</p></div>
                  <div className="col-span-2"><p className="text-xs text-slate-500">CNPJ</p><p className="text-sm text-slate-800 font-medium">{formatCNPJ(nota.toma_cnpj)}</p></div>
                  <div className="col-span-2"><p className="text-xs text-slate-500">Endereço</p><p className="text-sm text-slate-800 font-medium">{nota.toma_endereco || '-'}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Serviço</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div className="col-span-2"><p className="text-xs text-slate-500">Descrição do Serviço</p><p className="text-sm text-slate-800 font-medium whitespace-pre-wrap">{nota.descricao_servico || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Código Tributação Nacional</p><p className="text-sm text-slate-800 font-medium">{nota.cod_trib_nac || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Código Tributação Municipal</p><p className="text-sm text-slate-800 font-medium">{nota.cod_trib_mun || '-'}</p></div>
                  <div className="col-span-2"><p className="text-xs text-slate-500">Código NBS</p><p className="text-sm text-slate-800 font-medium">{nota.cod_nbs || '-'}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Valores</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><p className="text-xs text-slate-500">Valor do Serviço</p><p className="text-sm text-slate-800 font-medium">{formatBRL(nota.v_servico)}</p></div>
                  <div><p className="text-xs text-slate-500">Base de Cálculo</p><p className="text-sm text-slate-800 font-medium">{formatBRL(nota.v_bc)}</p></div>
                  <div><p className="text-xs text-slate-500">Alíquota ISS</p><p className="text-sm text-slate-800 font-medium">{nota.aliq_iss ? `${Number(nota.aliq_iss).toLocaleString('pt-BR', {minimumFractionDigits: 2})}%` : '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Valor ISS</p><p className="text-sm text-slate-800 font-medium">{formatBRL(nota.v_issqn)}</p></div>
                  <div><p className="text-xs text-slate-500">Valor Líquido</p><p className="text-sm text-slate-800 font-medium">{formatBRL(nota.v_liquido)}</p></div>
                  <div><p className="text-xs text-slate-500">Tributos Federais</p><p className="text-sm text-slate-800 font-medium">{formatBRL(nota.v_trib_fed)}</p></div>
                  <div><p className="text-xs text-slate-500">Tributos Estaduais</p><p className="text-sm text-slate-800 font-medium">{formatBRL(nota.v_trib_est)}</p></div>
                  <div><p className="text-xs text-slate-500">Tributos Municipais</p><p className="text-sm text-slate-800 font-medium">{formatBRL(nota.v_trib_mun)}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Local</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><p className="text-xs text-slate-500">Local Emissão</p><p className="text-sm text-slate-800 font-medium">{nota.loc_emissao || '-'}</p></div>
                  <div><p className="text-xs text-slate-500">Local Prestação</p><p className="text-sm text-slate-800 font-medium">{nota.loc_prestacao || '-'}</p></div>
                </div>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Categoria</h3>
                <p className="text-sm text-slate-800 font-medium">{categoriaNome}</p>

                <h3 className="text-sm font-semibold text-slate-700 border-b pb-1 mb-3 mt-4">Datas</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-2">
                  <div><p className="text-xs text-slate-500">Criado em</p><p className="text-sm text-slate-800 font-medium">{formatDate(nota.created_at)}</p></div>
                  <div><p className="text-xs text-slate-500">Atualizado em</p><p className="text-sm text-slate-800 font-medium">{formatDate(nota.updated_at)}</p></div>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
