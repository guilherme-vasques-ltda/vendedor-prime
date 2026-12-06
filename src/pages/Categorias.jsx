import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import CategoriaForm from '@/components/cadastros/forms/CategoriaForm';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Search, Loader2, RotateCcw } from 'lucide-react';
import CategoriaTree from '@/components/categorias/CategoriaTree';
import CategoriaImportExport from '@/components/categorias/CategoriaImportExport';

export default function Categorias() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [defaultParentId, setDefaultParentId] = useState(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const { data: categorias = [], isLoading } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Categoria.create({ ...data, empresa_id: empresaSelecionada.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      setShowForm(false);
      toast.success('Categoria criada com sucesso');
    },
    onError: (err) => toast.error('Erro ao criar: ' + err.message)
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Categoria.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      setShowForm(false);
      setEditingItem(null);
      toast.success('Categoria atualizada com sucesso');
    },
    onError: (err) => toast.error('Erro ao atualizar: ' + err.message)
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Categoria.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      setDeleteItem(null);
      toast.success('Categoria excluída com sucesso');
    },
    onError: (err) => toast.error('Erro ao excluir: ' + err.message)
  });

  const resetMutation = useMutation({
    mutationFn: () => base44.functions.invoke('resetCategoriasToStandard', {
      payload: { empresaId: empresaSelecionada.id, resetDre: true }
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      queryClient.invalidateQueries({ queryKey: ['dreEstrutura'] });
      setResetConfirmOpen(false);
      toast.success('Categorias e DRE redefinidos para o padrão E-commerce');
    },
    onError: (err) => toast.error('Erro ao redefinir: ' + err.message)
  });

  const handleSave = (data) => {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleAddSub = (parentCategory) => {
    setEditingItem(null);
    setDefaultParentId(parentCategory.id);
    setShowForm(true);
  };

  const handleAdd = () => {
    setEditingItem(null);
    setDefaultParentId(null);
    setShowForm(true);
  };

  const handleEdit = (item) => {
    setEditingItem(item);
    setDefaultParentId(null);
    setShowForm(true);
  };

  // Filter: show categories that match or whose parent matches
  const filteredCategorias = searchTerm
    ? categorias.filter(c => {
        const matchSelf = c.nome.toLowerCase().includes(searchTerm.toLowerCase());
        const parent = categorias.find(p => p.id === c.parent_id);
        const matchParent = parent && parent.nome.toLowerCase().includes(searchTerm.toLowerCase());
        return matchSelf || matchParent;
      })
    : categorias;

  return (
    <div className="p-6 lg:p-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Gerenciar Categorias</h1>
        <div className="flex flex-wrap gap-2">
          <CategoriaImportExport categorias={categorias} empresaId={empresaSelecionada?.id} />
          <Button variant="outline" onClick={() => setResetConfirmOpen(true)} className="gap-2">
            <RotateCcw className="w-4 h-4" /> Padrão E-commerce
          </Button>
          <Button onClick={handleAdd} className="bg-brand hover:bg-brand-hover gap-2">
            <Plus className="w-4 h-4" /> Nova Categoria
          </Button>
        </div>
      </div>

      <div className="relative w-72 mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          placeholder="Buscar..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          className="pl-9"
        />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-brand" />
        </div>
      ) : (
        <CategoriaTree
          categorias={filteredCategorias}
          onEdit={handleEdit}
          onDelete={setDeleteItem}
          onAddSub={handleAddSub}
        />
      )}

      <CategoriaForm
        open={showForm}
        onClose={() => { setShowForm(false); setDefaultParentId(null); }}
        data={editingItem}
        defaultParentId={defaultParentId}
        onSave={handleSave}
        isLoading={createMutation.isPending || updateMutation.isPending}
        categoriasPai={categorias}
      />
      <DeleteConfirmDialog
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem.id)}
        isLoading={deleteMutation.isPending}
        title="Excluir Categoria"
        description={`Deseja excluir a categoria "${deleteItem?.nome}"?`}
      />
      <DeleteConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => resetMutation.mutate()}
        isLoading={resetMutation.isPending}
        title="Usar Padrão E-commerce"
        description="Isso APAGARÁ TODAS as categorias atuais e recriará a estrutura padrão E-commerce (7 grupos, ~50 categorias em 3 níveis). A estrutura do DRE também será redefinida e vinculada automaticamente. Lançamentos existentes perderão a referência de categoria."
        confirmText="Sim, Redefinir Tudo"
      />
    </div>
  );
}