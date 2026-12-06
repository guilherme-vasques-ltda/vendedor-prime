import React, { useState, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Label } from '@/components/ui/label';
import { Check, AlertCircle } from 'lucide-react';

const EXPECTED_FIELDS = [
  { key: 'numero', label: 'Nº Parcela', required: false, aliases: ['parcelas', 'número', 'numero', 'parcela', '#', 'nº'] },
  { key: 'data_vencimento', label: 'Vencimento', required: true, aliases: ['vencimento', 'data', 'data_vencimento', 'dt_vencimento'] },
  { key: 'valor_amortizacao', label: 'Amortização', required: false, aliases: ['amortização', 'amortizacao', 'amortiza', 'amort'] },
  { key: 'valor_juros', label: 'Juros', required: false, aliases: ['juros', 'juro'] },
  { key: 'valor', label: 'Total', required: true, aliases: ['total', 'valor', 'valor_total', 'vlr_total'] },
];

const IGNORE_VALUE = '__ignore__';

function autoMap(fileColumns) {
  const mapping = {};
  for (const field of EXPECTED_FIELDS) {
    const allAliases = [field.key, ...field.aliases];
    const match = fileColumns.find(col =>
      allAliases.some(alias => col.toLowerCase().trim() === alias.toLowerCase().trim())
    );
    mapping[field.key] = match || IGNORE_VALUE;
  }
  return mapping;
}

