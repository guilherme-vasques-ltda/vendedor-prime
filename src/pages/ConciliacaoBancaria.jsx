// @ts-nocheck
import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Search, Unlink, WalletCards } from 'lucide-react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatCurrency } from '@/lib/formatters';
import { useToast } from '@/components/ui/use-toast';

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

function statusClass(status) {
  if (status === 'matched' || status === 'posted') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === 'candidate') return 'border-cyan-200 bg-cyan-50 text-cyan-700';
  if (status === 'conflict') return 'border-rose-200 bg-rose-50 text-rose-700';
  if (status === 'ignored') return 'border-slate-200 bg-slate-50 text-slate-500';
  return 'border-amber-200 bg-amber-50 text-amber-700';
}

function statusLabel(status) {
  const labels = {
    new: 'Novo',
    matched: 'Vinculado',
    candidate: 'Candidato',
    posted: 'Lançado',
    duplicate: 'Duplicado',
    ignored: 'Ignorado',
    conflict: 'Conflito',
  };
  return labels[status] || status || '-';
}

export default function ConciliacaoBancaria() {
  const { empresaSelecionada } = useEmpresa();
  const empresaId = empresaSelecionada?.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('pending');
  const [manualLinks, setManualLinks] = useState({});

  const queryStatus = status === 'pending' ? '' : status;
  const queueQuery = useQuery({
    queryKey: ['openfinance', 'reconciliation', empresaId, queryStatus],
    queryFn: () => apiRequest(`/api/openfinance/reconciliation?empresaId=${empresaId}${queryStatus ? `&status=${queryStatus}` : ''}`),
    enabled: !!empresaId,
  });

  const transactions = queueQuery.data?.transactions || [];
  const visibleTransactions = status === 'pending'
    ? transactions.filter(item => ['new', 'candidate', 'conflict'].includes(item.reconciliation_status))
    : transactions;

  const counters = useMemo(() => {
    return transactions.reduce((acc, item) => {
      const key = item.reconciliation_status || 'new';
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
  }, [transactions]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['openfinance', 'reconciliation'] });
    queryClient.invalidateQueries({ queryKey: ['contas'] });
    queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
  };

  const linkMutation = useMutation({
    mutationFn: ({ transactionId, lancamentoId }) => apiRequest(`/api/openfinance/reconciliation/${transactionId}/link`, {
      method: 'POST',
      body: JSON.stringify({ empresaId, lancamentoId }),
    }),
    onSuccess: () => {
      invalidate();
      toast({ title: 'Transação vinculada' });
    },
    onError: (err) => toast({ title: 'Erro ao vincular', description: err.data?.error || err.message, variant: 'destructive' }),
  });

  const createMutation = useMutation({
    mutationFn: (transactionId) => apiRequest(`/api/openfinance/reconciliation/${transactionId}/create-lancamento`, {
      method: 'POST',
      body: JSON.stringify({ empresaId }),
    }),
    onSuccess: () => {
      invalidate();
      toast({ title: 'Lançamento criado' });
    },
    onError: (err) => toast({ title: 'Erro ao criar lançamento', description: err.data?.error || err.message, variant: 'destructive' }),
  });

  const ignoreMutation = useMutation({
    mutationFn: (transactionId) => apiRequest(`/api/openfinance/reconciliation/${transactionId}/ignore`, {
      method: 'POST',
      body: JSON.stringify({ empresaId }),
    }),
    onSuccess: () => {
      invalidate();
      toast({ title: 'Transação ignorada' });
    },
    onError: (err) => toast({ title: 'Erro ao ignorar', description: err.data?.error || err.message, variant: 'destructive' }),
  });

  if (!empresaId) {
    return (
      <div className="p-6 lg:p-8">
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Empresa não selecionada</AlertTitle>
          <AlertDescription>Selecione uma empresa para revisar conciliações bancárias.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 lg:p-8">
      <div className="mx-auto max-w-[1400px] space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700">
              <WalletCards className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">Conciliação Bancária</h1>
              <p className="text-sm text-slate-500">Revise transações Open Finance antes de afetar o financeiro.</p>
            </div>
          </div>
          <Button variant="outline" className="w-fit bg-white" onClick={() => queueQuery.refetch()} disabled={queueQuery.isFetching}>
            {queueQuery.isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Atualizar
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Novas', counters.new || 0],
            ['Candidatas', counters.candidate || 0],
            ['Conflitos', counters.conflict || 0],
            ['Vinculadas', (counters.matched || 0) + (counters.posted || 0)],
          ].map(([label, value]) => (
            <Card key={label} className="rounded-lg border-slate-200 shadow-sm">
              <CardContent className="p-4">
                <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
                <div className="mt-1 text-2xl font-semibold text-slate-900">{value}</div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="rounded-lg border-slate-200 shadow-sm">
          <CardHeader className="flex flex-col gap-3 space-y-0 lg:flex-row lg:items-center lg:justify-between">
            <CardTitle className="text-base text-slate-900">Fila de revisão</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="h-9 w-[180px] bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pendentes</SelectItem>
                  <SelectItem value="new">Novas</SelectItem>
                  <SelectItem value="candidate">Candidatas</SelectItem>
                  <SelectItem value="conflict">Conflitos</SelectItem>
                  <SelectItem value="matched">Vinculadas</SelectItem>
                  <SelectItem value="posted">Lançadas</SelectItem>
                  <SelectItem value="ignored">Ignoradas</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {queueQuery.error && (
              <Alert variant="destructive" className="mb-4">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Erro ao carregar conciliação</AlertTitle>
                <AlertDescription>{queueQuery.error?.data?.error || 'Não foi possível carregar a fila.'}</AlertDescription>
              </Alert>
            )}

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Conta</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Candidatos</TableHead>
                    <TableHead className="min-w-[360px]">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {queueQuery.isLoading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-28 text-center">
                        <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-400" />
                      </TableCell>
                    </TableRow>
                  ) : visibleTransactions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-28 text-center text-slate-500">
                        Nenhuma transação nesta fila.
                      </TableCell>
                    </TableRow>
                  ) : visibleTransactions.map(transaction => (
                    <TableRow key={transaction.id}>
                      <TableCell>{transaction.transaction_date ? String(transaction.transaction_date).slice(0, 10) : '-'}</TableCell>
                      <TableCell>{transaction.account_name || '-'}</TableCell>
                      <TableCell className="max-w-[340px] truncate font-medium text-slate-900">{transaction.description || '-'}</TableCell>
                      <TableCell className={transaction.direction === 'entrada' ? 'text-emerald-700' : 'text-rose-700'}>
                        {formatCurrency(Number(transaction.amount || 0))}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={statusClass(transaction.reconciliation_status)}>
                          {statusLabel(transaction.reconciliation_status)}
                        </Badge>
                      </TableCell>
                      <TableCell>{transaction.reconciliation_score || 0}</TableCell>
                      <TableCell className="max-w-[180px] truncate text-xs text-slate-500">
                        {Array.isArray(transaction.candidate_lancamento_ids)
                          ? transaction.candidate_lancamento_ids.join(', ')
                          : String(transaction.candidate_lancamento_ids || '-')}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative">
                            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <Input
                              value={manualLinks[transaction.id] || ''}
                              onChange={event => setManualLinks(prev => ({ ...prev, [transaction.id]: event.target.value }))}
                              className="h-8 w-[150px] bg-white pl-7 text-xs"
                              placeholder="ID lançamento"
                            />
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 bg-white"
                            disabled={!manualLinks[transaction.id] || linkMutation.isPending}
                            onClick={() => linkMutation.mutate({ transactionId: transaction.id, lancamentoId: manualLinks[transaction.id] })}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Vincular
                          </Button>
                          <Button
                            size="sm"
                            className="h-8 bg-slate-900 hover:bg-slate-800"
                            disabled={createMutation.isPending}
                            onClick={() => createMutation.mutate(transaction.id)}
                          >
                            Criar
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 text-slate-500"
                            disabled={ignoreMutation.isPending}
                            onClick={() => ignoreMutation.mutate(transaction.id)}
                          >
                            <Unlink className="h-3.5 w-3.5" />
                            Ignorar
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
