import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import CadastroPage from '@/components/cadastros/CadastroPage';
import GenericTable from '@/components/cadastros/GenericTable';
import SimpleForm from '@/components/cadastros/forms/SimpleForm';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

export default function CentrosCusto() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['centrosCusto', empresaSelecionada?.id],
    queryFn: () => base44.entities.CentroCusto.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.CentroCusto.create({ ...data, empresa_id: empresaSelecionada.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['centrosCusto'] });
      setShowForm(false);
      toast.success('Centro de custo criado com sucesso');
    },
    onError: (err) => toast.error('Erro ao criar: ' + err.message)
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.CentroCusto.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['centrosCusto'] });
      setShowForm(false);
      setEditingItem(null);
      toast.success('Centro de custo atualizado com sucesso');
    },
    onError: (err) => toast.error('Erro ao atualizar: ' + err.message)
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.CentroCusto.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['centrosCusto'] });
      setDeleteItem(null);
      toast.success('Centro de custo excluído com sucesso');
    },
    onError: (err) => toast.error('Erro ao excluir: ' + err.message)
  });

  const setAsDefaultMutation = useMutation({
    mutationFn: async (item) => {
      // Remove default from current default
      const currentDefault = items.find(i => i.is_padrao && i.id !== item.id);
      if (currentDefault) {
        await base44.entities.CentroCusto.update(currentDefault.id, { is_padrao: false });
      }
      // Set new default
      await base44.entities.CentroCusto.update(item.id, { is_padrao: !item.is_padrao });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['centrosCusto'] });
      toast.success('Centro de custo padrão atualizado');
    },
    onError: (err) => toast.error('Erro: ' + err.message)
  });

  const handleSave = (data) => {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const filteredData = items.filter(item => 
    item.nome.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <CadastroPage
      title="Centros de Custo"
      buttonText="Novo Centro de Custo"
      onAdd={() => { setEditingItem(null); setShowForm(true); }}
      isLoading={isLoading}
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
    >
      <GenericTable
        columns={[
          { header: 'Nome', accessorKey: 'nome', render: (item) => (
            <div className="flex items-center gap-2">
              <span>{item.nome}</span>
              {item.is_padrao && <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 text-xs">Padrão</Badge>}
            </div>
          )},
          { header: 'Padrão', className: 'w-[120px] text-center', render: (item) => (
            <button
              onClick={(e) => { e.stopPropagation(); setAsDefaultMutation.mutate(item); }}
              className={`text-xs px-3 py-1 rounded-full border transition-colors ${item.is_padrao ? 'bg-emerald-100 border-emerald-300 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'}`}
            >
              {item.is_padrao ? '★ Padrão' : 'Definir'}
            </button>
          )}
        ]}
        data={filteredData}
        onEdit={(item) => { setEditingItem(item); setShowForm(true); }}
        onDelete={setDeleteItem}
      />
      <SimpleForm
        open={showForm}
        onClose={() => setShowForm(false)}
        data={editingItem}
        onSave={handleSave}
        isLoading={createMutation.isPending || updateMutation.isPending}
        title="Centro de Custo"
        label="Nome do Centro de Custo"
      />
      <DeleteConfirmDialog
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem.id)}
        isLoading={deleteMutation.isPending}
        title="Excluir Centro de Custo"
        description={`Deseja excluir o centro de custo ${deleteItem?.nome}?`}
      />
    </CadastroPage>
  );
}