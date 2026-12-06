import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Plus, Loader2, DollarSign, Calendar, ChevronRight, Trash2 } from 'lucide-react';
import EmprestimoForm from '@/components/emprestimos/EmprestimoForm';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { formatCurrency } from '@/utils/financeConstants';

export default function Emprestimos() {
  const { empresaSelecionada } = useEmpresa();
  const [showForm, setShowForm] = useState(false);
  const [loanToDelete, setLoanToDelete] = useState(null);
  const queryClient = useQueryClient(); // Ensure this is available or add import if missing (it was missing in file)

  const handleDelete = async () => {
    if (!loanToDelete) return;
    try {
      await base44.functions.invoke('manageEmprestimos', {
        action: 'delete',
        payload: { emprestimo_id: loanToDelete, empresa_id: empresaSelecionada.id }
      });
      toast.success("Empréstimo excluído com sucesso");
      queryClient.invalidateQueries(['emprestimos']);
    } catch (error) {
      console.error(error);
      toast.error("Erro ao excluir empréstimo");
    } finally {
      setLoanToDelete(null);
    }
  };

  // Fetch Loans
  const { data: emprestimos = [], isLoading } = useQuery({
    queryKey: ['emprestimos', empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada) return [];
      const res = await fetch(`/api/functions/getEmprestimosList?empresa_id=${empresaSelecionada.id}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao buscar empréstimos');
      return res.json();
    },
    enabled: !!empresaSelecionada
  });

  if (isLoading) {
    return <div className="min-h-screen flex flex-col items-center justify-center gap-3"><Loader2 className="w-8 h-8 animate-spin text-brand" /><p className="text-slate-500 text-sm">Carregando...</p></div>;
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Empréstimos</h1>
          <p className="text-slate-500">Gerencie seus empréstimos e financiamentos</p>
        </div>
        <Button onClick={() => setShowForm(true)} className="gap-2">
          <Plus className="w-4 h-4" /> Adicionar Empréstimo
        </Button>
      </div>

      {emprestimos.length > 0 && (() => {
        const totalPago = emprestimos.reduce((s, l) => s + (l.totalPaid || 0), 0);
        const totalAPagar = emprestimos.reduce((s, l) => s + (l.remainingAmount || 0), 0);
        const totalGeral = totalPago + totalAPagar;
        const tomadoGeral = emprestimos.reduce((s, l) => s + (parseFloat(l.valor_principal) || 0), 0);
        return (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-lg border p-4">
              <p className="text-xs text-slate-500 mb-1">Total Tomado</p>
              <p className="text-lg font-semibold text-slate-800">{formatCurrency(tomadoGeral)}</p>
            </div>
            <div className="bg-white rounded-lg border p-4">
              <p className="text-xs text-slate-500 mb-1">Já Pago</p>
              <p className="text-lg font-semibold text-emerald-600">{formatCurrency(totalPago)}</p>
            </div>
            <div className="bg-white rounded-lg border p-4">
              <p className="text-xs text-slate-500 mb-1">A Pagar</p>
              <p className="text-lg font-semibold text-red-600">{formatCurrency(totalAPagar)}</p>
            </div>
            <div className="bg-white rounded-lg border p-4">
              <p className="text-xs text-slate-500 mb-1">Total Financiado</p>
              <p className="text-lg font-semibold text-slate-800">{formatCurrency(totalGeral)}</p>
            </div>
          </div>
        );
      })()}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {emprestimos.map(loan => {
            const progress = (loan.paidCount / loan.numero_parcelas) * 100;
            return (
                <Card key={loan.id} className="hover:shadow-md transition-shadow">
                    <CardHeader className="pb-3 relative group">
                        <div className="flex justify-between items-start gap-2 pr-8">
                            <CardTitle className="text-lg font-semibold truncate">{loan.descricao}</CardTitle>
                            <div className={`px-2 py-0.5 rounded text-xs font-medium ${loan.status === 'ativo' ? 'bg-emerald-100 text-emerald-800' : 'bg-yellow-100 text-yellow-800'}`}>
                                {loan.status === 'ativo' ? 'Ativo' : 'Simulação'}
                            </div>
                        </div>
                        <CardDescription>{formatCurrency(loan.valor_principal)} Tomados</CardDescription>
                        
                        <Button 
                            variant="ghost" 
                            size="icon" 
                            className="absolute top-3 right-3 text-slate-400 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setLoanToDelete(loan.id);
                            }}
                        >
                            <Trash2 className="w-4 h-4" />
                        </Button>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <div className="flex justify-between text-sm text-slate-600">
                                <span>{loan.paidCount}/{loan.numero_parcelas} parcelas</span>
                                <span>{Math.round(progress)}%</span>
                            </div>
                            <Progress value={progress} className="h-2" />
                        </div>

                        <div className="pt-2 space-y-3">
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-slate-500 flex items-center gap-2">
                                    <DollarSign className="w-4 h-4" /> Pago
                                </span>
                                <span className="font-medium text-emerald-600">{formatCurrency(loan.totalPaid)}</span>
                            </div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-slate-500 flex items-center gap-2">
                                    <DollarSign className="w-4 h-4" /> A pagar
                                </span>
                                <span className="font-medium text-red-600">{formatCurrency(loan.remainingAmount || 0)}</span>
                            </div>
                            {loan.nextInstallment && (
                                <div className="flex items-center justify-between text-sm">
                                    <span className="text-slate-500 flex items-center gap-2">
                                        <Calendar className="w-4 h-4" /> Próxima
                                    </span>
                                    <div className="text-right">
                                        <div className="font-medium">{new Date(loan.nextInstallment.data_vencimento).toLocaleDateString('pt-BR')}</div>
                                        <div className="text-xs text-slate-500">{formatCurrency(loan.nextInstallment.valor)}</div>
                                    </div>
                                </div>
                            )}
                        </div>

                        <Button asChild variant="outline" className="w-full mt-4">
                            <Link to={createPageUrl(`EmprestimoDetalhes?id=${loan.id}`)}>
                                Ver Detalhes <ChevronRight className="w-4 h-4 ml-1" />
                            </Link>
                        </Button>
                    </CardContent>
                </Card>
            );
        })}
        
        {emprestimos.length === 0 && (
            <div className="col-span-full text-center py-12 text-slate-500 bg-white rounded-lg border border-dashed border-slate-300">
                Nenhum empréstimo cadastrado.
            </div>
        )}
      </div>

      <EmprestimoForm open={showForm} onClose={() => setShowForm(false)} />

      <AlertDialog open={!!loanToDelete} onOpenChange={() => setLoanToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Empréstimo</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir este empréstimo? Esta ação é irreversível e excluirá todas as contas a pagar/receber e lançamentos vinculados a ele.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}