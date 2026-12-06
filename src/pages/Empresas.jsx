import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEmpresa } from '@/components/context/EmpresaContext';
import EmpresaForm from '@/components/empresas/EmpresaForm';
import EmpresaCard from '@/components/empresas/EmpresaCard';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Search, Building2, User, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

export default function Empresas() {
  const [showForm, setShowForm] = useState(false);
  const [editingEmpresa, setEditingEmpresa] = useState(null);
  const [deleteEmpresa, setDeleteEmpresa] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  
  const queryClient = useQueryClient();
  const { empresas, empresaSelecionada, selecionarEmpresa, isLoading: loadingContext } = useEmpresa();

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      const empresa = await base44.entities.Empresa.create(data);
      await base44.entities.UserEmpresa.create({
        user_email: user.email,
        empresa_id: empresa.id,
        role: 'owner'
      });
      return empresa;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['empresas'] });
      queryClient.invalidateQueries({ queryKey: ['userEmpresas'] });
      setShowForm(false);
      toast.success('Empresa criada com sucesso!');
    },
    onError: (error) => {
      toast.error('Erro ao criar empresa: ' + error.message);
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Empresa.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['empresas'] });
      setShowForm(false);
      setEditingEmpresa(null);
      toast.success('Empresa atualizada com sucesso!');
    },
    onError: (error) => {
      toast.error('Erro ao atualizar empresa: ' + error.message);
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (empresa) => {
      const vinculos = await base44.entities.UserEmpresa.filter({ empresa_id: empresa.id });
      for (const vinculo of vinculos) {
        await base44.entities.UserEmpresa.delete(vinculo.id);
      }
      await base44.entities.Empresa.delete(empresa.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['empresas'] });
      queryClient.invalidateQueries({ queryKey: ['userEmpresas'] });
      setDeleteEmpresa(null);
      toast.success('Empresa excluída com sucesso!');
    },
    onError: (error) => {
      toast.error('Erro ao excluir empresa: ' + error.message);
    }
  });

  const handleSave = (data) => {
    if (editingEmpresa) {
      updateMutation.mutate({ id: editingEmpresa.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (empresa) => {
    setEditingEmpresa(empresa);
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingEmpresa(null);
  };

  const filteredEmpresas = empresas.filter(empresa =>
    empresa.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (empresa.cnpj || '').includes(searchTerm) ||
    (empresa.cpf || '').includes(searchTerm)
  );

  const contasEmpresariais = filteredEmpresas.filter(e => e.tipo_conta !== 'pessoal').length;
  const contasPessoais = filteredEmpresas.filter(e => e.tipo_conta === 'pessoal').length;

  if (loadingContext) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Minhas Empresas</h1>
          <p className="text-slate-500 mt-1">Gerencie as empresas que você administra</p>
        </div>
        <Button 
          onClick={() => setShowForm(true)}
          className="bg-brand hover:bg-brand-hover text-white gap-2"
        >
          <Plus className="w-4 h-4" />
          Nova Empresa
        </Button>
      </div>

      {/* Search + Counters */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Buscar por nome, CNPJ ou CPF..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="gap-1.5 py-1.5 px-3 border-slate-200 text-slate-600">
            <Building2 className="w-3.5 h-3.5" />
            Empresariais <span className="font-bold text-slate-800">{contasEmpresariais}</span>
          </Badge>
          <Badge variant="outline" className="gap-1.5 py-1.5 px-3 border-purple-200 text-purple-600">
            <User className="w-3.5 h-3.5" />
            Pessoais <span className="font-bold text-purple-800">{contasPessoais}</span>
          </Badge>
        </div>
      </div>

      {/* Grid de Empresas */}
      {filteredEmpresas.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEmpresas.map((empresa) => (
            <EmpresaCard
              key={empresa.id}
              empresa={empresa}
              isSelected={empresaSelecionada?.id === empresa.id}
              onEdit={handleEdit}
              onDelete={setDeleteEmpresa}
              onSelect={selecionarEmpresa}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-16">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
            <Building2 className="w-8 h-8 text-slate-400" />
          </div>
          <h3 className="text-lg font-semibold text-slate-700 mb-2">
            {searchTerm ? 'Nenhuma empresa encontrada' : 'Nenhuma empresa cadastrada'}
          </h3>
          <p className="text-slate-500 mb-6">
            {searchTerm 
              ? 'Tente ajustar os termos de busca' 
              : 'Crie sua primeira empresa para começar a usar o sistema'}
          </p>
          {!searchTerm && (
            <Button 
              onClick={() => setShowForm(true)}
              className="bg-brand hover:bg-brand-hover text-white gap-2"
            >
              <Plus className="w-4 h-4" />
              Criar Primeira Empresa
            </Button>
          )}
        </div>
      )}

      {/* Modals */}
      <EmpresaForm
        open={showForm}
        onClose={handleCloseForm}
        empresa={editingEmpresa}
        onSave={handleSave}
        isLoading={createMutation.isPending || updateMutation.isPending}
      />

      <DeleteConfirmDialog
        open={!!deleteEmpresa}
        onClose={() => setDeleteEmpresa(null)}
        onConfirm={() => deleteMutation.mutate(deleteEmpresa)}
        title="Excluir empresa"
        description={`Tem certeza que deseja excluir a empresa "${deleteEmpresa?.nome}"? Todos os dados financeiros relacionados serão perdidos permanentemente.`}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}