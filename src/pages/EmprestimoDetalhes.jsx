import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, ArrowLeft, CheckCircle2, AlertTriangle, Edit, Save, TrendingDown } from 'lucide-react';
import AmortizacaoExtraDialog from '@/components/emprestimos/AmortizacaoExtraDialog';
import EmprestimoPagamentoDialog from '@/components/emprestimos/EmprestimoPagamentoDialog';
import EmprestimoParcelasTable from '@/components/emprestimos/EmprestimoParcelasTable';
import { Link, useLocation } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCurrency, formatDate, TIPO_CONTA_LABELS as tipoLabels } from '@/utils/financeConstants';

export default function EmprestimoDetalhes() {
  const { empresaSelecionada } = useEmpresa();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const emprestimoId = params.get('id');
  const queryClient = useQueryClient();
  const [isApproving, setIsApproving] = useState(false);
  const [payDialog, setPayDialog] = useState({ open: false, lancamento: null });
  const [changingConta, setChangingConta] = useState(false);
  const [newContaId, setNewContaId] = useState('');
  const [showAmortDialog, setShowAmortDialog] = useState(false);
  const [editingObs, setEditingObs] = useState(false);
  const [obsText, setObsText] = useState('');

  const { data: details, isLoading } = useQuery({
    queryKey: ['emprestimoDetalhes', emprestimoId],
    queryFn: async () => {
      if (!emprestimoId) return null;
      
      const loan = await base44.entities.Emprestimo.filter({ id: emprestimoId });
      if (!loan.length) return null;
      
      const currentLoan = loan[0];
      
      let installments = [];
      let summary = {};
      
      const contas = await base44.entities.Conta.filter({ empresa_id: empresaSelecionada.id });

      if (currentLoan.status === 'ativo') {
          installments = await base44.entities.Lancamento.filter({ 
            empresa_id: empresaSelecionada.id,
            emprestimo_id: emprestimoId,
            tipo: 'saida'
          });
          installments.sort((a,b) => new Date(a.data_vencimento) - new Date(b.data_vencimento));

          const paidAmount = installments.filter(i => i.status === 'pago').reduce((sum, i) => sum + (parseFloat(i.valor) || 0), 0);
          const totalAmount = installments.reduce((sum, i) => sum + (parseFloat(i.valor) || 0), 0);
          const remainingAmount = totalAmount - paidAmount;

          summary = { totalAmount, paidAmount, remainingAmount };
      } else {
          // Simulation Mode
          installments = currentLoan.parcelas_planejadas || [];
          // If no planned installments stored (legacy), fallback to simple calc? No, assume new structure.
          
          const totalAmount = installments.reduce((sum, i) => sum + (i.valor || 0), 0);
          summary = { totalAmount, paidAmount: 0, remainingAmount: totalAmount };
      }
      
      return {
        loan: currentLoan,
        installments,
        summary,
        contas
      };
    },
    enabled: !!emprestimoId && !!empresaSelecionada
  });

  const handleApprove = async () => {
    setIsApproving(true);
    try {
        await base44.functions.invoke('manageEmprestimos', {
            action: 'approve',
            payload: { emprestimo_id: emprestimoId, empresa_id: empresaSelecionada.id }
        });
        toast.success("Empréstimo aprovado! Contas a pagar geradas.");
        queryClient.invalidateQueries(['emprestimoDetalhes', emprestimoId]);
        queryClient.invalidateQueries(['emprestimos']);
    } catch (error) {
        console.error(error);
        toast.error("Erro ao aprovar empréstimo.");
    } finally {
        setIsApproving(false);
    }
  };

  const handleUnpay = async (inst) => {
    try {
      await base44.functions.invoke('manageEmprestimos', {
        action: 'unpay_installment',
        payload: { lancamento_id: inst.id, empresa_id: empresaSelecionada.id }
      });
      toast.success("Parcela despagada!");
      queryClient.invalidateQueries(['emprestimoDetalhes', emprestimoId]);
    } catch (error) {
      console.error(error);
      toast.error("Erro ao despagar parcela.");
    }
  };

  if (isLoading) return <div className="min-h-screen flex flex-col items-center justify-center gap-3"><Loader2 className="w-8 h-8 animate-spin text-brand" /><p className="text-slate-500 text-sm">Carregando...</p></div>;
  if (!details) return <div className="p-8">Empréstimo não encontrado.</div>;

  const { loan, installments, summary, contas = [] } = details;
  const isSimulacao = loan.status !== 'ativo';

  // Dados calculados
  const contaPadrao = contas.find(c => c.id === loan.conta_id);
  const parcelasPagas = !isSimulacao ? installments.filter(i => i.status === 'pago').length : 0;
  const parcelasAbertas = !isSimulacao ? installments.filter(i => i.status !== 'pago').length : installments.length;

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-4">
            <Button asChild variant="ghost" size="icon">
                <Link to={createPageUrl('Emprestimos')}><ArrowLeft className="w-5 h-5" /></Link>
            </Button>
            <div>
                <div className="flex items-center gap-2">
                    <h1 className="text-2xl font-bold text-slate-800">{loan.descricao}</h1>
                    <Badge variant={isSimulacao ? "outline" : "default"} className={isSimulacao ? "bg-yellow-100 text-yellow-800 border-yellow-200" : "bg-emerald-100 text-emerald-800 border-emerald-200"}>
                        {isSimulacao ? "Simulação" : "Ativo"}
                    </Badge>
                </div>
                <p className="text-slate-500 text-sm">Detalhes e Parcelas</p>
            </div>
        </div>
        
        <div className="flex gap-2">
          {isSimulacao && (
              <Button onClick={handleApprove} disabled={isApproving} className="bg-emerald-600 hover:bg-emerald-700">
                  {isApproving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                  Aprovar e Gerar Financeiro
              </Button>
          )}
          {!isSimulacao && (
              <Button variant="outline" onClick={() => setShowAmortDialog(true)}>
                  <TrendingDown className="w-4 h-4 mr-2" /> Amortização Extra
              </Button>
          )}
        </div>
      </div>

      {isSimulacao && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-start gap-3 text-yellow-800 text-sm">
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <p>
                Este empréstimo está em fase de simulação. As contas a pagar <strong>não foram geradas</strong> no financeiro.
                Confira os valores abaixo e clique em <strong>"Aprovar"</strong> para confirmar a contratação e gerar os lançamentos.
            </p>
        </div>
      )}

      {/* Resumo financeiro */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Valor Total (Juros Inc.)</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold">{formatCurrency(summary.totalAmount)}</div>
            </CardContent>
        </Card>
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Total Pago</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold text-emerald-600">{formatCurrency(summary.paidAmount)}</div>
            </CardContent>
        </Card>
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Saldo Devedor</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold text-red-600">{formatCurrency(summary.remainingAmount)}</div>
            </CardContent>
        </Card>
      </div>

      {/* Dados do empréstimo */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Dados do Empréstimo</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 text-sm">
            {loan.numero_titulo && (
              <div>
                <p className="text-slate-500 mb-0.5">Nº do Título</p>
                <p className="font-semibold">{loan.numero_titulo}</p>
              </div>
            )}
            <div>
              <p className="text-slate-500 mb-0.5">Valor Principal</p>
              <p className="font-semibold">{formatCurrency(loan.valor_principal)}</p>
            </div>
            <div>
              <p className="text-slate-500 mb-0.5">Data Contratação</p>
              <p className="font-semibold">{loan.data_contratacao ? formatDate(loan.data_contratacao) : '—'}</p>
            </div>
            <div>
              <p className="text-slate-500 mb-0.5">Venc. 1ª Parcela</p>
              <p className="font-semibold">{loan.data_primeira_parcela ? formatDate(loan.data_primeira_parcela) : '—'}</p>
            </div>
            <div>
              <p className="text-slate-500 mb-0.5">Taxa de Juros</p>
              <p className="font-semibold">{loan.taxa_juros_mensal ? `${Number(loan.taxa_juros_mensal).toFixed(4)}% a.m.` : '—'}</p>
            </div>
            <div>
              <p className="text-slate-500 mb-0.5">Sistema</p>
              <p className="font-semibold">{loan.sistema_amortizacao || 'MANUAL'}</p>
            </div>
            <div>
              <p className="text-slate-500 mb-0.5">Carência</p>
              <p className="font-semibold">{loan.carencia_meses || 0} meses</p>
            </div>
            <div>
              <p className="text-slate-500 mb-0.5">Indicador</p>
              <p className="font-semibold">
                {loan.indicador_tipo === 'outro' ? (loan.indicador_descricao || 'Outro') : 
                 loan.indicador_tipo ? loan.indicador_tipo.toUpperCase() : 'PREFIXADO'}
              </p>
            </div>
            <div>
              <p className="text-slate-500 mb-0.5">Parcelas Pagas</p>
              <p className="font-semibold text-emerald-600">{parcelasPagas} / {loan.numero_parcelas}</p>
            </div>
            <div>
              <p className="text-slate-500 mb-0.5">Parcelas Abertas</p>
              <p className="font-semibold text-amber-600">{parcelasAbertas}</p>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t text-sm grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
            <p className="text-slate-500 mb-1">Conta Padrão</p>
            {!changingConta ? (
              <div className="flex items-center gap-2">
                <p className="font-semibold">
                  {contaPadrao ? (
                    <>{contaPadrao.nome} <span className="text-muted-foreground font-normal">({tipoLabels[contaPadrao.tipo] || contaPadrao.tipo})</span></>
                  ) : '—'}
                </p>
                {!isSimulacao && (
                  <Button variant="ghost" size="sm" className="h-7 text-xs text-blue-600 hover:text-blue-700" onClick={() => { setNewContaId(loan.conta_id || ''); setChangingConta(true); }}>
                    <Edit className="w-3 h-3 mr-1" /> Alterar
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <Select value={newContaId} onValueChange={setNewContaId}>
                  <SelectTrigger className="w-[260px] h-8 text-sm">
                    <SelectValue placeholder="Selecione a conta" />
                  </SelectTrigger>
                  <SelectContent>
                    {contas.map(c => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nome} ({tipoLabels[c.tipo] || c.tipo})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700" disabled={!newContaId || newContaId === loan.conta_id} onClick={async () => {
                  try {
                    await base44.entities.Emprestimo.update(emprestimoId, { conta_id: newContaId });
                    const pendentes = installments.filter(i => i.status !== 'pago');
                    for (const p of pendentes) {
                      await base44.entities.Lancamento.update(p.id, { conta_id: newContaId });
                    }
                    toast.success(`Conta alterada e ${pendentes.length} parcelas pendentes atualizadas.`);
                    queryClient.invalidateQueries(['emprestimoDetalhes', emprestimoId]);
                    setChangingConta(false);
                  } catch (err) {
                    console.error(err);
                    toast.error("Erro ao alterar conta.");
                  }
                }}>
                  <Save className="w-3 h-3 mr-1" /> Salvar
                </Button>
                <Button variant="ghost" size="sm" className="h-8" onClick={() => setChangingConta(false)}>
                  Cancelar
                </Button>
              </div>
            )}
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <p className="text-slate-500">Observações</p>
                {!editingObs && (
                  <Button variant="ghost" size="sm" className="h-6 text-xs text-blue-600 hover:text-blue-700" onClick={() => { setObsText(loan.observacoes || ''); setEditingObs(true); }}>
                    <Edit className="w-3 h-3 mr-1" /> {loan.observacoes ? 'Editar' : 'Adicionar'}
                  </Button>
                )}
              </div>
              {!editingObs ? (
                <p className="font-medium text-slate-700 whitespace-pre-wrap">{loan.observacoes || <span className="text-slate-400 italic">Nenhuma observação</span>}</p>
              ) : (
                <div className="space-y-2">
                  <textarea
                    className="w-full border rounded-md p-2 text-sm min-h-[80px] resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
                    value={obsText}
                    onChange={e => setObsText(e.target.value)}
                    placeholder="Digite suas observações..."
                  />
                  <div className="flex gap-2">
                    <Button size="sm" className="h-7 bg-emerald-600 hover:bg-emerald-700" onClick={async () => {
                      try {
                        await base44.entities.Emprestimo.update(emprestimoId, { observacoes: obsText });
                        toast.success('Observações salvas!');
                        queryClient.invalidateQueries(['emprestimoDetalhes', emprestimoId]);
                        setEditingObs(false);
                      } catch (err) {
                        console.error(err);
                        toast.error('Erro ao salvar observações.');
                      }
                    }}>
                      <Save className="w-3 h-3 mr-1" /> Salvar
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7" onClick={() => setEditingObs(false)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <EmprestimoParcelasTable
        installments={installments}
        loan={loan}
        contas={contas}
        isSimulacao={isSimulacao}
        emprestimoId={emprestimoId}
        onPayClick={(inst) => setPayDialog({ open: true, lancamento: inst })}
        onRefresh={() => {
          queryClient.invalidateQueries(['emprestimoDetalhes', emprestimoId]);
        }}
        onUnpay={handleUnpay}
      />

      {!isSimulacao && (
        <AmortizacaoExtraDialog
          open={showAmortDialog}
          onClose={() => setShowAmortDialog(false)}
          loan={loan}
          contas={contas}
          saldoDevedor={summary.remainingAmount}
          onConfirm={async (amortData) => {
            await base44.functions.invoke('manageEmprestimos', {
              action: 'amortizacao_extra',
              payload: {
                emprestimo_id: emprestimoId,
                empresa_id: empresaSelecionada.id,
                ...amortData
              }
            });
            toast.success("Amortização extraordinária registrada!");
            queryClient.invalidateQueries(['emprestimoDetalhes', emprestimoId]);
            queryClient.invalidateQueries(['emprestimos']);
            setShowAmortDialog(false);
          }}
        />
      )}

      <EmprestimoPagamentoDialog
        open={payDialog.open}
        onClose={() => setPayDialog({ open: false, lancamento: null })}
        lancamento={payDialog.lancamento}
        loan={loan}
        contas={contas}
        onSuccess={() => {
          queryClient.invalidateQueries(['emprestimoDetalhes', emprestimoId]);
          setPayDialog({ open: false, lancamento: null });
        }}
      />
    </div>
  );
}
