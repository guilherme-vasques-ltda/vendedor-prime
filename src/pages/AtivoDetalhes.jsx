import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, ArrowLeft, Trash2, Edit2 } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { createPageUrl } from '@/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

export default function AtivoDetalhes() {
  const { empresaSelecionada } = useEmpresa();
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const ativoId = params.get('id');
  const queryClient = useQueryClient();
  const [baixaOpen, setBaixaOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editData, setEditData] = useState({
    descricao: '', codigo: '', categoria: '', localizacao: '',
    vida_util_meses: 60, valor_residual: 0
  });
  const [isEditing, setIsEditing] = useState(false);

  const { data: details, isLoading } = useQuery({
    queryKey: ['ativoDetalhes', ativoId],
    queryFn: async () => {
      if (!ativoId) return null;
      const res = await base44.functions.invoke('getAtivoDetalhes', { ativoId });
      return res.data || res;
    },
    enabled: !!ativoId
  });

  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);

  const [baixaData, setBaixaData] = useState({ data_baixa: new Date().toISOString().split('T')[0], valor_baixa: '0', motivo_baixa: '' });

  const handleBaixa = async (e) => {
      e.preventDefault();
      try {
          await base44.functions.invoke('managePatrimonio', {
              action: 'writeOff',
              payload: { id: ativoId, empresa_id: empresaSelecionada?.id, ...baixaData }
          });
          toast.success('Ativo baixado com sucesso');
          queryClient.invalidateQueries(['ativoDetalhes']);
          setBaixaOpen(false);
      } catch (err) {
          toast.error('Erro ao baixar ativo');
      }
  };

  const openEditDialog = () => {
    if (details?.asset) {
      setEditData({
        descricao: details.asset.descricao || '',
        codigo: details.asset.codigo || '',
        categoria: details.asset.categoria || '',
        localizacao: details.asset.localizacao || '',
        vida_util_meses: details.asset.vida_util_meses || 60,
        valor_residual: details.asset.valor_residual || 0
      });
      setEditOpen(true);
    }
  };

  const handleEdit = async (e) => {
    e.preventDefault();
    setIsEditing(true);
    try {
      await base44.entities.PatrimonioAtivo.update(ativoId, editData);
      toast.success('Ativo atualizado com sucesso!');
      queryClient.invalidateQueries(['ativoDetalhes']);
      queryClient.invalidateQueries(['balancoPatrimonial']);
      setEditOpen(false);
    } catch (err) {
      toast.error('Erro ao atualizar ativo');
    } finally {
      setIsEditing(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await base44.functions.invoke('managePatrimonio', {
        action: 'deleteAsset',
        payload: { id: ativoId, empresa_id: empresaSelecionada?.id }
      });
      toast.success('Ativo excluído com sucesso!');
      queryClient.invalidateQueries(['balancoPatrimonial']);
      navigate(createPageUrl('Patrimonio'));
    } catch (err) {
      toast.error('Erro ao excluir ativo');
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) return <div className="min-h-screen flex flex-col items-center justify-center gap-3"><Loader2 className="w-8 h-8 animate-spin text-brand" /><p className="text-slate-500 text-sm">Carregando...</p></div>;
  if (!details) return <div className="p-8">Ativo não encontrado.</div>;

  const { asset, history, totalDep, valorAtual } = details;

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
            <Button asChild variant="ghost" size="icon">
                <Link to={createPageUrl('Patrimonio')}><ArrowLeft className="w-5 h-5" /></Link>
            </Button>
            <div>
                <h1 className="text-2xl font-bold text-slate-800">{asset.descricao}</h1>
                <p className="text-slate-500 text-sm">{asset.categoria} • {asset.codigo || 'S/ Cód'}</p>
            </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={openEditDialog} className="gap-2">
            <Edit2 className="w-4 h-4" /> Editar
          </Button>
          {history.length === 0 && (
            <Button variant="outline" className="gap-2 text-red-600 hover:text-red-700 border-red-200 hover:border-red-300 hover:bg-red-50" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="w-4 h-4" /> Excluir
            </Button>
          )}
          {asset.status === 'em_uso' && (
            <Button variant="destructive" onClick={() => setBaixaOpen(true)} className="gap-2">
              <Trash2 className="w-4 h-4" /> Baixar Ativo
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Valor de Aquisição</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-bold">{formatCurrency(asset.valor_aquisicao)}</div></CardContent>
        </Card>
        <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Depreciação Acumulada</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-bold text-red-600">{formatCurrency(totalDep)}</div></CardContent>
        </Card>
        <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Valor Contábil Atual</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-bold text-emerald-600">{formatCurrency(valorAtual)}</div></CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-6">
             <Card>
                <CardHeader><CardTitle>Informações</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-2 text-sm">
                        <span className="text-slate-500">Localização:</span>
                        <span className="font-medium">{asset.localizacao || '-'}</span>
                        
                        <span className="text-slate-500">Aquisição:</span>
                        <span className="font-medium">{new Date(asset.data_aquisicao).toLocaleDateString()}</span>

                        <span className="text-slate-500">Início Dep.:</span>
                        <span className="font-medium">{new Date(asset.inicio_depreciacao).toLocaleDateString()}</span>
                        
                        <span className="text-slate-500">Vida Útil:</span>
                        <span className="font-medium">{asset.vida_util_meses} meses</span>

                        <span className="text-slate-500">Status:</span>
                        <span className="font-medium capitalize">{asset.status.replace('_', ' ')}</span>
                    </div>
                </CardContent>
             </Card>
          </div>

          <div className="lg:col-span-2">
            <Card>
                <CardHeader><CardTitle>Histórico de Depreciação</CardTitle></CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Competência</TableHead>
                                <TableHead>Valor Depreciado</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {history.length === 0 ? (
                                <TableRow><TableCell colSpan={2} className="text-center py-4 text-slate-500">Nenhuma depreciação registrada.</TableCell></TableRow>
                            ) : (
                                history.map(h => (
                                    <TableRow key={h.id}>
                                        <TableCell>{new Date(h.data_referencia).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</TableCell>
                                        <TableCell>{formatCurrency(h.valor)}</TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
          </div>
      </div>

      <Dialog open={baixaOpen} onOpenChange={setBaixaOpen}>
        <DialogContent>
            <DialogHeader>
              <DialogTitle>Baixar Ativo</DialogTitle>
              <DialogDescription className="sr-only">Formulário para baixar o ativo</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleBaixa} className="space-y-4">
                <div className="space-y-2">
                    <Label>Data da Baixa</Label>
                    <Input type="date" value={baixaData.data_baixa} onChange={e => setBaixaData({...baixaData, data_baixa: e.target.value})} required />
                </div>
                <div className="space-y-2">
                    <Label>Valor de Venda (Se houver)</Label>
                    <Input type="number" step="0.01" value={baixaData.valor_baixa} onChange={e => setBaixaData({...baixaData, valor_baixa: e.target.value})} />
                </div>
                <div className="space-y-2">
                    <Label>Motivo</Label>
                    <Textarea value={baixaData.motivo_baixa} onChange={e => setBaixaData({...baixaData, motivo_baixa: e.target.value})} placeholder="Ex: Venda, Quebra, Obsolescência..." />
                </div>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setBaixaOpen(false)}>Cancelar</Button>
                    <Button type="submit" variant="destructive">Confirmar Baixa</Button>
                </DialogFooter>
            </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Editar Ativo</DialogTitle>
            <DialogDescription className="sr-only">Formulário para editar o ativo</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEdit} className="space-y-4">
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Input value={editData.descricao} onChange={e => setEditData({...editData, descricao: e.target.value})} required />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Código / Plaqueta</Label>
                <Input value={editData.codigo} onChange={e => setEditData({...editData, codigo: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>Categoria</Label>
                <Input value={editData.categoria} onChange={e => setEditData({...editData, categoria: e.target.value})} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Localização</Label>
              <Input value={editData.localizacao} onChange={e => setEditData({...editData, localizacao: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Vida Útil (Meses)</Label>
                <Input type="number" value={editData.vida_util_meses} onChange={e => setEditData({...editData, vida_util_meses: Number(e.target.value)})} required />
              </div>
              <div className="space-y-2">
                <Label>Valor Residual (R$)</Label>
                <Input type="number" step="0.01" value={editData.valor_residual} onChange={e => setEditData({...editData, valor_residual: Number(e.target.value)})} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)} disabled={isEditing}>Cancelar</Button>
              <Button type="submit" disabled={isEditing}>
                {isEditing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Excluir Ativo"
        description="Tem certeza que deseja excluir este ativo? Esta ação não pode ser desfeita."
        isLoading={isDeleting}
      />
    </div>
  );
}