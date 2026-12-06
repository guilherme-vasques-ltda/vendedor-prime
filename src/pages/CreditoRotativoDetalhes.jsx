import React, { useState, useMemo } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ArrowLeft, Plus, Upload, Download, Loader2, Edit, TrendingUp, TrendingDown, Filter, Pencil, Trash2, DollarSign, CheckCircle2, Clock } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import * as XLSX from 'xlsx';
import MovimentacaoForm from '@/components/rotativo/MovimentacaoForm';
import ImportMovimentacoesDialog from '@/components/rotativo/ImportMovimentacoesDialog';
import CreditoRotativoForm from '@/components/rotativo/CreditoRotativoForm';
import EditMovimentacaoDialog from '@/components/rotativo/EditMovimentacaoDialog';
import DeleteMovimentacaoDialog from '@/components/rotativo/DeleteMovimentacaoDialog';
import PagarMovimentacaoDialog from '@/components/rotativo/PagarMovimentacaoDialog';
import { formatCurrency, ROTATIVO_TIPO_LABELS as tipoLabels, ROTATIVO_SITUACAO_CONFIG as situacaoConfig, ROTATIVO_CHARGE_TYPES as chargeTypes } from '@/utils/financeConstants';

export default function CreditoRotativoDetalhes() {
  const urlParams = new URLSearchParams(window.location.search);
  const creditoId = urlParams.get('id');
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();

  const [showMovForm, setShowMovForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [filterMonth, setFilterMonth] = useState('all');
  const [editingMov, setEditingMov] = useState(null);
  const [deletingMov, setDeletingMov] = useState(null);
  const [payingMov, setPayingMov] = useState(null);

  const { data: credito, isLoading } = useQuery({
    queryKey: ['creditoRotativo', creditoId],
    queryFn: async () => {
      const list = await base44.entities.CreditoRotativo.filter({ id: creditoId });
      return list[0] || null;
    },
    enabled: !!creditoId
  });

  const { data: movimentacoes = [], isLoading: loadingMovs } = useQuery({
    queryKey: ['movimentacoesRotativo', creditoId],
    queryFn: () => base44.entities.MovimentacaoRotativo.filter({ credito_rotativo_id: creditoId }),
    enabled: !!creditoId
  });

  const { data: banks = [] } = useQuery({
    queryKey: ['bancos'],
    queryFn: () => base44.entities.Banco.list(),
  });

  const { data: contas = [] } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  // Fetch lancamentos linked to this rotativo to check payment status
  const { data: lancamentosRotativo = [] } = useQuery({
    queryKey: ['lancamentosRotativo', creditoId],
    queryFn: () => base44.entities.Lancamento.filter({ credito_rotativo_id: creditoId }),
    enabled: !!creditoId
  });

  const invalidate = () => {
    queryClient.invalidateQueries(['creditoRotativo', creditoId]);
    queryClient.invalidateQueries(['movimentacoesRotativo', creditoId]);
    queryClient.invalidateQueries(['creditosRotativos']);
    queryClient.invalidateQueries(['lancamentosRotativo', creditoId]);
  };

  const getLancamentoForMov = (mov) => {
    // First try by direct lancamento_id link
    if (mov.lancamento_id) {
      const found = lancamentosRotativo.find(l => l.id === mov.lancamento_id);
      if (found) return found;
    }
    // Fallback: match by value and date for charge types (for older data without lancamento_id)
    if (chargeTypes.includes(mov.tipo)) {
      return lancamentosRotativo.find(l => 
        l.tipo === 'saida' && 
        Math.abs(parseFloat(l.valor) - Math.abs(parseFloat(mov.valor))) < 0.01 &&
        l.data_vencimento === mov.data_movimentacao
      );
    }
    return null;
  };

  // Sort movimentacoes by date
  const sortedMovs = useMemo(() => {
    return [...movimentacoes].sort((a, b) => {
      const dateComp = new Date(a.data_movimentacao) - new Date(b.data_movimentacao);
      if (dateComp !== 0) return dateComp;
      return new Date(a.created_at) - new Date(b.created_at);
    });
  }, [movimentacoes]);

  // Available months
  const availableMonths = useMemo(() => {
    const months = new Set();
    sortedMovs.forEach(m => {
      if (m.data_movimentacao) months.add(m.data_movimentacao.substring(0, 7));
    });
    return Array.from(months).sort();
  }, [sortedMovs]);

  const filteredMovs = filterMonth === 'all' ? sortedMovs : sortedMovs.filter(m => m.data_movimentacao?.startsWith(filterMonth));

  // Summary calculations
  const summary = useMemo(() => {
    const totalLiberado = sortedMovs.filter(m => m.tipo === 'liberacao').reduce((s, m) => s + Math.abs(parseFloat(m.valor) || 0), 0);
    const totalAmortizado = sortedMovs.filter(m => m.tipo === 'amortizacao').reduce((s, m) => s + Math.abs(parseFloat(m.valor) || 0), 0);
    const totalJuros = sortedMovs.filter(m => ['juros', 'correcao_monetaria'].includes(m.tipo)).reduce((s, m) => s + Math.abs(parseFloat(m.valor) || 0), 0);
    const totalIOF = sortedMovs.filter(m => m.tipo === 'iof').reduce((s, m) => s + Math.abs(parseFloat(m.valor) || 0), 0);
    const totalPago = sortedMovs.filter(m => parseFloat(m.valor) < 0).reduce((s, m) => s + Math.abs(parseFloat(m.valor) || 0), 0);
    return { totalLiberado, totalAmortizado, totalJuros, totalPago };
  }, [sortedMovs]);

  // FAF-11: saldo_devedor já inclui juros capitalizados — apenas contabilizar taxas pagas para exibição
  const taxasPagas = useMemo(() => {
    return sortedMovs
      .filter(m => chargeTypes.includes(m.tipo))
      .reduce((s, m) => {
        const lanc = getLancamentoForMov(m);
        return lanc?.status === 'pago' ? s + Math.abs(parseFloat(m.valor) || 0) : s;
      }, 0);
  }, [sortedMovs, lancamentosRotativo]);

  const handleExport = () => {
    const data = sortedMovs.map(m => ({
      'Nº Parcela': m.numero_parcela || '',
      'Data': m.data_movimentacao,
      'Tipo': tipoLabels[m.tipo] || m.tipo,
      'Descrição': m.descricao,
      'Valor (R$)': m.valor,
      'Saldo Devedor (R$)': m.saldo_devedor,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Movimentações');
    XLSX.writeFile(wb, `rotativo_${credito?.numero_titulo || 'export'}.xlsx`);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-6 h-6 animate-spin text-brand" />
      </div>
    );
  }

  if (!credito) {
    return (
      <div className="p-6 text-center">
        <p className="text-slate-500">Crédito rotativo não encontrado</p>
        <Link to={createPageUrl('CreditoRotativo')}>
          <Button variant="outline" className="mt-3"><ArrowLeft className="w-4 h-4 mr-2" /> Voltar</Button>
        </Link>
      </div>
    );
  }

  const banco = banks.find(b => b.id === credito.instituicao_financeira_id);
  const conta = contas.find(c => c.id === credito.conta_id);
  const sit = situacaoConfig[credito.situacao] || situacaoConfig.normal;

  // FAF-11: saldo_devedor já inclui juros capitalizados desde o backend
  const saldoBase = parseFloat(credito.saldo_devedor) || 0;
  const jurosAcumulados = parseFloat(credito.juros_acumulados) || 0;
  const disponivel = (parseFloat(credito.valor_limite) || 0) - saldoBase;
  const percentUsed = credito.valor_limite ? (saldoBase / parseFloat(credito.valor_limite)) * 100 : 0;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to={createPageUrl('CreditoRotativo')}>
            <Button variant="ghost" size="icon"><ArrowLeft className="w-4 h-4" /></Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-slate-900">{credito.descricao || credito.numero_titulo}</h1>
              <Badge variant="outline" className={sit.className}>{sit.label}</Badge>
            </div>
            <p className="text-sm text-slate-500">Título: {credito.numero_titulo}</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => setShowEditForm(true)}>
          <Edit className="w-3.5 h-3.5 mr-2" /> Editar
        </Button>
      </div>

      {/* Info Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card className="border-slate-200">
          <CardContent className="pt-4 pb-4">
            <p className="text-[10px] text-slate-500 uppercase tracking-wide">Limite</p>
            <p className="text-lg font-semibold text-slate-900">{formatCurrency(parseFloat(credito.valor_limite) || 0)}</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardContent className="pt-4 pb-4">
            <p className="text-[10px] text-slate-500 uppercase tracking-wide">Saldo Devedor</p>
            <p className="text-lg font-semibold text-red-600">{formatCurrency(saldoBase)}</p>
            {jurosAcumulados > 0 && (
              <p className="text-[10px] text-slate-400 mt-0.5">
                Capital {formatCurrency(saldoBase - jurosAcumulados)} + Juros {formatCurrency(jurosAcumulados)}
              </p>
            )}
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardContent className="pt-4 pb-4">
            <p className="text-[10px] text-slate-500 uppercase tracking-wide">Disponível</p>
            <p className="text-lg font-semibold text-emerald-600">{formatCurrency(disponivel)}</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardContent className="pt-4 pb-4">
            <p className="text-[10px] text-slate-500 uppercase tracking-wide">Taxas Pagas</p>
            <p className="text-lg font-semibold text-slate-700">{formatCurrency(taxasPagas)}</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardContent className="pt-4 pb-4">
            <p className="text-[10px] text-slate-500 uppercase tracking-wide">Utilização</p>
            <p className="text-lg font-semibold text-slate-900">{percentUsed.toFixed(1)}%</p>
            <div className="w-full bg-slate-100 rounded-full h-1.5 mt-1">
              <div
                className={`h-1.5 rounded-full ${percentUsed > 80 ? 'bg-red-500' : percentUsed > 50 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                style={{ width: `${Math.min(100, percentUsed)}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Contract Details */}
      <Card className="border-slate-200">
        <CardContent className="pt-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-slate-500 text-xs">Banco</p>
              <p className="font-medium">{banco?.nome || '—'}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Conta</p>
              <p className="font-medium">{conta?.nome || '—'}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Data Liberação</p>
              <p className="font-medium">{credito.data_liberacao ? new Date(credito.data_liberacao + 'T12:00:00').toLocaleDateString('pt-BR') : '—'}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Vencimento</p>
              <p className="font-medium">{credito.data_vencimento ? new Date(credito.data_vencimento + 'T12:00:00').toLocaleDateString('pt-BR') : '—'}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Taxa Juros (a.m.)</p>
              <p className="font-medium">{credito.taxa_juros_mensal}%</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Taxa Inadimplente</p>
              <p className="font-medium">{credito.taxa_juros_inadimplente || '—'}%</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">Correção Monetária</p>
              <p className="font-medium">{credito.correcao_monetaria}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs">CM Inadimplente</p>
              <p className="font-medium">{credito.correcao_monetaria_inadimplente || '—'}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Movimentações */}
      <Card className="border-slate-200">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Movimentações</CardTitle>
            <div className="flex items-center gap-2">
              <Select value={filterMonth} onValueChange={setFilterMonth}>
                <SelectTrigger className="h-8 w-40 text-xs">
                  <Filter className="w-3 h-3 mr-1" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os meses</SelectItem>
                  {availableMonths.map(m => (
                    <SelectItem key={m} value={m}>
                      {new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" className="h-8" onClick={handleExport} disabled={movimentacoes.length === 0}>
                <Download className="w-3.5 h-3.5 mr-1" /> Exportar
              </Button>
              <Button variant="outline" size="sm" className="h-8" onClick={() => setShowImport(true)}>
                <Upload className="w-3.5 h-3.5 mr-1" /> Importar
              </Button>
              <Button size="sm" className="h-8" onClick={() => setShowMovForm(true)}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Nova
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loadingMovs ? (
            <div className="py-12 text-center">
              <Loader2 className="w-5 h-5 animate-spin mx-auto text-slate-400" />
            </div>
          ) : filteredMovs.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              Nenhuma movimentação registrada.
            </div>
          ) : (
            <div className="overflow-auto max-h-[500px]">
              <Table>
                <TableHeader className="sticky top-0 bg-white z-10">
                  <TableRow>
                   <TableHead className="text-xs w-14">#</TableHead>
                   <TableHead className="text-xs">Data</TableHead>
                   <TableHead className="text-xs">Tipo</TableHead>
                   <TableHead className="text-xs">Descrição</TableHead>
                   <TableHead className="text-xs text-right">Valor (R$)</TableHead>
                   <TableHead className="text-xs text-right">Saldo Devedor (R$)</TableHead>
                   <TableHead className="text-xs text-center">Status</TableHead>
                   <TableHead className="text-xs w-24"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredMovs.map((m, i) => {
                    const lancamento = getLancamentoForMov(m);
                    const isCharge = chargeTypes.includes(m.tipo);
                    const isPaid = lancamento?.status === 'pago';
                    const isPending = isCharge && lancamento && !isPaid;
                    
                    return (
                    <TableRow key={m.id} className="text-xs">
                      <TableCell className="text-slate-400">{m.numero_parcela || '—'}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {m.data_movimentacao ? new Date(m.data_movimentacao + 'T12:00:00').toLocaleDateString('pt-BR') : '—'}
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          isCharge ? 'bg-amber-50 text-amber-700' : parseFloat(m.valor) < 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}>
                          {isCharge ? <Clock className="w-2.5 h-2.5 mr-0.5" /> : parseFloat(m.valor) < 0 ? <TrendingDown className="w-2.5 h-2.5 mr-0.5" /> : <TrendingUp className="w-2.5 h-2.5 mr-0.5" />}
                          {tipoLabels[m.tipo] || m.tipo}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate">{m.descricao}</TableCell>
                      <TableCell className={`text-right font-mono ${isCharge ? 'text-amber-600' : parseFloat(m.valor) < 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {formatCurrency(isCharge ? Math.abs(parseFloat(m.valor)) : parseFloat(m.valor))}
                      </TableCell>
                      <TableCell className="text-right font-mono font-medium">
                        {formatCurrency(parseFloat(m.saldo_devedor) || 0)}
                      </TableCell>
                      <TableCell className="text-center">
                        {isCharge && lancamento ? (
                          isPaid ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 font-medium">
                              <CheckCircle2 className="w-3 h-3" /> Pago
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-600 font-medium">
                              <Clock className="w-3 h-3" /> Pendente
                            </span>
                          )
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {isPending && (
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setPayingMov(m)} title="Pagar">
                              <DollarSign className="w-3 h-3 text-emerald-500" />
                            </Button>
                          )}
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setEditingMov(m)}>
                            <Pencil className="w-3 h-3 text-slate-400" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setDeletingMov(m)}>
                            <Trash2 className="w-3 h-3 text-red-400" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialogs */}
      {showMovForm && (
        <MovimentacaoForm
          open={showMovForm}
          onClose={() => setShowMovForm(false)}
          creditoRotativo={credito}
          onSuccess={invalidate}
        />
      )}

      {showImport && (
        <ImportMovimentacoesDialog
          open={showImport}
          onClose={() => setShowImport(false)}
          creditoRotativo={credito}
          onSuccess={invalidate}
        />
      )}

      {showEditForm && (
        <CreditoRotativoForm
          open={showEditForm}
          onClose={() => setShowEditForm(false)}
          editData={credito}
          onSuccess={invalidate}
        />
      )}

      {editingMov && (
        <EditMovimentacaoDialog
          open={!!editingMov}
          onClose={() => setEditingMov(null)}
          movimentacao={editingMov}
          creditoRotativo={credito}
          allMovimentacoes={movimentacoes}
          onSuccess={invalidate}
        />
      )}

      {deletingMov && (
        <DeleteMovimentacaoDialog
          open={!!deletingMov}
          onClose={() => setDeletingMov(null)}
          movimentacao={deletingMov}
          creditoRotativo={credito}
          allMovimentacoes={movimentacoes}
          onSuccess={invalidate}
        />
      )}

      {payingMov && (
        <PagarMovimentacaoDialog
          open={!!payingMov}
          onClose={() => setPayingMov(null)}
          movimentacao={payingMov}
          creditoRotativo={credito}
          onSuccess={invalidate}
        />
      )}
    </div>
  );
}