import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Loader2, AlertTriangle, PackageMinus, Check, Package } from 'lucide-react';
import { toast } from 'sonner';

export default function LancarEstoqueSaidaDialog({ open, onOpenChange, notaFiscalId, empresaId, onSuccess }) {
  const [preview, setPreview] = useState(null);
  const [deposits, setDeposits] = useState([]);
  const [selectedDepositoId, setSelectedDepositoId] = useState('');
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isLoadingDeposits, setIsLoadingDeposits] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);

  useEffect(() => {
    if (open && notaFiscalId && empresaId) {
      fetchDeposits();
      setPreview(null);
      fetchDefaultDeposit();
    }
  }, [open, notaFiscalId, empresaId]);

  const fetchDefaultDeposit = async () => {
    try {
      const res = await fetch(`/api/nfe-contas-pagar-defaults?empresa_id=${empresaId}`, { credentials: 'include' });
      if (!res.ok) return setSelectedDepositoId('');
      const padrao = await res.json();
      if (padrao && padrao.deposito_id) {
        setSelectedDepositoId(String(padrao.deposito_id));
      } else {
        setSelectedDepositoId('');
      }
    } catch {
      setSelectedDepositoId('');
    }
  };

  useEffect(() => {
    if (open && notaFiscalId && empresaId && selectedDepositoId) {
      fetchPreview(selectedDepositoId);
    }
  }, [selectedDepositoId]);

  const fetchPreview = async (depId) => {
    setIsLoadingPreview(true);
    try {
      let url = `/api/estoque/preview-nfe-saida/${notaFiscalId}?empresa_id=${empresaId}`;
      if (depId) url += `&deposito_id=${depId}`;
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Erro ao carregar preview');
      }
      const data = await res.json();
      setPreview(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const fetchDeposits = async () => {
    setIsLoadingDeposits(true);
    try {
      const res = await fetch(
        `/api/entities/EstoqueDeposito?empresa_id=${empresaId}&ativo=true`,
        { credentials: 'include' }
      );
      if (!res.ok) throw new Error('Erro ao carregar depósitos');
      const data = await res.json();
      setDeposits(data.data || data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsLoadingDeposits(false);
    }
  };

  const handleLancamento = async () => {
    if (!selectedDepositoId) {
      toast.error('Selecione um depósito');
      return;
    }
    setIsLaunching(true);
    try {
      const res = await fetch('/api/functions/lancarEstoqueSaidaNFe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ notaFiscalId, empresaId, depositoId: selectedDepositoId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao lançar saída de estoque');
      toast.success(`Saída de estoque lançada! ${data.lancados} item(ns) processado(s).`);
      onSuccess?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsLaunching(false);
    }
  };

  const formatCurrency = (value) => {
    const num = Number(value) || 0;
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num);
  };

  const formatNumber = (value) => {
    const num = Number(value) || 0;
    return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 4 }).format(num);
  };

  if (!open) return null;

  const nf = preview?.nf;
  const items = preview?.items || [];
  const summary = preview?.summary || {};

  const mapeados = items.filter(item => item.produto_vinculado);
  const hasInsuficiente = mapeados.some(item => !item.saldo_suficiente);
  const totalCustoSaida = mapeados.reduce((sum, item) => sum + (Number(item.custo_saida) || 0), 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackageMinus className="w-5 h-5" />
            Lançar Saída de Estoque - NF-e
          </DialogTitle>
          <DialogDescription>
            Baixa de estoque baseada no mapeamento DE-PARA dos SKUs
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-3">
            <Label>Depósito de Saída *</Label>
            <Select value={selectedDepositoId} onValueChange={setSelectedDepositoId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Selecione o depósito de saída" />
              </SelectTrigger>
              <SelectContent>
                {isLoadingDeposits ? (
                  <div className="text-center text-sm text-slate-500 p-2">
                    <Loader2 className="w-4 h-4 animate-spin inline" />
                  </div>
                ) : (
                  deposits.map(dep => (
                    <SelectItem key={dep.id} value={dep.id}>
                      {dep.nome}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          {!selectedDepositoId && (
            <div className="text-center py-8 text-slate-400 text-sm">
              Selecione um depósito para ver o preview da saída
            </div>
          )}

          {isLoadingPreview && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-brand" />
            </div>
          )}

          {preview && !isLoadingPreview && (
            <>
              {nf && (
                <div className="grid grid-cols-4 gap-4 bg-slate-50 p-4 rounded-lg border">
                  <div>
                    <p className="text-xs text-slate-500">NF</p>
                    <p className="font-semibold">{nf.nnf || '-'} / Série {nf.serie || '-'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Destinatário</p>
                    <p className="font-semibold text-sm truncate">{nf.dest_x_nome || nf.emit_x_nome || '-'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Total NF</p>
                    <p className="font-semibold">{formatCurrency(nf.total_vnf || 0)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Classificação</p>
                    <p className="font-semibold capitalize">{nf.classificacao || '-'}</p>
                  </div>
                </div>
              )}

              <div className="flex gap-4">
                <Badge variant="outline" className="bg-emerald-50 border-emerald-200 text-emerald-800">
                  <Check className="w-3.5 h-3.5 mr-1" />
                  {summary.mapeados || 0} mapeado{(summary.mapeados || 0) !== 1 ? 's' : ''} (DE-PARA)
                </Badge>
                <Badge variant="outline" className="bg-amber-50 border-amber-200 text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                  {summary.nao_mapeados || 0} sem mapeamento
                </Badge>
                {summary.saldo_insuficiente > 0 && (
                  <Badge variant="outline" className="bg-amber-50 border-amber-200 text-amber-800">
                    <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                    {summary.saldo_insuficiente} saldo insuficiente
                  </Badge>
                )}
              </div>

              <div className="border rounded-lg overflow-hidden">
                <Table className="text-xs">
                  <TableHeader>
                    <TableRow className="bg-slate-50">
                      <TableHead className="h-10">#</TableHead>
                      <TableHead>Cód. Canal</TableHead>
                      <TableHead>Produto NF-e</TableHead>
                      <TableHead>Produto Interno (DE-PARA)</TableHead>
                      <TableHead className="text-right">Qtd</TableHead>
                      <TableHead className="text-right">Saldo Atual</TableHead>
                      <TableHead className="text-right">Custo Médio</TableHead>
                      <TableHead className="text-right">Custo Saída</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item, idx) => {
                      const hasProduto = !!item.produto_vinculado;
                      const saldoOk = item.saldo_suficiente;
                      const isKit = item.is_kit;
                      const componentes = item.componentes || [];

                      return (
                        <React.Fragment key={idx}>
                          <TableRow
                            className={!hasProduto ? 'opacity-40 bg-slate-50' : !saldoOk ? 'bg-amber-50/50' : ''}
                          >
                            <TableCell className="font-mono">{item.n_item}</TableCell>
                            <TableCell className="font-mono text-xs">{item.c_prod}</TableCell>
                            <TableCell className="max-w-[180px] truncate text-xs">{item.x_prod}</TableCell>
                            <TableCell>
                              {hasProduto ? (
                                <div className="flex items-center gap-1">
                                  {isKit && <Package className="w-3.5 h-3.5 text-violet-500 shrink-0" />}
                                  <span className="text-xs font-medium">{item.produto_vinculado.nome}</span>
                                  <span className="text-xs text-slate-400">({item.produto_vinculado.sku})</span>
                                  {isKit && <Badge variant="outline" className="text-[10px] px-1 py-0 border-violet-300 text-violet-600 ml-1">KIT</Badge>}
                                </div>
                              ) : (
                                <span className="text-xs text-amber-600 italic">Sem mapeamento DE-PARA</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">{formatNumber(item.q_com)}</TableCell>
                            <TableCell className="text-right">
                              {hasProduto && !isKit ? (
                                <span className={saldoOk ? 'text-emerald-700' : 'text-amber-600 font-bold'}>
                                  {formatNumber(item.saldo_atual)}
                                </span>
                              ) : hasProduto && isKit ? (
                                <span className="text-violet-500 text-[10px]">ver componentes</span>
                              ) : '-'}
                            </TableCell>
                            <TableCell className="text-right">
                              {hasProduto && !isKit ? formatCurrency(item.custo_medio_atual) : hasProduto && isKit ? '' : '-'}
                            </TableCell>
                            <TableCell className="text-right font-bold">
                              {hasProduto ? formatCurrency(item.custo_saida) : '-'}
                            </TableCell>
                            <TableCell className="text-center">
                              {hasProduto ? (
                                saldoOk ? (
                                  <Check className="w-4 h-4 text-emerald-600 inline" />
                                ) : (
                                  <AlertTriangle className="w-4 h-4 text-amber-500 inline" />
                                )
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                          {isKit && componentes.map((comp, cIdx) => (
                            <TableRow key={`${idx}-comp-${cIdx}`} className={`bg-violet-50/30 ${!comp.saldo_suficiente ? 'bg-amber-50/30' : ''}`}>
                              <TableCell></TableCell>
                              <TableCell className="text-[10px] text-violet-400 pl-6">comp.</TableCell>
                              <TableCell></TableCell>
                              <TableCell>
                                <div className="pl-4 flex items-center gap-1">
                                  <span className="text-[10px] text-violet-400">└</span>
                                  <span className="text-xs">{comp.nome}</span>
                                  <span className="text-xs text-slate-400">({comp.sku})</span>
                                  <span className="text-[10px] text-violet-500 ml-1">x{comp.qtd_por_kit}/kit</span>
                                </div>
                              </TableCell>
                              <TableCell className="text-right text-xs">{formatNumber(comp.qtd_total)}</TableCell>
                              <TableCell className="text-right">
                                <span className={comp.saldo_suficiente ? 'text-emerald-700' : 'text-amber-600 font-bold'}>
                                  {formatNumber(comp.saldo_atual)}
                                </span>
                              </TableCell>
                              <TableCell className="text-right text-xs">{formatCurrency(comp.custo_medio)}</TableCell>
                              <TableCell className="text-right text-xs">{formatCurrency(comp.custo_saida)}</TableCell>
                              <TableCell className="text-center">
                                {comp.saldo_suficiente ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600 inline" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 inline" />
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </React.Fragment>
                      );
                    })}
                    {mapeados.length > 0 && (
                      <TableRow className="bg-slate-50 font-semibold">
                        <TableCell colSpan={7} className="text-right">Total Custo Saída:</TableCell>
                        <TableCell className="text-right">{formatCurrency(totalCustoSaida)}</TableCell>
                        <TableCell />
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>

              {summary.nao_mapeados > 0 && (
                <p className="text-xs text-amber-600">
                  * Itens sem mapeamento DE-PARA serão ignorados. Configure o mapeamento na página DE-PARA SKU para incluí-los.
                </p>
              )}
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleLancamento}
            disabled={isLaunching || isLoadingPreview || !selectedDepositoId || !preview || (summary.mapeados || 0) === 0}
            className="gap-2"
          >
            {isLaunching && <Loader2 className="w-4 h-4 animate-spin" />}
            Lançar Saída de Estoque
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}