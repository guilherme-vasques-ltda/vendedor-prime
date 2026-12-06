import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Loader2, AlertTriangle, Package, Check } from 'lucide-react';
import { toast } from 'sonner';

export default function LancarEstoqueDialog({ open, onOpenChange, notaFiscalId, empresaId, onSuccess }) {
  const [preview, setPreview] = useState(null);
  const [deposits, setDeposits] = useState([]);
  const [selectedDepositoId, setSelectedDepositoId] = useState('');
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isLoadingDeposits, setIsLoadingDeposits] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);

  useEffect(() => {
    if (open && notaFiscalId && empresaId) {
      fetchPreview();
      fetchDeposits();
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

  const fetchPreview = async () => {
    setIsLoadingPreview(true);
    try {
      const res = await fetch(
        `/api/estoque/preview-nfe/${notaFiscalId}?empresa_id=${empresaId}`,
        { credentials: 'include' }
      );
      if (!res.ok) throw new Error('Erro ao carregar preview');
      const data = await res.json();
      setPreview(data);
    } catch (err) {
      toast.error('Erro ao carregar preview: ' + err.message);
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
      toast.error('Erro ao carregar depósitos: ' + err.message);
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
      const res = await fetch('/api/functions/lancarEstoqueNFe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ notaFiscalId, empresaId, depositoId: selectedDepositoId }),
      });

      if (!res.ok) throw new Error('Erro ao lançar estoque');
      
      toast.success('Estoque lançado com sucesso!');
      onSuccess?.();
      onOpenChange(false);
    } catch (err) {
      toast.error('Erro ao lançar estoque: ' + err.message);
    } finally {
      setIsLaunching(false);
    }
  };

  const formatCurrency = (value) => {
    const num = Number(value) || 0;
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num);
  };

  const getFreteType = (modFrete) => {
    if (modFrete === '0') return 'CIF (Emitente)';
    if (modFrete === '1') return 'FOB (Destinatário)';
    if (modFrete === '2') return 'Terceiros';
    if (modFrete === '9') return 'Sem Frete';
    return modFrete || '-';
  };

  if (!open) return null;

  const nf = preview?.nf;
  const items = preview?.items || [];
  const summary = preview?.summary || {};

  const vinculadosCount = items.filter(item => item.produto_vinculado).length;
  const naoVinculadosCount = items.length - vinculadosCount;

  const totals = items.reduce(
    (acc, item) => ({
      valor_produto: acc.valor_produto + (Number(item.custos?.valor_produto) || 0),
      ipi: acc.ipi + (Number(item.custos?.ipi) || 0),
      icms_st: acc.icms_st + (Number(item.custos?.icms_st) || 0),
      frete_rateado: acc.frete_rateado + (Number(item.custos?.frete_rateado) || 0),
      desconto_rateado: acc.desconto_rateado + (Number(item.custos?.desconto_rateado) || 0),
      custo_total: acc.custo_total + (Number(item.custos?.custo_total) || 0),
    }),
    { valor_produto: 0, ipi: 0, icms_st: 0, frete_rateado: 0, desconto_rateado: 0, custo_total: 0 }
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="w-5 h-5" />
            Lançar Estoque - NF-e
          </DialogTitle>
          <DialogDescription>
            Preview do lançamento de estoque da nota fiscal
          </DialogDescription>
        </DialogHeader>

        {isLoadingPreview ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-8 h-8 animate-spin text-brand" />
          </div>
        ) : (
          <div className="space-y-6 py-4">
            {nf && (
              <div className="grid grid-cols-4 gap-4 bg-slate-50 p-4 rounded-lg border">
                <div>
                  <p className="text-xs text-slate-500">NF</p>
                  <p className="font-semibold">{nf.nnf || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Fornecedor</p>
                  <p className="font-semibold text-sm truncate">{nf.emit_x_nome || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Total NF</p>
                  <p className="font-semibold">{formatCurrency(nf.total_vnf || 0)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Frete</p>
                  <p className="font-semibold">{getFreteType(nf.mod_frete)}</p>
                </div>
              </div>
            )}

            <div className="flex gap-4">
              <div className="flex-1">
                <Badge variant="outline" className="bg-emerald-50 border-emerald-200 text-emerald-800">
                  <Check className="w-3.5 h-3.5 mr-1" />
                  {vinculadosCount} vinculado{vinculadosCount !== 1 ? 's' : ''}
                </Badge>
              </div>
              <div className="flex-1">
                <Badge variant="outline" className="bg-red-50 border-red-200 text-red-800">
                  <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                  {naoVinculadosCount} não vinculado{naoVinculadosCount !== 1 ? 's' : ''}
                </Badge>
              </div>
            </div>

            <div className="space-y-3">
              <Label>Depósito *</Label>
              <Select value={selectedDepositoId} onValueChange={setSelectedDepositoId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecione um depósito" />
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

            <div className="border rounded-lg overflow-hidden">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead className="h-10">Item #</TableHead>
                    <TableHead>Cod. Fornecedor</TableHead>
                    <TableHead>Produto NF-e</TableHead>
                    <TableHead>Produto Vinculado</TableHead>
                    <TableHead className="text-right">Qtd</TableHead>
                    <TableHead className="text-right">Valor Produto</TableHead>
                    <TableHead className="text-right">IPI</TableHead>
                    <TableHead className="text-right">ICMS-ST</TableHead>
                    <TableHead className="text-right">Frete Rat.</TableHead>
                    <TableHead className="text-right">Desc. Rat.</TableHead>
                    <TableHead className="text-right">Custo Total</TableHead>
                    <TableHead className="text-right">Custo Unit.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item, idx) => {
                    const hasProduto = !!item.produto_vinculado;
                    return (
                      <TableRow
                        key={idx}
                        className={hasProduto ? '' : 'opacity-50 bg-slate-50'}
                      >
                        <TableCell className="font-mono">{item.n_item}</TableCell>
                        <TableCell className="font-mono text-xs">{item.c_prod}</TableCell>
                        <TableCell className="max-w-[200px] truncate text-xs">{item.x_prod}</TableCell>
                        <TableCell>
                          {hasProduto ? (
                            <span className="text-xs font-medium">{item.produto_vinculado.nome}</span>
                          ) : (
                            <span className="text-xs text-red-600">Não vinculado</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {item.q_com_convertida}
                          {item.q_com !== item.q_com_convertida && (
                            <div className="text-slate-500">({item.q_com})</div>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {formatCurrency(item.custos?.valor_produto || 0)}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {formatCurrency(item.custos?.ipi || 0)}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {formatCurrency(item.custos?.icms_st || 0)}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {formatCurrency(item.custos?.frete_rateado || 0)}
                        </TableCell>
                        <TableCell className="text-right text-xs">
                          {Number(item.custos?.desconto_rateado) > 0 ? <span className="text-red-600">-{formatCurrency(item.custos?.desconto_rateado || 0)}</span> : '-'}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold">
                          {formatCurrency(item.custos?.custo_total || 0)}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold">
                          {formatCurrency(item.custos?.custo_unitario || 0)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  <TableRow className="bg-slate-50 font-semibold">
                    <TableCell colSpan={5} className="text-right">Total:</TableCell>
                    <TableCell className="text-right text-xs">
                      {formatCurrency(totals.valor_produto)}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {formatCurrency(totals.ipi)}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {formatCurrency(totals.icms_st)}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {formatCurrency(totals.frete_rateado)}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {totals.desconto_rateado > 0 ? <span className="text-red-600">-{formatCurrency(totals.desconto_rateado)}</span> : '-'}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      {formatCurrency(totals.custo_total)}
                    </TableCell>
                    <TableCell className="text-right text-xs">
                      -
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleLancamento}
            disabled={isLaunching || isLoadingPreview || !selectedDepositoId}
            className="gap-2"
          >
            {isLaunching && <Loader2 className="w-4 h-4 animate-spin" />}
            Lançar Estoque
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