const formatBRL = (value) => {
  if (value === '' || value === null || value === undefined) return '';
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

const parseBRLImport = (val) => {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return val;
  const cleaned = String(val).replace(/R\$\s?/g, '').replace(/\./g, '').replace(',', '.').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
};

const parseDateImport = (val) => {
  if (!val) return '';
  // Excel serial number
  if (typeof val === 'number' && val > 1000) {
    const date = new Date((val - 25569) * 86400 * 1000);
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(val).trim();
  // YYYY-MM-DD or YYYY-MM-DD HH:MM:SS
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substring(0, 10);
  // DD/MM/YYYY (4-digit year)
  const match4 = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (match4) {
    const [, dd, mm, yy] = match4;
    return `${yy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  // M/D/YY or D/M/YY (2-digit year) — Excel US short format
  // Since the data is Brazilian, treat as D/M/YY but Excel text export uses M/D/YY
  // We use the raw numeric value from Excel instead when available
  const match2 = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2})$/);
  if (match2) {
    const [, p1, p2, shortYear] = match2;
    const fullYear = Number(shortYear) > 50 ? `19${shortYear}` : `20${shortYear}`;
    // Excel text output for dates uses M/D/YY (US format), so p1=month, p2=day
    // But if p1 > 12, it must be day (DD/MM/YY)
    if (Number(p1) > 12) {
      // Must be DD/MM/YY
      return `${fullYear}-${p2.padStart(2, '0')}-${p1.padStart(2, '0')}`;
    } else if (Number(p2) > 12) {
      // Must be MM/DD/YY
      return `${fullYear}-${p1.padStart(2, '0')}-${p2.padStart(2, '0')}`;
    } else {
      // Ambiguous — Excel raw:false gives M/D/YY, so treat as MM/DD/YY
      return `${fullYear}-${p1.padStart(2, '0')}-${p2.padStart(2, '0')}`;
    }
  }
  return s;
};

export default function ImportMapperDialog({ open, onClose, rawData, textData, fileColumns, onConfirm }) {
  const [mapping, setMapping] = useState(() => autoMap(fileColumns));

  const updateMapping = (fieldKey, colName) => {
    setMapping(prev => ({ ...prev, [fieldKey]: colName }));
  };

  // Build preview from mapping
  const previewRows = useMemo(() => {
    const rows = rawData.slice(0, 5).map((row, i) => {
      const textRow = textData[i] || {};
      const numero = mapping.numero !== IGNORE_VALUE
        ? (Number(row[mapping.numero]) || i + 1)
        : i + 1;
      
      const dateCol = mapping.data_vencimento;
      const dateVal = dateCol !== IGNORE_VALUE
        ? (textRow[dateCol] || row[dateCol])
        : '';
      
      const amortCol = mapping.valor_amortizacao;
      const amortVal = amortCol !== IGNORE_VALUE ? row[amortCol] : 0;
      
      const jurosCol = mapping.valor_juros;
      const jurosVal = jurosCol !== IGNORE_VALUE ? row[jurosCol] : 0;
      
      const totalCol = mapping.valor;
      const totalVal = totalCol !== IGNORE_VALUE ? row[totalCol] : 0;

      return {
        numero,
        data_vencimento: parseDateImport(dateVal),
        valor_amortizacao: parseBRLImport(amortVal),
        valor_juros: parseBRLImport(jurosVal),
        valor: parseBRLImport(totalVal),
      };
    });
    return rows;
  }, [mapping, rawData, textData]);

  const allParsed = useMemo(() => {
    return rawData.map((row, i) => {
      const textRow = textData[i] || {};
      const numero = mapping.numero !== IGNORE_VALUE
        ? (Number(row[mapping.numero]) || i + 1)
        : i + 1;

      const dateCol = mapping.data_vencimento;
      const dateVal = dateCol !== IGNORE_VALUE
        ? (textRow[dateCol] || row[dateCol])
        : '';

      const amortCol = mapping.valor_amortizacao;
      const amortVal = amortCol !== IGNORE_VALUE ? row[amortCol] : 0;

      const jurosCol = mapping.valor_juros;
      const jurosVal = jurosCol !== IGNORE_VALUE ? row[jurosCol] : 0;

      const totalCol = mapping.valor;
      const totalVal = totalCol !== IGNORE_VALUE ? row[totalCol] : 0;

      return {
        numero,
        data_vencimento: parseDateImport(dateVal),
        valor_amortizacao: parseBRLImport(amortVal),
        valor_juros: parseBRLImport(jurosVal),
        valor: parseBRLImport(totalVal),
        tipo: 'importado'
      };
    });
  }, [mapping, rawData, textData]);

  const missingRequired = EXPECTED_FIELDS.filter(f => f.required && mapping[f.key] === IGNORE_VALUE);
  const isValid = missingRequired.length === 0;

  const autoDetected = useMemo(() => {
    const auto = autoMap(fileColumns);
    const count = Object.values(auto).filter(v => v !== IGNORE_VALUE).length;
    return count;
  }, [fileColumns]);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Mapeamento de Colunas</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Encontradas <strong>{fileColumns.length}</strong> colunas no arquivo e <strong>{rawData.length}</strong> linhas.
            {autoDetected > 0 && (
              <span className="ml-1 text-emerald-600">({autoDetected} colunas mapeadas automaticamente)</span>
            )}
          </p>

          {/* Mapping selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {EXPECTED_FIELDS.map(field => (
              <div key={field.key} className="space-y-1">
                <Label className="text-xs flex items-center gap-1.5">
                  {field.label}
                  {field.required && <span className="text-red-500">*</span>}
                  {mapping[field.key] !== IGNORE_VALUE && (
                    <Check className="w-3 h-3 text-emerald-500" />
                  )}
                </Label>
                <Select
                  value={mapping[field.key]}
                  onValueChange={v => updateMapping(field.key, v)}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Selecione a coluna..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={IGNORE_VALUE}>
                      <span className="text-muted-foreground">— Ignorar —</span>
                    </SelectItem>
                    {fileColumns.map(col => (
                      <SelectItem key={col} value={col}>{col}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>

          {missingRequired.length > 0 && (
            <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 p-2 rounded-md">
              <AlertCircle className="w-4 h-4" />
              Mapeie as colunas obrigatórias: {missingRequired.map(f => f.label).join(', ')}
            </div>
          )}

          {/* Preview table */}
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-2">
              Pré-visualização (primeiras {Math.min(5, rawData.length)} linhas):
            </p>
            <div className="border rounded-md overflow-auto max-h-[260px]">
              <Table>
                <TableHeader className="sticky top-0 bg-white z-10">
                  <TableRow>
                    <TableHead className="text-xs w-[50px]">#</TableHead>
                    <TableHead className="text-xs">Vencimento</TableHead>
                    <TableHead className="text-xs">Amortização</TableHead>
                    <TableHead className="text-xs">Juros</TableHead>
                    <TableHead className="text-xs">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewRows.map((row, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="text-xs py-1.5">{row.numero}</TableCell>
                      <TableCell className="text-xs py-1.5">
                        {row.data_vencimento || <span className="text-red-400">—</span>}
                      </TableCell>
                      <TableCell className="text-xs py-1.5 font-mono">
                        {formatBRL(row.valor_amortizacao)}
                      </TableCell>
                      <TableCell className="text-xs py-1.5 font-mono">
                        {formatBRL(row.valor_juros)}
                      </TableCell>
                      <TableCell className="text-xs py-1.5 font-mono font-semibold">
                        {formatBRL(row.valor)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-4">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button
            disabled={!isValid}
            onClick={() => onConfirm(allParsed)}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            Importar {rawData.length} parcelas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}