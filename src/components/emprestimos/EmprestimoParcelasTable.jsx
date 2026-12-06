import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Loader2, Edit, Save, X, DollarSign, Download, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { formatCurrency, formatDate, normalizeDate, parseDateValue, TIPO_CONTA_LABELS as tipoLabels } from '@/utils/financeConstants';
import * as XLSX from 'xlsx';

export default function EmprestimoParcelasTable({ installments, loan, contas, isSimulacao, emprestimoId, onPayClick, onRefresh, onUnpay }) {
  const [editingId, setEditingId] = useState(null);
  const [editValues, setEditValues] = useState({});
  const [isImporting, setIsImporting] = useState(false);

  const startEditing = (inst) => {
    const id = isSimulacao ? inst.numero : inst.id;
    setEditingId(id);
    setEditValues({
      data_vencimento: normalizeDate(inst.data_vencimento),
      valor_amortizacao: inst.valor_amortizacao || 0,
      valor_juros: inst.valor_juros || 0,
      valor: inst.valor,
      numero: inst.numero || inst.parcela_atual
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditValues({});
  };

  const saveEditing = async () => {
    try {
      const dataToSend = {
        ...editValues,
        data_vencimento: normalizeDate(editValues.data_vencimento),
        valor: Number(editValues.valor),
        valor_amortizacao: Number(editValues.valor_amortizacao),
        valor_juros: Number(editValues.valor_juros),
      };
      await base44.functions.invoke('manageEmprestimos', {
        action: 'update_installment',
        payload: {
          id: isSimulacao ? null : editingId,
          emprestimo_id: emprestimoId,
          empresa_id: loan?.empresa_id,
          is_simulation: isSimulacao,
          data: dataToSend
        }
      });
      toast.success("Parcela atualizada!");
      onRefresh();
      cancelEditing();
    } catch (error) {
      console.error(error);
      toast.error("Erro ao atualizar parcela.");
    }
  };

  const handleEditChange = (field, value) => {
    setEditValues(prev => {
      const next = { ...prev, [field]: value };
      if (field === 'valor_amortizacao' || field === 'valor_juros') {
        next.valor = Number(next.valor_amortizacao) + Number(next.valor_juros);
      }
      return next;
    });
  };

  const handleExportParcelas = () => {
    const rows = installments.map((inst) => ({
      "Número": isSimulacao ? inst.numero : inst.parcela_atual,
      "Vencimento": formatDate(inst.data_vencimento),
      "Amortização": Number(inst.valor_amortizacao || 0),
      "Juros": Number(inst.valor_juros || 0),
      "Total": Number(inst.valor || 0),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 8 },
      { wch: 14 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Parcelas");
    XLSX.writeFile(wb, `parcelas_${loan.descricao?.replace(/\s+/g, '_') || 'emprestimo'}.xlsx`);
  };

  const handleImportParcelas = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setIsImporting(true);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      const bstr = evt.target.result;
      const wb = XLSX.read(bstr, { type: 'binary' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawData = XLSX.utils.sheet_to_json(ws, { raw: true });
      const textData = XLSX.utils.sheet_to_json(ws, { raw: false });

      const parsed = rawData.map((row, idx) => {
        const textRow = textData[idx] || {};
        const dateVal = textRow["Vencimento"] || row["Vencimento"];
        const dateStr = parseDateValue(dateVal);
        return {
          numero: Number(row["Número"] || row["Numero"]) || 0,
          data_vencimento: dateStr || '',
          valor_amortizacao: Number(row["Amortização"] || row["Amortizacao"]) || 0,
          valor_juros: Number(row["Juros"]) || 0,
          valor: Number(row["Total"]) || 0,
        };
      });

      try {
        if (isSimulacao) {
          const newParcelas = parsed.map(p => ({
            ...p,
            tipo: 'importado'
          }));
          await base44.entities.Emprestimo.update(emprestimoId, {
            parcelas_planejadas: newParcelas,
            numero_parcelas: newParcelas.length
          });
          toast.success(`${newParcelas.length} parcelas importadas na simulação!`);
        } else {
          let updated = 0;
          for (const p of parsed) {
            const match = installments.find(i => i.parcela_atual === p.numero);
            if (match && match.status !== 'pago') {
              await base44.functions.invoke('manageEmprestimos', {
                action: 'update_installment',
                payload: {
                  id: match.id,
                  emprestimo_id: emprestimoId,
                  empresa_id: loan?.empresa_id,
                  is_simulation: false,
                  data: {
                    data_vencimento: p.data_vencimento,
                    valor_amortizacao: p.valor_amortizacao,
                    valor_juros: p.valor_juros,
                    valor: p.valor,
                    numero: p.numero
                  }
                }
              });
              updated++;
            }
          }
          toast.success(`${updated} parcelas atualizadas!`);
        }
        onRefresh();
      } catch (error) {
        console.error(error);
        toast.error("Erro ao importar parcelas.");
      } finally {
        setIsImporting(false);
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Parcelas ({installments.length})</CardTitle>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handleExportParcelas}>
            <Download className="w-4 h-4 mr-1" /> Exportar
          </Button>
          <div className="relative">
            <input
              type="file"
              onChange={handleImportParcelas}
              className="absolute inset-0 opacity-0 cursor-pointer"
              accept=".xlsx,.xls,.csv"
            />
            <Button variant="outline" size="sm" disabled={isImporting}>
              {isImporting ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />} Importar
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Parcela</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead>Valor Amortização</TableHead>
              <TableHead>Valor Juros</TableHead>
              <TableHead>Valor Total</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Dt. Pagamento</TableHead>
              <TableHead>Conta</TableHead>
              <TableHead className="w-[50px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {installments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center h-24 text-muted-foreground">
                  Nenhuma parcela encontrada.
                </TableCell>
              </TableRow>
            ) : (
              installments.map((inst, index) => {
                const isEditing = editingId === (isSimulacao ? inst.numero : inst.id);

                if (isEditing) {
                  return (
                    <TableRow key={index} className="bg-slate-50">
                      <TableCell>{isSimulacao ? inst.numero : inst.parcela_atual}/{loan.numero_parcelas}</TableCell>
                      <TableCell>
                        <Input
                          type="date"
                          value={editValues.data_vencimento}
                          onChange={e => handleEditChange('data_vencimento', e.target.value)}
                          className="h-8 w-[130px]"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number" step="0.01"
                          value={editValues.valor_amortizacao}
                          onChange={e => handleEditChange('valor_amortizacao', e.target.value)}
                          className="h-8 w-[100px]"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number" step="0.01"
                          value={editValues.valor_juros}
                          onChange={e => handleEditChange('valor_juros', e.target.value)}
                          className="h-8 w-[100px]"
                        />
                      </TableCell>
                      <TableCell className="font-medium">
                        <Input
                          type="number" step="0.01"
                          value={editValues.valor}
                          onChange={e => handleEditChange('valor', e.target.value)}
                          className="h-8 w-[100px] font-bold"
                        />
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground">Editando...</span>
                      </TableCell>
                      <TableCell></TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50" onClick={saveEditing}>
                            <Save className="w-4 h-4" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50" onClick={cancelEditing}>
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                }

                return (
                  <TableRow key={index} className="group">
                    <TableCell>{isSimulacao ? inst.numero : inst.parcela_atual}/{loan.numero_parcelas}</TableCell>
                    <TableCell>{formatDate(inst.data_vencimento)}</TableCell>
                    <TableCell>{formatCurrency(inst.valor_amortizacao || 0)}</TableCell>
                    <TableCell>{formatCurrency(inst.valor_juros || 0)}</TableCell>
                    <TableCell className="font-medium">{formatCurrency(inst.valor)}</TableCell>
                    <TableCell>
                      {isSimulacao ? (
                        <Badge variant="outline" className="text-slate-500 border-slate-200">Simulação</Badge>
                      ) : (
                        <Badge variant={inst.status === 'pago' ? 'success' : inst.status === 'atrasado' ? 'destructive' : 'secondary'}
                          className={
                            inst.status === 'pago' ? 'bg-emerald-100 text-emerald-800' :
                            inst.status === 'atrasado' ? 'bg-red-100 text-red-800' :
                            'bg-slate-100 text-slate-800'
                          }
                        >
                          {inst.status === 'pago' ? 'Pago' : inst.status === 'atrasado' ? 'Atrasado' : 'Pendente'}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {inst.data_pagamento ? formatDate(inst.data_pagamento) : '—'}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {(() => {
                        if (isSimulacao || !inst.conta_id) return '—';
                        const conta = contas.find(c => c.id === inst.conta_id);
                        if (!conta) return '—';
                        return `${conta.nome} (${tipoLabels[conta.tipo] || conta.tipo})`;
                      })()}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {!isSimulacao && inst.status !== 'pago' && (
                          <Button
                            size="sm" variant="ghost"
                            className="h-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => onPayClick(inst)}
                          >
                            <DollarSign className="w-4 h-4 mr-1" /> Baixar
                          </Button>
                        )}
                        {!isSimulacao && inst.status === 'pago' && (
                          <Button
                            size="sm" variant="ghost"
                            className="h-8 text-amber-600 hover:text-amber-700 hover:bg-amber-50 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => onUnpay(inst)}
                          >
                            <X className="w-4 h-4 mr-1" /> Despagar
                          </Button>
                        )}
                        {(!isSimulacao ? inst.status !== 'pago' : true) && (
                          <Button
                            size="icon" variant="ghost"
                            className="h-8 w-8 text-slate-400 hover:text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => startEditing(inst)}
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
