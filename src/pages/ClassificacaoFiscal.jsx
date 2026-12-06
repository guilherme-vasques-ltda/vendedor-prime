import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Search, Loader2, ChevronDown, ChevronRight, FileText, Download } from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const CLASSES_EMITENTE = [
  'Recebimento', 'Compra', 'Venda', 'Saída', 'Prestação de Serviço', 'Remessa',
  'Aquisição de Serviço', 'Envio de Transferência', 'Devolução de Venda',
  'Recebimento de Transferência', 'Devolução de Compra', 'Retorno',
  'Envio de Devolução', 'Retorno Simbólico', 'Recebimento de Devolução',
  'Bonificação para Clientes', 'Envio Simbólico'
];

const CLASSES_DESTINATARIO = [
  'Envio', 'Venda', 'Compra', 'Recebimento', 'Prestação de Serviço',
  'Aquisição de Serviço', 'Envio de Transferência', 'Devolução de Venda',
  'Recebimento de Transferência', 'Devolução de Compra', 'Recebimento de Devolução',
  'Bonificação Recebida', 'Retorno Simbólico', 'Envio de Devolução', 'Envio Simbólico'
];

function formatCfop(cfop) {
  return String(cfop).replace(/\./g, '');
}

function getCfopLevel(cfop) {
  if (!cfop) return 0;
  const str = String(cfop);
  const dotIndex = str.indexOf('.');
  if (dotIndex === -1) return 1;
  const suffix = str.substring(dotIndex + 1);
  return suffix.length >= 3 ? 3 : 2;
}

function getCfopParent(cfop) {
  const str = String(cfop);
  const dotIndex = str.indexOf('.');
  if (dotIndex === -1) return null;
  return str.substring(0, dotIndex);
}

function findLevel2Parent(cfop, level2Keys) {
  const str = String(cfop);
  const level = getCfopLevel(str);
  if (level !== 3) return null;
  const dotIndex = str.indexOf('.');
  const parent1 = str.substring(0, dotIndex);
  const suffix = str.substring(dotIndex + 1);
  const candidate2 = parent1 + '.' + suffix.substring(0, 2);
  if (level2Keys.has(candidate2)) return candidate2;
  const candidate1 = parent1 + '.' + suffix.substring(0, 1);
  if (level2Keys.has(candidate1)) return candidate1;
  return null;
}

function sortCfopNumerically(a, b) {
  const partsA = String(a.cfop).split('.').map(Number);
  const partsB = String(b.cfop).split('.').map(Number);
  for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
    const va = partsA[i] ?? -1;
    const vb = partsB[i] ?? -1;
    if (va !== vb) return va - vb;
  }
  return 0;
}

