import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Loader2, Warehouse, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

const tipoOptions = [
  { value: 'proprio', label: 'Próprio' },
  { value: 'full_amazon', label: 'Full Amazon' },
  { value: 'full_mercadolivre', label: 'Full Mercado Livre' }
];

function FormDialog({ open, onClose, deposito = null, onSave, allDepositos = [] }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    nome: deposito?.nome || '',
    tipo: deposito?.tipo || '',
    descricao: deposito?.descricao || '',
    ativo: deposito?.ativo ?? true,
    deposito_custo_id: deposito?.deposito_custo_id || '',
    considera_fechamento: deposito?.considera_fechamento ?? true,
    is_principal: deposito?.is_principal ?? false,
    is_padrao_devolucao: deposito?.is_padrao_devolucao ?? false
  });

  React.useEffect(() => {
    setFormData({
      nome: deposito?.nome || '',
      tipo: deposito?.tipo || '',
      descricao: deposito?.descricao || '',
      ativo: deposito?.ativo ?? true,
      deposito_custo_id: deposito?.deposito_custo_id || '',
      considera_fechamento: deposito?.considera_fechamento ?? true,
      is_principal: deposito?.is_principal ?? false,
      is_padrao_devolucao: deposito?.is_padrao_devolucao ?? false
    });
  }, [deposito]);

  const isFullType = formData.tipo === 'full_amazon' || formData.tipo === 'full_mercadolivre';
  const availableDepositos = allDepositos.filter(d => d.id !== deposito?.id && d.ativo);

  const handleSubmit = async () => {
    if (!formData.nome.trim()) {
      toast.error('Nome é obrigatório');
      return;
    }

    setIsSubmitting(true);
    try {
      const dataToSave = { ...formData };
      if (!isFullType) dataToSave.deposito_custo_id = null;
      await onSave(dataToSave);
      setFormData({ nome: '', tipo: '', descricao: '', ativo: true, deposito_custo_id: '', considera_fechamento: true, is_principal: false, is_padrao_devolucao: false });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{deposito ? 'Editar Depósito' : 'Novo Depósito'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label htmlFor="nome">Nome *</Label>
            <Input
              id="nome"
              value={formData.nome}
              onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
              placeholder="Nome do depósito"
            />
          </div>
          <div>
            <Label htmlFor="tipo">Tipo</Label>
            <Select value={formData.tipo} onValueChange={(value) => {
              const isFullType = value === 'full_amazon' || value === 'full_mercadolivre';
              setFormData({ ...formData, tipo: value, deposito_custo_id: isFullType ? formData.deposito_custo_id : '', considera_fechamento: isFullType ? false : formData.considera_fechamento });
            }}>
              <SelectTrigger id="tipo">
                <SelectValue placeholder="Selecione um tipo" />
              </SelectTrigger>
              <SelectContent>
                {tipoOptions.map(option => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {isFullType && (
            <div>
              <Label htmlFor="deposito_custo">Usar custo de outro Depósito</Label>
              <Select value={formData.deposito_custo_id || '_none'} onValueChange={(value) => setFormData({ ...formData, deposito_custo_id: value === '_none' ? '' : value })}>
                <SelectTrigger id="deposito_custo">
                  <SelectValue placeholder="Selecione o depósito de custo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">Nenhum (usar custo próprio)</SelectItem>
                  {availableDepositos.map(d => (
                    <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-slate-500 mt-1">Quando marcado, o custo médio será buscado do depósito selecionado ao invés do próprio.</p>
            </div>
          )}
          <div>
            <Label htmlFor="descricao">Descrição</Label>
            <Input
              id="descricao"
              value={formData.descricao}
              onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
              placeholder="Descrição do depósito"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="ativo"
              checked={formData.ativo}
              onChange={(e) => setFormData({ ...formData, ativo: e.target.checked })}
              className="rounded border-gray-300"
            />
            <Label htmlFor="ativo" className="mb-0 cursor-pointer">Ativo</Label>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="considera_fechamento"
                checked={formData.considera_fechamento}
                onChange={(e) => setFormData({ ...formData, considera_fechamento: e.target.checked })}
                className="rounded border-gray-300"
              />
              <Label htmlFor="considera_fechamento" className="mb-0 cursor-pointer">Considera para Fechamento</Label>
            </div>
            <p className="text-xs text-slate-500 mt-1">Se desmarcado, os saldos deste depósito não serão considerados no cálculo do CMV no fechamento do período.</p>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="is_principal"
                checked={formData.is_principal}
                onChange={(e) => setFormData({ ...formData, is_principal: e.target.checked })}
                className="rounded border-gray-300"
              />
              <Label htmlFor="is_principal" className="mb-0 cursor-pointer">Depósito Principal</Label>
            </div>
            <p className="text-xs text-slate-500 mt-1">Usado como referência de custo médio</p>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="is_padrao_devolucao"
                checked={formData.is_padrao_devolucao}
                onChange={(e) => setFormData({ ...formData, is_padrao_devolucao: e.target.checked })}
                className="rounded border-gray-300"
              />
              <Label htmlFor="is_padrao_devolucao" className="mb-0 cursor-pointer">Padrão para Devoluções</Label>
            </div>
            <p className="text-xs text-slate-500 mt-1">Recebe mercadorias devolvidas</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            {deposito ? 'Atualizar' : 'Criar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function EstoqueDepositos() {
  const { empresaSelecionada } = useEmpresa();
  const [showForm, setShowForm] = useState(false);
  const [editingDeposito, setEditingDeposito] = useState(null);
  const [isDeleting, setIsDeleting] = useState(null);
  const queryClient = useQueryClient();

  const { data: depositos = [], isLoading } = useQuery({
    queryKey: ['estoqueDepositos', empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada) return [];
      const res = await base44.entities.EstoqueDeposito.filter({ empresa_id: empresaSelecionada.id });
      return Array.isArray(res) ? res : [];
    },
    enabled: !!empresaSelecionada
  });

  const handleSave = async (formData) => {
    try {
      if (editingDeposito) {
        await base44.entities.EstoqueDeposito.update(editingDeposito.id, {
          ...formData,
          empresa_id: empresaSelecionada.id
        });
        toast.success('Depósito atualizado com sucesso!');
      } else {
        await base44.entities.EstoqueDeposito.create({
          ...formData,
          empresa_id: empresaSelecionada.id
        });
        toast.success('Depósito criado com sucesso!');
      }
      setEditingDeposito(null);
      queryClient.invalidateQueries(['estoqueDepositos']);
    } catch (error) {
      console.error(error);
      toast.error(editingDeposito ? 'Erro ao atualizar depósito' : 'Erro ao criar depósito');
    }
  };

  const handleDelete = async (id) => {
    setIsDeleting(id);
    try {
      await base44.entities.EstoqueDeposito.delete(id);
      toast.success('Depósito deletado com sucesso!');
      queryClient.invalidateQueries(['estoqueDepositos']);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao deletar depósito');
    } finally {
      setIsDeleting(null);
    }
  };

  const getTipoLabel = (tipo) => {
    const option = tipoOptions.find(o => o.value === tipo);
    return option ? option.label : tipo;
  };

  if (isLoading) {
    return <div className="min-h-screen flex flex-col items-center justify-center gap-3"><Loader2 className="w-8 h-8 animate-spin text-brand" /><p className="text-slate-500 text-sm">Carregando...</p></div>;
  }

  const totalDepositos = depositos.length;
  const depositosAtivos = depositos.filter(d => d.ativo).length;

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Estoque de Depósitos</h1>
          <p className="text-slate-500">Gestão de locais de armazenagem</p>
        </div>
        <Button onClick={() => {
          setEditingDeposito(null);
          setShowForm(true);
        }} className="gap-2">
          <Plus className="w-4 h-4" /> Novo Depósito
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Total de Depósitos</CardTitle>
            <Warehouse className="w-4 h-4 text-slate-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalDepositos}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Depósitos Ativos</CardTitle>
            <Warehouse className="w-4 h-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{depositosAtivos}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Depósitos Cadastrados</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Fechamento</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {depositos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-6 text-slate-500">Nenhum depósito cadastrado.</TableCell>
                </TableRow>
              ) : (
                depositos.map(deposito => (
                  <TableRow key={deposito.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {deposito.nome}
                        {deposito.is_principal && (
                          <Badge className="bg-blue-100 text-blue-800 border-blue-200" variant="outline">Principal</Badge>
                        )}
                        {deposito.is_padrao_devolucao && (
                          <Badge className="bg-amber-100 text-amber-800 border-amber-200" variant="outline">Devoluções</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{deposito.tipo ? getTipoLabel(deposito.tipo) : '-'}</TableCell>
                    <TableCell className="text-slate-600">
                      {deposito.descricao || '-'}
                      {deposito.deposito_custo_id && (
                        <div className="text-xs text-blue-600 mt-0.5">Custo: {depositos.find(d => d.id === deposito.deposito_custo_id)?.nome || '-'}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={deposito.ativo ? 'success' : 'secondary'} className={deposito.ativo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-800'}>
                        {deposito.ativo ? 'Ativo' : 'Inativo'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={deposito.considera_fechamento !== false ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-600 border-red-200'}>
                        {deposito.considera_fechamento !== false ? 'Sim' : 'Não'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingDeposito(deposito);
                            setShowForm(true);
                          }}
                          className="gap-1"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(deposito.id)}
                          disabled={isDeleting === deposito.id}
                          className="gap-1 text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          {isDeleting === deposito.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <FormDialog
        open={showForm}
        onClose={() => {
          setShowForm(false);
          setEditingDeposito(null);
        }}
        deposito={editingDeposito}
        onSave={handleSave}
        allDepositos={depositos}
      />
    </div>
  );
}
