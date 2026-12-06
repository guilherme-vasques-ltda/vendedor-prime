import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2, Lock, Unlock, ChevronDown, ChevronRight } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';

export default function EstoqueFechamentos() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [closingPeriodo, setClosingPeriodo] = useState(null);
  const [savingCmvCategoria, setSavingCmvCategoria] = useState(false);
  const [expandedPeriodo, setExpandedPeriodo] = useState(null);

  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

  const { data: fechamentosData, isLoading: isLoadingFechamentos } = useQuery({
    queryKey: ['estoque-fechamentos', empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada) return [];
      const res = await fetch(`/api/estoque/fechamentos?empresa_id=${empresaSelecionada.id}`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!empresaSelecionada
  });

  const fechamentos = fechamentosData || [];

  const { data: depositosBreakdown, isLoading: isLoadingDepositos } = useQuery({
    queryKey: ['estoque-fechamentos-depositos', empresaSelecionada?.id, expandedPeriodo],
    queryFn: async () => {
      if (!empresaSelecionada || !expandedPeriodo) return [];
      const res = await fetch(`/api/estoque/fechamentos/depositos?empresa_id=${empresaSelecionada.id}&periodo=${expandedPeriodo}`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!empresaSelecionada && !!expandedPeriodo
  });

  const { data: categoriaCmvData } = useQuery({
    queryKey: ['categoria-cmv', empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada) return null;
      return base44.functions.invoke('getCategoriaCmv', { empresaId: empresaSelecionada.id });
    },
    enabled: !!empresaSelecionada
  });

  const { data: categoriasSaida = [] } = useQuery({
    queryKey: ['categorias-saida', empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada) return [];
      const res = await fetch(`/api/entities/Categoria?empresa_id=${empresaSelecionada.id}`, { credentials: 'include' });
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data.data || []);
      return list.filter(c => c.tipo === 'saida' || !c.tipo);
    },
    enabled: !!empresaSelecionada
  });

  const handleSaveCategoriaCmv = async (categoriaId) => {
    try {
      setSavingCmvCategoria(true);
      await base44.functions.invoke('setCategoriaCmv', { empresaId: empresaSelecionada.id, categoriaCmvId: categoriaId === 'none' ? null : categoriaId });
      queryClient.invalidateQueries({ queryKey: ['categoria-cmv'] });
      toast.success('Categoria CMV atualizada');
    } catch (err) {
      toast.error(err.data?.error || 'Erro ao salvar');
    } finally {
      setSavingCmvCategoria(false);
    }
  };

  const handleFecharPeriodo = async (periodo) => {
    try {
      setClosingPeriodo(periodo);
      const result = await base44.functions.invoke('fecharPeriodoEstoque', { empresaId: empresaSelecionada.id, periodo });
      const cmvMsg = result.lancamentoCmvCriado ? ` | CMV ${formatCurrency(result.cmv)} lançado no DRE` : '';
      const fatMsg = result.data?.faturamento ? ` | Faturamento ${formatCurrency(result.data.faturamento)}` : '';
      toast.success(`Período ${periodo} fechado com sucesso${fatMsg}${cmvMsg}`);
      queryClient.invalidateQueries({ queryKey: ['estoque-fechamentos'] });
    } catch (err) {
      toast.error(err.data?.error || 'Erro ao fechar período');
    } finally {
      setClosingPeriodo(null);
    }
  };

  const handleReabrirPeriodo = async (periodo) => {
    try {
      setClosingPeriodo(periodo);
      await base44.functions.invoke('reabrirPeriodoEstoque', { empresaId: empresaSelecionada.id, periodo });
      toast.success(`Período ${periodo} reaberto com sucesso`);
      queryClient.invalidateQueries({ queryKey: ['estoque-fechamentos'] });
    } catch (err) {
      toast.error(err.data?.error || 'Erro ao reabrir período');
    } finally {
      setClosingPeriodo(null);
    }
  };

  const generatePeriodos = () => {
    const periodos = [];
    const now = new Date();
    const start = new Date(2023, 2, 1);
    const d = new Date(now.getFullYear(), now.getMonth(), 1);
    while (d >= start) {
      periodos.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      d.setMonth(d.getMonth() - 1);
    }
    return periodos;
  };

  const formatPeriodo = (periodo) => {
    const [year, month] = periodo.split('-');
    const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    return `${meses[parseInt(month) - 1]} ${year}`;
  };

  const toggleExpand = (periodo) => {
    setExpandedPeriodo(prev => prev === periodo ? null : periodo);
  };

  if (isLoadingFechamentos) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  const depositos = depositosBreakdown || [];
  const depositosConsidera = depositos.filter(d => d.considera_fechamento !== false);
  const totalConsidera = {
    estoque_inicial: depositosConsidera.reduce((s, d) => s + (d.estoque_inicial || 0), 0),
    compras_periodo: depositosConsidera.reduce((s, d) => s + (d.compras_periodo || 0), 0),
    transf_entrada_periodo: depositosConsidera.reduce((s, d) => s + (d.transf_entrada_periodo || 0), 0),
    transf_saida_periodo: depositosConsidera.reduce((s, d) => s + (d.transf_saida_periodo || 0), 0),
    estoque_final: depositosConsidera.reduce((s, d) => s + (d.estoque_final || 0), 0),
    cmv: depositosConsidera.reduce((s, d) => s + (d.cmv || 0), 0),
  };
  const totalGeral = {
    estoque_inicial: depositos.reduce((s, d) => s + (d.estoque_inicial || 0), 0),
    compras_periodo: depositos.reduce((s, d) => s + (d.compras_periodo || 0), 0),
    transf_entrada_periodo: depositos.reduce((s, d) => s + (d.transf_entrada_periodo || 0), 0),
    transf_saida_periodo: depositos.reduce((s, d) => s + (d.transf_saida_periodo || 0), 0),
    estoque_final: depositos.reduce((s, d) => s + (d.estoque_final || 0), 0),
    cmv: depositos.reduce((s, d) => s + (d.cmv || 0), 0),
  };

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Fechamentos de Estoque</h1>
        <p className="text-slate-500">Controle de períodos e cálculo de CMV</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configuração CMV → DRE</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <label className="text-sm text-slate-500 min-w-[180px]">Categoria do DRE para CMV:</label>
            <Select
              value={categoriaCmvData?.data?.categoria_cmv_id || 'none'}
              onValueChange={handleSaveCategoriaCmv}
              disabled={savingCmvCategoria}
            >
              <SelectTrigger className="max-w-sm">
                <SelectValue placeholder="Selecionar categoria..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Não configurado</SelectItem>
                {categoriasSaida.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {!categoriaCmvData?.data?.categoria_cmv_id && (
            <p className="text-xs text-amber-600 mt-2">Configure a categoria para que o CMV calculado no fechamento seja lançado automaticamente no DRE.</p>
          )}
          {categoriaCmvData?.data?.categoria_cmv_id && (
            <p className="text-xs text-emerald-600 mt-2">Ao fechar um período, o valor do CMV será lançado automaticamente como despesa na categoria selecionada.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle className="text-base">Controle de Períodos e CMV</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {generatePeriodos().map(periodo => {
              const fechamento = fechamentos.find(f => f.periodo === periodo);
              const isFechado = fechamento?.status === 'fechado';
              const hasCmv = isFechado && fechamento?.cmv !== null && fechamento?.cmv !== undefined;
              const isExpanded = expandedPeriodo === periodo;
              return (
                <div key={periodo} className="border rounded-lg">
                  <div className="flex items-center justify-between py-2 px-3">
                    <div
                      className="flex items-center gap-3 cursor-pointer flex-1"
                      onClick={() => toggleExpand(periodo)}
                    >
                      {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                      <Badge variant={isFechado ? 'default' : 'outline'} className={isFechado ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}>
                        {isFechado ? 'Fechado' : 'Aberto'}
                      </Badge>
                      <span className="font-medium">{formatPeriodo(periodo)}</span>
                      {hasCmv && (
                        <>
                          {fechamento.faturamento > 0 && (
                            <span className="text-sm font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                              Faturamento: {formatCurrency(fechamento.faturamento)}
                            </span>
                          )}
                          <span className="text-sm font-semibold text-orange-700 bg-orange-50 px-2 py-0.5 rounded">
                            CMV: {formatCurrency(fechamento.cmv)}
                          </span>
                          <span className="text-sm font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                            Est. Final: {formatCurrency(fechamento.estoque_final)}
                          </span>
                        </>
                      )}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={closingPeriodo === periodo}
                      onClick={(e) => {
                        e.stopPropagation();
                        isFechado ? handleReabrirPeriodo(periodo) : handleFecharPeriodo(periodo);
                      }}
                      className="gap-1"
                    >
                      {closingPeriodo === periodo ? <Loader2 className="w-3 h-3 animate-spin" /> : isFechado ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                      {isFechado ? 'Reabrir' : 'Fechar'}
                    </Button>
                  </div>
                  {hasCmv && !isExpanded && (
                    <div className="px-3 pb-2 grid grid-cols-4 gap-4 text-xs text-slate-600 border-t pt-2">
                      <div>
                        <span className="text-slate-400">Faturamento (Saídas):</span>{' '}
                        <span className="font-medium text-emerald-700">{formatCurrency(fechamento.faturamento)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Est. Inicial:</span>{' '}
                        <span className="font-medium">{formatCurrency(fechamento.estoque_inicial)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Compras:</span>{' '}
                        <span className="font-medium">{formatCurrency(fechamento.compras_periodo)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Est. Final:</span>{' '}
                        <span className="font-medium">{formatCurrency(fechamento.estoque_final)}</span>
                      </div>
                    </div>
                  )}
                  {isExpanded && (
                    <div className="border-t px-3 pb-3 pt-2">
                      {isLoadingDepositos ? (
                        <div className="flex items-center justify-center py-4">
                          <Loader2 className="w-5 h-5 animate-spin text-brand" />
                        </div>
                      ) : depositos.length === 0 ? (
                        <p className="text-sm text-slate-400 py-3 text-center">Nenhum depósito encontrado para este período.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b text-xs text-slate-500">
                                <th className="text-left py-1.5 pr-3 font-medium">Depósito</th>
                                <th className="text-center py-1.5 px-2 font-medium">Fechamento</th>
                                <th className="text-right py-1.5 px-2 font-medium">Est. Inicial</th>
                                <th className="text-right py-1.5 px-2 font-medium">Compras</th>
                                <th className="text-right py-1.5 px-2 font-medium">Transf. Ent.</th>
                                <th className="text-right py-1.5 px-2 font-medium">Transf. Saí.</th>
                                <th className="text-right py-1.5 px-2 font-medium">Est. Final</th>
                                <th className="text-right py-1.5 pl-2 font-medium">CMV</th>
                              </tr>
                            </thead>
                            <tbody>
                              {depositos.map((dep, idx) => {
                                const naoConsidera = dep.considera_fechamento === false;
                                return (
                                  <tr
                                    key={dep.deposito_id || idx}
                                    className={`border-b border-slate-100 ${naoConsidera ? 'text-slate-400 italic' : 'text-slate-700'}`}
                                  >
                                    <td className="py-1.5 pr-3">{dep.deposito_nome || dep.nome || '-'}</td>
                                    <td className="py-1.5 px-2 text-center">
                                      {naoConsidera ? (
                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-red-50 text-red-600 border-red-200">Não</Badge>
                                      ) : (
                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-emerald-50 text-emerald-600 border-emerald-200">Sim</Badge>
                                      )}
                                    </td>
                                    <td className="py-1.5 px-2 text-right">{formatCurrency(dep.estoque_inicial)}</td>
                                    <td className="py-1.5 px-2 text-right">{formatCurrency(dep.compras_periodo)}</td>
                                    <td className="py-1.5 px-2 text-right">{formatCurrency(dep.transf_entrada_periodo)}</td>
                                    <td className="py-1.5 px-2 text-right">{formatCurrency(dep.transf_saida_periodo)}</td>
                                    <td className="py-1.5 px-2 text-right">{formatCurrency(dep.estoque_final)}</td>
                                    <td className="py-1.5 pl-2 text-right font-medium">{formatCurrency(dep.cmv)}</td>
                                  </tr>
                                );
                              })}
                              <tr className="border-t-2 border-slate-300 font-semibold text-slate-800">
                                <td className="py-1.5 pr-3">TOTAL (considera)</td>
                                <td className="py-1.5 px-2"></td>
                                <td className="py-1.5 px-2 text-right">{formatCurrency(totalConsidera.estoque_inicial)}</td>
                                <td className="py-1.5 px-2 text-right">{formatCurrency(totalConsidera.compras_periodo)}</td>
                                <td className="py-1.5 px-2 text-right">{formatCurrency(totalConsidera.transf_entrada_periodo)}</td>
                                <td className="py-1.5 px-2 text-right">{formatCurrency(totalConsidera.transf_saida_periodo)}</td>
                                <td className="py-1.5 px-2 text-right">{formatCurrency(totalConsidera.estoque_final)}</td>
                                <td className="py-1.5 pl-2 text-right">{formatCurrency(totalConsidera.cmv)}</td>
                              </tr>
                              <tr className="font-medium text-slate-500">
                                <td className="py-1.5 pr-3">Total Geral</td>
                                <td className="py-1.5 px-2"></td>
                                <td className="py-1.5 px-2 text-right">{formatCurrency(totalGeral.estoque_inicial)}</td>
                                <td className="py-1.5 px-2 text-right">{formatCurrency(totalGeral.compras_periodo)}</td>
                                <td className="py-1.5 px-2 text-right">{formatCurrency(totalGeral.transf_entrada_periodo)}</td>
                                <td className="py-1.5 px-2 text-right">{formatCurrency(totalGeral.transf_saida_periodo)}</td>
                                <td className="py-1.5 px-2 text-right">{formatCurrency(totalGeral.estoque_final)}</td>
                                <td className="py-1.5 pl-2 text-right">{formatCurrency(totalGeral.cmv)}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}