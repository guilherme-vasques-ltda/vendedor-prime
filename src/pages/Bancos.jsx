import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import CadastroPage from '@/components/cadastros/CadastroPage';
import GenericTable from '@/components/cadastros/GenericTable';
import BancoForm from '@/components/cadastros/forms/BancoForm';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { toast } from 'sonner';

export default function Bancos() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');

  const { data: bancos = [], isLoading } = useQuery({
    queryKey: ['bancos', empresaSelecionada?.id],
    queryFn: () => base44.entities.Banco.filter({ empresa_id: empresaSelecionada.id }),
    enabled: !!empresaSelecionada
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Banco.create({ ...data, empresa_id: empresaSelecionada.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bancos'] });
      setShowForm(false);
      toast.success('Banco criado com sucesso');
    },
    onError: (err) => toast.error('Erro ao criar: ' + err.message)
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Banco.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bancos'] });
      setShowForm(false);
      setEditingItem(null);
      toast.success('Banco atualizado com sucesso');
    },
    onError: (err) => toast.error('Erro ao atualizar: ' + err.message)
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Banco.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bancos'] });
      setDeleteItem(null);
      toast.success('Banco excluído com sucesso');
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

  const filteredData = bancos.filter(item => 
    item.nome?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    item.codigo?.toString().toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <CadastroPage
      title="Gerenciar Bancos"
      buttonText="Novo Banco"
      onAdd={() => { setEditingItem(null); setShowForm(true); }}
      isLoading={isLoading}
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
      searchPlaceholder="Buscar por nome ou código..."
    >
      <GenericTable
        columns={[
          { header: 'Código', accessorKey: 'codigo', className: 'w-[100px] font-mono' },
          { header: 'Nome do Banco', accessorKey: 'nome' }
        ]}
        data={filteredData}
        onEdit={(item) => { setEditingItem(item); setShowForm(true); }}
        onDelete={setDeleteItem}
      />
      <BancoForm
        open={showForm}
        onClose={() => setShowForm(false)}
        data={editingItem}
        onSave={handleSave}
        isLoading={createMutation.isPending || updateMutation.isPending}
      />
      <DeleteConfirmDialog
        open={!!deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteMutation.mutate(deleteItem.id)}
        isLoading={deleteMutation.isPending}
        title="Excluir Banco"
        description={`Deseja excluir o banco ${deleteItem?.nome}?`}
      />
    </CadastroPage>
  );
}