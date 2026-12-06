import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, AlertTriangle, Upload, X, FileText, Copy, Eye, ClipboardCheck } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { MOTIVOS_PERDA, MOTIVOS_PERDA_MAP } from '@/utils/perdaConstants';
import { usePagination } from '@/hooks/usePagination';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { formatCurrency, formatDate } from '@/lib/formatters';

const PAGE_SIZE = 50;

export default function BaixaPerdas() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('registrar');

  const [produtoId, setProdutoId] = useState('');
  const [depositoId, setDepositoId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [motivo, setMotivo] = useState('');
  const [observacao, setObservacao] = useState('');
  const [produtoFilter, setProdutoFilter] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [uploadingFiles, setUploadingFiles] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [nfeData, setNfeData] = useState(null);
  const [copiedNfe, setCopiedNfe] = useState(false);
  const fileInputRef = useRef(null);

  const [filtroMotivo, setFiltroMotivo] = useState('');
  const [filtroProduto, setFiltroProduto] = useState('');
  const [filtroDataInicio, setFiltroDataInicio] = useState('');
  const [filtroDataFim, setFiltroDataFim] = useState('');
  const [filtroDeposito, setFiltroDeposito] = useState('');
  const [detailDialog, setDetailDialog] = useState(null);

  const empresaId = empresaSelecionada?.id;

  const { data: produtos = [], isLoading: isLoadingProdutos } = useQuery({
    queryKey: ['produtos', empresaId],
    queryFn: () => base44.entities.Produto.filter({ empresa_id: empresaId }),
    enabled: !!empresaId,
  });

  const { data: depositos = [], isLoading: isLoadingDepositos } = useQuery({
    queryKey: ['depositos', empresaId],
    queryFn: () => base44.entities.EstoqueDeposito.filter({ empresa_id: empresaId, ativo: true }),
    enabled: !!empresaId,
  });

  const filteredProdutos = useMemo(() => {
    if (!produtoFilter) return produtos;
    const filterLower = produtoFilter.toLowerCase();
    return produtos.filter(p =>
      (p.nome && p.nome.toLowerCase().includes(filterLower)) ||
      (p.sku && p.sku.toLowerCase().includes(filterLower))
    );
  }, [produtos, produtoFilter]);

  const selectedProduto = useMemo(() => produtos.find(p => p.id === produtoId), [produtos, produtoId]);

  const { data: saldoInfo } = useQuery({
    queryKey: ['saldo-produto', empresaId, produtoId, depositoId],
    queryFn: async () => {
      if (!empresaId || !produtoId) return null;
      const res = await fetch(`/api/estoque/visao-geral?empresa_id=${empresaId}`, { credentials: 'include' });
      if (!res.ok) return null;
      const data = await res.json();
      const saldos = data?.saldos || [];
      if (depositoId) {
        return saldos.find(s => s.produto_id === produtoId && s.deposito_id === depositoId) || null;
      }
      const produtoSaldos = saldos.filter(s => s.produto_id === produtoId);
      if (produtoSaldos.length === 0) return null;
      return {
        quantidade: produtoSaldos.reduce((sum, s) => sum + (s.quantidade || 0), 0),
        custo_medio: produtoSaldos[0]?.custo_medio || 0,
        valor_total: produtoSaldos.reduce((sum, s) => sum + (s.valor_total || 0), 0),
      };
    },
    enabled: !!empresaId && !!produtoId,
  });

  useEffect(() => {
    if (!produtoId || !quantidade || Number(quantidade) <= 0) {
      setPreviewData(null);
      return;
    }
    const timer = setTimeout(async () => {
      setIsLoadingPreview(true);
      try {
        const { data } = await base44.functions.invoke('previewEstornoPerda', {
          empresaId,
          produtoId,
          quantidade: Number(quantidade),
          depositoId: depositoId || undefined,
        });
        setPreviewData(data);
      } catch (err) {
        setPreviewData(null);
      } finally {
        setIsLoadingPreview(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [produtoId, quantidade, depositoId, empresaId]);

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    const uploading = files.map(f => ({ name: f.name, status: 'uploading' }));
    setUploadingFiles(prev => [...prev, ...uploading]);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/upload', {
          method: 'POST',
          credentials: 'include',
          body: formData,
        });
        if (!res.ok) throw new Error('Erro ao enviar arquivo');
        const { path: objectPath, filename } = await res.json();

        setUploadedFiles(prev => [...prev, { name: file.name, objectPath, filename, contentType: file.type, size: file.size }]);
      } catch (err) {
        toast.error(`Erro ao enviar ${file.name}: ${err.message}`);
      }
    }
    setUploadingFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeFile = (index) => {
    setUploadedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const resetForm = () => {
    setProdutoId('');
    setDepositoId('');
    setQuantidade('');
    setMotivo('');
    setObservacao('');
    setProdutoFilter('');
    setUploadedFiles([]);
    setPreviewData(null);
    setNfeData(null);
  };

  const handleSubmit = async () => {
    if (!produtoId) { toast.error('Selecione um produto'); return; }
    if (!depositoId) { toast.error('Selecione um depósito'); return; }
    if (!quantidade || Number(quantidade) <= 0) { toast.error('Quantidade deve ser maior que 0'); return; }
    if (!motivo) { toast.error('Selecione o motivo da perda'); return; }

    setIsSubmitting(true);
    try {
      const { data } = await base44.functions.invoke('registrarBaixaPorPerda', {
        empresaId,
        produtoId,
        depositoId,
        quantidade: Number(quantidade),
        motivo,
        observacao: observacao || null,
        documentos: uploadedFiles.map(f => ({ name: f.name, objectPath: f.objectPath, filename: f.filename || f.name, contentType: f.contentType || null, size: f.size || null })),
      });

      toast.success('Baixa por perda registrada com sucesso!');

      const prodNome = selectedProduto?.nome || '';
      const depNome = depositos.find(d => d.id === depositoId)?.nome || '';
      setNfeData({
        cfop: '5.927',
        natureza: 'Lançamento efetuado a título de baixa de estoque',
        produto: prodNome,
        deposito: depNome,
        quantidade: Number(quantidade),
        motivo: MOTIVOS_PERDA_MAP[motivo] || motivo,
        empresa: empresaSelecionada?.razao_social || empresaSelecionada?.nome || '',
        cnpj: empresaSelecionada?.cnpj || '',
        valorTotal: data?.valor_total || previewData?.valor_total || 0,
        estornoIcms: data?.estorno_icms || previewData?.estorno_icms || 0,
        estornoPis: data?.estorno_pis || previewData?.estorno_pis || 0,
        estornoCofins: data?.estorno_cofins || previewData?.estorno_cofins || 0,
        observacao,
        dataRegistro: new Date().toISOString(),
      });

      queryClient.invalidateQueries({ queryKey: ['historico-perdas'] });
      queryClient.invalidateQueries({ queryKey: ['estoque-visao-geral'] });
      queryClient.invalidateQueries({ queryKey: ['saldo-produto'] });

      resetForm();
    } catch (err) {
      toast.error('Erro ao registrar baixa: ' + (err.data?.error || err.message || 'Erro desconhecido'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const buildNfeText = (nfe) => {
    return [
      `CFOP: ${nfe.cfop}`,
      `Natureza da Operação: ${nfe.natureza}`,
      `Produto: ${nfe.produto}`,
      `Quantidade: ${nfe.quantidade}`,
      `Motivo: ${nfe.motivo}`,
      `Valor Total: ${formatCurrency(nfe.valorTotal)}`,
      `Estorno ICMS: ${formatCurrency(nfe.estornoIcms)}`,
      `Estorno PIS: ${formatCurrency(nfe.estornoPis)}`,
      `Estorno COFINS: ${formatCurrency(nfe.estornoCofins)}`,
      `Destinatário: ${nfe.empresa} - CNPJ: ${nfe.cnpj}`,
      `Data: ${formatDate(nfe.dataRegistro)}`,
      nfe.observacao ? `Observação: ${nfe.observacao}` : '',
      `Informações Adicionais: Baixa de estoque por ${nfe.motivo.toLowerCase()} conforme CFOP 5.927`,
    ].filter(Boolean).join('\n');
  };

  const handleCopyNfe = () => {
    if (!nfeData) return;
    navigator.clipboard.writeText(buildNfeText(nfeData));
    setCopiedNfe(true);
    toast.success('Dados NF-e copiados para a área de transferência');
    setTimeout(() => setCopiedNfe(false), 2000);
  };

  const filtros = useMemo(() => ({
    empresaId,
    motivo: filtroMotivo || undefined,
    produto: filtroProduto || undefined,
    dataInicio: filtroDataInicio || undefined,
    dataFim: filtroDataFim || undefined,
    depositoId: filtroDeposito || undefined,
  }), [empresaId, filtroMotivo, filtroProduto, filtroDataInicio, filtroDataFim, filtroDeposito]);

  const { data: historicoData, isLoading: isLoadingHistorico } = useQuery({
    queryKey: ['historico-perdas', filtros],
    queryFn: async () => {
      const { data } = await base44.functions.invoke('getHistoricoPerdas', filtros);
      return data;
    },
    enabled: !!empresaId && activeTab === 'historico',
  });

  const historico = historicoData?.registros || historicoData?.items || [];
  const totais = historicoData?.totais || {};
  const { pagedData: pagedHistorico, page: histPage, setPage: setHistPage, totalPages: histTotalPages, totalItems: histTotalItems } = usePagination(historico, PAGE_SIZE);

  const totalPerdas = totais.total_perdas || historico.length;
  const valorTotal = totais.valor_total || historico.reduce((s, r) => s + (r.valor_total || 0), 0);
  const estornoIcmsTotal = totais.estorno_icms_total || historico.reduce((s, r) => s + (r.estorno_icms || 0), 0);
  const estornoPisCofinsTotal = totais.estorno_pis_cofins_total || historico.reduce((s, r) => s + (r.estorno_pis || 0) + (r.estorno_cofins || 0), 0);

  const saldoDisponivel = saldoInfo?.quantidade || 0;
  const qtdExcede = quantidade && Number(quantidade) > saldoDisponivel && saldoDisponivel > 0;

  if (!empresaSelecionada) {
    return (
      <div className="p-6 lg:p-8">
        <p className="text-slate-500">Selecione uma empresa para continuar.</p>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center gap-3">
        <AlertTriangle className="w-7 h-7 text-amber-500" />
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Baixa por Perdas</h1>
          <p className="text-slate-500">CFOP 5.927 - Registro de perdas de estoque</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="registrar">Registrar Perda</TabsTrigger>
          <TabsTrigger value="historico">Histórico de Perdas</TabsTrigger>
        </TabsList>

        <TabsContent value="registrar" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Dados da Perda</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>Produto *</Label>
                    <Input
                      placeholder="Buscar por nome ou SKU..."
                      value={produtoFilter}
                      onChange={(e) => setProdutoFilter(e.target.value)}
                      className="mb-2"
                    />
                    <Select value={produtoId} onValueChange={setProdutoId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione um produto" />
                      </SelectTrigger>
                      <SelectContent>
                        {isLoadingProdutos ? (
                          <div className="text-center text-sm text-slate-500 p-2">
                            <Loader2 className="w-4 h-4 animate-spin inline" />
                          </div>
                        ) : filteredProdutos.length === 0 ? (
                          <div className="text-center text-sm text-slate-500 p-2">Nenhum produto encontrado</div>
                        ) : (
                          filteredProdutos.map(p => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.nome} {p.sku ? `(${p.sku})` : ''}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    {produtoId && saldoInfo && (
                      <div className="text-xs text-slate-500 bg-slate-50 rounded p-2 mt-1">
                        Saldo atual: <span className="font-semibold">{saldoInfo.quantidade}</span> un. |
                        Custo médio: <span className="font-semibold">{formatCurrency(saldoInfo.custo_medio)}</span> |
                        Valor total: <span className="font-semibold">{formatCurrency(saldoInfo.valor_total)}</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>Depósito *</Label>
                    <Select value={depositoId} onValueChange={setDepositoId}>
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
                    <Label>Quantidade *</Label>
                    <Input
                      type="number"
                      placeholder="0"
                      value={quantidade}
                      onChange={(e) => setQuantidade(e.target.value)}
                      step="0.01"
                      min="0"
                    />
                    {qtdExcede && (
                      <p className="text-xs text-yellow-600 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Atenção: saldo ficará negativo ({saldoDisponivel - Number(quantidade)})
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>Motivo da Perda *</Label>
                    <Select value={motivo} onValueChange={setMotivo}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione o motivo" />
                      </SelectTrigger>
                      <SelectContent>
                        {MOTIVOS_PERDA.map(m => (
                          <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Observação</Label>
                    <Textarea
                      placeholder="Detalhes sobre a perda..."
                      value={observacao}
                      onChange={(e) => setObservacao(e.target.value)}
                      rows={3}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Documentos Comprobatórios</Label>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        className="gap-2"
                      >
                        <Upload className="w-4 h-4" /> Anexar Arquivos
                      </Button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        className="hidden"
                        onChange={handleFileUpload}
                      />
                    </div>
                    {uploadingFiles.length > 0 && (
                      <div className="space-y-1 mt-2">
                        {uploadingFiles.map((f, i) => (
                          <div key={i} className="flex items-center gap-2 text-xs text-slate-500">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{f.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {uploadedFiles.length > 0 && (
                      <div className="space-y-1 mt-2">
                        {uploadedFiles.map((f, i) => (
                          <div key={i} className="flex items-center gap-2 text-xs bg-slate-50 rounded px-2 py-1">
                            <FileText className="w-3 h-3 text-slate-500" />
                            <span className="flex-1 truncate">{f.name}</span>
                            <button onClick={() => removeFile(i)} className="text-red-400 hover:text-red-600">
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <Button
                    onClick={handleSubmit}
                    disabled={isSubmitting || !produtoId || !depositoId || !quantidade || !motivo}
                    className="w-full gap-2"
                  >
                    {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    Registrar Baixa
                  </Button>
                </CardContent>
              </Card>

              {nfeData && (
                <Card className="border-amber-200 bg-amber-50/50">
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <FileText className="w-4 h-4 text-amber-600" />
                      Dados para NF-e (CFOP 5.927)
                    </CardTitle>
                    <Button variant="outline" size="sm" onClick={handleCopyNfe} className="gap-1">
                      {copiedNfe ? <ClipboardCheck className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                      {copiedNfe ? 'Copiado!' : 'Copiar'}
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="grid grid-cols-2 gap-2">
                      <div><span className="text-slate-500">CFOP:</span> <span className="font-semibold">{nfeData.cfop}</span></div>
                      <div><span className="text-slate-500">Data:</span> <span className="font-semibold">{formatDate(nfeData.dataRegistro)}</span></div>
                    </div>
                    <div><span className="text-slate-500">Natureza:</span> <span className="font-semibold">{nfeData.natureza}</span></div>
                    <div><span className="text-slate-500">Produto:</span> <span className="font-semibold">{nfeData.produto}</span></div>
                    <div><span className="text-slate-500">Motivo:</span> <span className="font-semibold">{nfeData.motivo}</span></div>
                    <div><span className="text-slate-500">Destinatário:</span> <span className="font-semibold">{nfeData.empresa} - CNPJ: {nfeData.cnpj}</span></div>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t">
                      <div><span className="text-slate-500">Valor Total:</span> <span className="font-semibold">{formatCurrency(nfeData.valorTotal)}</span></div>
                      <div><span className="text-slate-500">Estorno ICMS:</span> <span className="font-semibold">{formatCurrency(nfeData.estornoIcms)}</span></div>
                      <div><span className="text-slate-500">Estorno PIS:</span> <span className="font-semibold">{formatCurrency(nfeData.estornoPis)}</span></div>
                      <div><span className="text-slate-500">Estorno COFINS:</span> <span className="font-semibold">{formatCurrency(nfeData.estornoCofins)}</span></div>
                    </div>
                    <div className="pt-2 border-t text-xs text-slate-500">
                      Informações Adicionais: Baixa de estoque por {nfeData.motivo.toLowerCase()} conforme CFOP 5.927
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Preview de Estorno Tributário</CardTitle>
                </CardHeader>
                <CardContent>
                  {!produtoId || !quantidade || Number(quantidade) <= 0 ? (
                    <p className="text-sm text-slate-400">Selecione um produto e informe a quantidade para ver o preview.</p>
                  ) : isLoadingPreview ? (
                    <div className="flex items-center justify-center py-6">
                      <Loader2 className="w-5 h-5 animate-spin text-brand" />
                    </div>
                  ) : previewData ? (
                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Custo Médio Unitário</span>
                        <span className="font-semibold">{formatCurrency(previewData.custo_medio_unitario)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Valor Total da Perda</span>
                        <span className="font-semibold text-red-600">{formatCurrency(previewData.valor_total)}</span>
                      </div>
                      <hr />
                      <div className="flex justify-between">
                        <span className="text-slate-500">Estorno ICMS ({previewData.aliquota_icms || '—'}%)</span>
                        <span className="font-semibold">{formatCurrency(previewData.estorno_icms)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Estorno PIS (1,65%)</span>
                        <span className="font-semibold">{formatCurrency(previewData.estorno_pis)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Estorno COFINS (7,6%)</span>
                        <span className="font-semibold">{formatCurrency(previewData.estorno_cofins)}</span>
                      </div>
                      <hr />
                      <div className="flex justify-between text-base">
                        <span className="font-medium">Total Estorno</span>
                        <span className="font-bold text-emerald-600">{formatCurrency(previewData.total_estorno)}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400">Não foi possível calcular o preview.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="historico" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Filtros</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="space-y-1">
                  <Label className="text-xs">Motivo</Label>
                  <Select value={filtroMotivo} onValueChange={setFiltroMotivo}>
                    <SelectTrigger>
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos</SelectItem>
                      {MOTIVOS_PERDA.map(m => (
                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Produto</Label>
                  <Input
                    placeholder="Buscar produto..."
                    value={filtroProduto}
                    onChange={(e) => setFiltroProduto(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Data Início</Label>
                  <Input
                    type="date"
                    value={filtroDataInicio}
                    onChange={(e) => setFiltroDataInicio(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Data Fim</Label>
                  <Input
                    type="date"
                    value={filtroDataFim}
                    onChange={(e) => setFiltroDataFim(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Depósito</Label>
                  <Select value={filtroDeposito} onValueChange={setFiltroDeposito}>
                    <SelectTrigger>
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos</SelectItem>
                      {depositos.map(d => (
                        <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Total de Perdas</CardTitle>
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{totalPerdas}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Valor Total</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-600">{formatCurrency(valorTotal)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Estorno ICMS Total</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-emerald-600">{formatCurrency(estornoIcmsTotal)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Estorno PIS+COFINS Total</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-emerald-600">{formatCurrency(estornoPisCofinsTotal)}</div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="pt-6">
              {isLoadingHistorico ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-brand" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Data</TableHead>
                        <TableHead>Produto</TableHead>
                        <TableHead>Depósito</TableHead>
                        <TableHead className="text-right">Quantidade</TableHead>
                        <TableHead className="text-right">Custo Unit.</TableHead>
                        <TableHead className="text-right">Valor Total</TableHead>
                        <TableHead>Motivo</TableHead>
                        <TableHead className="text-right">Est. ICMS</TableHead>
                        <TableHead className="text-right">Est. PIS</TableHead>
                        <TableHead className="text-right">Est. COFINS</TableHead>
                        <TableHead className="text-center">Docs</TableHead>
                        <TableHead className="text-center">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {historico.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={12} className="text-center py-8 text-slate-500">
                            Nenhuma perda registrada
                          </TableCell>
                        </TableRow>
                      ) : (
                        pagedHistorico.map((reg, idx) => (
                          <TableRow key={reg.id || idx}>
                            <TableCell>{formatDate(reg.data || reg.created_at)}</TableCell>
                            <TableCell className="font-medium">{reg.produto_nome || '-'}</TableCell>
                            <TableCell>{reg.deposito_nome || '-'}</TableCell>
                            <TableCell className="text-right">{reg.quantidade || 0}</TableCell>
                            <TableCell className="text-right">{formatCurrency(reg.custo_unitario)}</TableCell>
                            <TableCell className="text-right font-bold">{formatCurrency(reg.valor_total)}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-xs">
                                {MOTIVOS_PERDA_MAP[reg.motivo] || reg.motivo || '-'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">{formatCurrency(reg.estorno_icms)}</TableCell>
                            <TableCell className="text-right">{formatCurrency(reg.estorno_pis)}</TableCell>
                            <TableCell className="text-right">{formatCurrency(reg.estorno_cofins)}</TableCell>
                            <TableCell className="text-center">
                              {(reg.documentos?.length || 0) > 0 ? (
                                <Badge variant="secondary" className="text-xs cursor-pointer" onClick={() => setDetailDialog(reg)}>
                                  <FileText className="w-3 h-3 mr-1" />
                                  {reg.documentos.length}
                                </Badge>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </TableCell>
                            <TableCell className="text-center">
                              <Button variant="ghost" size="sm" onClick={() => setDetailDialog(reg)}>
                                <Eye className="w-4 h-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                  <PaginationBar page={histPage} totalPages={histTotalPages} totalItems={histTotalItems} pageSize={PAGE_SIZE} onPageChange={setHistPage} />
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!detailDialog} onOpenChange={(open) => !open && setDetailDialog(null)}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalhes da Perda</DialogTitle>
          </DialogHeader>
          {detailDialog && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-slate-500">Data:</span> <span className="font-semibold">{formatDate(detailDialog.data || detailDialog.created_at)}</span></div>
                <div><span className="text-slate-500">Produto:</span> <span className="font-semibold">{detailDialog.produto_nome}</span></div>
                <div><span className="text-slate-500">Depósito:</span> <span className="font-semibold">{detailDialog.deposito_nome}</span></div>
                <div><span className="text-slate-500">Quantidade:</span> <span className="font-semibold">{detailDialog.quantidade}</span></div>
                <div><span className="text-slate-500">Custo Unit.:</span> <span className="font-semibold">{formatCurrency(detailDialog.custo_unitario)}</span></div>
                <div><span className="text-slate-500">Valor Total:</span> <span className="font-semibold">{formatCurrency(detailDialog.valor_total)}</span></div>
                <div><span className="text-slate-500">Motivo:</span> <span className="font-semibold">{MOTIVOS_PERDA_MAP[detailDialog.motivo] || detailDialog.motivo}</span></div>
              </div>

              {detailDialog.observacao && (
                <div>
                  <Label className="text-xs text-slate-500">Observação</Label>
                  <p className="text-sm mt-1 bg-slate-50 p-2 rounded">{detailDialog.observacao}</p>
                </div>
              )}

              {detailDialog.documentos?.length > 0 && (
                <div>
                  <Label className="text-xs text-slate-500">Documentos</Label>
                  <div className="space-y-1 mt-1">
                    {detailDialog.documentos.map((doc, i) => (
                      <div key={i} className="flex items-center gap-2 text-sm bg-slate-50 rounded px-2 py-1">
                        <FileText className="w-3 h-3 text-slate-500" />
                        <span className="truncate">{doc.name || doc.objectPath || `Documento ${i + 1}`}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Card className="border-amber-200 bg-amber-50/50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <FileText className="w-4 h-4 text-amber-600" />
                    Dados NF-e (CFOP 5.927)
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs space-y-1">
                  <div><span className="text-slate-500">CFOP:</span> <span className="font-semibold">5.927</span></div>
                  <div><span className="text-slate-500">Natureza:</span> <span className="font-semibold">Lançamento efetuado a título de baixa de estoque</span></div>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div><span className="text-slate-500">Est. ICMS:</span> <span className="font-semibold">{formatCurrency(detailDialog.estorno_icms)}</span></div>
                    <div><span className="text-slate-500">Est. PIS:</span> <span className="font-semibold">{formatCurrency(detailDialog.estorno_pis)}</span></div>
                    <div><span className="text-slate-500">Est. COFINS:</span> <span className="font-semibold">{formatCurrency(detailDialog.estorno_cofins)}</span></div>
                  </div>
                  <div className="pt-1 text-slate-500">
                    Baixa de estoque por {(MOTIVOS_PERDA_MAP[detailDialog.motivo] || detailDialog.motivo || '').toLowerCase()} conforme CFOP 5.927
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