async function fetchClassificacaoFiscal() {
  const res = await fetch('/api/functions/getClassificacaoFiscal', {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to fetch');
  return res.json();
}

function ClasseSelect({ value, options, onChange, placeholder }) {
  return (
    <Select value={value || '_none_'} onValueChange={(v) => onChange(v === '_none_' ? null : v)}>
      <SelectTrigger className="h-8 text-xs w-full min-w-[160px]">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="_none_">
          <span className="text-slate-400">— Nenhum —</span>
        </SelectItem>
        {options.map(opt => (
          <SelectItem key={opt} value={opt}>{opt}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function ClassificacaoFiscal() {
  const queryClient = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedGroups, setExpandedGroups] = useState(new Set());
  const [bulkDialog, setBulkDialog] = useState(null);
  const debounceRef = useRef(null);

  const handleSearchChange = useCallback((e) => {
    const val = e.target.value;
    setSearchInput(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setSearchTerm(val), 250);
  }, []);

  useEffect(() => {
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, []);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['classificacao_fiscal'],
    queryFn: fetchClassificacaoFiscal,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.ClassificacaoFiscal.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['classificacao_fiscal'] });
    },
    onError: (err) => toast.error('Erro ao atualizar: ' + err.message),
  });

  const bulkUpdateMutation = useMutation({
    mutationFn: async (params) => {
      const res = await fetch('/api/functions/updateClassificacaoFiscalGrupo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(params),
      });
      if (!res.ok) throw new Error('Failed to bulk update');
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['classificacao_fiscal'] });
      toast.success(`${data.updated} registros atualizados`);
      setBulkDialog(null);
    },
    onError: (err) => toast.error('Erro ao atualizar grupo: ' + err.message),
  });

  const handleSingleUpdate = useCallback((item, campo, valor) => {
    const level = getCfopLevel(item.cfop);
    if (level < 3) {
      setBulkDialog({ cfop: item.cfop, campo, valor, descricao: item.descricao, id: item.id });
    } else {
      updateMutation.mutate({ id: item.id, data: { [campo]: valor } });
    }
  }, [updateMutation]);

  const handleBulkConfirm = useCallback(() => {
    if (!bulkDialog) return;
    updateMutation.mutate({ id: bulkDialog.id, data: { [bulkDialog.campo]: bulkDialog.valor } });
    bulkUpdateMutation.mutate({
      cfop_prefix: bulkDialog.cfop,
      campo: bulkDialog.campo,
      valor: bulkDialog.valor,
    });
  }, [bulkDialog, bulkUpdateMutation, updateMutation]);

  const handleBulkOnlyThis = useCallback(() => {
    if (!bulkDialog) return;
    updateMutation.mutate({ id: bulkDialog.id, data: { [bulkDialog.campo]: bulkDialog.valor } });
    setBulkDialog(null);
  }, [bulkDialog, updateMutation]);

  const handleExportExcel = useCallback(() => {
    const level3Items = items
      .filter(item => getCfopLevel(item.cfop) === 3)
      .sort(sortCfopNumerically)
      .map(item => ({
        'CFOP': formatCfop(item.cfop),
        'Descrição': item.descricao || '',
        'Classe Emitente': item.classe_emitente || '',
        'Classe Destinatário': item.classe_destinatario || '',
      }));
    const ws = XLSX.utils.json_to_sheet(level3Items);
    ws['!cols'] = [{ wch: 10 }, { wch: 60 }, { wch: 30 }, { wch: 30 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Classificação Fiscal');
    XLSX.writeFile(wb, 'classificacao_fiscal.xlsx');
    toast.success(`${level3Items.length} CFOPs exportados`);
  }, [items]);

  const { tree, matchingCfops } = useMemo(() => {
    const sorted = [...items].sort(sortCfopNumerically);
    const level1Map = new Map();
    const level2Map = new Map();
    const level3Items = [];

    sorted.forEach(item => {
      const level = getCfopLevel(item.cfop);
      if (level === 1) level1Map.set(item.cfop, { ...item, children: new Map() });
      else if (level === 2) level2Map.set(item.cfop, { ...item, children: [] });
      else level3Items.push(item);
    });

    const level2KeysSet = new Set(level2Map.keys());
    level3Items.forEach(item => {
      const parent1 = getCfopParent(item.cfop);
      const l2Parent = findLevel2Parent(item.cfop, level2KeysSet);
      if (l2Parent && level2Map.has(l2Parent)) {
        level2Map.get(l2Parent).children.push(item);
      } else if (parent1 && level1Map.has(parent1)) {
        const l1 = level1Map.get(parent1);
        if (!l1.ungrouped) l1.ungrouped = [];
        l1.ungrouped.push(item);
      }
    });

    level2Map.forEach((l2Item, l2Cfop) => {
      const parent1 = getCfopParent(l2Cfop);
      if (parent1 && level1Map.has(parent1)) {
        level1Map.get(parent1).children.set(l2Cfop, l2Item);
      }
    });

    let matching = null;
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim().replace(/\./g, '');
      matching = new Set();
      sorted.forEach(item => {
        const cfopNoDots = item.cfop.replace(/\./g, '').toLowerCase();
        if (
          cfopNoDots.includes(term) ||
          (item.descricao && item.descricao.toLowerCase().includes(term))
        ) {
          matching.add(item.cfop);
          const parent1 = getCfopParent(item.cfop);
          if (parent1) matching.add(parent1);
          const l2p = findLevel2Parent(item.cfop, level2KeysSet);
          if (l2p) matching.add(l2p);
        }
      });
    }

    return { tree: level1Map, matchingCfops: matching };
  }, [items, searchTerm]);

  const toggleGroup = useCallback((cfop) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(cfop)) next.delete(cfop);
      else next.add(cfop);
      return next;
    });
  }, []);

  const isExpanded = useCallback((cfop) => {
    if (matchingCfops) return matchingCfops.has(cfop);
    return expandedGroups.has(cfop);
  }, [expandedGroups, matchingCfops]);

  const isVisible = useCallback((item) => {
    if (!matchingCfops) return true;
    return matchingCfops.has(item.cfop);
  }, [matchingCfops]);

  return (
    <div className="p-6 lg:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Classificação Fiscal</h1>
          <p className="text-sm text-slate-500 mt-1">CFOP - Código Fiscal de Operações e Prestações</p>
        </div>
        <button
          onClick={handleExportExcel}
          className="flex items-center gap-2 px-4 py-2 bg-brand text-white rounded-lg hover:bg-[#2a4a6f] transition-colors text-sm font-medium"
        >
          <Download className="w-4 h-4" />
          Exportar Excel
        </button>
      </div>

      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          placeholder="Buscar por CFOP ou descrição..."
          value={searchInput}
          onChange={handleSearchChange}
          className="pl-10 max-w-md"
        />
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-brand" />
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          <div className="hidden md:grid grid-cols-[100px_1fr_200px_200px] gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
            <div>CFOP</div>
            <div>Descrição</div>
            <div>Classe Emitente</div>
            <div>Classe Destinatário</div>
          </div>

          {Array.from(tree.entries()).map(([cfop1, l1Item]) => {
            if (!isVisible(l1Item)) return null;
            const l1Expanded = isExpanded(cfop1);

            return (
              <div key={cfop1} className="border-b border-slate-100 last:border-b-0">
                <div
                  className="grid grid-cols-[100px_1fr_200px_200px] gap-2 px-4 py-3 bg-slate-50/50 hover:bg-slate-100/50 cursor-pointer items-center"
                  onClick={() => toggleGroup(cfop1)}
                >
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    {l1Expanded ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
                    {formatCfop(l1Item.cfop)}
                  </div>
                  <div className="font-semibold text-slate-700 text-sm">{l1Item.descricao}</div>
                  <div />
                  <div />
                </div>

                {l1Expanded && (
                  <div>
                    {Array.from(l1Item.children.entries()).map(([cfop2, l2Item]) => {
                      if (!isVisible(l2Item)) return null;
                      const l2Expanded = isExpanded(cfop2);

                      return (
                        <div key={cfop2}>
                          <div
                            className="grid grid-cols-[100px_1fr_200px_200px] gap-2 px-4 py-2.5 pl-8 bg-white hover:bg-slate-50 cursor-pointer items-center border-t border-slate-50"
                            onClick={() => toggleGroup(cfop2)}
                          >
                            <div className="flex items-center gap-2 font-semibold text-slate-700 text-sm">
                              {l2Expanded ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                              {formatCfop(l2Item.cfop)}
                            </div>
                            <div className="text-sm text-slate-600 font-medium">{l2Item.descricao}</div>
                            <div />
                            <div />
                          </div>

                          {l2Expanded && l2Item.children.map(l3Item => {
                            if (!isVisible(l3Item)) return null;
                            return (
                              <div
                                key={l3Item.cfop}
                                className="grid grid-cols-[100px_1fr_200px_200px] gap-2 px-4 py-2 pl-14 bg-white hover:bg-blue-50/30 items-center border-t border-slate-50"
                              >
                                <div className="flex items-center gap-2 text-sm text-slate-600">
                                  <FileText className="w-3.5 h-3.5 text-slate-300" />
                                  {formatCfop(l3Item.cfop)}
                                </div>
                                <div className="text-sm text-slate-600">{l3Item.descricao}</div>
                                <div>
                                  <ClasseSelect
                                    value={l3Item.classe_emitente}
                                    options={CLASSES_EMITENTE}
                                    onChange={(v) => handleSingleUpdate(l3Item, 'classe_emitente', v)}
                                    placeholder="Emitente"
                                  />
                                </div>
                                <div>
                                  <ClasseSelect
                                    value={l3Item.classe_destinatario}
                                    options={CLASSES_DESTINATARIO}
                                    onChange={(v) => handleSingleUpdate(l3Item, 'classe_destinatario', v)}
                                    placeholder="Destinatário"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}

                    {l1Item.ungrouped && l1Item.ungrouped.map(l3Item => {
                      if (!isVisible(l3Item)) return null;
                      return (
                        <div
                          key={l3Item.cfop}
                          className="grid grid-cols-[100px_1fr_200px_200px] gap-2 px-4 py-2 pl-8 bg-white hover:bg-blue-50/30 items-center border-t border-slate-50"
                        >
                          <div className="flex items-center gap-2 text-sm text-slate-600">
                            <FileText className="w-3.5 h-3.5 text-slate-300" />
                            {formatCfop(l3Item.cfop)}
                          </div>
                          <div className="text-sm text-slate-600">{l3Item.descricao}</div>
                          <div>
                            <ClasseSelect
                              value={l3Item.classe_emitente}
                              options={CLASSES_EMITENTE}
                              onChange={(v) => handleSingleUpdate(l3Item, 'classe_emitente', v)}
                              placeholder="Emitente"
                            />
                          </div>
                          <div>
                            <ClasseSelect
                              value={l3Item.classe_destinatario}
                              options={CLASSES_DESTINATARIO}
                              onChange={(v) => handleSingleUpdate(l3Item, 'classe_destinatario', v)}
                              placeholder="Destinatário"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {tree.size === 0 && !isLoading && (
            <div className="p-8 text-center text-slate-500">
              Nenhum CFOP encontrado
            </div>
          )}
        </div>
      )}

      <AlertDialog open={!!bulkDialog} onOpenChange={() => setBulkDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Aplicar a todos os filhos?</AlertDialogTitle>
            <AlertDialogDescription>
              Deseja aplicar a classificação "<strong>{bulkDialog?.valor || 'Nenhum'}</strong>" para o campo{' '}
              <strong>{bulkDialog?.campo === 'classe_emitente' ? 'Classe Emitente' : 'Classe Destinatário'}</strong>{' '}
              em todos os CFOPs do grupo <strong>{bulkDialog?.cfop}</strong> ({bulkDialog?.descricao})?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setBulkDialog(null)}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkOnlyThis}
              className="bg-slate-600 hover:bg-slate-700"
            >
              Apenas este
            </AlertDialogAction>
            <AlertDialogAction
              onClick={handleBulkConfirm}
              className="bg-brand hover:bg-brand-hover"
            >
              Aplicar a todos
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}