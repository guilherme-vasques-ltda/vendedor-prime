import React, { useMemo, useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { formatCurrency } from '@/lib/formatters';
import ContaForm from '@/components/contas/ContaForm';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { 
  AlertTriangle,
  CheckCircle2,
  Plus, 
  Wallet, 
  Building2, 
  Landmark, 
  CreditCard, 
  Banknote, 
  MoreVertical, 
  Pencil, 
  Trash2,
  TrendingUp,
  Loader2,
  Star,
  Link2,
  RefreshCw,
  Unlink
} from 'lucide-react';

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    credentials: 'include',
    ...options,
  });
  if (!res.ok) {
    const error = new Error(`API error: ${res.status}`);
    try {
      error.data = await res.json();
    } catch {}
    throw error;
  }
  return res.json();
}

const LINKABLE_CONTA_TYPES = new Set(['corrente', 'poupanca', 'carteira_digital']);

function accountDisplayName(account) {
  return account?.connector_name || account?.integration_display_name || 'Open Finance';
}

function accountDocument(account) {
  if (!account?.owner_document) return '';
  const label = account.owner_document_type || 'Doc.';
  return `${label} ${account.owner_document}`;
}

function agencyAccountLabel(account) {
  const parts = [];
  if (account?.agency) parts.push(`Ag. ${account.agency}`);
  if (account?.account_number) parts.push(`Conta ${account.account_number}`);
  return parts.join(' • ');
}

