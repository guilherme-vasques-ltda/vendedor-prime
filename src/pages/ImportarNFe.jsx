import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { UploadCloud, FileText, Trash2, Loader2, Search, X, ChevronDown, ChevronUp, ChevronRight, ChevronLeft, Package, Info, FileX2, CheckCircle2, AlertTriangle, Copy, ArrowUpDown, ArrowUp, ArrowDown, Link2, Ban, DollarSign, Settings, Boxes, RotateCcw, Lock, Download, MoreVertical } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import * as XLSX from 'xlsx';
import LancarEstoqueDialog from '@/components/estoque/LancarEstoqueDialog';
import LancarEstoqueSaidaDialog from '@/components/estoque/LancarEstoqueSaidaDialog';
import LancarTransferenciaSimbolica from '@/components/estoque/LancarTransferenciaSimbolica';
import LancarContasPagarDialog from '@/components/nfe/LancarContasPagarDialog';
import NfeDefaultsDialog from '@/components/nfe/NfeDefaultsDialog';
import PatrimonioFromNFeDialog from '@/components/nfe/PatrimonioFromNFeDialog';
import NotaDetail from '@/components/nfe/NotaDetail';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { consultaStatusNFe } from '@/components/nfe/statusNotas';
import { formatBRL, formatDate } from '@/components/nfe/nfe-helpers';

