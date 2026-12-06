import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, ArrowLeft, Edit, Save } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import { TIPO_FIN_LABELS, TIPO_CONTA_LABELS } from '@/utils/finimpConstants';

import FinimpSummaryCards from '@/components/finimp/FinimpSummaryCards';
import FinimpEditContractForm from '@/components/finimp/FinimpEditContractForm';
import FinimpAnexosSection from '@/components/finimp/FinimpAnexosSection';
import FinimpMovimentacoesTable from '@/components/finimp/FinimpMovimentacoesTable';
import FinimpLancamentosTable from '@/components/finimp/FinimpLancamentosTable';

export default function FinimpDetalhes() {
  const { empresaSelecionada } = useEmpresa();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const finimpId = params.get('id');
  const queryClient = useQueryClient();

  const [changingConta, setChangingConta] = useState(false);
  const [newContaId, setNewContaId] = useState('');
  const [editingObs, setEditingObs] = useState(false);
  const [obsText, setObsText] = useState('');

  const { data: details, isLoading } = useQuery({
    queryKey: ['finimpDetalhes', finimpId],
    queryFn: async () => {
      if (!finimpId) return null;
      const finimp = await base44.entities.Finimp.filter({ id: finimpId });
      if (!finimp.length) return null;
      const movimentacoes = await base44.entities.FinimpMovimentacao.filter({ finimp_id: finimpId });
      movimentacoes.sort((a, b) => new Date(a.data_movimentacao) - new Date(b.data_movimentacao));
      const contas = await base44.entities.Conta.filter({ empresa_id: empresaSelecionada.id });
      const lancamentos = await base44.entities.Lancamento.filter({ finimp_id: finimpId });
      return { finimp: finimp[0], movimentacoes, contas, lancamentos };
    },
    enabled: !!finimpId && !!empresaSelecionada
  });

  if (isLoading) return <div className="min-h-screen flex flex-col items-center justify-center gap-3"><Loader2 className="w-8 h-8 animate-spin text-brand" /><p className="text-slate-500 text-sm">Carregando...</p></div>;
  if (!details) return <div className="p-8">Contrato FINIMP não encontrado.</div>;

  const { finimp, movimentacoes, contas = [], lancamentos = [] } = details;
  const anexos = Array.isArray(finimp.anexos) ? finimp.anexos : [];
  const contaPadrao = contas.find(c => c.id === finimp.conta_id);

  return (
    <div className="p-6 lg:p-8 w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-4">
          <Button asChild variant="ghost" size="icon">
            <Link to={createPageUrl('Finimp')}><ArrowLeft className="w-5 h-5" /></Link>
          </Button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold text-slate-800">{finimp.descricao || finimp.numero_contrato}</h1>
              <Badge className={finimp.tipo_financiamento === 'mercadorias' ? 'bg-blue-100 text-blue-800 border-blue-200' : 'bg-amber-100 text-amber-800 border-amber-200'}>
                {TIPO_FIN_LABELS[finimp.tipo_financiamento] || finimp.tipo_financiamento}
              </Badge>
              <Badge className={finimp.status === 'ativo' ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-gray-100 text-gray-600 border-gray-200'}>
                {finimp.status === 'ativo' ? 'Ativo' : 'Liquidado'}
              </Badge>
            </div>
            <p className="text-slate-500 text-sm">Financiamento de Importação</p>
          </div>
        </div>
      </div>

      <FinimpSummaryCards lancamentos={lancamentos} movimentacoes={movimentacoes} finimp={finimp} />

      <FinimpEditContractForm finimp={finimp} contas={contas} finimpId={finimpId} />

      {/* Linked Bank Account & Observações */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-slate-500 mb-1">Conta Vinculada</p>
              {!changingConta ? (
                <div className="flex items-center gap-2">
                  <p className="font-semibold">
                    {contaPadrao ? (
                      <>{contaPadrao.nome} <span className="text-muted-foreground font-normal">({TIPO_CONTA_LABELS[contaPadrao.tipo] || contaPadrao.tipo})</span></>
                    ) : '—'}
                  </p>
                  <Button variant="ghost" size="sm" className="h-7 text-xs text-blue-600 hover:text-blue-700" onClick={() => { setNewContaId(finimp.conta_id || ''); setChangingConta(true); }}>
                    <Edit className="w-3 h-3 mr-1" /> Alterar
                  </Button>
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
                          {c.nome} ({TIPO_CONTA_LABELS[c.tipo] || c.tipo})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700" disabled={!newContaId || newContaId === finimp.conta_id} onClick={async () => {
                    try {
                      await base44.entities.Finimp.update(finimpId, { conta_id: newContaId });
                      toast.success('Conta vinculada atualizada!');
                      queryClient.invalidateQueries(['finimpDetalhes', finimpId]);
                      setChangingConta(false);
                    } catch (err) {
                      console.error(err);
                      toast.error('Erro ao alterar conta.');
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
                  <Button variant="ghost" size="sm" className="h-6 text-xs text-blue-600 hover:text-blue-700" onClick={() => { setObsText(finimp.observacoes || ''); setEditingObs(true); }}>
                    <Edit className="w-3 h-3 mr-1" /> {finimp.observacoes ? 'Editar' : 'Adicionar'}
                  </Button>
                )}
              </div>
              {!editingObs ? (
                <p className="font-medium text-slate-700 whitespace-pre-wrap">{finimp.observacoes || <span className="text-slate-400 italic">Nenhuma observação</span>}</p>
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
                        await base44.entities.Finimp.update(finimpId, { observacoes: obsText });
                        toast.success('Observações salvas!');
                        queryClient.invalidateQueries(['finimpDetalhes', finimpId]);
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

      <FinimpAnexosSection anexos={anexos} finimp={finimp} finimpId={finimpId} />

      <FinimpMovimentacoesTable movimentacoes={movimentacoes} finimp={finimp} finimpId={finimpId} />

      <FinimpLancamentosTable lancamentos={lancamentos} movimentacoes={movimentacoes} finimp={finimp} finimpId={finimpId} />
    </div>
  );
}
