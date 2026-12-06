import React, { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { ChevronDown, ChevronRight, Package, CreditCard, Info, AlertTriangle, Link2, Truck, Loader2, ArrowUpDown, FileText } from 'lucide-react';
import { formatBRL, formatDate, TPAG_MAP } from '@/components/nfe/nfe-helpers';
import EditableCProd from '@/components/nfe/EditableCProd';

export default function NotaDetail({ nota }) {
  const [expandedItemIdx, setExpandedItemIdx] = useState(null);
  const [reprocessing, setReprocessing] = useState(false);
  const [showTotais, setShowTotais] = useState(false);
  const [showPagamentos, setShowPagamentos] = useState(false);
  const [showCobranca, setShowCobranca] = useState(false);
  const [showTransporte, setShowTransporte] = useState(false);
  const [showInfoAdic, setShowInfoAdic] = useState(false);
  const [showReferencias, setShowReferencias] = useState(false);
  const [showCTes, setShowCTes] = useState(false);
  const queryClient = useQueryClient();

  const { data: itens, isLoading: loadingItens } = useQuery({
    queryKey: ['nfe-itens', nota.id],
    queryFn: async () => {
      const res = await fetch(`/api/nfe/${nota.id}/itens`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
  });

  const handleReprocessarItens = async () => {
    setReprocessing(true);
    try {
      const res = await fetch(`/api/nfe/${nota.id}/reprocessar-itens`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Erro ao reprocessar itens');
      const parts = [`Total itens: ${result.total_itens}`];
      if (result.atualizados > 0) parts.push(`Convertidos: ${result.atualizados}`);
      if (result.sku_vinculados > 0) parts.push(`SKU vinculados: ${result.sku_vinculados}`);
      toast.success(`Reprocessamento concluído. ${parts.join(' | ')}`, { duration: 6000 });
      queryClient.invalidateQueries({ queryKey: ['nfe-itens', nota.id] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setReprocessing(false);
    }
  };

  const { data: referencias } = useQuery({
    queryKey: ['nfe-referencias', nota.id],
    queryFn: async () => {
      const res = await fetch(`/api/nfe/${nota.id}/referencias`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
  });

  const { data: ctesVinculados, isLoading: loadingCTes } = useQuery({
    queryKey: ['nfe-ctes', nota.id],
    queryFn: async () => {
      const res = await fetch(`/api/nfe/${nota.id}/ctes`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
  });

  const { data: pagamentos, isLoading: loadingPag } = useQuery({
    queryKey: ['nfe-pagamentos', nota.id],
    queryFn: async () => {
      const res = await fetch(`/api/nfe/${nota.id}/pagamentos`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
  });

  const { data: duplicatas } = useQuery({
    queryKey: ['nfe-duplicatas', nota.id],
    queryFn: () => fetch(`/api/nfe/${nota.id}/duplicatas`, { credentials: 'include' }).then(r => r.json()),
  });

  const { data: nfeLancamentos } = useQuery({
    queryKey: ['nfe-lancamentos-detail', nota.id],
    queryFn: () => fetch(`/api/nfe/${nota.id}/lancamentos`, { credentials: 'include' }).then(r => r.json()),
  });

  const lancByDuplicata = useMemo(() => {
    if (!nfeLancamentos) return {};
    const map = {};
    nfeLancamentos.forEach(l => {
      if (l.duplicata_id) map[l.duplicata_id] = l;
    });
    return map;
  }, [nfeLancamentos]);

  const formatPercent = (value) => {
    const num = Number(value);
    if (isNaN(num) || num === 0) return null;
    return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) + '%';
  };

  const hasValue = (v) => v !== null && v !== undefined && v !== '' && Number(v) !== 0;

  const totalRows = (items) => items.filter(([, v]) => hasValue(v));

  const impostosFiltrados = totalRows([
    ['ICMS Desonerado', nota.total_vicms_deson],
    ['FCP', nota.total_vfcp],
    ['FCP ST', nota.total_vfcpst],
    ['FCP ST Ret.', nota.total_vfcpst_ret],
    ['IPI Devolvido', nota.total_vipi_devol],
  ]);

  const ibsCbsTotais = totalRows([
    ['BC IBS/CBS', nota.total_vbc_ibscbs],
    ['Dif. IBS UF', nota.total_vdif_ibs_uf],
    ['Dev. Trib. IBS UF', nota.total_vdevtrib_ibs_uf],
    ['IBS UF', nota.total_vibs_uf],
    ['Dif. IBS Mun.', nota.total_vdif_ibs_mun],
    ['Dev. Trib. IBS Mun.', nota.total_vdevtrib_ibs_mun],
    ['IBS Mun.', nota.total_vibs_mun],
    ['IBS Total', nota.total_vibs],
    ['Créd. Presente IBS', nota.total_vcred_pres_ibs],
    ['Créd. Pres. Cond. Susp. IBS', nota.total_vcred_pres_cond_sus_ibs],
    ['Dif. CBS', nota.total_vdif_cbs],
    ['Dev. Trib. CBS', nota.total_vdevtrib_cbs],
    ['CBS', nota.total_vcbs],
    ['Créd. Presente CBS', nota.total_vcred_pres_cbs],
    ['Créd. Pres. Cond. Susp. CBS', nota.total_vcred_pres_cond_sus_cbs],
  ]);

  const modFreteLabel = {
    '0': '0 - Contratação por conta do remetente (CIF)',
    '1': '1 - Contratação por conta do destinatário (FOB)',
    '2': '2 - Contratação por conta de terceiros',
    '3': '3 - Transporte próprio por conta do remetente',
    '4': '4 - Transporte próprio por conta do destinatário',
    '9': '9 - Sem ocorrência de transporte',
  };

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="p-5 space-y-5"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wide">Emitente</div>
          <div className="text-sm font-medium text-slate-900">{nota.emit_x_nome || '-'}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wide">Destinatário</div>
          <div className="text-sm font-medium text-slate-900">{nota.dest_x_nome || '-'}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wide">Natureza Operação</div>
          <div className="text-sm font-medium text-slate-900">{nota.nat_op || '-'}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 uppercase tracking-wide">Chave de Acesso</div>
          <div className="text-xs font-mono text-slate-600 break-all">{nota.chave_acesso || '-'}</div>
        </div>
      </div>

      {(nota.nfe_ref || (referencias && referencias.referenciada_por && referencias.referenciada_por.length > 0)) && (
        <>
          <Separator />
          <div>
            <button
              className="flex items-center justify-between w-full py-1"
              onClick={() => setShowReferencias(!showReferencias)}
            >
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-violet-500" />
                <h4 className="text-sm font-semibold text-slate-700">Notas Referenciadas</h4>
                {referencias && (
                  <span className="text-xs text-slate-400">
                    ({(referencias.referencia_de?.length || 0) + (referencias.referenciada_por?.length || 0) + (referencias.chaves_nao_importadas?.length || 0)})
                  </span>
                )}
              </div>
              <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showReferencias ? 'rotate-180' : ''}`} />
            </button>
            {showReferencias && referencias && (
              <div className="space-y-4 mt-3">
                {(referencias.referencia_de.length > 0 || (referencias.chaves_nao_importadas && referencias.chaves_nao_importadas.length > 0)) && (
                  <div>
                    <div className="text-xs font-medium text-slate-500 mb-2">Esta nota referencia:</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {referencias.referencia_de.map((ref) => (
                        <div key={ref.id} className="bg-white rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-sm font-semibold text-slate-900">Nº {ref.nnf}</span>
                              <Badge variant="outline" className={
                                ref.classificacao === 'entrada'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 text-[10px] px-1.5 py-0'
                                  : ref.classificacao === 'devolucao'
                                    ? 'border-amber-300 bg-amber-50 text-amber-700 text-[10px] px-1.5 py-0'
                                    : ref.classificacao === 'devolucao_compra'
                                      ? 'border-orange-300 bg-orange-50 text-orange-700 text-[10px] px-1.5 py-0'
                                      : ref.classificacao === 'retorno_simbolico'
                                        ? 'border-purple-300 bg-purple-50 text-purple-700 text-[10px] px-1.5 py-0'
                                        : ref.classificacao === 'envio_simbolico'
                                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700 text-[10px] px-1.5 py-0'
                                          : ref.classificacao === 'bonificacao'
                                            ? 'border-violet-300 bg-violet-50 text-violet-700 text-[10px] px-1.5 py-0'
                                            : 'border-blue-300 bg-blue-50 text-blue-700 text-[10px] px-1.5 py-0'
                              }>
                                {ref.classificacao === 'entrada' ? 'Entrada' : ref.classificacao === 'devolucao' ? 'Devolução' : ref.classificacao === 'devolucao_compra' ? 'Dev. Compra' : ref.classificacao === 'retorno_simbolico' ? 'Retorno Simbólico' : ref.classificacao === 'envio_simbolico' ? 'Envio Simbólico' : ref.classificacao === 'bonificacao' ? 'Bonificação' : 'Saída'}
                              </Badge>
                            </div>
                            <div className="text-xs text-slate-500 truncate">{ref.emit_x_nome}</div>
                            <div className="text-xs text-slate-400">{ref.nat_op}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-medium text-slate-900">{formatBRL(ref.total_vnf)}</div>
                            <div className="text-xs text-slate-400">{formatDate(ref.dh_emi)}</div>
                          </div>
                        </div>
                      ))}
                      {referencias.chaves_nao_importadas && referencias.chaves_nao_importadas.map((chave) => (
                        <div key={chave} className="bg-amber-50 rounded-lg border border-amber-200 p-3">
                          <div className="flex items-center gap-2 mb-1">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                            <span className="text-xs font-medium text-amber-700">Nota não importada</span>
                          </div>
                          <div className="text-[10px] font-mono text-amber-600 break-all">{chave}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {referencias.referenciada_por.length > 0 && (
                  <div>
                    <div className="text-xs font-medium text-slate-500 mb-2">Referenciada por:</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {referencias.referenciada_por.map((ref) => (
                        <div key={ref.id} className="bg-white rounded-lg border border-slate-200 p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-sm font-semibold text-slate-900">Nº {ref.nnf}</span>
                              <Badge variant="outline" className={
                                ref.classificacao === 'entrada'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 text-[10px] px-1.5 py-0'
                                  : ref.classificacao === 'devolucao'
                                    ? 'border-amber-300 bg-amber-50 text-amber-700 text-[10px] px-1.5 py-0'
                                    : ref.classificacao === 'devolucao_compra'
                                      ? 'border-orange-300 bg-orange-50 text-orange-700 text-[10px] px-1.5 py-0'
                                      : ref.classificacao === 'retorno_simbolico'
                                        ? 'border-purple-300 bg-purple-50 text-purple-700 text-[10px] px-1.5 py-0'
                                        : ref.classificacao === 'envio_simbolico'
                                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700 text-[10px] px-1.5 py-0'
                                          : ref.classificacao === 'bonificacao'
                                            ? 'border-violet-300 bg-violet-50 text-violet-700 text-[10px] px-1.5 py-0'
                                            : 'border-blue-300 bg-blue-50 text-blue-700 text-[10px] px-1.5 py-0'
                              }>
                                {ref.classificacao === 'entrada' ? 'Entrada' : ref.classificacao === 'devolucao' ? 'Devolução' : ref.classificacao === 'devolucao_compra' ? 'Dev. Compra' : ref.classificacao === 'retorno_simbolico' ? 'Retorno Simbólico' : ref.classificacao === 'envio_simbolico' ? 'Envio Simbólico' : ref.classificacao === 'bonificacao' ? 'Bonificação' : 'Saída'}
                              </Badge>
                            </div>
                            <div className="text-xs text-slate-500 truncate">{ref.emit_x_nome}</div>
                            <div className="text-xs text-slate-400">{ref.nat_op}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-medium text-slate-900">{formatBRL(ref.total_vnf)}</div>
                            <div className="text-xs text-slate-400">{formatDate(ref.dh_emi)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      <Separator />

      <div className="space-y-2">
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <button
            onClick={() => setShowTotais(!showTotais)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-white hover:bg-slate-50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 text-blue-500" />
              <span className="text-sm font-semibold text-slate-700">Totais da NF</span>
              <span className="text-sm font-bold text-slate-900">{formatBRL(nota.total_vnf)}</span>
            </div>
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showTotais ? 'rotate-180' : ''}`} />
          </button>
          {showTotais && (
            <div className="border-t border-slate-200 px-4 py-3 space-y-3">
              <div>
                <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-2">Cálculo do Imposto</div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-px bg-slate-200 rounded overflow-hidden">
                  {[
                    ['BC ICMS', nota.total_vbc],
                    ['Valor ICMS', nota.total_vicms],
                    ['BC ICMS ST', nota.total_vbcst],
                    ['Valor ICMS ST', nota.total_vst],
                    ['V. Imp. Import.', nota.total_vii],
                    ['Valor PIS', nota.total_vpis],
                    ['Valor COFINS', nota.total_vcofins],
                    ['Vl. Total Produtos', nota.total_vprod],
                  ].map(([label, value]) => (
                    <div key={label} className="bg-white px-2 py-1.5">
                      <div className="text-[9px] text-slate-400 uppercase leading-tight">{label}</div>
                      <div className="text-xs font-semibold text-slate-800">{formatBRL(value || 0)}</div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-px bg-slate-200 mt-px overflow-hidden">
                  {[
                    ['Valor Frete', nota.total_vfrete],
                    ['Valor Seguro', nota.total_vseg],
                    ['Desconto', nota.total_vdesc],
                    ['Outras Desp.', nota.total_voutro],
                    ['Valor Total IPI', nota.total_vipi],
                    ['', null],
                    ['', null],
                    ['Valor Total da NF', nota.total_vnf],
                  ].map(([label, value], idx) => (
                    <div key={idx} className={`bg-white px-2 py-1.5 ${!label ? 'bg-slate-50' : ''}`}>
                      {label ? (
                        <>
                          <div className="text-[9px] text-slate-400 uppercase leading-tight">{label}</div>
                          <div className={`text-xs font-semibold ${label === 'Valor Total da NF' ? 'text-slate-900' : 'text-slate-800'}`}>{formatBRL(value || 0)}</div>
                        </>
                      ) : <div className="h-full" />}
                    </div>
                  ))}
                </div>
              </div>
              {impostosFiltrados.length > 0 && (
                <div>
                  <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1">Outros Impostos</div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                    {impostosFiltrados.map(([label, value]) => (
                      <div key={label}>
                        <div className="text-[9px] text-slate-400 uppercase">{label}</div>
                        <div className="text-xs font-semibold text-slate-800">{formatBRL(value)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {ibsCbsTotais.length > 0 && (
                <div>
                  <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1">IBS / CBS</div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                    {ibsCbsTotais.map(([label, value]) => (
                      <div key={label}>
                        <div className="text-[9px] text-slate-400 uppercase">{label}</div>
                        <div className="text-xs font-semibold text-slate-800">{formatBRL(value)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <button
            onClick={() => setShowPagamentos(!showPagamentos)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-white hover:bg-slate-50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-500" />
              <span className="text-sm font-semibold text-slate-700">Pagamentos</span>
              {pagamentos && pagamentos.length > 0 && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0">{pagamentos.length}</Badge>
              )}
            </div>
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showPagamentos ? 'rotate-180' : ''}`} />
          </button>
          {showPagamentos && (
            <div className="border-t border-slate-200">
              {loadingPag ? (
                <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-brand" /></div>
              ) : !pagamentos || pagamentos.length === 0 ? (
                <p className="text-sm text-slate-400 px-4 py-3">Nenhum pagamento encontrado</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Forma de Pagamento</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagamentos.map((pag, i) => (
                      <TableRow key={i}>
                        <TableCell>{TPAG_MAP[pag.t_pag || pag.tPag] || pag.t_pag || pag.tPag || '-'}</TableCell>
                        <TableCell className="text-right font-medium">{formatBRL(pag.v_pag || pag.vPag)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          )}
        </div>

        {(nota.fat_n_fat || (duplicatas && duplicatas.length > 0)) && (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <button
              onClick={() => setShowCobranca(!showCobranca)}
              className="w-full flex items-center justify-between px-4 py-2.5 bg-white hover:bg-slate-50 transition-colors"
            >
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-500" />
                <span className="text-sm font-semibold text-slate-700">Cobrança</span>
                {duplicatas && duplicatas.length > 0 && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">{duplicatas.length} duplicata(s)</Badge>
                )}
              </div>
              <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showCobranca ? 'rotate-180' : ''}`} />
            </button>
            {showCobranca && (
              <div className="border-t border-slate-200 px-4 py-3 space-y-3">
                {nota.fat_n_fat && (
                  <div>
                    <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">Fatura</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase">Número</div>
                        <div className="text-sm text-slate-700">{nota.fat_n_fat}</div>
                      </div>
                      {hasValue(nota.fat_v_orig) && (
                        <div>
                          <div className="text-[10px] text-slate-400 uppercase">Valor Original</div>
                          <div className="text-sm text-slate-700">{formatBRL(nota.fat_v_orig)}</div>
                        </div>
                      )}
                      {hasValue(nota.fat_v_desc) && (
                        <div>
                          <div className="text-[10px] text-slate-400 uppercase">Desconto</div>
                          <div className="text-sm text-slate-700">{formatBRL(nota.fat_v_desc)}</div>
                        </div>
                      )}
                      {hasValue(nota.fat_v_liq) && (
                        <div>
                          <div className="text-[10px] text-slate-400 uppercase">Valor Líquido</div>
                          <div className="text-sm text-slate-700">{formatBRL(nota.fat_v_liq)}</div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {duplicatas && duplicatas.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide mb-2">Duplicatas</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-slate-200">
                            <th className="text-left text-[10px] text-slate-400 uppercase py-1.5 pr-4">Nº</th>
                            <th className="text-left text-[10px] text-slate-400 uppercase py-1.5 pr-4">Vencimento</th>
                            <th className="text-right text-[10px] text-slate-400 uppercase py-1.5 pr-4">Valor</th>
                            <th className="text-center text-[10px] text-slate-400 uppercase py-1.5">Contas a Pagar</th>
                          </tr>
                        </thead>
                        <tbody>
                          {duplicatas.map((dup, idx) => {
                            const lanc = lancByDuplicata[dup.id];
                            return (
                              <tr key={idx} className="border-b border-slate-100 last:border-0">
                                <td className="py-1.5 pr-4 text-slate-700">{dup.n_dup || '-'}</td>
                                <td className="py-1.5 pr-4 text-slate-700">{dup.d_venc ? new Date(dup.d_venc + 'T00:00:00').toLocaleDateString('pt-BR') : '-'}</td>
                                <td className="py-1.5 pr-4 text-right text-slate-700">{formatBRL(dup.v_dup)}</td>
                                <td className="py-1.5 text-center">
                                  {lanc ? (
                                    <Badge variant="outline" className={`text-[10px] ${lanc.status === 'pago' ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-amber-300 bg-amber-50 text-amber-700'}`}>
                                      {lanc.status === 'pago' ? 'Pago' : 'Pendente'}
                                    </Badge>
                                  ) : (
                                    <span className="text-[10px] text-slate-300">Não lançado</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <button
            onClick={() => setShowTransporte(!showTransporte)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-white hover:bg-slate-50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-orange-500" />
              <span className="text-sm font-semibold text-slate-700">Transporte</span>
              {nota.mod_frete && (
                <span className="text-xs text-slate-500">{modFreteLabel[nota.mod_frete] || `Mod. ${nota.mod_frete}`}</span>
              )}
            </div>
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showTransporte ? 'rotate-180' : ''}`} />
          </button>
          {showTransporte && (
            <div className="border-t border-slate-200 px-4 py-3 space-y-3">
              <div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-px bg-slate-200 rounded overflow-hidden">
                  {[
                    ['Nome / Razão Social', nota.transp_x_nome, 2],
                    ['Frete por Conta', modFreteLabel[nota.mod_frete] || nota.mod_frete, 1],
                    ['Código ANTT', nota.transp_cod_antt, 1],
                    ['Placa do Veículo', nota.transp_placa ? `${nota.transp_placa}` : null, 1],
                    ['UF', nota.transp_placa_uf || nota.transp_uf, 0.5],
                    ['CNPJ/CPF', nota.transp_cnpj || nota.transp_cpf, 1],
                  ].map(([label, value, span], idx) => (
                    <div key={idx} className={`bg-white px-2 py-1.5 ${span === 2 ? 'col-span-2' : span === 0.5 ? '' : ''}`} style={span === 2 ? { gridColumn: 'span 2' } : {}}>
                      <div className="text-[9px] text-slate-400 uppercase leading-tight">{label}</div>
                      <div className="text-xs font-semibold text-slate-800">{value || '-'}</div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-px bg-slate-200 mt-px overflow-hidden">
                  {[
                    ['Endereço', nota.transp_x_ender, 2],
                    ['Município', nota.transp_x_mun, 2],
                    ['UF', nota.transp_uf, 0.5],
                    ['Inscrição Estadual', nota.transp_ie, 1],
                  ].map(([label, value, span], idx) => (
                    <div key={idx} className="bg-white px-2 py-1.5" style={span === 2 ? { gridColumn: 'span 2' } : {}}>
                      <div className="text-[9px] text-slate-400 uppercase leading-tight">{label}</div>
                      <div className="text-xs font-semibold text-slate-800">{value || '-'}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1">Volumes Transportados</div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-px bg-slate-200 rounded overflow-hidden">
                  {[
                    ['Quantidade', nota.transp_q_vol != null ? String(nota.transp_q_vol) : null],
                    ['Espécie', nota.transp_esp],
                    ['Marca', nota.transp_marca],
                    ['Número', nota.transp_n_vol],
                    ['Peso Bruto', nota.transp_peso_b != null ? Number(nota.transp_peso_b).toLocaleString('pt-BR', { minimumFractionDigits: 3 }) : null],
                    ['Peso Líquido', nota.transp_peso_l != null ? Number(nota.transp_peso_l).toLocaleString('pt-BR', { minimumFractionDigits: 3 }) : null],
                  ].map(([label, value], idx) => (
                    <div key={idx} className="bg-white px-2 py-1.5">
                      <div className="text-[9px] text-slate-400 uppercase leading-tight">{label}</div>
                      <div className="text-xs font-semibold text-slate-800">{value || '-'}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <button
            onClick={() => setShowCTes(!showCTes)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-white hover:bg-slate-50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-teal-500" />
              <span className="text-sm font-semibold text-slate-700">CT-e Vinculados</span>
              {ctesVinculados && ctesVinculados.length > 0 && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0">{ctesVinculados.length}</Badge>
              )}
            </div>
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showCTes ? 'rotate-180' : ''}`} />
          </button>
          {showCTes && (
            <div className="border-t border-slate-200 px-4 py-3">
              {loadingCTes ? (
                <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-brand" /></div>
              ) : !ctesVinculados || ctesVinculados.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-2">Nenhum CT-e vinculado</p>
              ) : (
                <div className="space-y-1">
                  {ctesVinculados.map((cte) => (
                    <div key={cte.id} className="grid grid-cols-3 sm:grid-cols-6 gap-px bg-slate-200 rounded overflow-hidden">
                      {[
                        ['Número', cte.numero != null ? String(cte.numero) : '-'],
                        ['Data', formatDate(cte.dh_emi)],
                        ['Emitente', cte.emit_nome || '-', 2],
                        ['Valor Frete', formatBRL(cte.v_total_prestacao)],
                      ].map(([label, value, span], idx) => (
                        <div key={idx} className="bg-white px-2 py-1.5" style={span === 2 ? { gridColumn: 'span 2' } : {}}>
                          <div className="text-[9px] text-slate-400 uppercase leading-tight">{label}</div>
                          <div className="text-xs font-semibold text-slate-800">{value}</div>
                        </div>
                      ))}
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="bg-white px-2 py-1.5 col-span-3 sm:col-span-6">
                              <div className="text-[9px] text-slate-400 uppercase leading-tight">Chave de Acesso</div>
                              <div className="text-xs font-mono text-slate-600 truncate">{cte.chave_acesso || '-'}</div>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="max-w-md">
                            <p className="font-mono text-xs break-all">{cte.chave_acesso || '-'}</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <button
            onClick={() => setShowInfoAdic(!showInfoAdic)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-white hover:bg-slate-50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-violet-500" />
              <span className="text-sm font-semibold text-slate-700">Dados Adicionais</span>
            </div>
            <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${showInfoAdic ? 'rotate-180' : ''}`} />
          </button>
          {showInfoAdic && (
            <div className="border-t border-slate-200 px-4 py-3">
              <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1">Informações Complementares</div>
              <p className="text-xs text-slate-600 whitespace-pre-wrap break-words leading-relaxed">{nota.inf_cpl || 'Sem informações adicionais.'}</p>
            </div>
          )}
        </div>
      </div>

      <Separator />

      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-slate-500" />
            <h4 className="text-sm font-semibold text-slate-700">Itens</h4>
          </div>
          {nota.classificacao === 'entrada' && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleReprocessarItens}
              disabled={reprocessing}
              className="border-slate-300 text-xs"
            >
              {reprocessing ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <ArrowUpDown className="w-3.5 h-3.5 mr-1.5" />}
              Reprocessar Itens
            </Button>
          )}
        </div>
        {loadingItens ? (
          <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-brand" /></div>
        ) : !itens || itens.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhum item encontrado</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" />
                  <TableHead>Nº</TableHead>
                  <TableHead>Código</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>NCM</TableHead>
                  <TableHead>CFOP</TableHead>
                  <TableHead className="text-right">Qtd</TableHead>
                  <TableHead>Unid</TableHead>
                  <TableHead className="text-right">Vl. Unit.</TableHead>
                  <TableHead className="text-right">ST</TableHead>
                  <TableHead className="text-right">IPI</TableHead>
                  <TableHead className="text-right">Frete Rat.</TableHead>
                  <TableHead className="text-right">Desc. Rat.</TableHead>
                  <TableHead className="text-right">{nota.classificacao === 'entrada' ? 'Custo Final' : 'Valor Final'}</TableHead>
                  <TableHead className="text-right">Vl. Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.map((item, i) => (
                  <React.Fragment key={i}>
                    <TableRow
                      className="cursor-pointer hover:bg-slate-100"
                      onClick={() => setExpandedItemIdx(expandedItemIdx === i ? null : i)}
                    >
                      <TableCell className="px-2">
                        {expandedItemIdx === i ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </TableCell>
                      <TableCell>{item.n_item || i + 1}</TableCell>
                      <TableCell className="text-xs text-slate-500"><EditableCProd item={item} /></TableCell>
                      <TableCell>
                        {item.vinculo_sku ? (
                          <Badge variant="outline" className={`text-xs font-medium ${item.vinculo_produto_tipo === 'KIT' ? 'border-purple-300 bg-purple-50 text-purple-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>
                            {item.vinculo_sku}
                          </Badge>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">{item.x_prod || '-'}</TableCell>
                      <TableCell>{item.ncm || '-'}</TableCell>
                      <TableCell>{item.cfop || '-'}</TableCell>
                      <TableCell className="text-right">
                        {(() => {
                          const fator = Number(item.vinculo_fator) || 1;
                          const tipo = item.vinculo_fator_tipo || 'multiplicar';
                          if (fator <= 1) return item.q_com || '-';
                          const qOrig = Number(item.q_com);
                          let qConv;
                          if (item.q_com_convertida != null) {
                            qConv = Number(item.q_com_convertida);
                          } else {
                            qConv = tipo === 'multiplicar' ? qOrig * fator : qOrig / fator;
                          }
                          const isMultiplicar = tipo === 'multiplicar';
                          return (
                            <div>
                              <div className="font-semibold text-slate-900">{qConv.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 4 })}</div>
                              <div className={`text-[10px] ${isMultiplicar ? 'text-emerald-500' : 'text-blue-500'}`}>
                                {qOrig} {isMultiplicar ? '×' : '÷'} {fator.toLocaleString('pt-BR')}
                              </div>
                            </div>
                          );
                        })()}
                      </TableCell>
                      <TableCell>{item.u_com || '-'}</TableCell>
                      <TableCell className="text-right">
                        {(() => {
                          const fator = Number(item.vinculo_fator) || 1;
                          const tipo = item.vinculo_fator_tipo || 'multiplicar';
                          if (fator <= 1) return formatBRL(item.v_un_com);
                          const vOrig = Number(item.v_un_com);
                          let vConv;
                          if (item.v_un_com_convertido != null) {
                            vConv = Number(item.v_un_com_convertido);
                          } else {
                            vConv = tipo === 'multiplicar' ? vOrig / fator : vOrig * fator;
                          }
                          const isMultiplicar = tipo === 'multiplicar';
                          return (
                            <div>
                              <div className="font-semibold text-slate-900">{formatBRL(vConv)}</div>
                              <div className={`text-[10px] ${isMultiplicar ? 'text-emerald-500' : 'text-blue-500'}`}>
                                {formatBRL(vOrig)} {isMultiplicar ? '÷' : '×'} {fator.toLocaleString('pt-BR')}
                              </div>
                            </div>
                          );
                        })()}
                      </TableCell>
                      {(() => {
                        const fator = Number(item.vinculo_fator) || 1;
                        const tipo = item.vinculo_fator_tipo || 'multiplicar';
                        const qOrig = Number(item.q_com) || 1;
                        let qConv;
                        if (item.q_com_convertida != null) {
                          qConv = Number(item.q_com_convertida);
                        } else {
                          qConv = fator <= 1 ? qOrig : (tipo === 'multiplicar' ? qOrig * fator : qOrig / fator);
                        }
                        const qDiv = qConv || 1;
                        let vUnConv;
                        if (item.v_un_com_convertido != null) {
                          vUnConv = Number(item.v_un_com_convertido);
                        } else {
                          vUnConv = fator <= 1 ? Number(item.v_un_com) : (tipo === 'multiplicar' ? Number(item.v_un_com) / fator : Number(item.v_un_com) * fator);
                        }
                        const stTotal = item.icms_vst && Number(item.icms_vst) > 0 ? Number(item.icms_vst) : 0;
                        const ipiTotal = item.ipi_vipi && Number(item.ipi_vipi) > 0 ? Number(item.ipi_vipi) : 0;
                        const stOrigUn = stTotal / qOrig;
                        const ipiOrigUn = ipiTotal / qOrig;
                        const stUn = stTotal / qDiv;
                        const ipiUn = ipiTotal / qDiv;
                        const totalVProd = Number(nota?.total_vprod) || 0;
                        const proporcao = totalVProd > 0 ? Number(item.v_prod || 0) / totalVProd : 0;
                        const freteRateado = Number(item.v_frete) || (Number(nota?.total_vfrete) > 0 ? proporcao * Number(nota.total_vfrete) : 0);
                        const descontoRateado = Number(item.v_desc) || (Number(nota?.total_vdesc) > 0 ? proporcao * Number(nota.total_vdesc) : 0);
                        const custoFinalUn = vUnConv + stUn + ipiUn + (freteRateado / qDiv) - (descontoRateado / qDiv);
                        const hasFator = fator > 1;
                        const isMultiplicar = tipo === 'multiplicar';
                        const convColor = isMultiplicar ? 'text-emerald-500' : 'text-blue-500';
                        return (
                          <>
                            <TableCell className="text-right text-xs text-slate-500">
                              {stTotal > 0 ? (
                                <div>
                                  <div className="font-semibold text-slate-900">{formatBRL(stUn)}</div>
                                  {hasFator && (
                                    <div className={`text-[10px] ${convColor}`}>
                                      {formatBRL(stOrigUn)} {isMultiplicar ? '÷' : '×'} {fator.toLocaleString('pt-BR')}
                                    </div>
                                  )}
                                </div>
                              ) : '-'}
                            </TableCell>
                            <TableCell className="text-right text-xs text-slate-500">
                              {ipiTotal > 0 ? (
                                <div>
                                  <div className="font-semibold text-slate-900">{formatBRL(ipiUn)}</div>
                                  {hasFator && (
                                    <div className={`text-[10px] ${convColor}`}>
                                      {formatBRL(ipiOrigUn)} {isMultiplicar ? '÷' : '×'} {fator.toLocaleString('pt-BR')}
                                    </div>
                                  )}
                                </div>
                              ) : '-'}
                            </TableCell>
                            <TableCell className="text-right text-xs text-slate-500">
                              {freteRateado > 0 ? formatBRL(freteRateado / qDiv) : '-'}
                            </TableCell>
                            <TableCell className="text-right text-xs text-slate-500">
                              {descontoRateado > 0 ? <span className="text-red-600">-{formatBRL(descontoRateado / qDiv)}</span> : '-'}
                            </TableCell>
                            <TableCell className="text-right">
                              <div>
                                <div className="font-semibold text-slate-900">{formatBRL(custoFinalUn)}</div>
                                {hasFator && (
                                  <div className={`text-[10px] ${convColor}`}>
                                    {formatBRL((Number(item.v_un_com) || 0) + stOrigUn + ipiOrigUn)} {isMultiplicar ? '÷' : '×'} {fator.toLocaleString('pt-BR')}
                                  </div>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {formatBRL(custoFinalUn * qConv)}
                            </TableCell>
                          </>
                        );
                      })()}
                    </TableRow>
                    {expandedItemIdx === i && (
                      <TableRow>
                        <TableCell colSpan={17} className="p-0">
                          <div className="bg-slate-50 border-t border-b border-slate-200 px-4 py-3 space-y-3">
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-2">
                              <div className="col-span-full">
                                <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Dados do Produto</span>
                              </div>
                              {item.c_ean && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">EAN</div>
                                  <div className="text-xs text-slate-700">{item.c_ean}</div>
                                </div>
                              )}
                              {item.c_ean_trib && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">EAN Tributário</div>
                                  <div className="text-xs text-slate-700">{item.c_ean_trib}</div>
                                </div>
                              )}
                              {item.u_trib && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">Unid. Tributável</div>
                                  <div className="text-xs text-slate-700">{item.u_trib}</div>
                                </div>
                              )}
                              {hasValue(item.q_trib) && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">Qtd. Tributável</div>
                                  <div className="text-xs text-slate-700">{Number(item.q_trib).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</div>
                                </div>
                              )}
                              {hasValue(item.v_un_trib) && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">Vl. Unit. Trib.</div>
                                  <div className="text-xs text-slate-700">{formatBRL(item.v_un_trib)}</div>
                                </div>
                              )}
                              {item.ind_tot && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">Ind. Total</div>
                                  <div className="text-xs text-slate-700">{item.ind_tot === '1' ? 'Sim' : 'Não'}</div>
                                </div>
                              )}
                              {item.cest && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">CEST</div>
                                  <div className="text-xs text-slate-700">{item.cest}</div>
                                </div>
                              )}
                              {hasValue(item.v_desc) && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">Desconto</div>
                                  <div className="text-xs text-slate-700">{formatBRL(item.v_desc)}</div>
                                </div>
                              )}
                              {hasValue(item.v_frete) && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">Frete</div>
                                  <div className="text-xs text-slate-700">{formatBRL(item.v_frete)}</div>
                                </div>
                              )}
                              {hasValue(item.v_seg) && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">Seguro</div>
                                  <div className="text-xs text-slate-700">{formatBRL(item.v_seg)}</div>
                                </div>
                              )}
                              {hasValue(item.v_outro) && (
                                <div>
                                  <div className="text-[10px] text-slate-400 uppercase">Outras Desp.</div>
                                  <div className="text-xs text-slate-700">{formatBRL(item.v_outro)}</div>
                                </div>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                              <div className="bg-white rounded border border-slate-200 p-3">
                                <div className="text-xs font-semibold text-blue-600 uppercase tracking-wide mb-2">ICMS</div>
                                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                                  {item.icms_orig !== null && item.icms_orig !== undefined && (
                                    <>
                                      <span className="text-xs text-slate-400">Origem</span>
                                      <span className="text-sm text-slate-700">{item.icms_orig}</span>
                                    </>
                                  )}
                                  {item.icms_cst && (
                                    <>
                                      <span className="text-xs text-slate-400">CST</span>
                                      <span className="text-sm text-slate-700">{item.icms_cst}</span>
                                    </>
                                  )}
                                  {item.icms_mod_bc && (
                                    <>
                                      <span className="text-xs text-slate-400">Mod. BC</span>
                                      <span className="text-sm text-slate-700">{item.icms_mod_bc}</span>
                                    </>
                                  )}
                                  {hasValue(item.icms_vbc) && (
                                    <>
                                      <span className="text-xs text-slate-400">Base Cálculo</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.icms_vbc)}</span>
                                    </>
                                  )}
                                  {hasValue(item.icms_picms) && (
                                    <>
                                      <span className="text-xs text-slate-400">Alíquota</span>
                                      <span className="text-sm text-slate-700">{formatPercent(item.icms_picms)}</span>
                                    </>
                                  )}
                                  {hasValue(item.icms_vicms) && (
                                    <>
                                      <span className="text-xs text-slate-400">Valor</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.icms_vicms)} <span className="text-xs text-slate-400">({formatBRL(Number(item.icms_vicms) / (Number(item.q_com) || 1))}/un)</span></span>
                                    </>
                                  )}
                                  {hasValue(item.icms_pred_bc) && (
                                    <>
                                      <span className="text-xs text-slate-400">% Red. BC</span>
                                      <span className="text-sm text-slate-700">{formatPercent(item.icms_pred_bc)}</span>
                                    </>
                                  )}
                                  {hasValue(item.icms_vicms_deson) && (
                                    <>
                                      <span className="text-xs text-slate-400">ICMS Deson.</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.icms_vicms_deson)}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="bg-white rounded border border-slate-200 p-3">
                                <div className="text-xs font-semibold text-teal-600 uppercase tracking-wide mb-2">ICMS ST</div>
                                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                                  {hasValue(item.icms_pmvast) && (
                                    <>
                                      <span className="text-xs text-slate-400">MVA ST %</span>
                                      <span className="text-sm text-slate-700">{formatPercent(item.icms_pmvast)}</span>
                                    </>
                                  )}
                                  {item.icms_mod_bcst && (
                                    <>
                                      <span className="text-xs text-slate-400">Mod. BC ST</span>
                                      <span className="text-sm text-slate-700">{item.icms_mod_bcst}</span>
                                    </>
                                  )}
                                  {hasValue(item.icms_pred_bcst) && (
                                    <>
                                      <span className="text-xs text-slate-400">% Red. BC ST</span>
                                      <span className="text-sm text-slate-700">{formatPercent(item.icms_pred_bcst)}</span>
                                    </>
                                  )}
                                  {hasValue(item.icms_vbcst) && (
                                    <>
                                      <span className="text-xs text-slate-400">BC ST</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.icms_vbcst)}</span>
                                    </>
                                  )}
                                  {hasValue(item.icms_pst) && (
                                    <>
                                      <span className="text-xs text-slate-400">Alíq. ST</span>
                                      <span className="text-sm text-slate-700">{formatPercent(item.icms_pst)}</span>
                                    </>
                                  )}
                                  {hasValue(item.icms_vst) && (
                                    <>
                                      <span className="text-xs text-slate-400">Valor ST</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.icms_vst)} <span className="text-xs text-slate-400">({formatBRL(Number(item.icms_vst) / (Number(item.q_com) || 1))}/un)</span></span>
                                    </>
                                  )}
                                  {!hasValue(item.icms_pmvast) && !item.icms_mod_bcst && !hasValue(item.icms_vbcst) && !hasValue(item.icms_pst) && !hasValue(item.icms_vst) && (
                                    <span className="text-xs text-slate-400 col-span-2">Sem ICMS ST</span>
                                  )}
                                </div>
                              </div>

                              <div className="bg-white rounded border border-slate-200 p-3">
                                <div className="text-xs font-semibold text-purple-600 uppercase tracking-wide mb-2">IPI</div>
                                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                                  {item.ipi_c_enq && (
                                    <>
                                      <span className="text-xs text-slate-400">Cód. Enquadr.</span>
                                      <span className="text-sm text-slate-700">{item.ipi_c_enq}</span>
                                    </>
                                  )}
                                  {item.ipi_cst && (
                                    <>
                                      <span className="text-xs text-slate-400">CST</span>
                                      <span className="text-sm text-slate-700">{item.ipi_cst}</span>
                                    </>
                                  )}
                                  {hasValue(item.ipi_vbc) && (
                                    <>
                                      <span className="text-xs text-slate-400">Base Cálculo</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.ipi_vbc)}</span>
                                    </>
                                  )}
                                  {hasValue(item.ipi_pipi) && (
                                    <>
                                      <span className="text-xs text-slate-400">Alíquota</span>
                                      <span className="text-sm text-slate-700">{formatPercent(item.ipi_pipi)}</span>
                                    </>
                                  )}
                                  {hasValue(item.ipi_vipi) && (
                                    <>
                                      <span className="text-xs text-slate-400">Valor</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.ipi_vipi)} <span className="text-xs text-slate-400">({formatBRL(Number(item.ipi_vipi) / (Number(item.q_com) || 1))}/un)</span></span>
                                    </>
                                  )}
                                  {!item.ipi_c_enq && !item.ipi_cst && !hasValue(item.ipi_vbc) && !hasValue(item.ipi_pipi) && !hasValue(item.ipi_vipi) && (
                                    <span className="text-xs text-slate-300 col-span-2">Sem dados</span>
                                  )}
                                </div>
                              </div>

                              <div className="bg-white rounded border border-slate-200 p-3">
                                <div className="text-xs font-semibold text-emerald-600 uppercase tracking-wide mb-2">PIS / COFINS</div>
                                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                                  {item.pis_cst && (
                                    <>
                                      <span className="text-xs text-slate-400">PIS CST</span>
                                      <span className="text-sm text-slate-700">{item.pis_cst}</span>
                                    </>
                                  )}
                                  {item.cofins_cst && (
                                    <>
                                      <span className="text-xs text-slate-400">COFINS CST</span>
                                      <span className="text-sm text-slate-700">{item.cofins_cst}</span>
                                    </>
                                  )}
                                  {hasValue(item.pis_vbc) && (
                                    <>
                                      <span className="text-xs text-slate-400">PIS BC</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.pis_vbc)}</span>
                                    </>
                                  )}
                                  {hasValue(item.pis_ppis) && (
                                    <>
                                      <span className="text-xs text-slate-400">PIS %</span>
                                      <span className="text-sm text-slate-700">{formatPercent(item.pis_ppis)}</span>
                                    </>
                                  )}
                                  {hasValue(item.pis_vpis) && (
                                    <>
                                      <span className="text-xs text-slate-400">PIS Valor</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.pis_vpis)} <span className="text-xs text-slate-400">({formatBRL(Number(item.pis_vpis) / (Number(item.q_com) || 1))}/un)</span></span>
                                    </>
                                  )}
                                  {hasValue(item.cofins_vbc) && (
                                    <>
                                      <span className="text-xs text-slate-400">COFINS BC</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.cofins_vbc)}</span>
                                    </>
                                  )}
                                  {hasValue(item.cofins_pcofins) && (
                                    <>
                                      <span className="text-xs text-slate-400">COFINS %</span>
                                      <span className="text-sm text-slate-700">{formatPercent(item.cofins_pcofins)}</span>
                                    </>
                                  )}
                                  {hasValue(item.cofins_vcofins) && (
                                    <>
                                      <span className="text-xs text-slate-400">COFINS Valor</span>
                                      <span className="text-sm text-slate-700">{formatBRL(item.cofins_vcofins)} <span className="text-xs text-slate-400">({formatBRL(Number(item.cofins_vcofins) / (Number(item.q_com) || 1))}/un)</span></span>
                                    </>
                                  )}
                                  {!item.pis_cst && !item.cofins_cst && !hasValue(item.pis_vbc) && !hasValue(item.cofins_vbc) && (
                                    <span className="text-xs text-slate-300 col-span-2">Sem dados</span>
                                  )}
                                </div>
                              </div>

                              {(item.ibscbs_cst || item.ibscbs_c_class_trib || hasValue(item.ibscbs_vbc) || hasValue(item.ibscbs_vibs) || hasValue(item.ibscbs_vcbs)) && (
                                <div className="bg-white rounded border border-slate-200 p-3">
                                  <div className="text-xs font-semibold text-orange-600 uppercase tracking-wide mb-2">IBS/CBS</div>
                                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                                    {item.ibscbs_cst && (
                                      <>
                                        <span className="text-[10px] text-slate-400">CST</span>
                                        <span className="text-xs text-slate-700">{item.ibscbs_cst}</span>
                                      </>
                                    )}
                                    {item.ibscbs_c_class_trib && (
                                      <>
                                        <span className="text-[10px] text-slate-400">Class. Trib.</span>
                                        <span className="text-xs text-slate-700">{item.ibscbs_c_class_trib}</span>
                                      </>
                                    )}
                                    {hasValue(item.ibscbs_vbc) && (
                                      <>
                                        <span className="text-[10px] text-slate-400">Base Cálculo</span>
                                        <span className="text-xs text-slate-700">{formatBRL(item.ibscbs_vbc)}</span>
                                      </>
                                    )}
                                    {hasValue(item.ibscbs_pibs_uf) && (
                                      <>
                                        <span className="text-[10px] text-slate-400">IBS UF %</span>
                                        <span className="text-xs text-slate-700">{formatPercent(item.ibscbs_pibs_uf)}</span>
                                      </>
                                    )}
                                    {hasValue(item.ibscbs_vibs_uf) && (
                                      <>
                                        <span className="text-[10px] text-slate-400">IBS UF Valor</span>
                                        <span className="text-xs text-slate-700">{formatBRL(item.ibscbs_vibs_uf)}</span>
                                      </>
                                    )}
                                    {hasValue(item.ibscbs_pibs_mun) && (
                                      <>
                                        <span className="text-[10px] text-slate-400">IBS Mun %</span>
                                        <span className="text-xs text-slate-700">{formatPercent(item.ibscbs_pibs_mun)}</span>
                                      </>
                                    )}
                                    {hasValue(item.ibscbs_vibs_mun) && (
                                      <>
                                        <span className="text-[10px] text-slate-400">IBS Mun Valor</span>
                                        <span className="text-xs text-slate-700">{formatBRL(item.ibscbs_vibs_mun)}</span>
                                      </>
                                    )}
                                    {hasValue(item.ibscbs_vibs) && (
                                      <>
                                        <span className="text-[10px] text-slate-400">IBS Total</span>
                                        <span className="text-xs text-slate-700">{formatBRL(item.ibscbs_vibs)}</span>
                                      </>
                                    )}
                                    {hasValue(item.ibscbs_pcbs) && (
                                      <>
                                        <span className="text-[10px] text-slate-400">CBS %</span>
                                        <span className="text-xs text-slate-700">{formatPercent(item.ibscbs_pcbs)}</span>
                                      </>
                                    )}
                                    {hasValue(item.ibscbs_vcbs) && (
                                      <>
                                        <span className="text-[10px] text-slate-400">CBS Valor</span>
                                        <span className="text-xs text-slate-700">{formatBRL(item.ibscbs_vcbs)}</span>
                                      </>
                                    )}
                                    {hasValue(item.ibscbs_vcred_pres) && (
                                      <>
                                        <span className="text-[10px] text-slate-400">Créd. Presente</span>
                                        <span className="text-xs text-slate-700">{formatBRL(item.ibscbs_vcred_pres)}</span>
                                      </>
                                    )}
                                    {hasValue(item.ibscbs_vcred_pres_cond_sus) && (
                                      <>
                                        <span className="text-[10px] text-slate-400">Créd. Pres. Cond. Susp.</span>
                                        <span className="text-xs text-slate-700">{formatBRL(item.ibscbs_vcred_pres_cond_sus)}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

    </motion.div>
  );
}
