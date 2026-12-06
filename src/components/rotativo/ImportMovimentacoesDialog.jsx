import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Upload, Loader2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import * as XLSX from 'xlsx';
import { formatCurrency } from '@/utils/financeConstants';

const expectedFields = [
  { key: 'numero_parcela', label: 'Nº Parcela', required: false },
  { key: 'data_movimentacao', label: 'Data Movimentação', required: true },
  { key: 'descricao', label: 'Descrição', required: true },
  { key: 'valor', label: 'Valor Pago (R$)', required: true },
  { key: 'saldo_devedor', label: 'Saldo Devedor (R$)', required: true },
];

const parseDateBR = (val) => {
  if (!val) return '';
  const str = String(val).trim();
  // DD/MM/YYYY
  const match = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (match) {
    const d = match[1].padStart(2, '0');
    const m = match[2].padStart(2, '0');
    let y = match[3];
    if (y.length === 2) y = Number(y) > 50 ? '19' + y : '20' + y;
    return `${y}-${m}-${d}`;
  }
  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.substring(0, 10);
  // Excel serial
  const num = Number(val);
  if (!isNaN(num) && num > 30000 && num < 60000) {
    const date = new Date((num - 25569) * 86400 * 1000);
    return date.toISOString().substring(0, 10);
  }
  return str;
};