export default function ContasPage() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [linkDialogConta, setLinkDialogConta] = useState(null);
  const [selectedOpenFinanceAccountId, setSelectedOpenFinanceAccountId] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: async () => {
       const res = await base44.functions.invoke('getContas', { empresaId: empresaSelecionada?.id });
       return res.data;
    },
    enabled: !!empresaSelecionada
  });

  const contas = data?.contas || [];
  const totalSaldo = contas.reduce((sum, c) => sum + (c.saldo_atual || 0), 0);

  const openFinanceAccountsQuery = useQuery({
    queryKey: ['openfinance', 'accounts', empresaSelecionada?.id, 'BANK'],
    queryFn: () => apiRequest(`/api/openfinance/accounts?empresaId=${empresaSelecionada.id}&type=BANK`),
    enabled: !!empresaSelecionada?.id,
  });

  const linkOpenFinanceAccountsQuery = useQuery({
    queryKey: ['openfinance', 'accounts-refresh', empresaSelecionada?.id, 'BANK'],
    queryFn: () => apiRequest(`/api/openfinance/accounts/refresh?empresaId=${empresaSelecionada.id}`, {
      method: 'POST',
      body: JSON.stringify({ empresaId: empresaSelecionada.id, type: 'BANK' }),
    }),
    enabled: !!empresaSelecionada?.id && !!linkDialogConta,
  });

  const openFinanceAccounts = openFinanceAccountsQuery.data?.accounts || [];
  const linkedOpenFinanceByContaId = useMemo(() => {
    return new Map(
      openFinanceAccounts
        .filter(account => account.local_conta_id)
        .map(account => [account.local_conta_id, account])
    );
  }, [openFinanceAccounts]);

  const linkDialogAccounts = linkOpenFinanceAccountsQuery.data?.accounts || [];
  const availableOpenFinanceAccounts = linkDialogConta
    ? linkDialogAccounts.filter(account => !account.local_conta_id || account.local_conta_id === linkDialogConta.id)
    : [];

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Conta.create({ ...data, empresa_id: empresaSelecionada.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contas'] });
      setShowForm(false);
      toast.success('Conta criada com sucesso');
    },
    onError: (err) => toast.error('Erro ao criar: ' + err.message)
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Conta.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contas'] });
      setShowForm(false);
      setEditingItem(null);
      toast.success('Conta atualizada com sucesso');
    },
    onError: (err) => toast.error('Erro ao atualizar: ' + err.message)
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Conta.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contas'] });
      setDeleteItem(null);
      toast.success('Conta excluída com sucesso');
    },
    onError: (err) => toast.error('Erro ao excluir: ' + err.message)
  });

  const setDefaultMutation = useMutation({
    mutationFn: async ({ contaId, isDefault }) => {
      if (isDefault) {
        await base44.functions.invoke('removeContaPadrao', { empresaId: empresaSelecionada.id, contaId });
      } else {
        await base44.functions.invoke('setContaPadrao', { empresaId: empresaSelecionada.id, contaId });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contas'] });
      toast.success('Conta padrão atualizada');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  const invalidateOpenFinanceLinks = () => {
    queryClient.invalidateQueries({ queryKey: ['openfinance'] });
    queryClient.invalidateQueries({ queryKey: ['contas'] });
  };

  const linkOpenFinanceMutation = useMutation({
    mutationFn: ({ openFinanceAccountId, contaId }) => apiRequest(`/api/openfinance/accounts/${openFinanceAccountId}/link-conta`, {
      method: 'POST',
      body: JSON.stringify({ empresaId: empresaSelecionada.id, contaId }),
    }),
    onSuccess: () => {
      invalidateOpenFinanceLinks();
      queryClient.invalidateQueries({ queryKey: ['openfinance', 'accounts-refresh'] });
      setLinkDialogConta(null);
      setSelectedOpenFinanceAccountId('');
      toast.success('Conta Open Finance vinculada');
    },
    onError: (err) => toast.error('Erro ao vincular: ' + (err.data?.error || err.message))
  });

  const unlinkOpenFinanceMutation = useMutation({
    mutationFn: ({ openFinanceAccountId }) => apiRequest(`/api/openfinance/accounts/${openFinanceAccountId}/unlink-conta`, {
      method: 'POST',
      body: JSON.stringify({ empresaId: empresaSelecionada.id }),
    }),
    onSuccess: () => {
      invalidateOpenFinanceLinks();
      setLinkDialogConta(null);
      setSelectedOpenFinanceAccountId('');
      toast.success('Conta Open Finance desvinculada');
    },
    onError: (err) => toast.error('Erro ao desvincular: ' + (err.data?.error || err.message))
  });

  const openLinkDialog = (conta) => {
    const linkedAccount = linkedOpenFinanceByContaId.get(conta.id);
    setLinkDialogConta(conta);
    setSelectedOpenFinanceAccountId(linkedAccount?.id || '');
  };

  const handleLinkOpenFinance = () => {
    if (!linkDialogConta || !selectedOpenFinanceAccountId) {
      toast.error('Selecione uma conta Open Finance');
      return;
    }
    linkOpenFinanceMutation.mutate({
      openFinanceAccountId: selectedOpenFinanceAccountId,
      contaId: linkDialogConta.id,
    });
  };

  const handleSave = (data) => {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const getIcon = (tipo) => {
    switch (tipo) {
      case 'corrente': return <Building2 className="w-8 h-8 text-blue-500" />;
      case 'poupanca': return <Landmark className="w-8 h-8 text-green-500" />;
      case 'carteira_digital': return <CreditCard className="w-8 h-8 text-purple-500" />;
      case 'cartao_credito': return <CreditCard className="w-8 h-8 text-slate-700" />;
      case 'investimento': return <TrendingUp className="w-8 h-8 text-orange-500" />;
      default: return <Banknote className="w-8 h-8 text-slate-500" />;
    }
  };

  const getTipoLabel = (tipo) => {
    switch (tipo) {
      case 'corrente': return 'Conta Corrente';
      case 'poupanca': return 'Poupança';
      case 'carteira_digital': return 'Carteira Digital';
      case 'cartao_credito': return 'Cartão de Crédito';
      case 'investimento': return 'Investimento';
      case 'caixa': return 'Caixa';
      default: return tipo ? tipo.replace(/_/g, ' ') : '';
    }
  };

  const canLinkOpenFinance = (conta) => LINKABLE_CONTA_TYPES.has(conta.tipo);
  const linkActionLoading = linkOpenFinanceMutation.isPending || unlinkOpenFinanceMutation.isPending;

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Contas e Carteiras</h1>
          <p className="text-slate-500 mt-1">Gerencie seus saldos e fontes de recursos</p>
        </div>
        <Button 
          onClick={() => { setEditingItem(null); setShowForm(true); }}
          className="bg-brand hover:bg-brand-hover text-white gap-2"
        >
          <Plus className="w-4 h-4" />
          Adicionar Conta
        </Button>
      </div>

      {/* Saldo Total Card */}
      <div className="mb-8">
        <Card className="bg-gradient-to-r from-brand to-brand-light text-white border-none shadow-lg">
          <CardContent className="p-6 flex items-center justify-between">
             <div>
                <p className="text-blue-100 font-medium mb-1">Saldo Total Consolidado</p>
                <h2 className="text-4xl font-bold">{formatCurrency(totalSaldo)}</h2>
             </div>
             <div className="p-4 bg-white/10 rounded-full">
                <Wallet className="w-10 h-10 text-white" />
             </div>
          </CardContent>
        </Card>
      </div>

      {/* Contas Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {contas.length === 0 ? (
          <div className="col-span-full py-12 text-center text-slate-500 bg-white rounded-xl border border-dashed border-slate-300">
             <p>Nenhuma conta cadastrada.</p>
             <Button variant="link" onClick={() => setShowForm(true)}>Cadastrar primeira conta</Button>
          </div>
        ) : (
          contas.map((conta) => {
            const linkedOpenFinance = linkedOpenFinanceByContaId.get(conta.id);
            const linkable = canLinkOpenFinance(conta);
            return (
              <Card key={conta.id} className="relative hover:shadow-md transition-shadow">
                <CardContent className="p-6">
                  {conta.conta_padrao && (
                    <span className="absolute top-2 right-2 bg-amber-100 text-amber-700 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> Padrão
                    </span>
                  )}
                  <div className="flex justify-between items-start mb-4">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                      {getIcon(conta.tipo)}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 -mr-2 text-slate-400">
                          <MoreVertical className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setDefaultMutation.mutate({ contaId: conta.id, isDefault: conta.conta_padrao })}>
                          <Star className="w-4 h-4 mr-2" /> {conta.conta_padrao ? 'Remover Padrão' : 'Definir como Padrão'}
                        </DropdownMenuItem>
                        {linkable && (
                          <DropdownMenuItem onClick={() => openLinkDialog(conta)}>
                            <Link2 className="w-4 h-4 mr-2" /> {linkedOpenFinance ? 'Trocar vínculo Open Finance' : 'Vincular Open Finance'}
                          </DropdownMenuItem>
                        )}
                        {linkedOpenFinance && (
                          <DropdownMenuItem
                            onClick={() => unlinkOpenFinanceMutation.mutate({ openFinanceAccountId: linkedOpenFinance.id })}
                          >
                            <Unlink className="w-4 h-4 mr-2" /> Desvincular Open Finance
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => { setEditingItem(conta); setShowForm(true); }}>
                          <Pencil className="w-4 h-4 mr-2" /> Editar
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-red-600 focus:text-red-600"
                          onClick={() => setDeleteItem(conta)}
                        >
                          <Trash2 className="w-4 h-4 mr-2" /> Excluir
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <h3 className="font-semibold text-slate-800 text-lg mb-1">{conta.nome}</h3>
                  <p className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1">{getTipoLabel(conta.tipo)}</p>
                  {conta.tipo === 'corrente' && (conta.agencia || conta.numero_conta) && (
                    <p className="text-sm text-slate-500 mb-4">Ag: {conta.agencia} • Cc: {conta.numero_conta}</p>
                  )}
                  {conta.tipo !== 'corrente' && (
                    <div className="mb-4" />
                  )}

                  <div className="mt-4 pt-4 border-t border-slate-100">
                    <p className="text-xs text-slate-400 uppercase tracking-wider font-medium mb-1">Saldo Atual</p>
                    <p className={`text-2xl font-bold ${conta.saldo_atual < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                      {formatCurrency(conta.saldo_atual || 0)}
                    </p>
                  </div>

                  <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Open Finance</span>
                      {linkedOpenFinance ? (
                        <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Vinculado
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-slate-200 bg-white text-slate-500">
                          Não vinculado
                        </Badge>
                      )}
                    </div>
                    {linkedOpenFinance ? (
                      <div className="mt-2 space-y-1">
                        <p className="text-sm font-semibold text-slate-800">{accountDisplayName(linkedOpenFinance)}</p>
                        <p className="text-xs text-slate-500">{linkedOpenFinance.display_name}</p>
                        {agencyAccountLabel(linkedOpenFinance) && (
                          <p className="text-xs text-slate-500">{agencyAccountLabel(linkedOpenFinance)}</p>
                        )}
                        <p className="text-xs font-medium text-slate-600">
                          Saldo MCP: {formatCurrency(Number(linkedOpenFinance.last_balance_amount || 0))}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs leading-relaxed text-slate-500">
                        {linkable
                          ? 'Vincule uma conta MCP para usar saldo e conciliação automática neste perfil.'
                          : 'Tipo sem vínculo bancário Open Finance.'}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      <ContaForm
        open={showForm}
        onClose={() => setShowForm(false)}
        conta={editingItem}
        onSave={handleSave}
        isLoading={createMutation.isPending || updateMutation.isPending}
      />

      <Dialog
        open={!!linkDialogConta}
        onOpenChange={(open) => {
          if (!open) {
            setLinkDialogConta(null);
            setSelectedOpenFinanceAccountId('');
          }
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Vincular Open Finance</DialogTitle>
            <DialogDescription>
              Escolha qual conta MCP alimenta saldo e conciliação de {linkDialogConta?.nome}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-800">{linkDialogConta?.nome}</p>
                <p className="text-xs text-slate-500">{linkDialogConta ? getTipoLabel(linkDialogConta.tipo) : ''}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit bg-white"
                onClick={() => linkOpenFinanceAccountsQuery.refetch()}
                disabled={linkOpenFinanceAccountsQuery.isFetching}
              >
                {linkOpenFinanceAccountsQuery.isFetching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Atualizar
              </Button>
            </div>

            <div className="max-h-[420px] overflow-y-auto rounded-lg border border-slate-200 bg-white">
              {linkOpenFinanceAccountsQuery.isLoading ? (
                <div className="flex h-32 items-center justify-center text-sm text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Buscando contas no Open Finance...
                </div>
              ) : linkOpenFinanceAccountsQuery.error ? (
                <div className="p-6 text-center">
                  <p className="text-sm font-medium text-red-700">Erro ao carregar contas MCP</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {linkOpenFinanceAccountsQuery.error?.data?.error || linkOpenFinanceAccountsQuery.error?.message}
                  </p>
                </div>
              ) : availableOpenFinanceAccounts.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-sm font-medium text-slate-700">Nenhuma conta MCP disponível</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {linkDialogAccounts.length > 0
                      ? 'Todas as contas bancárias MCP já estão vinculadas a outros cadastros. Desvincule uma delas ou conecte outro banco em Integrações.'
                      : 'Conecte o banco em Integrações e use Atualizar. Contas só do tipo corrente/poupança aparecem aqui.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {availableOpenFinanceAccounts.map((account) => {
                    const selected = selectedOpenFinanceAccountId === account.id;
                    const ownerMismatch = account.status === 'owner_mismatch';
                    return (
                      <button
                        key={account.id}
                        type="button"
                        disabled={ownerMismatch}
                        onClick={() => setSelectedOpenFinanceAccountId(account.id)}
                        className={`w-full p-4 text-left transition ${
                          selected ? 'bg-emerald-50 ring-1 ring-inset ring-emerald-200' : 'bg-white hover:bg-slate-50'
                        } ${ownerMismatch ? 'cursor-not-allowed opacity-60' : ''}`}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-slate-900">{accountDisplayName(account)}</p>
                              {account.local_conta_id === linkDialogConta?.id && (
                                <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
                                  Atual
                                </Badge>
                              )}
                              {ownerMismatch && (
                                <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">
                                  <AlertTriangle className="mr-1 h-3 w-3" />
                                  Titular divergente
                                </Badge>
                              )}
                            </div>
                            <p className="mt-1 text-sm text-slate-600">{account.display_name}</p>
                            {agencyAccountLabel(account) && (
                              <p className="mt-1 text-xs text-slate-500">{agencyAccountLabel(account)}</p>
                            )}
                            {(account.owner_name || account.owner_document) && (
                              <p className="mt-1 text-xs text-slate-500">
                                {account.owner_name || 'Titular não informado'}
                                {accountDocument(account) ? ` • ${accountDocument(account)}` : ''}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0 text-left sm:text-right">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Saldo MCP</p>
                            <p className="text-sm font-semibold text-slate-900">
                              {formatCurrency(Number(account.last_balance_amount || 0))}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setLinkDialogConta(null);
                setSelectedOpenFinanceAccountId('');
              }}
              disabled={linkActionLoading}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="bg-brand hover:bg-brand-hover text-white"
              onClick={handleLinkOpenFinance}
              disabled={!selectedOpenFinanceAccountId || linkActionLoading}
            >
              {linkOpenFinanceMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
              Vincular
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem.id)}
        isLoading={deleteMutation.isPending}
        title="Excluir Conta"
        description={`Deseja excluir a conta ${deleteItem?.nome}?`}
      />
    </div>
  );
}
