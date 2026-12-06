import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Loader2, Plus, Trash2, Download } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import * as XLSX from 'xlsx';
import { formatUSD, formatBRL, formatDate, TIPO_MOV_LABELS } from '@/utils/finimpConstants';

export default function FinimpMovimentacoesTable({ movimentacoes, finimp, finimpId }) {
  const queryClient = useQueryClient();
  const { empresaSelecionada } = useEmpresa();

  const [showAddMov, setShowAddMov] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState({ open: false, movimentacao: null });
  const [isDeleting, setIsDeleting] = useState(false);

  const [movForm, setMovForm] = useState({
    data_movimentacao: new Date().toISOString().split('T')[0],
    descricao: '',
    documento: '',
    valor_usd: '',
    dolar_operacao: '',
    valor_brl: '',
    tipo_movimentacao: '',
    categoria_id: '',
    deixar_pendente: false
  });

  const calcMovField = (target) => {
    setMovForm(prev => {
      const usd = Number(prev.valor_usd);
      const dolar = Number(prev.dolar_operacao);
      const brl = Number(prev.valor_brl);
      const next = { ...prev };
      if (target === 'valor_usd' && dolar && brl) {
        next.valor_usd = (brl / dolar).toFixed(2);
      } else if (target === 'dolar_operacao' && usd && brl) {
        next.dolar_operacao = (brl / usd).toFixed(4);
      } else if (target === 'valor_brl' && usd && dolar) {
        next.valor_brl = (usd * dolar).toFixed(2);
      }
      return next;
    });
  };

  const handleAddMovimentacao = async () => {
    setIsSubmitting(true);
    try {
      await base44.functions.invoke('manageFinimp', {
        action: 'add_movimentacao',
        payload: {
          finimp_id: finimpId,
          empresa_id: empresaSelecionada.id,
          data_movimentacao: movForm.data_movimentacao,
          descricao: movForm.descricao,
          documento: movForm.documento,
          valor_usd: Number(movForm.valor_usd),
          dolar_operacao: Number(movForm.dolar_operacao),
          valor_brl: Number(movForm.valor_brl),
          tipo_movimentacao: movForm.tipo_movimentacao,
          categoria_id: movForm.categoria_id || null,
          deixar_pendente: movForm.deixar_pendente
        }
      });
      toast.success('Movimentação adicionada!');
      queryClient.invalidateQueries(['finimpDetalhes', finimpId]);
      setShowAddMov(false);
      setMovForm({
        data_movimentacao: new Date().toISOString().split('T')[0],
        descricao: '',
        documento: '',
        valor_usd: '',
        dolar_operacao: '',
        valor_brl: '',
        tipo_movimentacao: '',
        categoria_id: '',
        deixar_pendente: false
      });
    } catch (error) {
      console.error(error);
      toast.error('Erro ao adicionar movimentação.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMovimentacao = async () => {
    if (!deleteDialog.movimentacao) return;
    setIsDeleting(true);
    try {
      await base44.functions.invoke('manageFinimp', {
        action: 'delete_movimentacao',
        payload: {
          movimentacao_id: deleteDialog.movimentacao.id,
          finimp_id: finimpId,
          empresa_id: empresaSelecionada.id
        }
      });
      toast.success('Movimentação excluída!');
      queryClient.invalidateQueries(['finimpDetalhes', finimpId]);
      setDeleteDialog({ open: false, movimentacao: null });
    } catch (error) {
      console.error(error);
      toast.error('Erro ao excluir movimentação.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportMovimentacoes = () => {
    if (!movimentacoes?.length) return;
    const rows = movimentacoes.map(m => ({
      "Data": formatDate(m.data_movimentacao),
      "Descrição": m.descricao || '',
      "Valor (USD)": Number(m.valor_usd || 0),
      "Dólar Operação": Number(m.dolar_operacao || 0),
      "Valor (R$)": Number(m.valor_brl || 0),
      "Saldo (R$)": Number(m.saldo_brl || 0),
      "Tipo": TIPO_MOV_LABELS[m.tipo_movimentacao] || m.tipo_movimentacao || ''
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 12 }, { wch: 30 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 20 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Movimentações");
    XLSX.writeFile(wb, `finimp_movimentacoes_${finimp.numero_contrato?.replace(/\s+/g, '_') || 'export'}.xlsx`);
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Movimentações na FINIMP ({movimentacoes.length})</CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleExportMovimentacoes} disabled={!movimentacoes.length}>
              <Download className="w-4 h-4 mr-1" /> Exportar
            </Button>
            <Button size="sm" onClick={() => { setMovForm(prev => ({...prev, dolar_operacao: finimp.taxa_cambio_contratacao || ''})); setShowAddMov(true); }}>
              <Plus className="w-4 h-4 mr-1" /> Nova Movimentação
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Valor (USD)</TableHead>
                <TableHead>Dólar Op.</TableHead>
                <TableHead>Valor (R$)</TableHead>
                <TableHead>Saldo (R$)</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead className="w-[50px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movimentacoes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center h-24 text-muted-foreground">
                    Nenhuma movimentação encontrada.
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {movimentacoes.map((mov) => {
                    const valor = parseFloat(mov.valor_brl) || 0;
                    return (
                      <TableRow key={mov.id} className="text-xs">
                        <TableCell>{formatDate(mov.data_movimentacao)}</TableCell>
                        <TableCell className="max-w-[200px] truncate" title={mov.descricao || ''}>{mov.descricao || '—'}</TableCell>
                        <TableCell>{formatUSD(mov.valor_usd)}</TableCell>
                        <TableCell>{mov.dolar_operacao || '—'}</TableCell>
                        <TableCell className={valor >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                          {formatBRL(valor)}
                        </TableCell>
                        <TableCell>{formatBRL(mov.saldo_brl)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">
                            {TIPO_MOV_LABELS[mov.tipo_movimentacao] || mov.tipo_movimentacao || '—'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                            onClick={() => setDeleteDialog({ open: true, movimentacao: mov })}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {(() => {
                    const totUsd = movimentacoes.reduce((s, m) => s + (parseFloat(m.valor_usd) || 0), 0);
                    const totBrl = movimentacoes.reduce((s, m) => s + (parseFloat(m.valor_brl) || 0), 0);
                    const dolarMedio = totUsd > 0 ? totBrl / totUsd : 0;
                    return (
                      <TableRow className="bg-slate-50 font-semibold border-t-2">
                        <TableCell colSpan={2} className="text-right">Totais</TableCell>
                        <TableCell>{formatUSD(totUsd)}</TableCell>
                        <TableCell className="text-xs text-slate-500">{dolarMedio > 0 ? dolarMedio.toFixed(4) : '—'}</TableCell>
                        <TableCell>{formatBRL(totBrl)}</TableCell>
                        <TableCell colSpan={3}></TableCell>
                      </TableRow>
                    );
                  })()}
                </>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={showAddMov} onOpenChange={setShowAddMov}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Nova Movimentação</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Data</Label>
                <Input
                  type="date"
                  value={movForm.data_movimentacao}
                  onChange={e => setMovForm(prev => ({ ...prev, data_movimentacao: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Documento</Label>
                <Input
                  value={movForm.documento}
                  onChange={e => setMovForm(prev => ({ ...prev, documento: e.target.value }))}
                  placeholder="Nº documento"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Input
                value={movForm.descricao}
                onChange={e => setMovForm(prev => ({ ...prev, descricao: e.target.value }))}
                placeholder="Descrição da movimentação"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Valor (USD)</Label>
                <div className="flex gap-1">
                  <Input
                    type="number"
                    step="0.01"
                    value={movForm.valor_usd}
                    onChange={e => setMovForm(prev => ({ ...prev, valor_usd: e.target.value }))}
                    placeholder="USD"
                    className="flex-1"
                  />
                  <Button type="button" size="sm" variant="outline" className="h-9 px-2 text-[10px] shrink-0" onClick={() => calcMovField('valor_usd')} title="Calcular USD com base no Dólar e R$">Calc</Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Dólar Op.</Label>
                <div className="flex gap-1">
                  <Input
                    type="number"
                    step="0.0001"
                    value={movForm.dolar_operacao}
                    onChange={e => setMovForm(prev => ({ ...prev, dolar_operacao: e.target.value }))}
                    placeholder={finimp.taxa_cambio_contratacao ? String(finimp.taxa_cambio_contratacao) : 'Taxa'}
                    className="flex-1"
                  />
                  <Button type="button" size="sm" variant="outline" className="h-9 px-2 text-[10px] shrink-0" onClick={() => calcMovField('dolar_operacao')} title="Calcular Dólar com base no USD e R$">Calc</Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Valor (R$)</Label>
                <div className="flex gap-1">
                  <Input
                    type="number"
                    step="0.01"
                    value={movForm.valor_brl}
                    onChange={e => setMovForm(prev => ({ ...prev, valor_brl: e.target.value }))}
                    placeholder="BRL"
                    className="flex-1"
                  />
                  <Button type="button" size="sm" variant="outline" className="h-9 px-2 text-[10px] shrink-0" onClick={() => calcMovField('valor_brl')} title="Calcular R$ com base no USD e Dólar">Calc</Button>
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <Select value={movForm.tipo_movimentacao} onValueChange={v => setMovForm(prev => ({ ...prev, tipo_movimentacao: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TIPO_MOV_LABELS).map(([key, label]) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {movForm.tipo_movimentacao && !['liberacao_cambio', 'amortizacao'].includes(movForm.tipo_movimentacao) && (
              <label className="flex items-center gap-2 cursor-pointer bg-amber-50 border border-amber-200 rounded-lg p-3">
                <input
                  type="checkbox"
                  checked={movForm.deixar_pendente}
                  onChange={e => setMovForm(prev => ({ ...prev, deixar_pendente: e.target.checked }))}
                  className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                />
                <span className="text-sm text-amber-800">Vencer na data final do contrato (não pagar automaticamente)</span>
              </label>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddMov(false)}>Cancelar</Button>
            <Button onClick={handleAddMovimentacao} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
              Adicionar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteDialog.open} onOpenChange={(open) => !open && setDeleteDialog({ open: false, movimentacao: null })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Movimentação</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir esta movimentação? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteMovimentacao} disabled={isDeleting} className="bg-red-600 hover:bg-red-700">
              {isDeleting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