const parseCurrency = (val) => {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return val;
  const str = String(val).trim();
  // Handle "-R$ xxx" or "R$ -xxx" or "-R$xxx"
  const negative = str.includes('-');
  const cleaned = str.replace(/[R$\s.\-]/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  if (isNaN(num)) return 0;
  return negative ? -Math.abs(num) : num;
};

const detectType = (descricao) => {
  const d = (descricao || '').toUpperCase();
  if (d.includes('LIBERACAO')) return 'liberacao';
  if (d.includes('AMORTIZACAO')) return 'amortizacao';
  if (d.includes('PAGAMENTO') && d.includes('JR')) return 'pagamento_juros';
  if (d.includes('PAGAMENTO') && d.includes('CM')) return 'pagamento_cm';
  if (d.includes('PAGAMENTO') && d.includes('IOF')) return 'pagamento_iof';
  if (d.includes('JUROS')) return 'juros';
  if (d.includes('CM CONTRATUAL') || d.includes('CORRECAO')) return 'correcao_monetaria';
  if (d.includes('IOF')) return 'iof';
  return 'outros';
};

export default function ImportMovimentacoesDialog({ open, onClose, creditoRotativo, onSuccess }) {
  const [fileData, setFileData] = useState(null);
  const [fileColumns, setFileColumns] = useState([]);
  const [mapping, setMapping] = useState({});
  const [preview, setPreview] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [step, setStep] = useState('upload'); // upload | map | preview

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const wb = XLSX.read(evt.target.result, { type: 'binary', cellDates: false, raw: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(ws, { raw: true, defval: '' });
      const text = XLSX.utils.sheet_to_json(ws, { raw: false, defval: '' });
      const cols = raw.length > 0 ? Object.keys(raw[0]) : [];
      setFileData({ raw, text });
      setFileColumns(cols);
      
      // Auto-map
      const autoMap = {};
      expectedFields.forEach(f => {
        const found = cols.find(c => {
          const cl = c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          const fl = f.label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          return cl.includes(fl) || fl.includes(cl) || cl.includes(f.key);
        });
        if (found) autoMap[f.key] = found;
      });
      setMapping(autoMap);
      setStep('map');
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const buildPreview = () => {
    if (!fileData) return;
    const { raw, text } = fileData;
    const rows = raw.map((row, idx) => {
      const textRow = text[idx] || {};
      const dateCol = mapping.data_movimentacao;
      const valorCol = mapping.valor;
      const saldoCol = mapping.saldo_devedor;
      const descCol = mapping.descricao;
      const parcelaCol = mapping.numero_parcela;

      return {
        numero_parcela: parcelaCol ? String(row[parcelaCol] || '') : '',
        data_movimentacao: dateCol ? parseDateBR(textRow[dateCol] || row[dateCol]) : '',
        descricao: descCol ? String(row[descCol] || '') : '',
        valor: valorCol ? parseCurrency(textRow[valorCol] || row[valorCol]) : 0,
        saldo_devedor: saldoCol ? parseCurrency(textRow[saldoCol] || row[saldoCol]) : 0,
        tipo: descCol ? detectType(String(row[descCol] || '')) : 'outros',
      };
    }).filter(r => r.data_movimentacao && r.descricao);
    setPreview(rows);
    setStep('preview');
  };

  const handleImport = async () => {
    setIsSubmitting(true);
    try {
      let lastSaldo = creditoRotativo.saldo_devedor || 0;
      const tituloRef = creditoRotativo.descricao || creditoRotativo.numero_titulo;

      for (const row of preview) {
        const createdMov = await base44.entities.MovimentacaoRotativo.create({
          empresa_id: creditoRotativo.empresa_id,
          credito_rotativo_id: creditoRotativo.id,
          data_movimentacao: row.data_movimentacao,
          tipo: row.tipo,
          descricao: row.descricao,
          valor: row.valor,
          saldo_devedor: row.saldo_devedor || 0,
          numero_parcela: row.numero_parcela,
        });
        lastSaldo = row.saldo_devedor || lastSaldo;

        const absVal = Math.abs(row.valor);
        if (absVal === 0) continue;

        if (row.tipo === 'liberacao') {
          const createdLancamento = await base44.entities.Lancamento.create({
            empresa_id: creditoRotativo.empresa_id,
            descricao: `Liberação Rotativo - ${tituloRef}`,
            valor: absVal,
            tipo: 'entrada',
            status: 'pago',
            data_vencimento: row.data_movimentacao,
            data_pagamento: row.data_movimentacao,
            data_competencia: row.data_movimentacao,
            conta_id: creditoRotativo.conta_id,
            contato_id: creditoRotativo.instituicao_financeira_id,
            credito_rotativo_id: creditoRotativo.id,
          });
          await base44.entities.MovimentacaoRotativo.update(createdMov.id, { lancamento_id: createdLancamento.id });

          // Create pending "Devolução Rotativo" lancamento
          const dataVencRotativo = creditoRotativo.data_vencimento || row.data_movimentacao;
          await base44.entities.Lancamento.create({
            empresa_id: creditoRotativo.empresa_id,
            descricao: `Devolução Rotativo - ${tituloRef}`,
            valor: absVal,
            tipo: 'saida',
            status: 'pendente',
            data_vencimento: dataVencRotativo,
            data_competencia: row.data_movimentacao,
            conta_id: creditoRotativo.conta_id,
            contato_id: creditoRotativo.instituicao_financeira_id,
            credito_rotativo_id: creditoRotativo.id,
          });
        }

        const chargeTypes = ['juros', 'correcao_monetaria', 'iof'];
        if (chargeTypes.includes(row.tipo)) {
          const tipoLabel = { juros: 'Juros', correcao_monetaria: 'Correção Monetária', iof: 'IOF' };
          const createdLancamento = await base44.entities.Lancamento.create({
            empresa_id: creditoRotativo.empresa_id,
            descricao: `${tipoLabel[row.tipo]} - ${tituloRef}`,
            valor: absVal,
            tipo: 'saida',
            status: 'pendente',
            data_vencimento: creditoRotativo.data_vencimento || row.data_movimentacao,
            data_competencia: row.data_movimentacao,
            conta_id: creditoRotativo.conta_id,
            categoria_id: creditoRotativo.categoria_id,
            contato_id: creditoRotativo.instituicao_financeira_id,
            credito_rotativo_id: creditoRotativo.id,
          });
          await base44.entities.MovimentacaoRotativo.update(createdMov.id, { lancamento_id: createdLancamento.id });
        }

        // Handle amortização with devolution abatement
        if (row.tipo === 'amortizacao') {
          const createdLancamento = await base44.entities.Lancamento.create({
            empresa_id: creditoRotativo.empresa_id,
            descricao: `Amortização - ${tituloRef}`,
            valor: absVal,
            tipo: 'saida',
            status: 'pago',
            data_vencimento: row.data_movimentacao,
            data_pagamento: row.data_movimentacao,
            data_competencia: row.data_movimentacao,
            conta_id: creditoRotativo.conta_id,
            categoria_id: creditoRotativo.categoria_id,
            contato_id: creditoRotativo.instituicao_financeira_id,
            credito_rotativo_id: creditoRotativo.id,
          });
          await base44.entities.MovimentacaoRotativo.update(createdMov.id, { lancamento_id: createdLancamento.id });

          // Abate pending "Devolução Rotativo" lancamentos
          const lancamentosAll = await base44.entities.Lancamento.filter({ credito_rotativo_id: creditoRotativo.id });
          const devolucoesPendentes = lancamentosAll
            .filter(l => l.tipo === 'saida' && l.status === 'pendente' && l.descricao?.startsWith('Devolução Rotativo'))
            .sort((a, b) => new Date(a.data_vencimento) - new Date(b.data_vencimento));

          let valorAbater = absVal;
          for (const dev of devolucoesPendentes) {
            if (valorAbater <= 0) break;
            const valorDev = parseFloat(dev.valor) || 0;
            if (valorAbater >= valorDev) {
              await base44.entities.Lancamento.update(dev.id, {
                status: 'pago',
                data_pagamento: row.data_movimentacao,
              });
              valorAbater -= valorDev;
            } else {
              await base44.entities.Lancamento.update(dev.id, {
                valor: Number((valorDev - valorAbater).toFixed(2)),
              });
              valorAbater = 0;
            }
          }
        }

        // Handle payment types (juros, cm, iof)
        const paymentTypes = ['pagamento_juros', 'pagamento_cm', 'pagamento_iof'];
        if (paymentTypes.includes(row.tipo)) {
          const tipoLabel = { pagamento_juros: 'Pgto Juros', pagamento_cm: 'Pgto CM', pagamento_iof: 'Pgto IOF' };
          const createdLancamento = await base44.entities.Lancamento.create({
            empresa_id: creditoRotativo.empresa_id,
            descricao: `${tipoLabel[row.tipo]} - ${tituloRef}`,
            valor: absVal,
            tipo: 'saida',
            status: 'pago',
            data_vencimento: row.data_movimentacao,
            data_pagamento: row.data_movimentacao,
            data_competencia: row.data_movimentacao,
            conta_id: creditoRotativo.conta_id,
            categoria_id: creditoRotativo.categoria_id,
            contato_id: creditoRotativo.instituicao_financeira_id,
            credito_rotativo_id: creditoRotativo.id,
          });
          await base44.entities.MovimentacaoRotativo.update(createdMov.id, { lancamento_id: createdLancamento.id });
        }
      }

      // Update saldo_devedor with last entry's saldo
      await base44.entities.CreditoRotativo.update(creditoRotativo.id, {
        saldo_devedor: Number(lastSaldo.toFixed(2))
      });

      toast.success(`${preview.length} movimentações importadas!`);
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error('Erro na importação');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importar Movimentações</DialogTitle>
        </DialogHeader>

        {step === 'upload' && (
          <div className="py-8 text-center space-y-4">
            <div className="border-2 border-dashed rounded-lg p-8">
              <Upload className="w-10 h-10 mx-auto text-slate-400 mb-3" />
              <p className="text-sm text-slate-600 mb-3">Selecione um arquivo Excel (.xlsx, .xls, .csv)</p>
              <div className="relative inline-block">
                <input type="file" onChange={handleFile} className="absolute inset-0 opacity-0 cursor-pointer" accept=".xlsx,.xls,.csv" />
                <Button variant="outline">Selecionar Arquivo</Button>
              </div>
            </div>
          </div>
        )}

        {step === 'map' && (
          <div className="space-y-4 py-4">
            <p className="text-sm text-slate-600">Mapeie as colunas do arquivo para os campos esperados:</p>
            <div className="grid grid-cols-2 gap-3">
              {expectedFields.map(f => (
                <div key={f.key} className="space-y-1">
                  <Label className="text-xs">{f.label} {f.required && '*'}</Label>
                  <Select value={mapping[f.key] || '__none__'} onValueChange={v => setMapping(prev => ({ ...prev, [f.key]: v === '__none__' ? '' : v }))}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">— Ignorar —</SelectItem>
                      {fileColumns.map(c => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setStep('upload')}>Voltar</Button>
              <Button onClick={buildPreview} disabled={!mapping.data_movimentacao || !mapping.descricao || !mapping.valor}>
                Pré-visualizar
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === 'preview' && (
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              {preview.length} movimentações encontradas. Verifique antes de importar.
            </div>
            <div className="border rounded-md max-h-[400px] overflow-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-white z-10">
                  <TableRow>
                    <TableHead className="text-xs w-14">#</TableHead>
                    <TableHead className="text-xs">Data</TableHead>
                    <TableHead className="text-xs">Descrição</TableHead>
                    <TableHead className="text-xs">Tipo</TableHead>
                    <TableHead className="text-xs text-right">Valor</TableHead>
                    <TableHead className="text-xs text-right">Saldo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.slice(0, 50).map((row, i) => (
                    <TableRow key={i} className="text-xs">
                      <TableCell>{row.numero_parcela || '-'}</TableCell>
                      <TableCell>{row.data_movimentacao}</TableCell>
                      <TableCell className="max-w-[200px] truncate">{row.descricao}</TableCell>
                      <TableCell>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${row.valor < 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                          {row.tipo}
                        </span>
                      </TableCell>
                      <TableCell className={`text-right font-mono ${row.valor < 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {formatCurrency(row.valor)}
                      </TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(row.saldo_devedor)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {preview.length > 50 && <p className="text-xs text-slate-500">Mostrando 50 de {preview.length} linhas.</p>}
            <DialogFooter>
              <Button variant="outline" onClick={() => setStep('map')}>Voltar</Button>
              <Button onClick={handleImport} disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                Importar {preview.length} Movimentações
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}