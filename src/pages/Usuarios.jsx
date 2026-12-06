import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Search, Plus, User, Shield, MoreVertical, Trash2, Edit2, Loader2, Mail, Link as LinkIcon, Send } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { toast } from 'sonner';
import UsuarioForm from '@/components/usuarios/UsuarioForm';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';

export default function UsuariosPage() {
  const { userEmpresas, empresas, isLoading: isLoadingEmpresa } = useEmpresa();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userToDelete, setUserToDelete] = useState(null);

  // 1. Identify companies I can manage
  const myManagedEmpresaIds = userEmpresas
    .filter(ue => ['owner', 'admin'].includes(ue.role))
    .map(ue => ue.empresa_id);

  const myManagedCompanies = empresas.filter(e => myManagedEmpresaIds.includes(e.id));

  // 2. Fetch Team
  const { data: team = [], isLoading } = useQuery({
    queryKey: ['team'],
    queryFn: async () => {
        const { data } = await base44.functions.invoke('manageTeam', { action: 'list', payload: {} });
        return data;
    },
    enabled: myManagedEmpresaIds.length > 0 // Only fetch if I manage anything
  });

  // 3. Mutations
  const saveMutation = useMutation({
    mutationFn: (payload) => base44.functions.invoke('manageTeam', { action: 'save', payload }),
    onSuccess: () => {
        queryClient.invalidateQueries(['team']);
        setFormOpen(false);
        setEditingUser(null);
        toast.success('Usuário salvo com sucesso!');
    },
    onError: (err) => toast.error('Erro ao salvar: ' + err.message)
  });

  const deleteMutation = useMutation({
    mutationFn: (user) => base44.functions.invoke('manageTeam', { action: 'remove_user', payload: { email: user.email } }),
    onSuccess: () => {
        queryClient.invalidateQueries(['team']);
        setUserToDelete(null);
        toast.success('Usuário removido com sucesso!');
    },
    onError: (err) => toast.error('Erro ao remover: ' + err.message)
  });

  const resendInviteMutation = useMutation({
    mutationFn: (email) => base44.functions.invoke('manageTeam', { action: 'resend_invite', payload: { email } }),
    onSuccess: () => toast.success('Convite reenviado com sucesso!'),
    onError: (err) => toast.error('Erro ao reenviar convite: ' + err.message)
  });

  // Handlers
  const handleEdit = (user) => {
    setEditingUser(user);
    setFormOpen(true);
  };

  const handleDelete = (user) => {
    setUserToDelete(user);
  };

  const handleSave = (data) => {
    saveMutation.mutate(data);
  };

  // Filter
  const filteredTeam = team.filter(u => 
    u.email.toLowerCase().includes(searchTerm.toLowerCase()) || 
    (u.nome && u.nome.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  // Helper for Avatar Initials
  const getInitials = (name, email) => {
    if (name) return name.substring(0, 2).toUpperCase();
    return email.substring(0, 2).toUpperCase();
  };

  if (isLoadingEmpresa) {
    return (
        <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-brand" />
        </div>
    );
  }

  if (myManagedEmpresaIds.length === 0) {
    return (
        <div className="p-8 flex flex-col items-center justify-center text-center h-[80vh]">
            <div className="bg-slate-100 p-4 rounded-full mb-4">
                <Shield className="w-12 h-12 text-slate-400" />
            </div>
            <h2 className="text-xl font-semibold text-slate-800">Acesso Restrito</h2>
            <p className="text-slate-500 max-w-md mt-2">
                Você precisa ser Administrador ou Proprietário de pelo menos uma empresa para gerenciar usuários.
            </p>
        </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Gestão de Usuários</h1>
          <p className="text-slate-500">Controle quem tem acesso às suas empresas</p>
        </div>
        <div className="flex gap-2">
            <Button variant="outline" onClick={() => {
                navigator.clipboard.writeText(window.location.origin);
                toast.success("Link do sistema copiado!");
            }}>
                <LinkIcon className="w-4 h-4 mr-2" />
                Copiar Link do Sistema
            </Button>
            <Button onClick={() => { setEditingUser(null); setFormOpen(true); }} className="bg-brand hover:bg-brand-hover">
                <Plus className="w-4 h-4 mr-2" />
                Adicionar Usuário
            </Button>
        </div>
      </div>

      <div className="flex items-center gap-4 bg-white p-2 rounded-lg border shadow-sm max-w-md">
         <Search className="w-4 h-4 text-slate-400 ml-2" />
         <Input 
            placeholder="Buscar por nome ou email..." 
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="border-none shadow-none focus-visible:ring-0"
         />
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-brand" />
        </div>
      ) : filteredTeam.length === 0 ? (
        <div className="text-center py-16 bg-slate-50 rounded-lg border border-dashed">
            <div className="w-16 h-16 mx-auto bg-white rounded-full flex items-center justify-center mb-4 shadow-sm">
                <User className="w-8 h-8 text-slate-300" />
            </div>
            <h3 className="text-lg font-medium text-slate-900">Nenhum usuário encontrado</h3>
            <p className="text-slate-500 mt-1">
                {searchTerm ? 'Tente buscar com outros termos.' : 'Adicione usuários para colaborar nas suas empresas.'}
            </p>
            {!searchTerm && (
                <Button onClick={() => setFormOpen(true)} variant="outline" className="mt-4">
                    Adicionar Primeiro Usuário
                </Button>
            )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTeam.map(user => (
                <Card key={user.email} className="hover:shadow-md transition-shadow">
                    <CardHeader className="flex flex-row items-start justify-between pb-2 space-y-0">
                        <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10 border-2 border-white shadow-sm">
                                <AvatarFallback className="bg-brand text-white">
                                    {getInitials(user.nome, user.email)}
                                </AvatarFallback>
                            </Avatar>
                            <div>
                                <CardTitle className="text-base font-semibold text-slate-800">
                                    {user.nome || user.email.split('@')[0]}
                                </CardTitle>
                                <CardDescription className="flex items-center gap-1 mt-0.5 text-xs">
                                    <Mail className="w-3 h-3" /> {user.email}
                                </CardDescription>
                            </div>
                        </div>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="-mr-2 h-8 w-8 text-slate-400">
                                    <MoreVertical className="w-4 h-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleEdit(user)}>
                                    <Edit2 className="w-4 h-4 mr-2" /> Editar Permissões
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => resendInviteMutation.mutate(user.email)}>
                                    <Send className="w-4 h-4 mr-2" /> Reenviar Convite
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleDelete(user)} className="text-red-600 focus:text-red-600">
                                    <Trash2 className="w-4 h-4 mr-2" /> Remover Acesso
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </CardHeader>
                    <CardContent>
                        <div className="mt-2 space-y-2">
                            <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Acesso a:</p>
                            <div className="flex flex-wrap gap-2">
                                {user.empresas.map(emp => (
                                    <div key={emp.id} className="flex items-center gap-2 bg-slate-50 border rounded-md px-2 py-1 max-w-full">
                                        <Badge variant="secondary" className="bg-white border shadow-sm text-[10px] px-1.5 h-5">
                                            {emp.role === 'admin' ? 'Admin' : 
                                             emp.role === 'editor' ? 'Editor' : 
                                             emp.role === 'owner' ? 'Dono' : 'Ver'}
                                        </Badge>
                                        <span className="text-xs truncate max-w-[120px]" title={emp.nome}>
                                            {emp.nome}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </CardContent>
                </Card>
            ))}
        </div>
      )}

      <UsuarioForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        user={editingUser}
        myCompanies={myManagedCompanies}
        onSave={handleSave}
        isLoading={saveMutation.isPending}
      />

      <DeleteConfirmDialog
        open={!!userToDelete}
        onClose={() => setUserToDelete(null)}
        onConfirm={() => deleteMutation.mutate(userToDelete)}
        title="Remover Usuário"
        description={`Tem certeza que deseja remover o acesso de "${userToDelete?.email}"? Ele perderá acesso a todas as empresas que você gerencia.`}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}