const MONTH_NAMES = ['Todos', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

const formatFileSize = (bytes) => {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
};

export default function ImportarNFe() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [files, setFiles] = useState([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importProgress, setImportProgress] = useState(null);
  const [updateMode, setUpdateMode] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showImportArea, setShowImportArea] = useState(false);

  const savedFilters = React.useMemo(() => {
    try {
      const saved = localStorage.getItem('nfe_filters');
      return saved ? JSON.parse(saved) : {};
    } catch { return {}; }
  }, []);

  const [activeTab, setActiveTab] = useState(savedFilters.activeTab || '');
  const [subClassificacao, setSubClassificacao] = useState(savedFilters.subClassificacao || '');
  const classificacao = useMemo(() => {
    if (subClassificacao) return subClassificacao;
    if (activeTab === 'entrada_group') return 'entrada,devolucao,retorno_simbolico';
    if (activeTab === 'saida_group') return 'saida,devolucao_compra,envio_simbolico,bonificacao';
    return '';
  }, [activeTab, subClassificacao]);
  const [search, setSearch] = useState(savedFilters.search || '');
  const [debouncedSearch, setDebouncedSearch] = useState(savedFilters.search || '');
  const [page, setPage] = useState(1);
  const [expandedNota, setExpandedNota] = useState(null);
  const [detailDialog, setDetailDialog] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [filterYear, setFilterYear] = useState(savedFilters.filterYear ?? new Date().getFullYear());
  const [filterMonth, setFilterMonth] = useState(savedFilters.filterMonth ?? 0);
  const [sortField, setSortField] = useState(savedFilters.sortField || 'dh_emi');
  const [sortDir, setSortDir] = useState(savedFilters.sortDir || 'desc');
  const [filterFornecedorTipo, setFilterFornecedorTipo] = useState(savedFilters.filterFornecedorTipo || '');
  const [filterTagStatus, setFilterTagStatus] = useState(savedFilters.filterTagStatus || '');
  const [filterNaoLancado, setFilterNaoLancado] = useState(savedFilters.filterNaoLancado || false);
  const [filterSerie, setFilterSerie] = useState(savedFilters.filterSerie || '');
  const [filterNnf, setFilterNnf] = useState(savedFilters.filterNnf || '');
  const [filterCanal, setFilterCanal] = useState(savedFilters.filterCanal || '');

  useEffect(() => {
    try {
      localStorage.setItem('nfe_filters', JSON.stringify({
        activeTab, subClassificacao, search, filterYear, filterMonth, sortField, sortDir,
        filterFornecedorTipo, filterTagStatus, filterNaoLancado, filterSerie, filterNnf, filterCanal
      }));
    } catch { }
  }, [activeTab, subClassificacao, search, filterYear, filterMonth, sortField, sortDir, filterFornecedorTipo, filterTagStatus, filterNaoLancado, filterSerie, filterNnf, filterCanal]);

  const clearFilters = () => {
    setActiveTab('');
    setSubClassificacao('');
    setSearch('');
    setFilterYear(new Date().getFullYear());
    setFilterMonth(0);
    setSortField('dh_emi');
    setSortDir('desc');
    setFilterFornecedorTipo('');
    setFilterTagStatus('');
    setFilterNaoLancado(false);
    setFilterSerie('');
    setFilterNnf('');
    setFilterCanal('');
    setPage(1);
    localStorage.removeItem('nfe_filters');
  };

  const hasActiveFilters = activeTab || subClassificacao || search || filterFornecedorTipo || filterTagStatus || filterNaoLancado || filterSerie || filterNnf || filterCanal || filterMonth > 0 || filterYear !== new Date().getFullYear();
  const [selectedNotas, setSelectedNotas] = useState(new Set());
  const [allFilterSelected, setAllFilterSelected] = useState(false);
  const [loadingAllIds, setLoadingAllIds] = useState(false);
  const [batchProcessing, setBatchProcessing] = useState(false);
  const [showPendencias, setShowPendencias] = useState(false);
  const [processingVinculo, setProcessingVinculo] = useState(new Set());
  const [syncingDepara, setSyncingDepara] = useState(false);
  const [lancamentoDialog, setLancamentoDialog] = useState(null);
  const [patrimonioDialog, setPatrimonioDialog] = useState(null);
  const [estoqueDialog, setEstoqueDialog] = useState(null);
  const [estoqueSaidaDialog, setEstoqueSaidaDialog] = useState(null);
  const [transferenciaDialog, setTransferenciaDialog] = useState(null);
  const [selectedContaId, setSelectedContaId] = useState('');
  const [launchingCP, setLaunchingCP] = useState(false);
  const [showDefaultsDialog, setShowDefaultsDialog] = useState(false);
  const [showBatchEstoqueDialog, setShowBatchEstoqueDialog] = useState(false);
  const [batchEstoqueDeposits, setBatchEstoqueDeposits] = useState([]);
  const [batchEstoqueDepositoId, setBatchEstoqueDepositoId] = useState('');
  const [batchEstoqueDepositoOrigemId, setBatchEstoqueDepositoOrigemId] = useState('');
  const [batchEstoqueDepositoDestinoId, setBatchEstoqueDepositoDestinoId] = useState('');
  const [exportingExcel, setExportingExcel] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({ open: false, title: '', description: '', onConfirm: null });

  const empresaId = empresaSelecionada?.id;

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setSelectedNotas(new Set());
    setAllFilterSelected(false);
  }, [page, classificacao, debouncedSearch, filterYear, filterMonth, filterFornecedorTipo, filterTagStatus, filterNaoLancado, filterSerie, filterNnf, filterCanal]);

  const fetchAllFilterIds = async () => {
    setLoadingAllIds(true);
    try {
      const params = new URLSearchParams({ empresa_id: empresaId });
      if (classificacao) params.append('classificacao', classificacao);
      if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
      params.append('_sort', sortParam);
      params.append('_limit', '99999');
      params.append('_page', '1');
      if (filterYear > 0) params.append('_year', String(filterYear));
      if (filterMonth > 0) params.append('_month', String(filterMonth));
      if (filterFornecedorTipo) params.append('fornecedor_tipo', filterFornecedorTipo);
      if (filterTagStatus) params.append('tag_status', filterTagStatus);
      if (filterNaoLancado) params.append('nao_lancado', 'true');
      if (filterSerie) params.append('serie', filterSerie);
      if (filterNnf) params.append('nnf', filterNnf);
      if (filterCanal) params.append('canal_venda', filterCanal);
      const res = await fetch(`/api/nfe?${params}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch');
      const result = await res.json();
      const allIds = (result.data || []).map(n => n.id);
      setSelectedNotas(new Set(allIds));
      setAllFilterSelected(true);
    } catch (err) {
      toast.error('Erro ao selecionar todas as notas');
    } finally {
      setLoadingAllIds(false);
    }
  };

  const sortParam = sortDir === 'desc' ? `-${sortField}` : sortField;

  const { data: notasResult, isLoading: loadingNotas, refetch: refetchNotas } = useQuery({
    queryKey: ['nfe-notas', empresaId, classificacao, debouncedSearch, page, filterYear, filterMonth, sortField, sortDir, filterFornecedorTipo, filterTagStatus, filterNaoLancado, filterSerie, filterNnf, filterCanal],
    queryFn: async () => {
      const params = new URLSearchParams({ empresa_id: empresaId });
      if (classificacao) params.append('classificacao', classificacao);
      if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
      params.append('_sort', sortParam);
      params.append('_limit', '50');
      params.append('_page', String(page));
      if (filterYear > 0) params.append('_year', String(filterYear));
      if (filterMonth > 0) params.append('_month', String(filterMonth));
      if (filterFornecedorTipo) params.append('fornecedor_tipo', filterFornecedorTipo);
      if (filterTagStatus) params.append('tag_status', filterTagStatus);
      if (filterNaoLancado) params.append('nao_lancado', 'true');
      if (filterSerie) params.append('serie', filterSerie);
      if (filterNnf) params.append('nnf', filterNnf);
      if (filterCanal) params.append('canal_venda', filterCanal);
      const res = await fetch(`/api/nfe?${params}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
    enabled: !!empresaId,
  });

  const notas = notasResult?.data || [];
  const totalNotas = notasResult?.total || 0;
  const totalPages = notasResult?.totalPages || 1;

  const { data: kpiResult } = useQuery({
    queryKey: ['nfe-kpis', empresaId, filterYear, filterMonth, debouncedSearch, filterFornecedorTipo],
    queryFn: async () => {
      const params = new URLSearchParams({ empresa_id: empresaId });
      params.append('_limit', '1');
      params.append('_page', '1');
      if (filterYear > 0) params.append('_year', String(filterYear));
      if (filterMonth > 0) params.append('_month', String(filterMonth));
      if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
      if (filterFornecedorTipo) params.append('fornecedor_tipo', filterFornecedorTipo);
      const res = await fetch(`/api/nfe?${params}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
    enabled: !!empresaId,
  });

  const kpis = useMemo(() => ({
    total: kpiResult?.total || 0,
    totalEntrada: kpiResult?.total_entrada || 0,
    totalSaida: kpiResult?.total_saida || 0,
    totalDevolucao: kpiResult?.total_devolucao || 0,
    totalDevolucaoCompra: kpiResult?.total_devolucao_compra || 0,
    totalRetornoSimbolico: kpiResult?.total_retorno_simbolico || 0,
    totalEnvioSimbolico: kpiResult?.total_envio_simbolico || 0,
  }), [kpiResult]);

  const { data: contasData } = useQuery({
    queryKey: ['contas-list', empresaId],
    queryFn: async () => {
      const res = await base44.functions.invoke('getContas', { empresaId });
      return res.data;
    },
    enabled: !!empresaId,
  });

  const contasList = contasData?.contas || [];
  const contaPadrao = contasList.find(c => c.conta_padrao);

  const { data: categoriasData } = useQuery({
    queryKey: ['categorias-list', empresaId],
    queryFn: async () => {
      const res = await fetch(`/api/entities/Categoria?empresa_id=${empresaId}`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!empresaId,
  });
  const categoriasList = categoriasData || [];

  const { data: centrosCustoData } = useQuery({
    queryKey: ['centros-custo-list', empresaId],
    queryFn: async () => {
      const res = await fetch(`/api/entities/CentroCusto?empresa_id=${empresaId}`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!empresaId,
  });
  const centrosCustoList = (centrosCustoData || []).filter(c => c.ativo !== false);

  const { data: nfeDefaults, refetch: refetchDefaults } = useQuery({
    queryKey: ['nfe-cp-defaults', empresaId],
    queryFn: async () => {
      const res = await fetch(`/api/nfe-contas-pagar-defaults?empresa_id=${empresaId}`, { credentials: 'include' });
      if (!res.ok) return {};
      return res.json();
    },
    enabled: !!empresaId,
  });

  const idsVisiveis = notas.map(nota => nota.id);
  const lancamentos = useQuery(consultaStatusNFe('lancamentos', empresaId, idsVisiveis, lancamentoDialog?.id));
  const patrimonio = useQuery(consultaStatusNFe('patrimonio', empresaId, idsVisiveis));
  const estoque = useQuery(consultaStatusNFe('estoque', empresaId, idsVisiveis));
  const nfeLancamentosMap = lancamentos.data;
  const nfePatrimonioMap = patrimonio.data;
  const nfeEstoqueMap = estoque.data;
  const statusPendentes = [lancamentos, patrimonio, estoque].filter(consulta => !consulta.data);
  const erroStatus = statusPendentes.some(consulta => consulta.isError);

  const { data: periodosFechados = [] } = useQuery({
    queryKey: ['estoque-fechamentos', empresaId],
    queryFn: async () => {
      if (!empresaId) return [];
      const res = await fetch(`/api/estoque/fechamentos?empresa_id=${empresaId}`, { credentials: 'include' });
      if (!res.ok) return [];
      const data = await res.json();
      return data.filter(f => f.status === 'fechado').map(f => f.periodo);
    },
    enabled: !!empresaId,
  });

  const isPeriodoFechado = (dhEmi) => {
    if (!dhEmi || periodosFechados.length === 0) return false;
    const d = new Date(dhEmi);
    const periodo = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return periodosFechados.includes(periodo);
  };

  const { data: cardsStatus } = useQuery({
    queryKey: ['nfe-cards-status', empresaId],
    queryFn: async () => {
      const res = await fetch(`/api/nfe-cards-status?empresa_id=${empresaId}`, { credentials: 'include' });
      if (!res.ok) return { aguarda_conferencia: 0, nao_lancados: 0 };
      return res.json();
    },
    enabled: !!empresaId,
  });

  const handleFiles = useCallback((newFiles) => {
    const validFiles = Array.from(newFiles).filter(f =>
      f.name.toLowerCase().endsWith('.xml') || f.name.toLowerCase().endsWith('.zip')
    );
    if (validFiles.length === 0) {
      toast.error('Selecione arquivos .xml ou .zip');
      return;
    }
    setFiles(prev => [...prev, ...validFiles]);
    setImportResult(null);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback(() => setDragOver(false), []);

  const removeFile = (index) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const [bulkRegistering, setBulkRegistering] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);
  const [excluindoCanceladas, setExcluindoCanceladas] = useState(false);
  const [showExcluirDialog, setShowExcluirDialog] = useState(false);
  const [showActions, setShowActions] = useState(false);

  const showConfirm = (title, description, onConfirm) => {
    setConfirmDialog({ open: true, title, description, onConfirm });
  };
  const closeConfirm = () => setConfirmDialog({ open: false, title: '', description: '', onConfirm: null });

  const handleSincronizarDepara = async () => {
    setSyncingDepara(true);
    try {
      const resp = await fetch('/api/nfe/sincronizar-depara', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ empresa_id: empresaId }),
      });
      const data = await resp.json();
      if (data.success) {
        toast.success(`DE-PARA sincronizado! ${data.atualizados} itens atualizados.`);
        queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
      } else {
        toast.error(data.error || 'Erro ao sincronizar');
      }
    } catch (err) {
      toast.error('Erro ao sincronizar DE-PARA');
    } finally {
      setSyncingDepara(false);
    }
  };

  const handleReprocessarClassificacao = async () => {
    setReprocessing(true);
    try {
      const res = await fetch('/api/nfe/reprocessar-classificacao', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Erro ao reprocessar');
      if (result.updated > 0) {
        toast.success(`${result.updated} nota(s) reclassificada(s) com sucesso!`);
        queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
        queryClient.invalidateQueries({ queryKey: ['nfe-kpis'] });
      } else {
        toast.info('Nenhuma nota precisou ser reclassificada.');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setReprocessing(false);
    }
  };

  const handleBulkRegisterSuppliers = async () => {
    if (!empresaId) {
      toast.error('Selecione uma empresa.');
      return;
    }
    setBulkRegistering(true);
    try {
      const res = await fetch('/api/nfe/bulk-register-suppliers', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ empresa_id: empresaId }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Erro ao cadastrar fornecedores');
      const total = (result.cadastrados || 0) + (result.fornecedores_criados || 0);
      const parts = [];
      if (result.cadastrados > 0) parts.push(`${result.cadastrados} contato(s) cadastrado(s)`);
      if (result.fornecedores_criados > 0) parts.push(`${result.fornecedores_criados} fornecedor(es) cadastrado(s)`);
      if (result.ja_existentes > 0) parts.push(`${result.ja_existentes} já existente(s)`);
      if (result.erros > 0) parts.push(`${result.erros} erro(s)`);
      const msg = `Resultado: ${parts.join(', ')}. Notas de entrada analisadas: ${result.total_notas_entrada}.`;
      if (total > 0) {
        toast.success(msg, { duration: 8000 });
      } else {
        toast.info(msg, { duration: 8000 });
      }
      queryClient.invalidateQueries({ queryKey: ['fornecedores_mp'] });
      queryClient.invalidateQueries({ queryKey: ['entities', 'Contato'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBulkRegistering(false);
    }
  };

  const handleExcluirCanceladas = async () => {
    setExcluindoCanceladas(true);
    try {
      const result = await base44.functions.invoke('excluirCanceladas', { empresa_id: empresaId });
      if (result.removidos > 0) {
        toast.success(`${result.removidos} nota(s) cancelada(s) removida(s). Estoque estornado: ${result.estoqueEstornado}, Lançamentos removidos: ${result.lancamentosRemovidos}`);
        queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
        queryClient.invalidateQueries({ queryKey: ['nfe-kpis'] });
      } else {
        toast.info('Nenhuma nota cancelada encontrada para exclusão.');
      }
    } catch (err) {
      toast.error('Erro ao excluir canceladas: ' + err.message);
    } finally {
      setExcluindoCanceladas(false);
    }
  };

  const handleImport = async () => {
    if (!empresaId) {
      toast.error('Selecione uma empresa.');
      return;
    }
    if (files.length === 0) {
      toast.error('Adicione arquivos para importar.');
      return;
    }

    setImporting(true);
    setImportResult(null);
    setImportProgress(null);

    try {
      const formData = new FormData();
      formData.append('empresa_id', empresaId);
      files.forEach(f => formData.append('files', f));

      const res = await fetch('/api/nfe/import', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Erro na importação');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === 'phase') {
                setImportProgress(prev => ({ ...prev, phase: data.phase, message: data.message, total: data.total || prev?.total }));
              } else if (data.type === 'extracting_progress') {
                setImportProgress(prev => ({ ...prev, phase: 'extracting', extractCurrent: data.current, extractTotal: data.total, message: data.message || prev?.message }));
              } else if (data.type === 'progress') {
                setImportProgress({ phase: 'importing', current: data.current, total: data.total, importados: data.importados, duplicados: data.duplicados, erros: data.erros });
              } else if (data.type === 'complete') {
                setImportResult(data);
                setFiles([]);
                setImportProgress(null);
                if (data.importados > 0) toast.success(`${data.importados} nota(s) importada(s) com sucesso!`);
                if (data.duplicados > 0) toast.info(`${data.duplicados} nota(s) duplicada(s) ignorada(s).`);
                if (data.erros > 0) toast.error(`${data.erros} erro(s) na importação.`);
                queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
                queryClient.invalidateQueries({ queryKey: ['nfe-kpis'] });
              } else if (data.type === 'error') {
                throw new Error(data.message);
              }
            } catch (e) {
              if (e.message && !e.message.includes('JSON')) throw e;
            }
          }
        }
      }
    } catch (err) {
      toast.error(err.message || 'Erro ao importar notas.');
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const exportToExcel = async () => {
    if (!empresaId) {
      toast.error('Selecione uma empresa.');
      return;
    }

    setExportingExcel(true);
    try {
      const params = new URLSearchParams({ empresa_id: empresaId });
      if (classificacao) params.append('classificacao', classificacao);
      if (debouncedSearch.trim()) params.append('search', debouncedSearch.trim());
      params.append('_sort', sortParam);
      params.append('_limit', '99999');
      params.append('_page', '1');
      if (filterYear > 0) params.append('_year', String(filterYear));
      if (filterMonth > 0) params.append('_month', String(filterMonth));
      if (filterFornecedorTipo) params.append('fornecedor_tipo', filterFornecedorTipo);
      if (filterTagStatus) params.append('tag_status', filterTagStatus);
      if (filterNaoLancado) params.append('nao_lancado', 'true');
      if (filterSerie) params.append('serie', filterSerie);
      if (filterNnf) params.append('nnf', filterNnf);
      if (filterCanal) params.append('canal_venda', filterCanal);

      const res = await fetch(`/api/nfe?${params}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao buscar dados para exportação');

      const result = await res.json();
      const data = result.data || [];

      if (data.length === 0) {
        toast.error('Nenhum dado para exportar com os filtros aplicados.');
        return;
      }

      const mappedData = data.map(nota => ({
        'Número': nota.nnf || '',
        'Série': nota.serie || '',
        'Chave NF': nota.chave_acesso || '',
        'Canal': nota.canal_venda || '',
        'Classificação': nota.classificacao || '',
        'Status': nota.tag_status || '',
        'Emitente': nota.emit_x_nome || '',
        'CNPJ Emitente': nota.emit_cnpj || '',
        'Destinatário': nota.dest_x_nome || '',
        'CNPJ Destinatário': nota.dest_cnpj || '',
        'Natureza da Operação': nota.nat_op || '',
        'Data Emissão': nota.dh_emi ? formatDate(nota.dh_emi) : '',
        'Valor NF': Number(nota.total_vnf) || 0,
        'CFOP': nota.cfop || '',
        'Tipo Fornecedor': nota.fornecedor_tipo || '',
      }));

      const ws = XLSX.utils.json_to_sheet(mappedData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Notas Fiscais');

      const now = new Date();
      const dateStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      const fileName = `notas_fiscais_${dateStr}.xlsx`;

      XLSX.writeFile(wb, fileName);
      toast.success(`Exportação concluída! ${data.length} nota(s) exportada(s).`);
    } catch (err) {
      toast.error('Erro ao exportar: ' + err.message);
    } finally {
      setExportingExcel(false);
    }
  };

  const handleStartUpdate = async () => {
    if (!empresaId) {
      toast.error('Selecione uma empresa.');
      return;
    }
    if (files.length === 0) {
      toast.error('Adicione arquivos para atualizar.');
      return;
    }

    setImporting(true);
    setImportResult(null);
    setImportProgress(null);

    try {
      const formData = new FormData();
      formData.append('empresa_id', empresaId);
      files.forEach(f => formData.append('files', f));

      const res = await fetch('/api/nfe/update', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Erro na atualização');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === 'phase') {
                setImportProgress(prev => ({ ...prev, phase: data.phase, message: data.message, total: data.total || prev?.total }));
              } else if (data.type === 'extracting_progress') {
                setImportProgress(prev => ({ ...prev, phase: 'extracting', extractCurrent: data.current, extractTotal: data.total, message: data.message || prev?.message }));
              } else if (data.type === 'progress') {
                setImportProgress({ phase: 'updating', current: data.current, total: data.total, atualizados: data.atualizados, nao_encontrados: data.nao_encontrados, erros: data.erros });
              } else if (data.type === 'complete') {
                setImportResult(data);
                setFiles([]);
                setImportProgress(null);
                if (data.atualizados > 0) toast.success(`${data.atualizados} nota(s) atualizada(s) com sucesso!`);
                if (data.nao_encontrados > 0) toast.info(`${data.nao_encontrados} nota(s) não encontrada(s).`);
                if (data.erros > 0) toast.error(`${data.erros} erro(s) na atualização.`);
                queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
                queryClient.invalidateQueries({ queryKey: ['nfe-kpis'] });
              } else if (data.type === 'error') {
                toast.error(data.message);
              }
            } catch (e) { }
          }
        }
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleProcessarVinculo = async (notaId, e) => {
    e.stopPropagation();
    setProcessingVinculo(prev => new Set(prev).add(notaId));
    try {
      const res = await fetch(`/api/nfe/${notaId}/processar-vinculo`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Erro ao processar vínculo');
      const parts = [];
      parts.push(`Fornecedor: ${result.fornecedor}`);
      parts.push(`Itens da nota: ${result.itens_nota}`);
      if (result.itens_novos > 0) parts.push(`Novos itens: ${result.itens_novos}`);
      parts.push(`Total itens fornecedor: ${result.itens_total}`);
      parts.push(`Vinculados: ${result.itens_vinculados}`);
      toast.success(parts.join(' | '), { duration: 8000 });
      queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
      queryClient.invalidateQueries({ queryKey: ['fornecedores_mp'] });
      queryClient.invalidateQueries({ queryKey: ['item_fornecedor'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setProcessingVinculo(prev => {
        const next = new Set(prev);
        next.delete(notaId);
        return next;
      });
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const res = await fetch(`/api/nfe/${id}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao excluir');
      return res.json();
    },
    onSuccess: () => {
      toast.success('Nota excluída com sucesso.');
      queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
      queryClient.invalidateQueries({ queryKey: ['nfe-kpis'] });
      setDeleteTarget(null);
    },
    onError: () => {
      toast.error('Erro ao excluir nota.');
    },
  });

  return (
    <div className="p-6 lg:p-8 space-y-8 bg-slate-50/50 min-h-screen">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Notas Fiscais</h1>
          <p className="text-slate-500 mt-1">Importe e gerencie suas notas fiscais eletrônicas.</p>
        </div>
        <Button
          variant="outline"
          onClick={() => setShowActions(v => !v)}
          className="border-slate-300 shadow-sm"
        >
          {showActions ? <ChevronUp className="w-4 h-4 mr-2" /> : <ChevronDown className="w-4 h-4 mr-2" />}
          Ações
        </Button>
      </div>

      {showActions && (
        <TooltipProvider>
          <div className="flex flex-wrap items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  onClick={handleReprocessarClassificacao}
                  disabled={reprocessing || !empresaId}
                  className="border-slate-300 shadow-sm"
                >
                  {reprocessing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ArrowUpDown className="w-4 h-4 mr-2" />}
                  Classificação
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Reclassifica automaticamente todas as notas fiscais (entrada, saída, devolução) com base nas regras do sistema</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  onClick={handleBulkRegisterSuppliers}
                  disabled={bulkRegistering || !empresaId}
                  className="border-slate-300 shadow-sm"
                >
                  {bulkRegistering ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Package className="w-4 h-4 mr-2" />}
                  Fornecedores
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Cadastra automaticamente os fornecedores encontrados nas notas fiscais que ainda não estão registrados</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  onClick={handleSincronizarDepara}
                  disabled={syncingDepara || !empresaId}
                  className="border-slate-300 shadow-sm"
                >
                  {syncingDepara ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Link2 className="w-4 h-4 mr-2" />}
                  DE-PARA
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Sincroniza o mapeamento de códigos dos canais de venda (DE-PARA SKU) com os produtos das notas fiscais</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  onClick={() => setShowDefaultsDialog(true)}
                  className="border-slate-300 shadow-sm"
                >
                  <Settings className="w-4 h-4 mr-2" />
                  Padrões
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Configurar conta e categoria padrão para lançamentos automáticos de Contas a Pagar</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  onClick={() => setShowExcluirDialog(true)}
                  disabled={excluindoCanceladas || !empresaId}
                  className="border-red-300 text-red-600 hover:bg-red-50 shadow-sm"
                >
                  {excluindoCanceladas ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
                  Excluir Canceladas
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Remove todas as notas fiscais canceladas e reverte lançamentos e movimentações de estoque associados</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant={updateMode ? 'secondary' : 'outline'} onClick={() => { setUpdateMode(v => !v); setShowImportArea(false); }} className="shadow-sm">
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Atualizar
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Reenviar arquivos XML para atualizar notas já importadas com dados mais recentes</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant={showImportArea ? 'secondary' : 'default'} onClick={() => { setShowImportArea(v => !v); setUpdateMode(false); }} className="shadow-sm bg-slate-900 hover:bg-slate-800 text-white">
                  <UploadCloud className="w-4 h-4 mr-2" />
                  Importar
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Importar novos arquivos XML ou ZIP de notas fiscais eletrônicas para o sistema</p>
              </TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      )}

      <AlertDialog open={showExcluirDialog} onOpenChange={setShowExcluirDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Notas Canceladas</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação irá remover todas as notas fiscais canceladas e reverter os lançamentos e movimentações de estoque associados. Deseja continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => handleExcluirCanceladas()}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Confirmar Exclusão
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      {showActions && showImportArea && (<Card className="p-6 border-blue-100 bg-blue-50/30 shadow-sm">
        <div className="space-y-4">
          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${dragOver
              ? 'border-blue-500 bg-blue-50'
              : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50'
              }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xml,.zip"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="w-14 h-14 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-3">
              <UploadCloud className="w-7 h-7 text-slate-500" />
            </div>
            <h3 className="text-base font-medium text-slate-700">Arraste arquivos aqui ou clique para selecionar</h3>
            <p className="text-sm text-slate-400 mt-1">Suporta arquivos .XML e .ZIP</p>
          </div>

          {files.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="space-y-2"
            >
              <div className="text-sm font-medium text-slate-700">
                {files.length} arquivo(s) selecionado(s)
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {files.map((file, i) => (
                  <div key={i} className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-slate-400" />
                      <span className="text-sm text-slate-700 truncate max-w-xs">{file.name}</span>
                      <span className="text-xs text-slate-400">{formatFileSize(file.size)}</span>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); removeFile(i); }} className="text-slate-400 hover:text-red-500">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <Button onClick={handleImport} disabled={importing} className="w-full sm:w-auto">
                {importing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <UploadCloud className="w-4 h-4 mr-2" />}
                Importar
              </Button>
            </motion.div>
          )}

          {importing && importProgress && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="bg-blue-50 rounded-xl p-4 border border-blue-200 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span className="text-sm font-medium text-blue-800">{importProgress.message || 'Processando...'}</span>
              </div>
              {importProgress.phase === 'extracting' && importProgress.extractCurrent > 0 && (
                <div>
                  <div className="flex justify-between text-xs text-blue-600 mb-1">
                    <span>Extraindo XMLs</span>
                    <span>{importProgress.extractCurrent?.toLocaleString('pt-BR')}{importProgress.extractTotal ? ` / ${importProgress.extractTotal.toLocaleString('pt-BR')}` : ' extraídos'}</span>
                  </div>
                  {importProgress.extractTotal && (
                    <div className="w-full bg-blue-100 rounded-full h-2">
                      <div className="bg-blue-500 h-2 rounded-full transition-all" style={{ width: `${(importProgress.extractCurrent / importProgress.extractTotal) * 100}%` }} />
                    </div>
                  )}
                </div>
              )}
              {importProgress.phase === 'importing' && importProgress.total && (
                <div>
                  <div className="flex justify-between text-xs text-blue-600 mb-1">
                    <span>Importando notas</span>
                    <span>{importProgress.current?.toLocaleString('pt-BR')} / {importProgress.total?.toLocaleString('pt-BR')}</span>
                  </div>
                  <div className="w-full bg-blue-100 rounded-full h-2">
                    <div className="bg-blue-500 h-2 rounded-full transition-all" style={{ width: `${(importProgress.current / importProgress.total) * 100}%` }} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    <div className="text-center">
                      <div className="text-xs text-slate-500">Importados</div>
                      <div className="text-sm font-bold text-emerald-600">{importProgress.importados?.toLocaleString('pt-BR')}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-xs text-slate-500">Duplicados</div>
                      <div className="text-sm font-bold text-amber-600">{importProgress.duplicados?.toLocaleString('pt-BR')}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-xs text-slate-500">Erros</div>
                      <div className="text-sm font-bold text-red-600">{importProgress.erros?.toLocaleString('pt-BR')}</div>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          <AnimatePresence>
            {importResult && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="bg-slate-50 rounded-xl p-4 border border-slate-200"
              >
                <h4 className="text-sm font-semibold text-slate-700 mb-3">Resultado da Importação</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="flex items-center gap-2">
                    <Info className="w-4 h-4 text-slate-500" />
                    <div>
                      <div className="text-xs text-slate-500">Total</div>
                      <div className="text-lg font-bold text-slate-900">{importResult.total}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <div>
                      <div className="text-xs text-slate-500">Importados</div>
                      <div className="text-lg font-bold text-emerald-600">{importResult.importados}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Copy className="w-4 h-4 text-amber-500" />
                    <div>
                      <div className="text-xs text-slate-500">Duplicados</div>
                      <div className="text-lg font-bold text-amber-600">{importResult.duplicados}</div>
                    </div>
                  </div>
                  {importResult.cancelados > 0 && (
                    <div className="flex items-center gap-2">
                      <Ban className="w-4 h-4 text-red-400" />
                      <div>
                        <div className="text-xs text-slate-500">Canceladas (removidas)</div>
                        <div className="text-lg font-bold text-red-500">{importResult.cancelados}</div>
                      </div>
                    </div>
                  )}
                  {importResult.erros > 0 && (
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-500" />
                      <div>
                        <div className="text-xs text-slate-500">Erros</div>
                        <div className="text-lg font-bold text-red-600">{importResult.erros}</div>
                      </div>
                    </div>
                  )}
                </div>
                {importResult.detalhes_erros && importResult.detalhes_erros.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {importResult.detalhes_erros.map((err, i) => (
                      <div key={i} className="text-xs text-red-600 bg-red-50 rounded px-2 py-1">{err.arquivo}: {err.erro}</div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </Card>)}

      {showActions && updateMode && (<Card className="p-6">
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
            <p className="text-sm text-amber-800">
              <strong>Modo Atualização:</strong> Reimporte os XMLs das notas já cadastradas para preencher campos que estavam faltando. O código do item (c_prod) não será alterado.
            </p>
          </div>
          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${dragOver
              ? 'border-amber-500 bg-amber-50'
              : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50'
              }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xml,.zip"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="w-14 h-14 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-3">
              <ArrowUpDown className="w-7 h-7 text-amber-600" />
            </div>
            <h3 className="text-base font-medium text-slate-700">Arraste XMLs aqui para atualizar notas existentes</h3>
            <p className="text-sm text-slate-400 mt-1">Suporta arquivos .XML e .ZIP</p>
          </div>

          {files.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">{files.length} arquivo(s) selecionado(s)</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setFiles([])}>
                    <X className="w-3.5 h-3.5 mr-1" /> Limpar
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleStartUpdate}
                    disabled={importing || files.length === 0}
                    className="bg-amber-600 hover:bg-amber-700"
                  >
                    {importing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ArrowUpDown className="w-4 h-4 mr-2" />}
                    Atualizar {files.length} arquivo(s)
                  </Button>
                </div>
              </div>
            </motion.div>
          )}

          {importProgress && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                <span className="text-sm text-slate-600">{importProgress.message || 'Atualizando...'}</span>
              </div>
              {importProgress.total > 0 && (
                <div className="w-full bg-slate-200 rounded-full h-2">
                  <div
                    className="bg-amber-600 h-2 rounded-full transition-all"
                    style={{ width: `${((importProgress.current || 0) / importProgress.total) * 100}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {importResult && (
            <div className="bg-slate-50 rounded-lg p-4 space-y-1">
              <div className="text-sm font-medium text-slate-700">Resultado da atualização:</div>
              <div className="text-sm text-slate-600">Total processado: {importResult.total}</div>
              {importResult.atualizados > 0 && <div className="text-sm text-emerald-600">Atualizados: {importResult.atualizados}</div>}
              {importResult.nao_encontrados > 0 && <div className="text-sm text-amber-600">Não encontrados: {importResult.nao_encontrados}</div>}
              {importResult.cancelados > 0 && <div className="text-sm text-red-500 font-medium">Canceladas (removidas do banco): {importResult.cancelados}</div>}
              {importResult.erros > 0 && <div className="text-sm text-red-600">Erros: {importResult.erros}</div>}
              {importResult.detalhes_erros && importResult.detalhes_erros.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-200">
                  <div className="text-xs font-medium text-red-600 mb-1">Detalhes dos erros:</div>
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {importResult.detalhes_erros.map((e, idx) => (
                      <div key={idx} className="text-xs text-red-500">
                        <span className="font-medium">{e.arquivo}:</span> {e.erro}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>)}

      {empresaId && (
        <div className="space-y-4">
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 rounded-full bg-slate-400"></div>
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Notas</span>
                </div>
                <div className="text-2xl font-bold text-slate-900">{kpis.total}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm border-l-4 border-l-emerald-500">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Entrada</span>
                </div>
                <div className="text-xl font-bold text-emerald-600">{formatBRL(kpis.totalEntrada)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm border-l-4 border-l-blue-500">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Saída</span>
                </div>
                <div className="text-xl font-bold text-blue-600">{formatBRL(kpis.totalSaida)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm border-l-4 border-l-amber-500">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 rounded-full bg-amber-500"></div>
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Devolução</span>
                </div>
                <div className="text-xl font-bold text-amber-600">{formatBRL(kpis.totalDevolucao)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm border-l-4 border-l-orange-500">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 rounded-full bg-orange-500"></div>
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Dev. Compra</span>
                </div>
                <div className="text-xl font-bold text-orange-600">{formatBRL(kpis.totalDevolucaoCompra)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm border-l-4 border-l-purple-500">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 rounded-full bg-purple-500"></div>
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Ret. Simbólico</span>
                </div>
                <div className="text-xl font-bold text-purple-600">{formatBRL(kpis.totalRetornoSimbolico)}</div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm border-l-4 border-l-indigo-500">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 rounded-full bg-indigo-500"></div>
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Env. Simbólico</span>
                </div>
                <div className="text-xl font-bold text-indigo-600">{formatBRL(kpis.totalEnvioSimbolico)}</div>
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <button
                onClick={() => setShowPendencias(p => !p)}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-orange-500" />
                  <span className="text-sm font-semibold text-slate-700">Pendências</span>
                  {((cardsStatus?.aguarda_conferencia ?? 0) + (cardsStatus?.nao_lancados ?? 0)) > 0 && (
                    <span className="bg-orange-100 text-orange-700 text-xs font-bold px-2 py-0.5 rounded-full">
                      {(cardsStatus?.aguarda_conferencia ?? 0) + (cardsStatus?.nao_lancados ?? 0)}
                    </span>
                  )}
                </div>
                {showPendencias ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>
              {showPendencias && (
                <div className="grid grid-cols-2 gap-3 px-4 pb-4">
                  <div
                    className={`rounded-xl p-4 cursor-pointer transition-all hover:shadow-md ${filterTagStatus === 'Aguarda' && activeTab === 'entrada_group' && !filterNaoLancado
                      ? 'bg-orange-50 border-2 border-orange-400 ring-2 ring-orange-100'
                      : 'bg-slate-50 border border-slate-200 hover:border-orange-300'
                      }`}
                    onClick={() => {
                      const isActive = filterTagStatus === 'Aguarda' && activeTab === 'entrada_group' && !filterNaoLancado;
                      if (isActive) {
                        setFilterTagStatus('');
                        setActiveTab('');
                        setSubClassificacao('');
                      } else {
                        setActiveTab('entrada_group');
                        setSubClassificacao('');
                        setFilterTagStatus('Aguarda');
                        setFilterNaoLancado(false);
                        setFilterYear(0);
                        setFilterMonth(0);
                      }
                      setPage(1);
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <AlertTriangle className="w-4 h-4 text-orange-500" />
                          <span className="text-sm font-medium text-slate-600">Aguarda Conferência</span>
                        </div>
                        <div className="text-3xl font-bold text-orange-500">{cardsStatus?.aguarda_conferencia ?? '-'}</div>
                        <div className="text-xs text-slate-400 mt-1">Notas de entrada pendentes de revisão</div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-slate-300" />
                    </div>
                  </div>
                  <div
                    className={`rounded-xl p-4 cursor-pointer transition-all hover:shadow-md ${filterNaoLancado && activeTab === 'entrada_group' && filterTagStatus === 'Conferido'
                      ? 'bg-red-50 border-2 border-red-400 ring-2 ring-red-100'
                      : 'bg-slate-50 border border-slate-200 hover:border-red-300'
                      }`}
                    onClick={() => {
                      const isActive = filterNaoLancado && activeTab === 'entrada_group' && filterTagStatus === 'Conferido';
                      if (isActive) {
                        setFilterNaoLancado(false);
                        setFilterTagStatus('');
                        setActiveTab('');
                        setSubClassificacao('');
                      } else {
                        setActiveTab('entrada_group');
                        setSubClassificacao('');
                        setFilterTagStatus('Conferido');
                        setFilterNaoLancado(true);
                        setFilterYear(0);
                        setFilterMonth(0);
                      }
                      setPage(1);
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <DollarSign className="w-4 h-4 text-red-500" />
                          <span className="text-sm font-medium text-slate-600">Não Lançados</span>
                        </div>
                        <div className="text-3xl font-bold text-red-500">{cardsStatus?.nao_lancados ?? '-'}</div>
                        <div className="text-xs text-slate-400 mt-1">Conferidos sem contas a pagar</div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-slate-300" />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <Card className="p-0 overflow-hidden">
            <Tabs value={activeTab || 'todas'} onValueChange={(v) => { setActiveTab(v === 'todas' ? '' : v); setSubClassificacao(''); setPage(1); }}>
              <div className="p-4 border-b border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <TabsList>
                    <TabsTrigger value="todas">Todas</TabsTrigger>
                    <TabsTrigger value="entrada_group">Entrada</TabsTrigger>
                    <TabsTrigger value="saida_group">Saída</TabsTrigger>
                  </TabsList>
                  {(activeTab === '' || activeTab === 'entrada_group' || activeTab === 'saida_group') && (
                    <Select value={subClassificacao || 'all'} onValueChange={(v) => { setSubClassificacao(v === 'all' ? '' : v); setPage(1); }}>
                      <SelectTrigger className="w-[160px] h-9">
                        <SelectValue placeholder="Classificação" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{activeTab ? 'Todas do grupo' : 'Todas'}</SelectItem>
                        {(activeTab === '' || activeTab === 'entrada_group') && (
                          <>
                            <SelectItem value="entrada">Entrada</SelectItem>
                            <SelectItem value="devolucao">Devolução</SelectItem>
                            <SelectItem value="retorno_simbolico">Ret. Simbólico</SelectItem>
                          </>
                        )}
                        {(activeTab === '' || activeTab === 'saida_group') && (
                          <>
                            <SelectItem value="saida">Saída</SelectItem>
                            <SelectItem value="devolucao_compra">Dev. Compra</SelectItem>
                            <SelectItem value="envio_simbolico">Env. Simbólico</SelectItem>
                            <SelectItem value="bonificacao">Bonificação</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 bg-slate-50 rounded-lg px-2 py-1">
                    <button onClick={() => { setFilterYear(y => y <= 0 ? new Date().getFullYear() : y - 1); setPage(1); }} className="p-1 rounded hover:bg-slate-200 transition-colors">
                      <ChevronLeft className="w-4 h-4 text-slate-500" />
                    </button>
                    <span className="text-sm font-medium text-slate-700 min-w-[3rem] text-center">{filterYear > 0 ? filterYear : 'Todos'}</span>
                    <button onClick={() => { setFilterYear(y => y <= 0 ? new Date().getFullYear() : y + 1); setPage(1); }} className="p-1 rounded hover:bg-slate-200 transition-colors">
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                    {filterYear > 0 && (
                      <button onClick={() => { setFilterYear(0); setFilterMonth(0); setPage(1); }} className="ml-1 px-2 py-0.5 text-xs rounded-full bg-slate-200 hover:bg-slate-300 text-slate-600 transition-colors">
                        ✕
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1 bg-slate-50 rounded-lg px-2 py-1">
                    <button onClick={() => { setFilterMonth(m => m <= 0 ? 12 : m - 1); setPage(1); }} className="p-1 rounded hover:bg-slate-200 transition-colors">
                      <ChevronLeft className="w-4 h-4 text-slate-500" />
                    </button>
                    <span className="text-sm font-medium text-slate-700 min-w-[5rem] text-center">{MONTH_NAMES[filterMonth]}</span>
                    <button onClick={() => { setFilterMonth(m => m >= 12 ? 0 : m + 1); setPage(1); }} className="p-1 rounded hover:bg-slate-200 transition-colors">
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    </button>
                  </div>
                  <select
                    value={filterFornecedorTipo}
                    onChange={(e) => { setFilterFornecedorTipo(e.target.value); setPage(1); }}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
                  >
                    <option value="">Tipo Fornecedor</option>
                    <option value="Mercadoria para Revenda">Mercadoria p/ Revenda</option>
                    <option value="Suprimentos">Suprimentos</option>
                    <option value="Uso e Consumo">Uso e Consumo</option>
                    <option value="Compra de Ativos">Compra de Ativos</option>
                    <option value="Outras Compras">Outras Compras</option>
                  </select>
                  <select
                    value={filterTagStatus}
                    onChange={(e) => { setFilterTagStatus(e.target.value); setPage(1); }}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
                  >
                    <option value="">Status</option>
                    <option value="Aguarda">Aguarda</option>
                    <option value="Conferido">Conferido</option>
                  </select>
                  <select
                    value={filterCanal}
                    onChange={(e) => { setFilterCanal(e.target.value); setPage(1); }}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
                  >
                    <option value="">Canal</option>
                    <option value="Amazon">Amazon</option>
                    <option value="Mercado Livre">Mercado Livre</option>
                    <option value="Shopee">Shopee</option>
                    <option value="Magalu">Magalu</option>
                    <option value="Americanas">Americanas</option>
                    <option value="Amazon FBA">Amazon FBA</option>
                    <option value="Mercado Livre Full">Mercado Livre Full</option>
                    <option value="Site Próprio">Site Próprio</option>
                    <option value="Olist Marketplaces">Olist Marketplaces</option>
                    <option value="Reposições">Reposições</option>
                    <option value="__sem_canal__">Sem Canal</option>
                  </select>
                  <Input
                    placeholder="Série"
                    value={filterSerie}
                    onChange={(e) => { setFilterSerie(e.target.value); setPage(1); }}
                    className="h-9 w-20"
                  />
                  <Input
                    placeholder="Nº NF"
                    value={filterNnf}
                    onChange={(e) => { setFilterNnf(e.target.value); setPage(1); }}
                    className="h-9 w-24"
                  />
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <Input
                      placeholder="Buscar por emitente, destinatário, nº, chave, nome ou código do item..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                  {hasActiveFilters && (
                    <Button variant="ghost" size="sm" onClick={clearFilters} className="text-xs text-slate-500 hover:text-red-600 shrink-0 gap-1">
                      <X className="w-3.5 h-3.5" /> Limpar Filtros
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={exportToExcel}
                    disabled={exportingExcel || loadingNotas}
                    className="text-xs shrink-0 gap-1"
                  >
                    {exportingExcel ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    Exportar Excel
                  </Button>
                </div>
              </div>

              <div>
                {!loadingNotas && notas.length > 0 && selectedNotas.size > 0 && (
                  <div className="bg-slate-100 border border-slate-200 rounded-lg p-3 mb-2">
                    <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-700">
                        {selectedNotas.size} nota(s) selecionada(s)
                      </span>
                      {allFilterSelected && (
                        <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">
                          Todas do filtro
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                        disabled={batchProcessing}
                        onClick={async () => {
                          setBatchProcessing(true);
                          try {
                            const res = await fetch('/api/nfe/batch-tag-status', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              credentials: 'include',
                              body: JSON.stringify({ ids: Array.from(selectedNotas), tag_status: 'Conferido' }),
                            });
                            if (!res.ok) {
                              const errData = await res.json().catch(() => ({}));
                              throw new Error(errData.error || 'Erro ao conferir notas');
                            }
                            const data = await res.json();
                            toast.success(`${data.updated} nota(s) conferida(s)`);
                            refetchNotas();
                            queryClient.invalidateQueries({ queryKey: ['nfe-cards-status'] });
                            setSelectedNotas(new Set());
                            setAllFilterSelected(false);
                          } catch (err) {
                            toast.error('Erro ao conferir: ' + err.message);
                          } finally {
                            setBatchProcessing(false);
                          }
                        }}
                      >
                        <CheckCircle2 className="w-4 h-4 mr-1" />
                        Conferir
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-blue-300 text-blue-700 hover:bg-blue-50"
                        disabled={batchProcessing}
                        onClick={async () => {
                          if (!contaPadrao?.id) {
                            toast.error('Defina uma conta padrão antes de lançar em lote');
                            return;
                          }
                          setBatchProcessing(true);
                          try {
                            const res = await fetch('/api/nfe/batch-lancar-cp', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              credentials: 'include',
                              body: JSON.stringify({
                                ids: Array.from(selectedNotas),
                                contaId: contaPadrao.id,
                                empresaId
                              }),
                            });
                            if (!res.ok) {
                              const errData = await res.json().catch(() => ({}));
                              throw new Error(errData.error || 'Erro ao lançar contas');
                            }
                            const data = await res.json();
                            toast.success(`${data.launched} nota(s) lançada(s), ${data.skipped} ignorada(s)`);
                            refetchNotas();
                            queryClient.invalidateQueries({ queryKey: ['nfe-lancamentos-map'] });
                            queryClient.invalidateQueries({ queryKey: ['nfe-cards-status'] });
                            setSelectedNotas(new Set());
                            setAllFilterSelected(false);
                          } catch (err) {
                            toast.error('Erro ao lançar: ' + err.message);
                          } finally {
                            setBatchProcessing(false);
                          }
                        }}
                      >
                        <DollarSign className="w-4 h-4 mr-1" />
                        {subClassificacao === 'devolucao_compra' ? 'Lançar Contas a Receber' : 'Lançar Contas a Pagar'}
                      </Button>
                      {(activeTab === 'entrada_group' || activeTab === 'saida_group' || ['entrada', 'saida', 'devolucao', 'devolucao_compra', 'envio_simbolico', 'retorno_simbolico', 'bonificacao'].includes(subClassificacao)) && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-orange-300 text-orange-700 hover:bg-orange-50"
                          disabled={batchProcessing}
                          onClick={async () => {
                            try {
                              const res = await fetch(`/api/entities/EstoqueDeposito?empresa_id=${empresaId}&ativo=true`, { credentials: 'include' });
                              if (!res.ok) throw new Error('Erro ao carregar depósitos');
                              const data = await res.json();
                              const deps = data.data || data;
                              setBatchEstoqueDeposits(deps);
                              const effectiveClass = subClassificacao || (activeTab === 'saida_group' ? 'saida' : activeTab === 'entrada_group' ? 'entrada' : '');
                              if (effectiveClass === 'devolucao') {
                                const temDevolucao = deps.some(d => d.is_padrao_devolucao);
                                const temPrincipal = deps.some(d => d.is_principal);
                                if (!temDevolucao || !temPrincipal) {
                                  toast.error(!temDevolucao
                                    ? 'Nenhum depósito marcado como "Padrão para Devoluções". Configure em Depósitos de Estoque antes de lançar.'
                                    : 'Nenhum depósito marcado como "Principal". Configure em Depósitos de Estoque antes de lançar.');
                                  return;
                                }
                              }
                              const defRes = await fetch(`/api/nfe-contas-pagar-defaults?empresa_id=${empresaId}`, { credentials: 'include' });
                              if (defRes.ok) {
                                const padrao = await defRes.json();
                                if (padrao?.deposito_id) {
                                  if (['saida', 'bonificacao'].includes(effectiveClass)) {
                                    setBatchEstoqueDepositoId(String(padrao.deposito_id));
                                  } else if (effectiveClass === 'envio_simbolico') {
                                    setBatchEstoqueDepositoOrigemId(String(padrao.deposito_id));
                                  } else {
                                    setBatchEstoqueDepositoDestinoId(String(padrao.deposito_id));
                                  }
                                }
                              }
                            } catch (err) {
                              toast.error(err.message);
                            }
                            setShowBatchEstoqueDialog(true);
                          }}
                        >
                          <Boxes className="w-4 h-4 mr-1" />
                          Lançar Estoque em Lote
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => { setSelectedNotas(new Set()); setAllFilterSelected(false); }}
                      >
                        Limpar Seleção
                      </Button>
                    </div>
                    </div>
                    {!allFilterSelected && notas.length > 0 && notas.every(n => selectedNotas.has(n.id)) && totalNotas > notas.length && (
                      <div className="mt-2 pt-2 border-t border-slate-200 text-center">
                        <span className="text-sm text-slate-600">
                          Todas as {notas.length} notas desta página estão selecionadas.{' '}
                        </span>
                        <button
                          onClick={fetchAllFilterIds}
                          disabled={loadingAllIds}
                          className="text-sm font-medium text-blue-600 hover:text-blue-800 underline"
                        >
                          {loadingAllIds ? 'Carregando...' : `Selecionar todas as ${totalNotas} notas do filtro`}
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {notas.length > 0 && erroStatus && (
                  <div role="alert" className="p-3 text-sm text-red-700">
                    Não foi possível consultar a situação das notas.{' '}
                    <button type="button" className="underline" onClick={() => statusPendentes.forEach(consulta => consulta.refetch())}>
                      Tentar novamente
                    </button>
                  </div>
                )}
                {loadingNotas ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin text-brand" />
                  </div>
                ) : notas.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                    <FileX2 className="w-10 h-10 mb-2" />
                    <p className="text-sm">Nenhuma nota encontrada</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">
                          <input
                            type="checkbox"
                            checked={notas.length > 0 && notas.every(n => selectedNotas.has(n.id))}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedNotas(new Set(notas.map(n => n.id)));
                              } else {
                                setSelectedNotas(new Set());
                                setAllFilterSelected(false);
                              }
                            }}
                            className="w-4 h-4 rounded border-slate-300"
                          />
                        </TableHead>
                        <TableHead className="w-8" />
                        <TableHead>Número</TableHead>
                        <TableHead>Série</TableHead>
                        <TableHead className="cursor-pointer select-none" onClick={() => { if (sortField === 'emit_x_nome') { setSortDir(d => d === 'asc' ? 'desc' : 'asc'); } else { setSortField('emit_x_nome'); setSortDir('asc'); } setPage(1); }}>
                          <div className="flex items-center gap-1">
                            Emitente
                            {sortField === 'emit_x_nome' ? (sortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-slate-500" /> : <ArrowDown className="w-3.5 h-3.5 text-slate-500" />) : <ArrowUpDown className="w-3.5 h-3.5 text-slate-300" />}
                          </div>
                        </TableHead>
                        <TableHead>Destinatário</TableHead>
                        <TableHead className="cursor-pointer select-none" onClick={() => { if (sortField === 'dh_emi') { setSortDir(d => d === 'asc' ? 'desc' : 'asc'); } else { setSortField('dh_emi'); setSortDir('desc'); } setPage(1); }}>
                          <div className="flex items-center gap-1">
                            Data Emissão
                            {sortField === 'dh_emi' ? (sortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-slate-500" /> : <ArrowDown className="w-3.5 h-3.5 text-slate-500" />) : <ArrowUpDown className="w-3.5 h-3.5 text-slate-300" />}
                          </div>
                        </TableHead>
                        <TableHead className="text-right cursor-pointer select-none" onClick={() => { if (sortField === 'total_vnf') { setSortDir(d => d === 'asc' ? 'desc' : 'asc'); } else { setSortField('total_vnf'); setSortDir('desc'); } setPage(1); }}>
                          <div className="flex items-center justify-end gap-1">
                            Valor NF
                            {sortField === 'total_vnf' ? (sortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-slate-500" /> : <ArrowDown className="w-3.5 h-3.5 text-slate-500" />) : <ArrowUpDown className="w-3.5 h-3.5 text-slate-300" />}
                          </div>
                        </TableHead>
                        <TableHead>Classificação</TableHead>
                        <TableHead>Tipo Fornecedor</TableHead>
                        <TableHead>CFOP</TableHead>
                        <TableHead>Canal</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="w-8">$</TableHead>
                        <TableHead className="w-8" />
                        <TableHead className="w-8" />
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {notas.map((nota) => (
                        <React.Fragment key={nota.id}>
                          <TableRow
                            className={`cursor-pointer ${nota.tag_status === 'Cancelada' ? 'line-through opacity-50' : ''}`}
                            onClick={() => setExpandedNota(expandedNota === nota.id ? null : nota.id)}
                          >
                            <TableCell className="w-10" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={selectedNotas.has(nota.id)}
                                onChange={(e) => {
                                  const next = new Set(selectedNotas);
                                  if (e.target.checked) next.add(nota.id);
                                  else next.delete(nota.id);
                                  setSelectedNotas(next);
                                  setAllFilterSelected(false);
                                }}
                                className="w-4 h-4 rounded border-slate-300"
                              />
                            </TableCell>
                            <TableCell>
                              {expandedNota === nota.id ? (
                                <ChevronUp className="w-4 h-4 text-slate-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-slate-400" />
                              )}
                            </TableCell>
                            <TableCell className="font-medium">{nota.nnf || '-'}</TableCell>
                            <TableCell>{nota.serie || '-'}</TableCell>
                            <TableCell className="max-w-[180px] truncate">{nota.emit_x_nome || '-'}</TableCell>
                            <TableCell className="max-w-[180px] truncate">{nota.dest_x_nome || '-'}</TableCell>
                            <TableCell>{formatDate(nota.dh_emi)}</TableCell>
                            <TableCell className="text-right font-medium">{formatBRL(nota.total_vnf)}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className={
                                nota.classificacao === 'entrada'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                  : nota.classificacao === 'devolucao'
                                    ? 'border-amber-300 bg-amber-50 text-amber-700'
                                    : nota.classificacao === 'devolucao_compra'
                                      ? 'border-orange-300 bg-orange-50 text-orange-700'
                                      : nota.classificacao === 'retorno_simbolico'
                                        ? 'border-purple-300 bg-purple-50 text-purple-700'
                                        : nota.classificacao === 'envio_simbolico'
                                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                                          : nota.classificacao === 'bonificacao'
                                            ? 'border-violet-300 bg-violet-50 text-violet-700'
                                            : 'border-blue-300 bg-blue-50 text-blue-700'
                              }>
                                {nota.classificacao === 'entrada' ? 'Entrada' : nota.classificacao === 'devolucao' ? 'Devolução' : nota.classificacao === 'devolucao_compra' ? 'Dev. Compra' : nota.classificacao === 'retorno_simbolico' ? 'Retorno Simbólico' : nota.classificacao === 'envio_simbolico' ? 'Envio Simbólico' : nota.classificacao === 'bonificacao' ? 'Bonificação' : 'Saída'}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {nota.classificacao === 'entrada' && nota.fornecedor_tipo ? (
                                <Badge variant="outline" className={
                                  nota.fornecedor_tipo === 'Mercadoria para Revenda' ? 'border-emerald-300 bg-emerald-50 text-emerald-700' :
                                    nota.fornecedor_tipo === 'Matéria Prima' ? 'border-blue-300 bg-blue-50 text-blue-700' :
                                      nota.fornecedor_tipo === 'Suprimentos' ? 'border-teal-300 bg-teal-50 text-teal-700' :
                                        nota.fornecedor_tipo === 'Uso e Consumo' ? 'border-cyan-300 bg-cyan-50 text-cyan-700' :
                                          nota.fornecedor_tipo === 'Nacional' ? 'border-slate-300 bg-slate-50 text-slate-700' :
                                            nota.fornecedor_tipo === 'Importado' ? 'border-purple-300 bg-purple-50 text-purple-700' :
                                              nota.fornecedor_tipo === 'Compra de Ativos' ? 'border-orange-300 bg-orange-50 text-orange-700' :
                                                nota.fornecedor_tipo === 'Outras Compras' ? 'border-yellow-300 bg-yellow-50 text-yellow-700' :
                                                  'border-slate-300 bg-slate-50 text-slate-700'
                                }>
                                  {nota.fornecedor_tipo}
                                </Badge>
                              ) : <span className="text-slate-400">-</span>}
                            </TableCell>
                            <TableCell className="text-sm text-slate-500">{nota.cfop || '-'}</TableCell>
                            <TableCell className="text-sm text-slate-500">{nota.canal_venda || '-'}</TableCell>
                            <TableCell>
                              <select
                                value={nota.tag_status || 'Aguarda'}
                                onClick={(e) => e.stopPropagation()}
                                onChange={async (e) => {
                                  try {
                                    const res = await fetch(`/api/nfe/${nota.id}/tag`, {
                                      method: 'PATCH',
                                      headers: { 'Content-Type': 'application/json' },
                                      credentials: 'include',
                                      body: JSON.stringify({ tag_status: e.target.value })
                                    });
                                    if (res.ok) {
                                      queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
                                    }
                                  } catch (err) {
                                    console.error('Tag update error:', err);
                                  }
                                }}
                                className={`text-xs font-medium px-2 py-1 rounded-full border-0 cursor-pointer ${(nota.tag_status || 'Aguarda') === 'Conferido' ? 'bg-emerald-100 text-emerald-700' :
                                  (nota.tag_status || 'Aguarda') === 'Analise' ? 'bg-amber-100 text-amber-700' :
                                    (nota.tag_status || 'Aguarda') === 'Problema' ? 'bg-red-100 text-red-700' :
                                      (nota.tag_status || 'Aguarda') === 'Cancelada' ? 'bg-gray-200 text-gray-500 line-through' :
                                        'bg-slate-100 text-slate-600'
                                  }`}
                              >
                                <option value="Aguarda">Aguarda</option>
                                <option value="Conferido">Conferido</option>
                                <option value="Analise">Análise</option>
                                <option value="Problema">Problema</option>
                                <option value="Cancelada">Cancelada</option>
                              </select>
                            </TableCell>
                            <TableCell>
                              {isPeriodoFechado(nota.dh_emi) ? (
                                <Badge variant="outline" className="border-slate-300 bg-slate-100 text-slate-500 gap-1 whitespace-nowrap">
                                  <Lock className="w-3 h-3" /> Período Fechado
                                </Badge>
                              ) : erroStatus ? (
                                <span className="text-xs">Indisponível</span>
                              ) : statusPendentes.length ? (
                                <Loader2 aria-label="Consultando situação da nota" className="h-4 w-4 animate-spin" />
                              ) : (
                                <div className="flex items-center gap-0.5">
                                  {nota.classificacao === 'entrada' && (() => {
                                    const isConferido = (nota.tag_status || 'Aguarda') === 'Conferido';
                                    const jaLancado = !!nfeLancamentosMap?.[nota.id];
                                    const isCompraAtivos = nota.fornecedor_tipo === 'Compra de Ativos';
                                    const jaTemAtivos = isCompraAtivos ? !!nfePatrimonioMap?.[nota.id] : false;
                                    return (
                                      <>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          disabled={!isConferido && !jaLancado}
                                          className={`h-7 w-7 font-bold text-base ${jaLancado
                                            ? 'text-emerald-600 hover:text-emerald-700'
                                            : isConferido
                                              ? 'text-red-500 hover:text-red-600'
                                              : 'text-slate-300 cursor-not-allowed'
                                            }`}
                                          title={
                                            jaLancado
                                              ? (nota.classificacao === 'devolucao_compra' ? 'Contas a Receber lançadas' : 'Contas a Pagar lançadas')
                                              : isConferido
                                                ? (nota.classificacao === 'devolucao_compra' ? 'Lançar Contas a Receber' : 'Lançar Contas a Pagar')
                                                : 'Status não lançável'
                                          }
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            if (!isConferido && !jaLancado) return;
                                            if (nota.classificacao !== 'entrada' && nota.classificacao !== 'devolucao_compra') {
                                              toast.error('Lançamento financeiro só pode ser feito para NF-e de Entrada ou Devolução de Compra');
                                              return;
                                            }
                                            setLancamentoDialog(nota);
                                            setSelectedContaId(nfeDefaults?.conta_id || contaPadrao?.id || '');
                                          }}
                                        >
                                          <DollarSign className="w-4 h-4" />
                                        </Button>
                                        {isCompraAtivos && (
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            disabled={!isConferido && !jaTemAtivos}
                                            className={`h-7 w-7 font-bold text-base ${jaTemAtivos
                                              ? 'text-emerald-600 hover:text-emerald-700'
                                              : isConferido
                                                ? 'text-blue-500 hover:text-blue-600'
                                                : 'text-slate-300 cursor-not-allowed'
                                              }`}
                                            title={
                                              jaTemAtivos
                                                ? 'Ativos já criados'
                                                : isConferido
                                                  ? 'Criar Ativos'
                                                  : 'Status não lançável'
                                            }
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (!isConferido && !jaTemAtivos) return;
                                              setPatrimonioDialog(nota);
                                            }}
                                          >
                                            <Package className="w-4 h-4" />
                                          </Button>
                                        )}
                                        {nota.fornecedor_tipo === 'Mercadoria para Revenda' && (
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            disabled={!isConferido && !nfeEstoqueMap?.[nota.id]?.entrada}
                                            className={`h-7 w-7 ${nfeEstoqueMap?.[nota.id]?.entrada
                                              ? 'text-emerald-600 hover:text-emerald-700'
                                              : isConferido
                                                ? 'text-blue-500 hover:text-blue-600'
                                                : 'text-slate-300 cursor-not-allowed'
                                              }`}
                                            title={
                                              nfeEstoqueMap?.[nota.id]?.entrada
                                                ? 'Estoque já lançado'
                                                : isConferido
                                                  ? 'Lançar Estoque'
                                                  : 'Status não lançável'
                                            }
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              if (!isConferido && !nfeEstoqueMap?.[nota.id]?.entrada) return;
                                              setEstoqueDialog(nota);
                                            }}
                                          >
                                            <Boxes className="w-4 h-4" />
                                          </Button>
                                        )}
                                      </>
                                    );
                                  })()}
                                  {['saida', 'bonificacao'].includes(nota.classificacao) && (
                                    <>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        disabled={!nota.depara_processado && !nfeEstoqueMap?.[nota.id]?.saida_nfe}
                                        className={`h-7 w-7 ${nfeEstoqueMap?.[nota.id]?.saida_nfe
                                          ? 'text-emerald-600 hover:text-emerald-700'
                                          : !nota.depara_processado
                                            ? 'text-slate-300 cursor-not-allowed'
                                            : 'text-orange-500 hover:text-orange-600'
                                          }`}
                                        title={
                                          nfeEstoqueMap?.[nota.id]?.saida_nfe
                                            ? 'Saída de estoque já lançada'
                                            : !nota.depara_processado
                                              ? 'DE-PARA pendente — vincule os itens antes de lançar'
                                              : 'Lançar Saída de Estoque (DE-PARA)'
                                        }
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (!nota.depara_processado && !nfeEstoqueMap?.[nota.id]?.saida_nfe) return;
                                          setEstoqueSaidaDialog(nota);
                                        }}
                                      >
                                        <Boxes className="w-4 h-4" />
                                      </Button>
                                    </>
                                  )}
                                  {nota.classificacao === 'devolucao' && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      disabled={!nota.depara_processado && !nfeEstoqueMap?.[nota.id]?.entrada_devolucao}
                                      className={`h-7 w-7 ${nfeEstoqueMap?.[nota.id]?.entrada_devolucao
                                        ? 'text-emerald-600 hover:text-emerald-700'
                                        : !nota.depara_processado
                                          ? 'text-slate-300 cursor-not-allowed'
                                          : 'text-orange-500 hover:text-orange-600'
                                        }`}
                                      title={
                                        nfeEstoqueMap?.[nota.id]?.entrada_devolucao
                                          ? 'Estoque de devolução lançado — clique para estornar'
                                          : !nota.depara_processado
                                            ? 'DE-PARA pendente — vincule os itens antes de lançar'
                                            : 'Lançar Estoque (Devolução)'
                                      }
                                      onClick={async (e) => {
                                        e.stopPropagation();
                                        if (nfeEstoqueMap?.[nota.id]?.entrada_devolucao) {
                                          showConfirm('Estornar Devolução', 'Deseja realmente estornar o estoque de devolução desta NF-e?', async () => {
                                            closeConfirm();
                                            try {
                                              await base44.functions.invoke('estornarEstoqueDevolucaoNFe', {
                                                notaFiscalId: nota.id,
                                                empresaId: empresaSelecionada.id,
                                              });
                                              toast.success('Estoque de devolução estornado!');
                                              queryClient.invalidateQueries({ queryKey: ['nfe-estoque-map'] });
                                              queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
                                              queryClient.invalidateQueries({ queryKey: ['estoque-visao-geral'] });
                                              queryClient.invalidateQueries({ queryKey: ['estoque-movimentacoes'] });
                                            } catch (err) {
                                              toast.error('Erro ao estornar: ' + (err.data?.error || err.message));
                                            }
                                          });
                                          return;
                                        }
                                        try {
                                          const depsRes = await fetch(`/api/entities/EstoqueDeposito?empresa_id=${empresaId}&ativo=true`, { credentials: 'include' });
                                          if (depsRes.ok) {
                                            const depsData = await depsRes.json();
                                            const deps = depsData.data || depsData;
                                            const temDevolucao = deps.some(d => d.is_padrao_devolucao);
                                            const temPrincipal = deps.some(d => d.is_principal);
                                            if (!temDevolucao || !temPrincipal) {
                                              toast.error(!temDevolucao
                                                ? 'Nenhum depósito marcado como "Padrão para Devoluções". Configure em Depósitos de Estoque antes de lançar.'
                                                : 'Nenhum depósito marcado como "Principal". Configure em Depósitos de Estoque antes de lançar.');
                                              return;
                                            }
                                          }
                                          const res = await fetch('/api/nfe/batch-lancar-estoque', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            credentials: 'include',
                                            body: JSON.stringify({ ids: [nota.id], empresaId }),
                                          });
                                          if (!res.ok) {
                                            const errData = await res.json().catch(() => ({}));
                                            throw new Error(errData.error || 'Erro ao lançar estoque');
                                          }
                                          toast.success('Estoque de devolução lançado!');
                                          refetchNotas();
                                          queryClient.invalidateQueries({ queryKey: ['nfe-estoque-map'] });
                                        } catch (err) {
                                          toast.error('Erro: ' + err.message);
                                        }
                                      }}
                                    >
                                      <Boxes className="w-4 h-4" />
                                    </Button>
                                  )}
                                  {['envio_simbolico', 'retorno_simbolico'].includes(nota.classificacao) && (
                                    <>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className={`h-7 w-7 ${nfeEstoqueMap?.[nota.id]?.transferencia_saida
                                          ? 'text-emerald-600 hover:text-emerald-700'
                                          : 'text-blue-500 hover:text-blue-600'
                                          }`}
                                        title={
                                          nfeEstoqueMap?.[nota.id]?.transferencia_saida
                                            ? 'Transferência simbólica já lançada'
                                            : `Lançar ${nota.classificacao === 'envio_simbolico' ? 'Envio' : 'Retorno'} Simbólico`
                                        }
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setTransferenciaDialog(nota);
                                        }}
                                      >
                                        <Boxes className="w-4 h-4" />
                                      </Button>
                                    </>
                                  )}
                                </div>
                              )}
                            </TableCell>
                            <TableCell>
                              {nota.nfe_ref && (
                                <Badge variant="outline" className="border-violet-300 bg-violet-50 text-violet-700 px-1.5 py-0.5">
                                  <Link2 className="w-3 h-3" />
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              {nota.classificacao === 'entrada' && nota.fornecedor_tipo === 'Mercadoria para Revenda' ? (
                                <div className="flex items-center gap-1">
                                  <div className={`w-3 h-3 rounded-full ${nota.vinculo_processado ? 'bg-emerald-500' : 'bg-red-400'}`} title={nota.vinculo_processado ? 'Vínculo processado' : 'Vínculo pendente'} />
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-slate-400 hover:text-blue-600"
                                    title="Processar Vínculo Fornecedor"
                                    disabled={processingVinculo.has(nota.id)}
                                    onClick={(e) => handleProcessarVinculo(nota.id, e)}
                                  >
                                    {processingVinculo.has(nota.id) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Package className="w-4 h-4" />}
                                  </Button>
                                </div>
                              ) : nota.classificacao === 'entrada' ? (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-slate-400 hover:text-blue-600"
                                  title="Processar Vínculo Fornecedor"
                                  disabled={processingVinculo.has(nota.id)}
                                  onClick={(e) => handleProcessarVinculo(nota.id, e)}
                                >
                                  {processingVinculo.has(nota.id) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Package className="w-4 h-4" />}
                                </Button>
                              ) : ['saida', 'devolucao', 'envio_simbolico', 'retorno_simbolico', 'bonificacao'].includes(nota.classificacao) ? (
                                <div className="flex items-center gap-1">
                                  <div className={`w-3 h-3 rounded-full ${nota.depara_processado ? (nota.has_kit ? 'bg-purple-500' : 'bg-emerald-500') : 'bg-red-400'}`} title={nota.depara_processado ? (nota.has_kit ? 'DE-PARA vinculado (contém KIT)' : 'DE-PARA vinculado') : 'DE-PARA pendente'} />
                                </div>
                              ) : null}
                            </TableCell>
                            <TableCell>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-slate-400 hover:text-slate-600"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <MoreVertical className="w-4 h-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                  {!isPeriodoFechado(nota.dh_emi) && (
                                    <DropdownMenuItem
                                      className="text-red-600 focus:text-red-600 focus:bg-red-50 cursor-pointer"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDeleteTarget(nota);
                                      }}
                                    >
                                      <Trash2 className="w-4 h-4 mr-2" />
                                      Excluir NF
                                    </DropdownMenuItem>
                                  )}
                                  {['saida', 'bonificacao'].includes(nota.classificacao) && nfeEstoqueMap?.[nota.id]?.saida_nfe && (
                                    <DropdownMenuItem
                                      className="cursor-pointer"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        showConfirm('Estornar Saída de Estoque', 'Deseja realmente estornar a saída de estoque desta NF-e? Esta ação irá reverter as movimentações de estoque e a receita associada.', async () => {
                                          closeConfirm();
                                          try {
                                            await base44.functions.invoke('estornarEstoqueSaidaNFe', {
                                              notaFiscalId: nota.id,
                                              empresaId: empresaSelecionada.id,
                                            });
                                            toast.success('Saída de estoque estornada com sucesso!');
                                            queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
                                            queryClient.invalidateQueries({ queryKey: ['estoque-visao-geral'] });
                                            queryClient.invalidateQueries({ queryKey: ['estoque-movimentacoes'] });
                                            queryClient.invalidateQueries({ queryKey: ['nfe-estoque-map'] });
                                          } catch (err) {
                                            toast.error('Erro ao estornar: ' + (err.data?.error || err.message));
                                          }
                                        });
                                      }}
                                    >
                                      <RotateCcw className="w-4 h-4 mr-2" />
                                      Estornar Saída Estoque
                                    </DropdownMenuItem>
                                  )}
                                  {nota.classificacao === 'devolucao' && nfeEstoqueMap?.[nota.id]?.entrada_devolucao && (
                                    <DropdownMenuItem
                                      className="cursor-pointer"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        showConfirm('Estornar Devolução', 'Deseja realmente estornar o estoque de devolução desta NF-e?', async () => {
                                          closeConfirm();
                                          try {
                                            await base44.functions.invoke('estornarEstoqueDevolucaoNFe', {
                                              notaFiscalId: nota.id,
                                              empresaId: empresaSelecionada.id,
                                            });
                                            toast.success('Estoque de devolução estornado!');
                                            queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
                                            queryClient.invalidateQueries({ queryKey: ['estoque-visao-geral'] });
                                            queryClient.invalidateQueries({ queryKey: ['estoque-movimentacoes'] });
                                            queryClient.invalidateQueries({ queryKey: ['nfe-estoque-map'] });
                                          } catch (err) {
                                            toast.error('Erro ao estornar: ' + (err.data?.error || err.message));
                                          }
                                        });
                                      }}
                                    >
                                      <RotateCcw className="w-4 h-4 mr-2" />
                                      Estornar Devolução Estoque
                                    </DropdownMenuItem>
                                  )}
                                  {['envio_simbolico', 'retorno_simbolico'].includes(nota.classificacao) && nfeEstoqueMap?.[nota.id]?.transferencia_saida && (
                                    <DropdownMenuItem
                                      className="cursor-pointer"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        showConfirm('Estornar Transferência Simbólica', 'Deseja realmente estornar esta transferência simbólica? Esta ação irá reverter as movimentações de estoque.', async () => {
                                          closeConfirm();
                                          try {
                                            await base44.functions.invoke('estornarTransferenciaSimbolica', {
                                              notaFiscalId: nota.id,
                                              empresaId: empresaSelecionada.id,
                                            });
                                            toast.success('Transferência simbólica estornada com sucesso!');
                                            queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
                                            queryClient.invalidateQueries({ queryKey: ['estoque-visao-geral'] });
                                            queryClient.invalidateQueries({ queryKey: ['estoque-movimentacoes'] });
                                            queryClient.invalidateQueries({ queryKey: ['nfe-estoque-map'] });
                                          } catch (err) {
                                            toast.error('Erro ao estornar: ' + (err.data?.error || err.message));
                                          }
                                        });
                                      }}
                                    >
                                      <RotateCcw className="w-4 h-4 mr-2" />
                                      Estornar Transferência
                                    </DropdownMenuItem>
                                  )}
                                  {nota.classificacao === 'entrada' && nfeLancamentosMap?.[nota.id] && (
                                    <DropdownMenuItem
                                      className="cursor-pointer"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        showConfirm('Estornar Contas a Pagar', 'Deseja realmente estornar os lançamentos de contas a pagar desta NF-e?', async () => {
                                          closeConfirm();
                                          try {
                                            await base44.functions.invoke('estornarContasPagarNFe', {
                                              notaFiscalId: nota.id,
                                              empresaId: empresaSelecionada.id,
                                            });
                                            toast.success('Contas a pagar estornadas com sucesso!');
                                            queryClient.invalidateQueries({ queryKey: ['nfe-lancamentos-map'] });
                                            queryClient.invalidateQueries({ queryKey: ['nfe-notas'] });
                                          } catch (err) {
                                            toast.error('Erro ao estornar: ' + (err.data?.error || err.message));
                                          }
                                        });
                                      }}
                                    >
                                      <RotateCcw className="w-4 h-4 mr-2" />
                                      Estornar Contas a Pagar
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                          {expandedNota === nota.id && (
                            <TableRow>
                              <TableCell colSpan={15} className="p-0 bg-slate-50">
                                <NotaDetail nota={nota} />
                              </TableCell>
                            </TableRow>
                          )}
                        </React.Fragment>
                      ))}
                    </TableBody>
                  </Table>
                )}
                {!loadingNotas && notas.length > 0 && (
                  <div className="flex justify-between items-center px-4 py-3 pb-16 border-t border-slate-200">
                    <span className="text-sm text-slate-500">
                      Mostrando {((page - 1) * 50) + 1}-{Math.min(page * 50, totalNotas)} de {totalNotas} notas
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setPage(p => Math.max(1, p - 1))}
                        disabled={page <= 1}
                        className="border rounded px-3 py-1.5 text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-sm text-slate-700">Página {page} de {totalPages}</span>
                      <button
                        onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                        disabled={page >= totalPages}
                        className="border rounded px-3 py-1.5 text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </Tabs>
          </Card>
        </div>
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Nota Fiscal</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir a nota {deleteTarget?.nnf} de {deleteTarget?.emit_x_nome}? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => deleteMutation.mutate(deleteTarget.id)}
            >
              {deleteMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {lancamentoDialog && (
        <LancarContasPagarDialog
          nota={lancamentoDialog}
          open={!!lancamentoDialog}
          onClose={() => setLancamentoDialog(null)}
          contasList={contasList}
          selectedContaId={selectedContaId}
          setSelectedContaId={setSelectedContaId}
          empresaId={empresaId}
          alreadyLaunched={!!nfeLancamentosMap?.[lancamentoDialog?.id]}
          categorias={categoriasList}
          centrosCusto={centrosCustoList}
          defaultCategoriaId={nfeDefaults?.categoria_id || ''}
          defaultCentroCustoId={nfeDefaults?.centro_custo_id || ''}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['nfe-lancamentos-map'] });
            setLancamentoDialog(null);
          }}
        />
      )}
      {showDefaultsDialog && (
        <NfeDefaultsDialog
          open={showDefaultsDialog}
          onClose={() => { setShowDefaultsDialog(false); refetchDefaults(); }}
          empresaId={empresaId}
          contasList={contasList}
          categorias={categoriasList}
          centrosCusto={centrosCustoList}
        />
      )}
      {patrimonioDialog && (
        <PatrimonioFromNFeDialog
          nota={patrimonioDialog}
          open={!!patrimonioDialog}
          onClose={() => setPatrimonioDialog(null)}
          empresaId={empresaId}
          queryClient={queryClient}
        />
      )}
      {estoqueDialog && (
        <LancarEstoqueDialog
          open={!!estoqueDialog}
          onOpenChange={(open) => { if (!open) setEstoqueDialog(null); }}
          notaFiscalId={estoqueDialog.id}
          empresaId={empresaId}
          onSuccess={() => {
            setEstoqueDialog(null);
            queryClient.invalidateQueries({ queryKey: ['nfe-estoque-map'] });
            toast.success('Estoque lançado com sucesso!');
          }}
        />
      )}
      {estoqueSaidaDialog && (
        <LancarEstoqueSaidaDialog
          open={!!estoqueSaidaDialog}
          onOpenChange={(open) => { if (!open) setEstoqueSaidaDialog(null); }}
          notaFiscalId={estoqueSaidaDialog.id}
          empresaId={empresaId}
          onSuccess={() => {
            setEstoqueSaidaDialog(null);
            queryClient.invalidateQueries({ queryKey: ['nfe-estoque-map'] });
          }}
        />
      )}
      {transferenciaDialog && (
        <LancarTransferenciaSimbolica
          open={!!transferenciaDialog}
          onOpenChange={(open) => { if (!open) setTransferenciaDialog(null); }}
          notaFiscalId={transferenciaDialog.id}
          empresaId={empresaId}
          classificacao={transferenciaDialog.classificacao}
          onSuccess={() => {
            setTransferenciaDialog(null);
            queryClient.invalidateQueries({ queryKey: ['nfe-estoque-map'] });
          }}
        />
      )}
      {showBatchEstoqueDialog && (
        <Dialog open={showBatchEstoqueDialog} onOpenChange={(open) => { if (!open) { setShowBatchEstoqueDialog(false); setBatchEstoqueDepositoId(''); setBatchEstoqueDepositoOrigemId(''); setBatchEstoqueDepositoDestinoId(''); } }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Lançar Estoque em Lote</DialogTitle>
              <DialogDescription>
                {selectedNotas.size} nota(s) selecionada(s) — {subClassificacao === 'entrada' ? 'Entrada' : subClassificacao === 'saida' ? 'Saída' : subClassificacao === 'devolucao' ? 'Devolução' : subClassificacao === 'devolucao_compra' ? 'Dev. Compra' : subClassificacao === 'envio_simbolico' ? 'Envio Simbólico' : subClassificacao === 'retorno_simbolico' ? 'Retorno Simbólico' : subClassificacao === 'bonificacao' ? 'Bonificação' : activeTab === 'entrada_group' ? 'Entrada (grupo)' : 'Saída (grupo)'}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              {subClassificacao === 'devolucao' ? (
                <div className="text-sm bg-blue-50 border border-blue-200 rounded-md p-3 space-y-1">
                  <p className="font-medium text-blue-800">Entrada de mercadoria devolvida</p>
                  <p className="text-blue-600">Os itens serão lançados como entrada no depósito marcado como "Padrão para Devoluções", usando o custo médio do depósito "Principal".</p>
                </div>
              ) : ['entrada', 'saida', 'bonificacao'].includes(subClassificacao || (activeTab === 'saida_group' ? 'saida' : activeTab === 'entrada_group' ? 'entrada' : '')) ? (
                <div className="space-y-2">
                  <Label>{['entrada'].includes(subClassificacao || (activeTab === 'entrada_group' ? 'entrada' : '')) ? 'Depósito de Destino' : 'Depósito de Origem'}</Label>
                  <Select value={batchEstoqueDepositoId} onValueChange={setBatchEstoqueDepositoId}>
                    <SelectTrigger><SelectValue placeholder="Selecione o depósito" /></SelectTrigger>
                    <SelectContent>
                      {batchEstoqueDeposits.map(d => (
                        <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <>
                  <p className="text-xs text-blue-600 bg-blue-50 border border-blue-200 rounded-md p-2">
                    Os depósitos serão resolvidos automaticamente pela configuração da série. Selecione manualmente apenas para sobrescrever.
                  </p>
                  <div className="space-y-2">
                    <Label>Depósito de Origem (opcional)</Label>
                    <Select value={batchEstoqueDepositoOrigemId} onValueChange={setBatchEstoqueDepositoOrigemId}>
                      <SelectTrigger><SelectValue placeholder="Auto (configuração da série)" /></SelectTrigger>
                      <SelectContent>
                        {batchEstoqueDeposits.filter(d => d.id !== batchEstoqueDepositoDestinoId).map(d => (
                          <SelectItem key={d.id} value={d.id}>{d.nome}{d.tipo !== 'proprio' ? ` (${d.tipo === 'full_amazon' ? 'Full Amazon' : d.tipo === 'full_mercadolivre' ? 'Full ML' : d.tipo})` : ''}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Depósito de Destino (opcional)</Label>
                    <Select value={batchEstoqueDepositoDestinoId} onValueChange={setBatchEstoqueDepositoDestinoId}>
                      <SelectTrigger><SelectValue placeholder="Auto (configuração da série)" /></SelectTrigger>
                      <SelectContent>
                        {batchEstoqueDeposits.filter(d => d.id !== batchEstoqueDepositoOrigemId).map(d => (
                          <SelectItem key={d.id} value={d.id}>{d.nome}{d.tipo !== 'proprio' ? ` (${d.tipo === 'full_amazon' ? 'Full Amazon' : d.tipo === 'full_mercadolivre' ? 'Full ML' : d.tipo})` : ''}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setShowBatchEstoqueDialog(false); setBatchEstoqueDepositoId(''); setBatchEstoqueDepositoOrigemId(''); setBatchEstoqueDepositoDestinoId(''); }}>
                Cancelar
              </Button>
              <Button
                disabled={batchProcessing || (['entrada', 'saida', 'bonificacao'].includes(subClassificacao || (activeTab === 'saida_group' ? 'saida' : activeTab === 'entrada_group' ? 'entrada' : '')) ? !batchEstoqueDepositoId : false)}
                onClick={async () => {
                  setBatchProcessing(true);
                  try {
                    const batchEffClass = subClassificacao || (activeTab === 'saida_group' ? 'saida' : activeTab === 'entrada_group' ? 'entrada' : '');
                    const bodyData = {
                      ids: Array.from(selectedNotas),
                      empresaId,
                    };
                    if (['entrada', 'saida', 'bonificacao'].includes(batchEffClass)) {
                      bodyData.depositoId = batchEstoqueDepositoId;
                    } else {
                      if (batchEstoqueDepositoOrigemId) bodyData.depositoOrigemId = batchEstoqueDepositoOrigemId;
                      if (batchEstoqueDepositoDestinoId) bodyData.depositoDestinoId = batchEstoqueDepositoDestinoId;
                    }
                    const res = await fetch('/api/nfe/batch-lancar-estoque', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'include',
                      body: JSON.stringify(bodyData),
                    });
                    if (!res.ok) {
                      const errData = await res.json().catch(() => ({}));
                      throw new Error(errData.error || 'Erro ao lançar estoque');
                    }
                    const data = await res.json();
                    if (data.failed > 0) {
                      const errMsgs = (data.errors || []).slice(0, 3).map(e => e.error).join('; ');
                      toast.warning(`${data.launched} lançada(s), ${data.failed} com erro${errMsgs ? ': ' + errMsgs : ''}`, { duration: 8000 });
                      if (data.errors?.length > 3) {
                        console.warn('Batch estoque errors:', data.errors);
                      }
                    } else {
                      toast.success(`${data.launched} nota(s) com estoque lançado!`);
                    }
                    refetchNotas();
                    queryClient.invalidateQueries({ queryKey: ['nfe-estoque-map'] });
                    setSelectedNotas(new Set());
                    setAllFilterSelected(false);
                    setShowBatchEstoqueDialog(false);
                    setBatchEstoqueDepositoId('');
                    setBatchEstoqueDepositoOrigemId('');
                    setBatchEstoqueDepositoDestinoId('');
                  } catch (err) {
                    toast.error('Erro: ' + err.message);
                  } finally {
                    setBatchProcessing(false);
                  }
                }}
              >
                {batchProcessing ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Processando...</> : <><Boxes className="w-4 h-4 mr-1" /> Lançar Estoque</>}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      <ConfirmDialog
        open={confirmDialog.open}
        onClose={closeConfirm}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        description={confirmDialog.description}
        confirmText="Confirmar"
      />
    </div>
  );
}
