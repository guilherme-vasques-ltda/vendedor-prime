import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { formatUSD, formatBRL, formatDate, TIPO_MOV_LABELS, findRelatedMov, getUsdFromObservacoes } from '@/utils/finimpConstants';

export default function FinimpLancamentosTable({ lancamentos, movimentacoes, finimp, finimpId }) {
  const queryClient = useQueryClient();

  const [baixaDialog, setBaixaDialog] = useState({ open: false, lancamento: null });
  const [baixaForm, setBaixaForm] = useState({ dolar_pagamento: '', valor_brl_pago: '', data_pagamento: new Date().toISOString().split('T')[0] });
  const [isBaixando, setIsBaixando] = useState(false);
  const [despagarDialog, setDespagarDialog] = useState({ open: false, lancamento: null });
  const [isDespagando, setIsDespagando] = useState(false);

  const calcBaixaField = (target) => {
    setBaixaForm(prev => {
      const lanc = baixaDialog.lancamento;
      const valorUsd = getUsdFromObservacoes(lanc?.observacoes);
      const dolar = Number(prev.dolar_pagamento);
      const brl = Number(prev.valor_brl_pago);
      const next = { ...prev };
      if (target === 'dolar_pagamento' && valorUsd && brl) {
        next.dolar_pagamento = (brl / valorUsd).toFixed(4);
      } else if (target === 'valor_brl_pago' && valorUsd && dolar) {
        next.valor_brl_pago = (valorUsd * dolar).toFixed(2);
      }
      return next;
    });
  };

  const handleBaixa = async () => {
    if (!baixaDialog.lancamento) return;
    setIsBaixando(true);
    try {
      const lanc = baixaDialog.lancamento;
      const dolarPag = Number(baixaForm.dolar_pagamento);
      const valorPago = Number(baixaForm.valor_brl_pago);
      const dataPag = baixaForm.data_pagamento;

      const valorUsd = getUsdFromObservacoes(lanc.observacoes);
      const newValorBrl = valorPago || (valorUsd && dolarPag ? Number((valorUsd * dolarPag).toFixed(2)) : lanc.valor);

      await base44.entities.Lancamento.update(lanc.id, {
        status: 'pago',
        data_pagamento: dataPag,
        valor: newValorBrl
      });

      let relatedMov = findRelatedMov(lanc, movimentacoes);
      if (relatedMov) {
        await base44.entities.FinimpMovimentacao.update(relatedMov.id, {
          dolar_pagamento: dolarPag || null,
          valor_brl: newValorBrl
        });
      }

      const updatedLancs = lancamentos.map(l => l.id === lanc.id ? { ...l, status: 'pago' } : l);
      const allPaid = updatedLancs.length > 0 && updatedLancs.every(l => l.status === 'pago');
      if (allPaid && finimp?.status !== 'liquidado') {
        await base44.functions.invoke('manageFinimp', { action: 'update', payload: { finimp_id: finimp.id, empresa_id: finimp?.empresa_id, data: { status: 'liquidado' } } });
        toast.success('Lançamento baixado! FINIMP liquidado automaticamente.');
      } else {
        toast.success('Lançamento baixado com sucesso!');
      }
      queryClient.invalidateQueries(['finimpDetalhes', finimpId]);
      setBaixaDialog({ open: false, lancamento: null });
      setBaixaForm({ dolar_pagamento: '', valor_brl_pago: '', data_pagamento: new Date().toISOString().split('T')[0] });
    } catch (error) {
      console.error(error);
      toast.error('Erro ao baixar lançamento.');
    } finally {
      setIsBaixando(false);
    }
  };

  const handleDespagar = async () => {
    const lanc = despagarDialog.lancamento;
    if (!lanc) return;
    setIsDespagando(true);
    try {
      await base44.entities.Lancamento.update(lanc.id, {
        status: 'pendente',
        data_pagamento: null
      });
      let relatedMov2 = findRelatedMov(lanc, movimentacoes);
      if (relatedMov2) {
        const origBrl = Number((Number(relatedMov2.valor_usd || 0) * Number(relatedMov2.dolar_operacao || 0)).toFixed(2));
        await base44.entities.FinimpMovimentacao.update(relatedMov2.id, { dolar_pagamento: null, valor_brl: origBrl });
        await base44.entities.Lancamento.update(lanc.id, { valor: origBrl });
      }
      if (finimp?.status === 'liquidado') {
        await base44.functions.invoke('manageFinimp', { action: 'update', payload: { finimp_id: finimp.id, empresa_id: finimp?.empresa_id, data: { status: 'ativo' } } });
      }
      toast.success('Lançamento despagado com sucesso!');
      queryClient.invalidateQueries(['finimpDetalhes', finimpId]);
      setDespagarDialog({ open: false, lancamento: null });
    } catch (error) {
      console.error(error);
      toast.error('Erro ao despagar lançamento.');
    } finally {
      setIsDespagando(false);
    }
  };

  if (!lancamentos.length) return null;

  const lancData = lancamentos.map(lanc => {
    const valorUsd = getUsdFromObservacoes(lanc.observacoes);
    const dolarMatch = (lanc.observacoes || '').match(/@\s*([\d.]+)/);
    const dolarOp = dolarMatch ? Number(dolarMatch[1]) : 0;
    const relMov = findRelatedMov(lanc, movimentacoes);
    const dolarPag = relMov?.dolar_pagamento ? Number(relMov.dolar_pagamento) : 0;
    const tipoMov = relMov?.tipo_movimentacao || '';
    return { ...lanc, valorUsd, dolarOp, dolarPag, tipoMov };
  });
  const isLibEntrada = (l) => l.tipo === 'entrada' && (l.observacoes || '').toLowerCase().includes('crédito em conta');
  const lancDataFiltered = lancData.filter(l => !isLibEntrada(l));
  const totalBrl = lancDataFiltered.reduce((s, l) => s + Number(l.valor || 0), 0);
  const totalUsd = lancDataFiltered.reduce((s, l) => s + l.valorUsd, 0);
  const dolarMedio = totalUsd > 0 ? totalBrl / totalUsd : 0;

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Lançamentos Vinculados ({lancamentos.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Descrição</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Tipo Mov.</TableHead>
                <TableHead>Valor (USD)</TableHead>
                <TableHead>Valor (R$)</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Pagamento</TableHead>
                <TableHead>Dólar Op.</TableHead>
                <TableHead>Dólar Pag.</TableHead>
                <TableHead className="w-[100px]">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lancData.map(lanc => (
                <TableRow key={lanc.id} className="text-xs">
                  <TableCell className="max-w-[200px] truncate" title={lanc.descricao || ''}>{lanc.descricao}</TableCell>
                  <TableCell>
                    <Badge className={lanc.tipo === 'entrada' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-red-100 text-red-800 border-red-200'}>
                      {lanc.tipo === 'entrada' ? 'Receber' : 'Pagar'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {lanc.tipoMov ? (
                      <Badge variant="outline" className="text-xs">{TIPO_MOV_LABELS[lanc.tipoMov] || lanc.tipoMov}</Badge>
                    ) : '—'}
                  </TableCell>
                  <TableCell>{lanc.valorUsd > 0 ? formatUSD(lanc.valorUsd) : '—'}</TableCell>
                  <TableCell>{formatBRL(lanc.valor)}</TableCell>
                  <TableCell>
                    <Badge className={lanc.status === 'pago' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-amber-100 text-amber-800 border-amber-200'}>
                      {lanc.status === 'pago' ? 'Pago' : 'Pendente'}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatDate(lanc.data_vencimento)}</TableCell>
                  <TableCell>{lanc.data_pagamento ? formatDate(lanc.data_pagamento) : '—'}</TableCell>
                  <TableCell>{lanc.dolarOp > 0 ? lanc.dolarOp.toFixed(4) : '—'}</TableCell>
                  <TableCell>{lanc.dolarPag > 0 ? lanc.dolarPag.toFixed(4) : '—'}</TableCell>
                  <TableCell className="space-x-1">
                    {lanc.status === 'pendente' && (
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setBaixaDialog({ open: true, lancamento: lanc }); setBaixaForm({ dolar_pagamento: '', valor_brl_pago: '', data_pagamento: new Date().toISOString().split('T')[0] }); }}>
                        Baixar
                      </Button>
                    )}
                    {lanc.status === 'pago' && (
                      <Button size="sm" variant="outline" className="h-7 text-xs text-amber-600 border-amber-300 hover:bg-amber-50" onClick={() => setDespagarDialog({ open: true, lancamento: lanc })}>
                        Despagar
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-slate-50 font-semibold border-t-2">
                <TableCell colSpan={3} className="text-right">Totais</TableCell>
                <TableCell>{formatUSD(totalUsd)}</TableCell>
                <TableCell>{formatBRL(totalBrl)}</TableCell>
                <TableCell colSpan={2} className="text-xs text-slate-500">Dólar Médio: {dolarMedio > 0 ? dolarMedio.toFixed(4) : '—'}</TableCell>
                <TableCell colSpan={3}></TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={baixaDialog.open} onOpenChange={(open) => { if (!open) setBaixaDialog({ open: false, lancamento: null }); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Baixar Lançamento</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-slate-600">{baixaDialog.lancamento?.descricao}</p>
            {(() => {
              const valorUsd = getUsdFromObservacoes(baixaDialog.lancamento?.observacoes);
              return (
                <>
                  <div className="bg-slate-50 rounded-lg p-3 text-sm space-y-1">
                    <p>Valor atual (R$): <span className="font-semibold">{formatBRL(baixaDialog.lancamento?.valor)}</span></p>
                    {valorUsd > 0 && <p>Valor USD: <span className="font-semibold">{formatUSD(valorUsd)}</span></p>}
                  </div>
                  <div className="space-y-1.5">
                    <Label>Data do Pagamento</Label>
                    <Input type="date" value={baixaForm.data_pagamento} onChange={e => setBaixaForm(prev => ({ ...prev, data_pagamento: e.target.value }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Dólar do Pagamento</Label>
                      <div className="flex gap-1">
                        <Input type="number" step="0.0001" value={baixaForm.dolar_pagamento} onChange={e => setBaixaForm(prev => ({ ...prev, dolar_pagamento: e.target.value }))} placeholder="Ex: 5.50" className="flex-1" />
                        <Button type="button" size="sm" variant="outline" className="h-9 px-2 text-[10px] shrink-0" onClick={() => calcBaixaField('dolar_pagamento')} title="Calcular dólar com base no valor pago">Calc</Button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Valor Pago (R$)</Label>
                      <div className="flex gap-1">
                        <Input type="number" step="0.01" value={baixaForm.valor_brl_pago} onChange={e => setBaixaForm(prev => ({ ...prev, valor_brl_pago: e.target.value }))} placeholder="Valor em reais" className="flex-1" />
                        <Button type="button" size="sm" variant="outline" className="h-9 px-2 text-[10px] shrink-0" onClick={() => calcBaixaField('valor_brl_pago')} title="Calcular valor com base no dólar">Calc</Button>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400">Preencha um campo e clique "Calc" no outro para calcular</p>
                </>
              );
            })()}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBaixaDialog({ open: false, lancamento: null })}>Cancelar</Button>
            <Button onClick={handleBaixa} disabled={isBaixando || (!baixaForm.dolar_pagamento && !baixaForm.valor_brl_pago)}>
              {isBaixando && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
              Confirmar Baixa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={despagarDialog.open} onOpenChange={(open) => !open && setDespagarDialog({ open: false, lancamento: null })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Despagar Lançamento</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja despagar este lançamento? Ele voltará ao status pendente e os lançamentos vinculados também serão reabertos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {despagarDialog.lancamento && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm space-y-1">
              <p className="font-medium text-amber-800">{despagarDialog.lancamento.descricao}</p>
              <p className="text-amber-700">Valor: {formatBRL(despagarDialog.lancamento.valor)}</p>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDespagar} disabled={isDespagando} className="bg-amber-600 hover:bg-amber-700">
              {isDespagando ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Despagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
