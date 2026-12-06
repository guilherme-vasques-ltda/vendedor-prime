import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { ArrowLeftRight, Link2, Loader2, Zap, AlertTriangle, CheckCircle2, Plus, Trash2, Settings2, Download, Upload, FileSpreadsheet, HelpCircle } from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip';

export default function DeParaAnalise() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [serieFilter, setSerieFilter] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [autoMatching, setAutoMatching] = useState(false);
  const [linkItem, setLinkItem] = useState(null);
  const [selectedProdutoId, setSelectedProdutoId] = useState('');
  const [linking, setLinking] = useState(false);
  const [produtoSearch, setProdutoSearch] = useState('');
  const [showSeriesManager, setShowSeriesManager] = useState(false);
  const [newSerie, setNewSerie] = useState('');
  const [newNomeCanal, setNewNomeCanal] = useState('');
  const [addingSerie, setAddingSerie] = useState(false);
  const [importing, setImporting] = useState(false);
  const [editingSerieCategoria, setEditingSerieCategoria] = useState({});

  const serieParam = serieFilter === 'all' ? '' : serieFilter;

  const { data: series = [] } = useQuery({
    queryKey: ['nf_series'],
    queryFn: async () => {
      const res = await fetch('/api/nf-series', { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
  });

  const { data: categorias = [] } = useQuery({
    queryKey: ['categorias_receita', empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada) return [];
      const res = await fetch(`/api/entities/Categoria?empresa_id=${empresaSelecionada.id}`, { credentials: 'include' });
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data.data || []);
      return list.filter(c => c.tipo === 'entrada' || !c.tipo);
    },
    enabled: !!empresaSelecionada,
  });

  const { data: depositos = [] } = useQuery({
    queryKey: ['depositos', empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada) return [];
      const res = await fetch(`/api/entities/EstoqueDeposito?empresa_id=${empresaSelecionada.id}&ativo=true`, { credentials: 'include' });
      const data = await res.json();
      return Array.isArray(data) ? data : (data.data || []);
    },
    enabled: !!empresaSelecionada,
  });

  const { data: analise, isLoading: loadingAnalise, refetch } = useQuery({
    queryKey: ['depara_analise', empresaSelecionada?.id, serieParam, dataInicio, dataFim],
    queryFn: async () => {
      const params = new URLSearchParams({ empresa_id: empresaSelecionada.id });
      if (serieParam) params.append('serie', serieParam);
      if (dataInicio) params.append('data_inicio', dataInicio);
      if (dataFim) params.append('data_fim', dataFim);
      const res = await fetch(`/api/depara-analise?${params}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao carregar análise');
      return res.json();
    },
    enabled: !!empresaSelecionada,
  });

  const { data: produtos = [] } = useQuery({
    queryKey: ['produtos_all', empresaSelecionada?.id],
    queryFn: () => base44.entities.Produto.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada,
    staleTime: 30000,
  });

  const handleAutoMatch = async () => {
    setAutoMatching(true);
    try {
      const res = await fetch('/api/produto-sku-canal/auto-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ empresa_id: empresaSelecionada.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(`Auto-match: ${data.created} mapeamentos criados`);
      refetch();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAutoMatching(false);
    }
  };

  const handleVincular = async () => {
    if (!selectedProdutoId) {
      toast.error('Selecione um produto');
      return;
    }
    setLinking(true);
    try {
      const res = await fetch('/api/produto-sku-canal/vincular', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          empresa_id: empresaSelecionada.id,
          produto_id: selectedProdutoId,
          serie: linkItem.serie,
          codigo_canal: linkItem.codigo_canal,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      toast.success('Mapeamento criado com sucesso');
      setLinkItem(null);
      setSelectedProdutoId('');
      refetch();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLinking(false);
    }
  };

  const handleAddSerie = async () => {
    if (!newSerie.trim() || !newNomeCanal.trim()) {
      toast.error('Preencha o número da série e o nome do canal');
      return;
    }
    setAddingSerie(true);
    try {
      const res = await fetch('/api/nf-series', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ empresa_id: empresaSelecionada.id, serie: newSerie.trim(), nome_canal: newNomeCanal.trim() }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error);
      }
      queryClient.invalidateQueries({ queryKey: ['nf_series'] });
      setNewSerie('');
      setNewNomeCanal('');
      toast.success('Série cadastrada');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAddingSerie(false);
    }
  };

  const handleDeleteSerie = async (id) => {
    try {
      const res = await fetch(`/api/nf-series/${id}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao excluir');
      queryClient.invalidateQueries({ queryKey: ['nf_series'] });
      toast.success('Série removida');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSaveSerieCategoria = async (serieId, categoriaReceitaId) => {
    try {
      const res = await fetch(`/api/entities/NfSeries/${serieId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ categoria_receita_id: categoriaReceitaId || null }),
      });
      if (!res.ok) throw new Error('Erro ao salvar');
      queryClient.invalidateQueries({ queryKey: ['nf_series'] });
      toast.success('Categoria de receita atualizada');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSaveSerieDeposito = async (serieId, depositoId) => {
    try {
      const res = await fetch(`/api/entities/NfSeries/${serieId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ deposito_id: depositoId || null }),
      });
      if (!res.ok) throw new Error('Erro ao salvar');
      queryClient.invalidateQueries({ queryKey: ['nf_series'] });
      toast.success('Depósito vinculado atualizado');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleExportCSV = async () => {
    try {
      const res = await fetch(`/api/produto-sku-canal/export?empresa_id=${empresaSelecionada.id}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao exportar');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'depara_sku_export.csv';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Exportação concluída');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await fetch('/api/produto-sku-canal/template', { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao baixar modelo');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'depara_sku_modelo.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleImportCSV = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const lines = text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
      if (lines.length < 2) throw new Error('Arquivo vazio ou sem dados');

      const header = lines[0].split(';').map(h => h.trim().toLowerCase());
      const serieIdx = header.indexOf('serie');
      const nomeCanalIdx = header.indexOf('nome_canal');
      const codigoCanalIdx = header.indexOf('codigo_canal');
      const skuInternoIdx = header.indexOf('sku_interno');

      if (serieIdx === -1 || codigoCanalIdx === -1 || skuInternoIdx === -1) {
        throw new Error('Cabeçalho inválido. Colunas obrigatórias: serie, codigo_canal, sku_interno');
      }

      const data = [];
      for (let i = 1; i < lines.length; i++) {
        if (lines[i].startsWith('#')) continue;
        const cols = lines[i].split(';');
        data.push({
          serie: cols[serieIdx]?.trim() || '',
          nome_canal: nomeCanalIdx >= 0 ? (cols[nomeCanalIdx]?.trim() || '') : '',
          codigo_canal: cols[codigoCanalIdx]?.trim() || '',
          sku_interno: cols[skuInternoIdx]?.trim() || '',
        });
      }

      if (data.length === 0) throw new Error('Nenhuma linha de dados encontrada');

      const res = await fetch('/api/produto-sku-canal/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ empresa_id: empresaSelecionada.id, data }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);

      if (result.errors?.length > 0) {
        toast.warning(`Importação parcial: ${result.created} criados. ${result.errors.length} erro(s).`);
        result.errors.slice(0, 5).forEach(e => toast.error(e));
      } else {
        toast.success(`Importação concluída: ${result.created} mapeamento(s) criado(s)`);
      }
      queryClient.invalidateQueries({ queryKey: ['nf_series'] });
      refetch();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setImporting(false);
      event.target.value = '';
    }
  };

  const resumo = analise?.resumo || [];
  const naoMapeados = analise?.itens_nao_mapeados || [];
  const totalMapeados = resumo.reduce((s, r) => s + Number(r.itens_mapeados || 0), 0);
  const totalNaoMapeados = resumo.reduce((s, r) => s + Number(r.itens_nao_mapeados || 0), 0);
  const totalItens = resumo.reduce((s, r) => s + Number(r.total_itens || 0), 0);

  return (
    <div className="p-6 space-y-6 w-full">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <ArrowLeftRight className="w-6 h-6 text-blue-600" />
            Análise DE-PARA
          </h1>
          <p className="text-sm text-slate-500 mt-1 flex items-center gap-1.5">
            Verifique o mapeamento entre códigos de canal e produtos internos nas NF-e de saída
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="w-4 h-4 text-slate-400 cursor-help shrink-0" />
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs">
                  <p>Esta página mostra se cada produto vendido nas notas fiscais de saída tem um código correspondente cadastrado no sistema. Itens não mapeados precisam ser vinculados para que o controle de estoque funcione corretamente.</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </p>
        </div>
        <TooltipProvider>
          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadTemplate}
                >
                  <FileSpreadsheet className="w-4 h-4 mr-1" />
                  Modelo
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Baixa uma planilha CSV modelo com as colunas corretas para importar mapeamentos DE-PARA em massa</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportCSV}
                  disabled={!empresaSelecionada}
                >
                  <Download className="w-4 h-4 mr-1" />
                  Exportar
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Exporta todos os mapeamentos DE-PARA atuais para um arquivo CSV</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={importing || !empresaSelecionada}
                  onClick={() => document.getElementById('depara-import-input').click()}
                >
                  {importing ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />}
                  Importar
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Importa mapeamentos DE-PARA a partir de um arquivo CSV preenchido com o modelo</p>
              </TooltipContent>
            </Tooltip>
            <input
              id="depara-import-input"
              type="file"
              accept=".csv,.txt"
              className="hidden"
              onChange={handleImportCSV}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  onClick={() => setShowSeriesManager(true)}
                >
                  <Settings2 className="w-4 h-4 mr-2" />
                  Séries / Canais
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Gerenciar as séries de NF-e e seus canais de venda associados (ex: Série 1 = Olist, Série 4 = Amazon FBA)</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  onClick={handleAutoMatch}
                  disabled={autoMatching || !empresaSelecionada}
                  className="bg-amber-500 hover:bg-amber-600 text-white"
                >
                  {autoMatching ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
                  Auto-Match
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Tenta vincular automaticamente os itens não mapeados buscando produtos com SKU, EAN ou código de fornecedor correspondente</p>
              </TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      </div>

      <Card>
        <CardContent className="pt-4">
          <div className="flex items-end gap-4">
            <div className="w-48">
              <Label className="text-xs text-slate-500 mb-1">Série / Canal</Label>
              <Select value={serieFilter} onValueChange={setSerieFilter}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Todas as séries" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {series.map(s => (
                    <SelectItem key={s.id} value={s.serie}>Série {s.serie} — {s.nome_canal}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-slate-500 mb-1">Data Início</Label>
              <Input type="date" value={dataInicio} onChange={e => setDataInicio(e.target.value)} className="h-9 w-40" />
            </div>
            <div>
              <Label className="text-xs text-slate-500 mb-1">Data Fim</Label>
              <Input type="date" value={dataFim} onChange={e => setDataFim(e.target.value)} className="h-9 w-40" />
            </div>
          </div>
        </CardContent>
      </Card>

      {resumo.length > 0 && (
        <div className="grid grid-cols-3 gap-4">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Card className="cursor-help">
                  <CardContent className="pt-4 text-center">
                    <p className="text-3xl font-bold text-slate-800">{totalItens}</p>
                    <p className="text-sm text-slate-500">Total de Itens</p>
                  </CardContent>
                </Card>
              </TooltipTrigger>
              <TooltipContent>
                <p>Quantidade total de itens (códigos de canal) encontrados nas notas fiscais de saída</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Card className="border-green-200 bg-green-50/50 cursor-help">
                  <CardContent className="pt-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-green-600" />
                      <p className="text-3xl font-bold text-green-700">{totalMapeados}</p>
                    </div>
                    <p className="text-sm text-green-600">Mapeados</p>
                  </CardContent>
                </Card>
              </TooltipTrigger>
              <TooltipContent>
                <p>Itens que já possuem um produto interno vinculado — prontos para controle de estoque</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Card className="border-red-200 bg-red-50/50 cursor-help">
                  <CardContent className="pt-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <AlertTriangle className="w-5 h-5 text-red-500" />
                      <p className="text-3xl font-bold text-red-600">{totalNaoMapeados}</p>
                    </div>
                    <p className="text-sm text-red-500">Não Mapeados</p>
                  </CardContent>
                </Card>
              </TooltipTrigger>
              <TooltipContent>
                <p>Itens que ainda precisam ser vinculados a um produto interno para funcionar no estoque</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      )}

      {resumo.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Resumo por Série</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {resumo.map((r, i) => {
                const pct = r.total_itens > 0 ? Math.round((r.itens_mapeados / r.total_itens) * 100) : 0;
                return (
                  <div key={i} className="flex items-center gap-4 p-3 rounded-lg border">
                    <Badge variant="outline" className="text-sm border-blue-300 text-blue-700">Série {r.serie}</Badge>
                    <span className="text-sm font-medium text-slate-700 min-w-[120px]">{r.nome_canal || '—'}</span>
                    <div className="flex-1 bg-slate-100 rounded-full h-3 overflow-hidden">
                      <div className="h-full bg-green-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-sm font-semibold text-slate-700 min-w-[50px] text-right">{pct}%</span>
                    <span className="text-xs text-slate-400">{r.itens_mapeados}/{r.total_itens} itens • {r.total_notas} notas</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-500" />
            Itens Não Mapeados ({naoMapeados.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loadingAnalise ? (
            <div className="flex items-center justify-center py-8 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
              Carregando...
            </div>
          ) : naoMapeados.length === 0 ? (
            <div className="text-center py-8 text-slate-400">
              <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-green-400" />
              <p>Todos os itens estão mapeados!</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-slate-500">
                    <th className="py-2 px-3">Série</th>
                    <th className="py-2 px-3">Canal</th>
                    <th className="py-2 px-3">Código Canal</th>
                    <th className="py-2 px-3">Descrição NF-e</th>
                    <th className="py-2 px-3 text-right">Notas</th>
                    <th className="py-2 px-3 text-right">Qtd Total</th>
                    <th className="py-2 px-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {naoMapeados.map((item, i) => (
                    <tr key={i} className="border-b hover:bg-slate-50">
                      <td className="py-2 px-3">
                        <Badge variant="outline" className="text-xs">{item.serie}</Badge>
                      </td>
                      <td className="py-2 px-3 text-slate-600">{item.nome_canal || '—'}</td>
                      <td className="py-2 px-3 font-mono text-slate-800">{item.codigo_canal}</td>
                      <td className="py-2 px-3 text-slate-600 max-w-[300px] truncate" title={item.descricao}>{item.descricao}</td>
                      <td className="py-2 px-3 text-right">{item.qtd_notas}</td>
                      <td className="py-2 px-3 text-right">{Number(item.qtd_total || 0).toLocaleString('pt-BR')}</td>
                      <td className="py-2 px-3">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => { setLinkItem(item); setSelectedProdutoId(''); }}
                          className="text-blue-600 border-blue-200 hover:bg-blue-50"
                        >
                          <Link2 className="w-3 h-3 mr-1" />
                          Vincular
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!linkItem} onOpenChange={(open) => { if (!open) { setLinkItem(null); setProdutoSearch(''); setSelectedProdutoId(''); } }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
          <DialogHeader className="flex-shrink-0">
            <DialogTitle>Vincular Código ao Produto</DialogTitle>
          </DialogHeader>
          {linkItem && (
            <div className="space-y-3 flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="bg-slate-50 rounded-lg p-3 space-y-1 flex-shrink-0">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">Série {linkItem.serie}</Badge>
                  <span className="text-sm text-slate-500">{linkItem.nome_canal || ''}</span>
                </div>
                <p className="text-sm"><span className="text-slate-500">Código:</span> <span className="font-mono font-semibold">{linkItem.codigo_canal}</span></p>
                <p className="text-sm text-slate-500 line-clamp-2">{linkItem.descricao}</p>
              </div>
              <div className="flex-shrink-0">
                <Label>Selecione o Produto Interno</Label>
              </div>
              <Input
                placeholder="Buscar por SKU ou nome do produto..."
                value={produtoSearch}
                onChange={e => { setProdutoSearch(e.target.value); setSelectedProdutoId(''); }}
                className="h-9 flex-shrink-0"
              />
              <div className="border rounded-md overflow-y-auto flex-1 min-h-0" style={{ maxHeight: '200px' }}>
                {(() => {
                  const search = produtoSearch.toLowerCase().trim();
                  const filtered = search
                    ? produtos.filter(p => (p.sku || '').toLowerCase().includes(search) || (p.nome || '').toLowerCase().includes(search))
                    : [];
                  if (!search) return <p className="text-sm text-slate-400 text-center py-4">Digite para buscar produtos...</p>;
                  if (filtered.length === 0) return <p className="text-sm text-slate-400 text-center py-4">Nenhum produto encontrado</p>;
                  const limited = filtered.slice(0, 30);
                  return limited.map(p => (
                    <div
                      key={p.id}
                      onClick={() => setSelectedProdutoId(p.id)}
                      className={`flex items-center gap-2 px-3 py-2 cursor-pointer text-sm border-b last:border-b-0 hover:bg-blue-50 transition-colors ${selectedProdutoId === p.id ? 'bg-blue-100 font-medium' : ''}`}
                    >
                      <span className="font-mono text-xs text-slate-500 min-w-[80px] flex-shrink-0">{p.sku}</span>
                      <span className="text-slate-700 truncate">{p.nome}</span>
                    </div>
                  ));
                })()}
              </div>
              {selectedProdutoId && (
                <p className="text-xs text-green-600 flex items-center gap-1 flex-shrink-0">
                  <CheckCircle2 className="w-3 h-3" />
                  Selecionado: {produtos.find(p => p.id === selectedProdutoId)?.sku} — {(produtos.find(p => p.id === selectedProdutoId)?.nome || '').substring(0, 60)}
                </p>
              )}
            </div>
          )}
          <DialogFooter className="flex-shrink-0">
            <Button variant="outline" onClick={() => { setLinkItem(null); setProdutoSearch(''); setSelectedProdutoId(''); }}>Cancelar</Button>
            <Button
              onClick={handleVincular}
              disabled={linking || !selectedProdutoId}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {linking ? 'Vinculando...' : 'Vincular'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showSeriesManager} onOpenChange={setShowSeriesManager}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings2 className="w-5 h-5 text-blue-600" />
              Cadastro de Séries / Canais
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-end gap-2">
              <div className="w-24">
                <Label className="text-xs text-slate-500">Série</Label>
                <Input
                  value={newSerie}
                  onChange={e => setNewSerie(e.target.value)}
                  placeholder="Ex: 4"
                  className="h-9"
                />
              </div>
              <div className="flex-1">
                <Label className="text-xs text-slate-500">Nome do Canal</Label>
                <Input
                  value={newNomeCanal}
                  onChange={e => setNewNomeCanal(e.target.value)}
                  placeholder="Ex: Amazon FBA"
                  className="h-9"
                />
              </div>
              <Button
                size="sm"
                onClick={handleAddSerie}
                disabled={addingSerie}
                className="h-9 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Plus className="w-3 h-3 mr-1" />
                Adicionar
              </Button>
            </div>

            {series.length === 0 ? (
              <p className="text-sm text-slate-400 italic text-center py-4">Nenhuma série cadastrada</p>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {series.map(s => (
                  <div key={s.id} className="flex flex-col gap-2 p-3 rounded-lg border bg-white">
                    <div className="flex items-center gap-3">
                      <Badge variant="outline" className="text-sm border-blue-300 text-blue-700 min-w-[70px] justify-center">Série {s.serie}</Badge>
                      <span className="flex-1 text-sm font-medium text-slate-700">{s.nome_canal}</span>
                      {s.descricao && <span className="text-xs text-slate-400">{s.descricao}</span>}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteSerie(s.id)}
                        className="h-8 w-8 text-red-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                    <div className="flex items-center gap-2 pl-1">
                      <Label className="text-xs text-slate-400 min-w-[100px]">Cat. Receita:</Label>
                      <Select
                        value={s.categoria_receita_id || 'none'}
                        onValueChange={(val) => handleSaveSerieCategoria(s.id, val === 'none' ? null : val)}
                      >
                        <SelectTrigger className="h-7 text-xs flex-1">
                          <SelectValue placeholder="Selecionar categoria..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Sem categoria</SelectItem>
                          {categorias.map(c => (
                            <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-center gap-2 pl-1">
                      <Label className="text-xs text-slate-400 min-w-[100px]">Depósito:</Label>
                      <Select
                        value={s.deposito_id || 'none'}
                        onValueChange={(val) => handleSaveSerieDeposito(s.id, val === 'none' ? null : val)}
                      >
                        <SelectTrigger className="h-7 text-xs flex-1">
                          <SelectValue placeholder="Selecionar depósito..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Sem depósito</SelectItem>
                          {depositos.map(d => (
                            <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSeriesManager(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
