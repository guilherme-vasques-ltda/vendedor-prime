import React, { useState, useRef } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Upload, Search, ChevronLeft, ChevronRight, Info, ShoppingCart, AlertCircle, CheckCircle2, Wand2, Settings, Save, Trash2, FileText } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';

const PAGE_SIZE = 50;

const CANAL_OPTIONS = [
  'Amazon',
  'Mercado Livre',
  'Shopee',
  'Magalu',
  'Americanas',
  'Amazon FBA',
  'Mercado Livre Full',
  'Site Próprio',
  'Olist Marketplaces',
  'Reposições',
  'Outro',
];

function formatCurrency(value) {
  if (value == null) return 'R$ 0,00';
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return d.toLocaleDateString('pt-BR');
}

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
          if (totalPages <= 7) page = i + 1;
          else if (currentPage <= 4) page = i + 1;
          else if (currentPage >= totalPages - 3) page = totalPages - 6 + i;
          else page = currentPage - 3 + i;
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

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    credentials: 'include',
    ...options,
  });
  if (!res.ok) {
    const error = new Error(`API error: ${res.status}`);
    try { error.data = await res.json(); } catch {}
    throw error;
  }
  return res.json();
}

export default function CanalVendas() {
  const { empresaSelecionada } = useEmpresa();
  const empresaId = empresaSelecionada?.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState('pendentes');
  const [searchPendentes, setSearchPendentes] = useState('');
  const [searchTodos, setSearchTodos] = useState('');
  const [pagePendentes, setPagePendentes] = useState(1);
  const [pageTodos, setPageTodos] = useState(1);
  const [canalFilter, setCanalFilter] = useState('');
  const [uploading, setUploading] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [selectedNfId, setSelectedNfId] = useState(null);
  const [nfDetalhe, setNfDetalhe] = useState(null);
  const [loadingDetalhe, setLoadingDetalhe] = useState(false);

  const handleNfClick = async (nfId) => {
    setSelectedNfId(nfId);
    setLoadingDetalhe(true);
    try {
      const data = await apiRequest(`/api/nfe-canais/${nfId}/detalhe`);
      setNfDetalhe(data);
    } catch (err) {
      toast({ title: 'Erro ao carregar detalhes', description: err.message, variant: 'destructive' });
      setSelectedNfId(null);
    } finally {
      setLoadingDetalhe(false);
    }
  };

  const resumoQuery = useQuery({
    queryKey: ['nfe-canais-resumo', empresaId],
    queryFn: () => apiRequest(`/api/nfe-canais/resumo?empresaId=${empresaId}`),
    enabled: !!empresaId,
  });

  const pendentesQuery = useQuery({
    queryKey: ['nfe-canais-pendentes', empresaId, pagePendentes, searchPendentes],
    queryFn: () => {
      const params = new URLSearchParams({ empresaId, page: pagePendentes, limit: PAGE_SIZE });
      if (searchPendentes) params.append('search', searchPendentes);
      return apiRequest(`/api/nfe-canais/pendentes?${params}`);
    },
    enabled: !!empresaId,
  });

  const todosQuery = useQuery({
    queryKey: ['nfe-canais-todos', empresaId, pageTodos, searchTodos, canalFilter],
    queryFn: () => {
      const params = new URLSearchParams({ empresaId, page: pageTodos, limit: PAGE_SIZE });
      if (searchTodos) params.append('search', searchTodos);
      if (canalFilter) params.append('canal', canalFilter);
      return apiRequest(`/api/nfe-canais/todos?${params}`);
    },
    enabled: !!empresaId,
  });

  const updateCanalMutation = useMutation({
    mutationFn: ({ id, canal_venda }) =>
      apiRequest(`/api/nfe-canais/${id}/canal`, {
        method: 'PUT',
        body: JSON.stringify({ canal_venda }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['nfe-canais-pendentes'] });
      queryClient.invalidateQueries({ queryKey: ['nfe-canais-todos'] });
      queryClient.invalidateQueries({ queryKey: ['nfe-canais-resumo'] });
      toast({ title: 'Canal atualizado com sucesso' });
    },
    onError: (err) => {
      toast({ title: 'Erro ao atualizar canal', description: err.data?.error || err.message, variant: 'destructive' });
    },
  });

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('empresaId', empresaId);

      const res = await fetch('/api/nfe-canais/importar-xlsx', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Erro ao importar');
      }
      const result = await res.json();
      toast({
        title: 'Importação concluída',
        description: `${result.vinculados} vinculado(s), ${result.naoEncontrados?.length || 0} não encontrado(s), ${result.ignorados} ignorado(s)`,
      });
      queryClient.invalidateQueries({ queryKey: ['nfe-canais-pendentes'] });
      queryClient.invalidateQueries({ queryKey: ['nfe-canais-todos'] });
      queryClient.invalidateQueries({ queryKey: ['nfe-canais-resumo'] });
    } catch (err) {
      toast({ title: 'Erro na importação', description: err.message, variant: 'destructive' });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDetectarAuto = async () => {
    setDetecting(true);
    try {
      const res = await fetch('/api/nfe-canais/detectar-auto', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ empresaId }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Erro ao detectar canais');
      }
      const result = await res.json();
      if (result.total === 0) {
        toast({ title: 'Nenhum canal detectado', description: 'Não foi possível identificar canais automaticamente nos dados adicionais das NF-e pendentes.' });
      } else {
        const parts = [];
        if (result.detected.amazon > 0) parts.push(`${result.detected.amazon} Amazon`);
        if (result.detected.mercadoLivre > 0) parts.push(`${result.detected.mercadoLivre} Mercado Livre`);
        if (result.detected.shopee > 0) parts.push(`${result.detected.shopee} Shopee`);
        if (result.detected.magalu > 0) parts.push(`${result.detected.magalu} Magalu`);
        toast({ title: 'Canais detectados com sucesso', description: `${result.total} NF-e vinculada(s): ${parts.join(', ')}` });
      }
      queryClient.invalidateQueries({ queryKey: ['nfe-canais-pendentes'] });
      queryClient.invalidateQueries({ queryKey: ['nfe-canais-todos'] });
      queryClient.invalidateQueries({ queryKey: ['nfe-canais-resumo'] });
    } catch (err) {
      toast({ title: 'Erro ao detectar canais', description: err.message, variant: 'destructive' });
    } finally {
      setDetecting(false);
    }
  };

  if (!empresaId) {
    return (
      <div className="p-6">
        <p className="text-slate-500">Selecione uma empresa para continuar.</p>
      </div>
    );
  }

  const resumo = resumoQuery.data || {};
  const totalSerie1 = resumo.totalSerie1 || 0;
  const pendentes = resumo.pendentes || 0;
  const vinculados = resumo.vinculados || 0;

  const pendentesData = pendentesQuery.data?.data || [];
  const pendentesTotal = pendentesQuery.data?.total || 0;
  const pendentesTotalPages = Math.ceil(pendentesTotal / PAGE_SIZE);

  const todosData = todosQuery.data?.data || [];
  const todosTotal = todosQuery.data?.total || 0;
  const todosTotalPages = Math.ceil(todosTotal / PAGE_SIZE);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Canal de Vendas NF-e</h1>
          <p className="text-sm text-slate-500 mt-1">Gerencie os canais de venda das notas fiscais de saída (Série 1)</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleDetectarAuto}
            disabled={detecting || pendentes === 0}
            className="gap-2"
          >
            {detecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            Detectar Canais
          </Button>
          <input
            type="file"
            ref={fileInputRef}
            accept=".xlsx,.xls"
            className="hidden"
            onChange={handleFileUpload}
          />
          <Button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="gap-2"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Importar XLSX
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Total NF-e Saída (Série 1)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-blue-600" />
              <span className="text-2xl font-bold">{totalSerie1}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Pendentes de Canal</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-500" />
              <span className="text-2xl font-bold text-amber-600">{pendentes}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Vinculados</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
              <span className="text-2xl font-bold text-green-600">{vinculados}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-blue-100 bg-blue-50/50">
        <CardContent className="py-3 px-4">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
            <div className="text-sm text-blue-800">
              <strong>Regras automáticas:</strong> Série 4 → Amazon FBA | Série 8 → Mercado Livre Full | Série 1 → Detecção automática via dados adicionais (Amazon, Mercado Livre, Shopee) ou atribuição manual (XLSX / seleção individual). NF-e série 1 sem canal ficam bloqueadas para lançamento de saída de estoque.
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="pendentes" className="gap-2">
            Pendentes
            {pendentes > 0 && <Badge variant="destructive" className="text-xs px-1.5 py-0">{pendentes}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="todos">Todos</TabsTrigger>
          <TabsTrigger value="config-dre" className="gap-2">
            <Settings className="w-4 h-4" />
            Configuração DRE
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pendentes" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <Input
                    placeholder="Buscar por número ou destinatário..."
                    value={searchPendentes}
                    onChange={(e) => { setSearchPendentes(e.target.value); setPagePendentes(1); }}
                    className="pl-9"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {pendentesQuery.isLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-brand" />
                </div>
              ) : pendentesData.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <CheckCircle2 className="w-12 h-12 mx-auto mb-3 text-green-400" />
                  <p className="font-medium">Nenhuma NF-e pendente de canal</p>
                  <p className="text-sm mt-1">Todas as NF-e de série 1 já possuem canal atribuído.</p>
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>NF Número</TableHead>
                        <TableHead>Data Emissão</TableHead>
                        <TableHead>Destinatário</TableHead>
                        <TableHead className="text-right">Valor Total</TableHead>
                        <TableHead className="w-[200px]">Canal</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendentesData.map((nf) => (
                        <TableRow key={nf.id} className="cursor-pointer hover:bg-slate-50" onClick={() => handleNfClick(nf.id)}>
                          <TableCell className="font-medium">{nf.nnf}</TableCell>
                          <TableCell>{formatDate(nf.dh_emi)}</TableCell>
                          <TableCell className="max-w-[250px] truncate">{nf.dest_x_nome || '-'}</TableCell>
                          <TableCell className="text-right">{formatCurrency(nf.total_vnf)}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Select
                              onValueChange={(val) => updateCanalMutation.mutate({ id: nf.id, canal_venda: val })}
                            >
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder="Pendente de Canal" />
                              </SelectTrigger>
                              <SelectContent>
                                {CANAL_OPTIONS.map((opt) => (
                                  <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <Pagination
                    currentPage={pagePendentes}
                    totalPages={pendentesTotalPages}
                    totalItems={pendentesTotal}
                    onPageChange={setPagePendentes}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="todos" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <Input
                    placeholder="Buscar por número ou destinatário..."
                    value={searchTodos}
                    onChange={(e) => { setSearchTodos(e.target.value); setPageTodos(1); }}
                    className="pl-9"
                  />
                </div>
                <Select value={canalFilter} onValueChange={(val) => { setCanalFilter(val === 'all' ? '' : val); setPageTodos(1); }}>
                  <SelectTrigger className="w-[200px]">
                    <SelectValue placeholder="Filtrar por canal" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os canais</SelectItem>
                    <SelectItem value="Pendente">Pendente de Canal</SelectItem>
                    {CANAL_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              {todosQuery.isLoading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-brand" />
                </div>
              ) : todosData.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <p>Nenhuma NF-e encontrada com os filtros selecionados.</p>
                </div>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>NF Número</TableHead>
                        <TableHead>Data Emissão</TableHead>
                        <TableHead>Destinatário</TableHead>
                        <TableHead className="text-right">Valor Total</TableHead>
                        <TableHead>Canal</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {todosData.map((nf) => (
                        <TableRow key={nf.id} className="cursor-pointer hover:bg-slate-50" onClick={() => handleNfClick(nf.id)}>
                          <TableCell className="font-medium">{nf.nnf}</TableCell>
                          <TableCell>{formatDate(nf.dh_emi)}</TableCell>
                          <TableCell className="max-w-[250px] truncate">{nf.dest_x_nome || '-'}</TableCell>
                          <TableCell className="text-right">{formatCurrency(nf.total_vnf)}</TableCell>
                          <TableCell>
                            {nf.canal_venda ? (
                              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                                {nf.canal_venda}
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                                Pendente de Canal
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <Pagination
                    currentPage={pageTodos}
                    totalPages={todosTotalPages}
                    totalItems={todosTotal}
                    onPageChange={setPageTodos}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="config-dre" className="mt-4">
          <ConfigDRETab empresaId={empresaId} resumo={resumo} />
        </TabsContent>
      </Tabs>

      <Dialog open={!!selectedNfId} onOpenChange={(open) => { if (!open) { setSelectedNfId(null); setNfDetalhe(null); } }}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-blue-600" />
              {nfDetalhe ? `NF-e Nº ${nfDetalhe.nnf} - Série ${nfDetalhe.serie}` : 'Carregando...'}
            </DialogTitle>
          </DialogHeader>
          {loadingDetalhe ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-brand" />
            </div>
          ) : nfDetalhe ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Emitente</p>
                  <p className="text-sm text-slate-700 mt-0.5">{nfDetalhe.emit_x_nome || '-'}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Destinatário</p>
                  <p className="text-sm text-slate-700 mt-0.5">{nfDetalhe.dest_x_nome || '-'}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">CPF/CNPJ Destinatário</p>
                  <p className="text-sm text-slate-700 mt-0.5">{nfDetalhe.dest_cnpj || nfDetalhe.dest_cpf || '-'}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Data Emissão</p>
                  <p className="text-sm text-slate-700 mt-0.5">{formatDate(nfDetalhe.dh_emi)}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Natureza da Operação</p>
                  <p className="text-sm text-slate-700 mt-0.5">{nfDetalhe.nat_op || '-'}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Canal de Venda</p>
                  <p className="text-sm text-slate-700 mt-0.5">
                    {nfDetalhe.canal_venda ? (
                      <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">{nfDetalhe.canal_venda}</Badge>
                    ) : (
                      <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">Pendente</Badge>
                    )}
                  </p>
                </div>
              </div>

              <Separator />

              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-1">Chave de Acesso</p>
                <p className="text-xs text-slate-600 font-mono bg-slate-50 p-2 rounded break-all">{nfDetalhe.chave_acesso || '-'}</p>
              </div>

              <Separator />

              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Valores</p>
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-slate-50 rounded-lg p-3">
                    <p className="text-xs text-slate-500">Valor Produtos</p>
                    <p className="text-sm font-semibold text-slate-900">{formatCurrency(nfDetalhe.total_vprod)}</p>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-3">
                    <p className="text-xs text-slate-500">Frete</p>
                    <p className="text-sm font-semibold text-slate-900">{formatCurrency(nfDetalhe.total_vfrete)}</p>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-3">
                    <p className="text-xs text-slate-500">Desconto</p>
                    <p className="text-sm font-semibold text-slate-900">{formatCurrency(nfDetalhe.total_vdesc)}</p>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-3">
                    <p className="text-xs text-slate-500">ICMS</p>
                    <p className="text-sm font-semibold text-slate-900">{formatCurrency(nfDetalhe.total_vicms)}</p>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-3">
                    <p className="text-xs text-slate-500">IPI</p>
                    <p className="text-sm font-semibold text-slate-900">{formatCurrency(nfDetalhe.total_vipi)}</p>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-3">
                    <p className="text-xs text-slate-500">ST</p>
                    <p className="text-sm font-semibold text-slate-900">{formatCurrency(nfDetalhe.total_vst)}</p>
                  </div>
                </div>
                <div className="mt-3 bg-blue-50 rounded-lg p-3 flex items-center justify-between">
                  <p className="text-sm font-semibold text-blue-800">Valor Total NF-e</p>
                  <p className="text-lg font-bold text-blue-900">{formatCurrency(nfDetalhe.total_vnf)}</p>
                </div>
              </div>

              <Separator />

              <div>
                <div className="flex items-center gap-2 mb-2">
                  <FileText className="w-4 h-4 text-violet-500" />
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Dados Adicionais</p>
                </div>
                <div className="bg-violet-50 rounded-lg p-4 border border-violet-100">
                  <p className="text-sm text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                    {nfDetalhe.inf_cpl ? nfDetalhe.inf_cpl.replace(/<br\s*\/?>/gi, '\n') : 'Sem informações adicionais.'}
                  </p>
                </div>
              </div>

              {nfDetalhe.itens && nfDetalhe.itens.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <ShoppingCart className="w-4 h-4 text-slate-500" />
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Itens ({nfDetalhe.itens.length})</p>
                    </div>
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="text-xs">Nº</TableHead>
                            <TableHead className="text-xs">Código</TableHead>
                            <TableHead className="text-xs">SKU</TableHead>
                            <TableHead className="text-xs">Produto</TableHead>
                            <TableHead className="text-xs">NCM</TableHead>
                            <TableHead className="text-xs">CFOP</TableHead>
                            <TableHead className="text-xs text-right">Qtd</TableHead>
                            <TableHead className="text-xs">Unid</TableHead>
                            <TableHead className="text-xs text-right">Vl. Unit.</TableHead>
                            <TableHead className="text-xs text-right">Vl. Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {nfDetalhe.itens.map((item, idx) => (
                            <TableRow key={idx}>
                              <TableCell className="text-xs">{item.n_item}</TableCell>
                              <TableCell className="text-xs">{item.c_prod || '-'}</TableCell>
                              <TableCell className="text-xs">
                                {item.sku_vinculado ? (
                                  <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-[10px]">{item.sku_vinculado}</Badge>
                                ) : '-'}
                              </TableCell>
                              <TableCell className="text-xs max-w-[200px] truncate" title={item.x_prod}>{item.x_prod || '-'}</TableCell>
                              <TableCell className="text-xs">{item.ncm || '-'}</TableCell>
                              <TableCell className="text-xs">{item.cfop || '-'}</TableCell>
                              <TableCell className="text-xs text-right">{item.q_com ? Number(item.q_com).toLocaleString('pt-BR') : '-'}</TableCell>
                              <TableCell className="text-xs">{item.u_com || '-'}</TableCell>
                              <TableCell className="text-xs text-right">{formatCurrency(item.v_un_com)}</TableCell>
                              <TableCell className="text-xs text-right">{formatCurrency(item.v_prod)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ConfigDRETab({ empresaId, resumo }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedCategories, setSelectedCategories] = useState({});

  const categoriasQuery = useQuery({
    queryKey: ['categorias', empresaId],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaId }),
    enabled: !!empresaId,
  });

  const mappingsQuery = useQuery({
    queryKey: ['canal-categoria-map', empresaId],
    queryFn: () => apiRequest(`/api/canal-categoria-map?empresaId=${empresaId}`),
    enabled: !!empresaId,
  });

  const dreEstrutura = useQuery({
    queryKey: ['dreEstrutura', empresaId],
    queryFn: () => base44.entities.DreEstrutura.filter({ empresa_id: empresaId }),
    enabled: !!empresaId,
  });

  const saveMutation = useMutation({
    mutationFn: ({ canal_venda, categoria_id }) =>
      apiRequest('/api/canal-categoria-map', {
        method: 'PUT',
        body: JSON.stringify({ empresaId, canal_venda, categoria_id }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['canal-categoria-map'] });
      toast({ title: 'Mapeamento salvo com sucesso' });
    },
    onError: (err) => {
      toast({ title: 'Erro ao salvar mapeamento', description: err.data?.error || err.message, variant: 'destructive' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) =>
      apiRequest(`/api/canal-categoria-map/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['canal-categoria-map'] });
      toast({ title: 'Mapeamento removido' });
    },
    onError: (err) => {
      toast({ title: 'Erro ao remover', description: err.data?.error || err.message, variant: 'destructive' });
    },
  });

  const autoSetupMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/canal-categoria-map/auto-setup', {
        method: 'POST',
        body: JSON.stringify({ empresaId }),
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['canal-categoria-map'] });
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      toast({ title: 'Setup automático concluído', description: `${data.total} mapeamento(s) criado(s)` });
    },
    onError: (err) => {
      toast({ title: 'Erro no setup automático', description: err.data?.error || err.message, variant: 'destructive' });
    },
  });

  const categorias = categoriasQuery.data || [];
  const mappings = mappingsQuery.data || [];
  const dreNodes = dreEstrutura.data || [];
  const resumoCanais = resumo?.resumo || [];

  const categoryOptions = React.useMemo(() => {
    if (!categorias || !categorias.length) return [];
    const catMap = new Map(categorias.map(c => [c.id, c]));
    return categorias.map(c => {
      let hierarchy = c.nome;
      let current = c;
      while (current.parent_id && catMap.has(current.parent_id)) {
        current = catMap.get(current.parent_id);
        hierarchy = current.nome + ' > ' + hierarchy;
      }
      const hasParent = hierarchy.includes(' > ');
      const parentPath = hasParent ? hierarchy.substring(0, hierarchy.lastIndexOf(' > ')) : '';
      return {
        value: c.id,
        label: hierarchy,
        searchLabel: c.nome,
        render: (
          <span>
            {parentPath && <span className="text-xs text-muted-foreground mr-1">{parentPath} &gt;</span>}
            <span className="font-medium">{c.nome}</span>
          </span>
        ),
      };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }, [categorias]);

  const allCanals = [...new Set([
    ...CANAL_OPTIONS,
    ...resumoCanais.filter(r => r.canal !== 'Pendente de Canal').map(r => r.canal),
  ])];

  const mappingsByCanal = {};
  mappings.forEach(m => { mappingsByCanal[m.canal_venda] = m; });

  const getDreNodeForCategoria = (categoriaId) => {
    if (!categoriaId) return null;
    const node = dreNodes.find(n =>
      (n.categoria_ids && Array.isArray(n.categoria_ids) && n.categoria_ids.includes(categoriaId)) ||
      n.categoria_id === categoriaId
    );
    return node ? node.nome : null;
  };

  const getCanalCount = (canal) => {
    const r = resumoCanais.find(r => r.canal === canal);
    return r ? parseInt(r.count) : 0;
  };

  const handleSave = (canal) => {
    const categoriaId = selectedCategories[canal] || mappingsByCanal[canal]?.categoria_id;
    if (!categoriaId) {
      toast({ title: 'Selecione uma categoria', variant: 'destructive' });
      return;
    }
    saveMutation.mutate({ canal_venda: canal, categoria_id: categoriaId });
  };

  const isLoading = categoriasQuery.isLoading || mappingsQuery.isLoading;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">Mapeamento Canal → Categoria DRE</CardTitle>
              <p className="text-sm text-slate-500 mt-1">
                Vincule cada canal de venda a uma categoria para que o DRE agregue o faturamento por canal diretamente das NF-e.
              </p>
            </div>
            <Button
              onClick={() => autoSetupMutation.mutate()}
              disabled={autoSetupMutation.isPending}
              className="gap-2"
            >
              {autoSetupMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              Setup Automático
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-brand" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Canal de Venda</TableHead>
                  <TableHead className="text-center">NF-e</TableHead>
                  <TableHead>Categoria Vinculada</TableHead>
                  <TableHead>Item DRE</TableHead>
                  <TableHead className="w-[120px]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allCanals.map((canal) => {
                  const mapping = mappingsByCanal[canal];
                  const currentCatId = selectedCategories[canal] || mapping?.categoria_id || '';
                  const count = getCanalCount(canal);
                  const dreNodeName = getDreNodeForCategoria(currentCatId);
                  const catName = categorias.find(c => c.id === currentCatId)?.nome;

                  return (
                    <TableRow key={canal}>
                      <TableCell className="font-medium">{canal}</TableCell>
                      <TableCell className="text-center">
                        {count > 0 ? (
                          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">{count}</Badge>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <SearchableSelect
                          value={currentCatId}
                          onValueChange={(val) => setSelectedCategories(prev => ({ ...prev, [canal]: val }))}
                          options={categoryOptions}
                          placeholder="Selecione categoria..."
                          className="h-8 text-xs max-w-[300px]"
                        />
                      </TableCell>
                      <TableCell>
                        {dreNodeName ? (
                          <Badge variant="secondary" className="text-xs">{dreNodeName}</Badge>
                        ) : currentCatId ? (
                          <span className="text-xs text-amber-600">Categoria não vinculada a nenhum item DRE</span>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 px-2"
                            onClick={() => handleSave(canal)}
                            disabled={saveMutation.isPending}
                          >
                            <Save className="w-3 h-3" />
                          </Button>
                          {mapping && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-red-500 hover:text-red-700"
                              onClick={() => deleteMutation.mutate(mapping.id)}
                              disabled={deleteMutation.isPending}
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="border-blue-100 bg-blue-50/50">
        <CardContent className="py-3 px-4">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-blue-600 mt-0.5 flex-shrink-0" />
            <div className="text-sm text-blue-800">
              <strong>Como funciona:</strong> O "Setup Automático" cria automaticamente categorias com o nome "Vendas [Canal]" para cada canal existente nas NF-e e vincula ao mapeamento. Depois, basta vincular essas categorias aos itens da Estrutura DRE para que o faturamento por canal apareça no relatório.
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
