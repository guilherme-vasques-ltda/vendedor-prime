import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import CadastroPage from '@/components/cadastros/CadastroPage';
import GenericTable from '@/components/cadastros/GenericTable';
import SimpleForm from '@/components/cadastros/forms/SimpleForm';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Tag as TagIcon } from 'lucide-react';

export default function Tags() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['tags', empresaSelecionada?.id],
    queryFn: () => base44.entities.Tag.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Tag.create({ ...data, empresa_id: empresaSelecionada.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      setShowForm(false);
      toast.success('Tag criada com sucesso');
    },
    onError: (err) => toast.error('Erro ao criar: ' + err.message)
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Tag.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      setShowForm(false);
      setEditingItem(null);
      toast.success('Tag atualizada com sucesso');
    },
    onError: (err) => toast.error('Erro ao atualizar: ' + err.message)
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Tag.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] });
      setDeleteItem(null);
      toast.success('Tag excluída com sucesso');
    },
    onError: (err) => toast.error('Erro ao excluir: ' + err.message)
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
      title="Tags"
      buttonText="Nova Tag"
      onAdd={() => { setEditingItem(null); setShowForm(true); }}
      isLoading={isLoading}
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
    >
      <GenericTable
        columns={[
          { 
            header: 'Tag', 
            accessorKey: 'nome',
            render: (item) => (
              <Badge variant="outline" className="pl-1 pr-2 py-1 gap-1 text-sm font-normal">
                <TagIcon className="w-3 h-3 text-slate-500" />
                {item.nome}
              </Badge>
            )
          }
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
        title="Tag"
        label="Nome da Tag"
      />
      <DeleteConfirmDialog
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem.id)}
        isLoading={deleteMutation.isPending}
        title="Excluir Tag"
        description={`Deseja excluir a tag ${deleteItem?.nome}?`}
      />
    </CadastroPage>
  );
}