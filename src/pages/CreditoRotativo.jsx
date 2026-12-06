import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, RefreshCcw, Landmark, ArrowRight, Loader2, Trash2, Settings } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import CreditoRotativoForm from '@/components/rotativo/CreditoRotativoForm';
import ConfigRotativoDialog from '@/components/rotativo/ConfigRotativoDialog';
import { formatCurrency, ROTATIVO_SITUACAO_CONFIG as situacaoConfig } from '@/utils/financeConstants';

export default function CreditoRotativo() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data: creditos = [], isLoading } = useQuery({
    queryKey: ['creditosRotativos', empresaSelecionada?.id],
    queryFn: () => base44.entities.CreditoRotativo.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const { data: banks = [] } = useQuery({
    queryKey: ['bancos'],
    queryFn: () => base44.entities.Banco.list(),
  });

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await base44.functions.invoke('manageRotativo', {
        action: 'delete_rotativo',
        payload: { credito_rotativo_id: deleteTarget.id, empresa_id: empresaSelecionada.id }
      });
      toast.success('Crédito rotativo excluído');
      queryClient.invalidateQueries(['creditosRotativos']);
    } catch (err) {
      toast.error('Erro ao excluir');
    }
    setDeleteTarget(null);
  };

  const totalLimite = creditos.reduce((s, c) => s + (c.valor_limite || 0), 0);
  const totalSaldo = creditos.reduce((s, c) => s + (c.saldo_devedor || 0), 0);
  const totalDisponivel = totalLimite - totalSaldo;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Crédito Rotativo</h1>
          <p className="text-sm text-slate-500 mt-1">Controle de linhas de crédito rotativo bancário</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowConfig(true)}>
            <Settings className="w-4 h-4 mr-2" /> Configurar
          </Button>
          <Button onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4 mr-2" /> Novo Crédito
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-slate-200">
          <CardContent className="pt-5">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Limite Total</p>
            <p className="text-2xl font-semibold text-slate-900 mt-1">{formatCurrency(totalLimite)}</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardContent className="pt-5">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Saldo Devedor</p>
            <p className="text-2xl font-semibold text-red-600 mt-1">{formatCurrency(totalSaldo)}</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardContent className="pt-5">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Disponível</p>
            <p className="text-2xl font-semibold text-emerald-600 mt-1">{formatCurrency(totalDisponivel)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Credit List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-brand" />
        </div>
      ) : creditos.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center">
            <RefreshCcw className="w-10 h-10 mx-auto text-slate-300 mb-3" />
            <p className="text-slate-500">Nenhum crédito rotativo cadastrado</p>
            <Button variant="outline" className="mt-3" onClick={() => setShowForm(true)}>
              <Plus className="w-4 h-4 mr-2" /> Cadastrar
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {creditos.map(cr => {
            const banco = banks.find(b => b.id === cr.instituicao_financeira_id);
            const sit = situacaoConfig[cr.situacao] || situacaoConfig.normal;
            const percentUsed = cr.valor_limite ? ((cr.saldo_devedor || 0) / cr.valor_limite) * 100 : 0;

            return (
              <Card key={cr.id} className="border-slate-200 hover:shadow-sm transition-shadow">
                <CardContent className="pt-5">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Landmark className="w-4 h-4 text-slate-400" />
                        <span className="font-medium text-slate-900 truncate">
                          {cr.descricao || cr.numero_titulo}
                        </span>
                        <Badge variant="outline" className={sit.className}>{sit.label}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500 mt-2">
                        <span>Título: <b className="text-slate-700">{cr.numero_titulo}</b></span>
                        {banco && <span>Banco: <b className="text-slate-700">{banco.nome}</b></span>}
                        <span>Taxa: <b className="text-slate-700">{cr.taxa_juros_mensal}% a.m.</b></span>
                        <span>Correção: <b className="text-slate-700">{cr.correcao_monetaria}</b></span>
                        {cr.data_vencimento && <span>Vencimento: <b className="text-slate-700">{new Date(cr.data_vencimento + 'T12:00:00').toLocaleDateString('pt-BR')}</b></span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      <div className="text-right mr-2">
                        <p className="text-xs text-slate-500">Saldo Devedor</p>
                        <p className="text-lg font-semibold text-red-600">{formatCurrency(cr.saldo_devedor)}</p>
                        <p className="text-[10px] text-slate-400">de {formatCurrency(cr.valor_limite)}</p>
                      </div>
                      <Button variant="ghost" size="icon" className="text-red-400 hover:text-red-600" onClick={() => setDeleteTarget(cr)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                      <Link to={createPageUrl('CreditoRotativoDetalhes') + `?id=${cr.id}`}>
                        <Button variant="outline" size="sm">
                          Detalhes <ArrowRight className="w-3.5 h-3.5 ml-1" />
                        </Button>
                      </Link>
                    </div>
                  </div>

                  {/* Usage bar */}
                  <div className="mt-3">
                    <div className="w-full bg-slate-100 rounded-full h-1.5">
                      <div
                        className={`h-1.5 rounded-full transition-all ${percentUsed > 80 ? 'bg-red-500' : percentUsed > 50 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                        style={{ width: `${Math.min(100, percentUsed)}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1">{percentUsed.toFixed(1)}% utilizado</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {showForm && (
        <CreditoRotativoForm
          open={showForm}
          onClose={() => setShowForm(false)}
          onSuccess={() => queryClient.invalidateQueries(['creditosRotativos'])}
        />
      )}

      <ConfigRotativoDialog
        open={showConfig}
        onClose={() => setShowConfig(false)}
        empresaSelecionada={empresaSelecionada}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Crédito Rotativo?</AlertDialogTitle>
            <AlertDialogDescription>
              Todas as movimentações serão excluídas. Lançamentos já gerados não serão afetados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}