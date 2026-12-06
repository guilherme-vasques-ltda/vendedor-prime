import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Loader2, AlertTriangle, ArrowRightLeft, Check } from 'lucide-react';
import { toast } from 'sonner';

export default function LancarTransferenciaSimbolica({ open, onOpenChange, notaFiscalId, empresaId, classificacao, onSuccess }) {
  const [deposits, setDeposits] = useState([]);
  const [depositoOrigemId, setDepositoOrigemId] = useState('');
  const [depositoDestinoId, setDepositoDestinoId] = useState('');
  const [isLoadingDeposits, setIsLoadingDeposits] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [nfInfo, setNfInfo] = useState(null);
  const [items, setItems] = useState([]);
  const [isLoadingItems, setIsLoadingItems] = useState(false);
  const [saldos, setSaldos] = useState({});

  const isEnvio = classificacao === 'envio_simbolico';
  const tipoLabel = isEnvio ? 'Envio Simbólico' : 'Retorno Simbólico';

  useEffect(() => {
    if (open && notaFiscalId && empresaId) {
      fetchDeposits();
      fetchDefaultDeposit();
      fetchNfInfo();
      fetchItems();
    }
  }, [open, notaFiscalId, empresaId]);

  useEffect(() => {
    if (open && depositoOrigemId && items.length > 0) {
      fetchSaldos();
    }
  }, [depositoOrigemId, items]);

  const fetchDefaultDeposit = async () => {
    try {
      const res = await fetch(`/api/nfe-contas-pagar-defaults?empresa_id=${empresaId}`, { credentials: 'include' });
      if (!res.ok) return;
      const padrao = await res.json();
      if (padrao && padrao.deposito_id) {
        if (isEnvio) {
          setDepositoOrigemId(String(padrao.deposito_id));
        } else {
          setDepositoDestinoId(String(padrao.deposito_id));
        }
      }
    } catch {}
  };

  const fetchDeposits = async () => {
    setIsLoadingDeposits(true);
    try {
      const res = await fetch(`/api/entities/EstoqueDeposito?empresa_id=${empresaId}&ativo=true`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao carregar depósitos');
      const data = await res.json();
      setDeposits(data.data || data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsLoadingDeposits(false);
    }
  };

  const fetchSerieDeposit = async (serie) => {
    try {
      const res = await fetch(`/api/nf-series/by-serie?empresa_id=${empresaId}&serie=${serie}`, { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.deposito_id) {
        if (isEnvio) {
          setDepositoDestinoId(String(data.deposito_id));
        } else {
          setDepositoOrigemId(String(data.deposito_id));
        }
      }
    } catch {}
  };

  const fetchNfInfo = async () => {
    try {
      const res = await fetch(`/api/nfe/${notaFiscalId}`, { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      setNfInfo(data);
      if (data.serie) {
        fetchSerieDeposit(data.serie);
      }
    } catch {}
  };

  const fetchItems = async () => {
    setIsLoadingItems(true);
    try {
      const res = await fetch(`/api/nfe/${notaFiscalId}/itens`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao carregar itens');
      const data = await res.json();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsLoadingItems(false);
    }
  };

  const fetchSaldos = async () => {
    if (!depositoOrigemId) return;
    try {
      const res = await fetch(`/api/estoque/visao-geral?empresa_id=${empresaId}&deposito_id=${depositoOrigemId}&limit=1000`, { credentials: 'include' });
      if (!res.ok) return;
      const data = await res.json();
      const saldoMap = {};
      (data.saldos || []).forEach(s => {
        saldoMap[s.sku] = Number(s.quantidade || 0);
      });
      setSaldos(saldoMap);
    } catch {}
  };

  const handleLancamento = async () => {
    if (!depositoOrigemId || !depositoDestinoId) {
      toast.error('Selecione os depósitos de origem e destino');
      return;
    }
    if (depositoOrigemId === depositoDestinoId) {
      toast.error('Depósito de origem e destino devem ser diferentes');
      return;
    }

    setIsLaunching(true);
    try {
      const res = await fetch('/api/functions/lancarTransferenciaSimbolica', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ notaFiscalId, empresaId, depositoOrigemId, depositoDestinoId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao lançar transferência');
      toast.success(`Transferência lançada! ${data.lancados} item(ns) processado(s).`);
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5" />
            {tipoLabel} - NF-e
          </DialogTitle>
          <DialogDescription>
            Transferência de estoque entre depósitos via NF-e
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {nfInfo && (
            <div className="grid grid-cols-4 gap-4 bg-slate-50 p-4 rounded-lg border">
              <div>
                <p className="text-xs text-slate-500">NF</p>
                <p className="font-semibold">{nfInfo.nnf || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Emitente</p>
                <p className="font-semibold text-sm truncate">{nfInfo.emit_x_nome || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Total NF</p>
                <p className="font-semibold">{formatCurrency(nfInfo.total_vnf || 0)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Classificação</p>
                <Badge variant="outline" className={isEnvio ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-violet-300 bg-violet-50 text-violet-700'}>
                  {tipoLabel}
                </Badge>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Depósito Origem *</Label>
              <Select value={depositoOrigemId} onValueChange={setDepositoOrigemId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecione o depósito de origem" />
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
            <div className="space-y-2">
              <Label>Depósito Destino *</Label>
              <Select value={depositoDestinoId} onValueChange={setDepositoDestinoId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecione o depósito de destino" />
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
          </div>

          {isLoadingItems ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-brand" />
            </div>
          ) : items.length > 0 ? (
            <div className="border rounded-lg overflow-hidden">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead className="h-10">#</TableHead>
                    <TableHead>Cód.</TableHead>
                    <TableHead>Produto NF-e</TableHead>
                    <TableHead>SKU Vinculado</TableHead>
                    <TableHead className="text-right">Qtd</TableHead>
                    <TableHead className="text-right">Saldo Origem</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item, idx) => {
                    const hasSku = !!item.sku_vinculado;
                    const qtd = Number(item.q_com_convertida || item.q_com || 0);
                    const saldoAtual = hasSku ? (saldos[item.sku_vinculado] ?? null) : null;
                    const saldoOk = saldoAtual !== null && saldoAtual >= qtd;

                    return (
                      <TableRow key={idx} className={hasSku ? '' : 'opacity-40 bg-slate-50'}>
                        <TableCell className="font-mono">{item.n_item}</TableCell>
                        <TableCell className="font-mono text-xs">{item.c_prod}</TableCell>
                        <TableCell className="max-w-[200px] truncate text-xs">{item.x_prod}</TableCell>
                        <TableCell>
                          {hasSku ? (
                            <span className="text-xs font-medium">{item.sku_vinculado}</span>
                          ) : (
                            <span className="text-xs text-amber-600 italic">Sem vínculo</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">{formatNumber(qtd)}</TableCell>
                        <TableCell className="text-right">
                          {hasSku && depositoOrigemId ? (
                            saldoAtual !== null ? (
                              <span className={saldoOk ? 'text-emerald-700' : 'text-red-600 font-bold'}>
                                {formatNumber(saldoAtual)}
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )
                          ) : '-'}
                        </TableCell>
                        <TableCell className="text-center">
                          {hasSku ? (
                            depositoOrigemId ? (
                              saldoOk ? (
                                <Check className="w-4 h-4 text-emerald-600 inline" />
                              ) : (
                                <AlertTriangle className="w-4 h-4 text-red-500 inline" />
                              )
                            ) : (
                              <span className="text-slate-300">—</span>
                            )
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleLancamento}
            disabled={isLaunching || isLoadingItems || !depositoOrigemId || !depositoDestinoId || depositoOrigemId === depositoDestinoId}
            className="gap-2"
          >
            {isLaunching && <Loader2 className="w-4 h-4 animate-spin" />}
            Lançar Transferência
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
