import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Shield, Building2, Mail } from 'lucide-react';

export default function UsuarioForm({ open, onClose, user, myCompanies, onSave, isLoading }) {
  const [formData, setFormData] = useState({
    email: '',
    nome: '',
    permissions: {} // { empresaId: role }
  });

  useEffect(() => {
    if (open) {
      if (user) {
        // Editing existing user
        const perms = {};
        user.empresas.forEach(emp => {
            perms[emp.id] = emp.role;
        });
        
        setFormData({
            email: user.email,
            nome: user.nome || '',
            permissions: perms
        });
      } else {
        // New user
        setFormData({
            email: '',
            nome: '',
            permissions: {}
        });
      }
    }
  }, [open, user]);

  const handleToggleCompany = (companyId) => {
    setFormData(prev => {
        const newPerms = { ...prev.permissions };
        if (newPerms[companyId]) {
            delete newPerms[companyId];
        } else {
            newPerms[companyId] = 'viewer'; // Default role
        }
        return { ...prev, permissions: newPerms };
    });
  };

  const handleRoleChange = (companyId, role) => {
    setFormData(prev => ({
        ...prev,
        permissions: {
            ...prev.permissions,
            [companyId]: role
        }
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const permissionsArray = Object.entries(formData.permissions).map(([empresaId, role]) => ({
        empresaId,
        role
    }));
    
    onSave({
        email: formData.email,
        nome: formData.nome,
        permissions: permissionsArray
    });
  };

  // Helper to get role label
  const getRoleLabel = (role) => {
    switch(role) {
        case 'admin': return 'Administrador';
        case 'owner': return 'Proprietário';
        case 'editor': return 'Editor';
        case 'viewer': return 'Visualizador';
        default: return role;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{user ? 'Editar Usuário' : 'Convidar Usuário'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label>Email do Usuário</Label>
                    <Input 
                        type="email" 
                        required 
                        value={formData.email} 
                        onChange={e => setFormData({...formData, email: e.target.value})}
                        disabled={!!user} // Cannot change email of existing user link
                        placeholder="exemplo@email.com"
                    />
                    {!!user ? (
                        <p className="text-xs text-muted-foreground">O email não pode ser alterado.</p>
                    ) : (
                        <p className="text-xs text-blue-600 flex items-center gap-1 mt-1">
                            <Mail className="w-3 h-3" />
                            Um convite será enviado para este email.
                        </p>
                    )}
                </div>
                <div className="space-y-2">
                    <Label>Nome / Identificação (Opcional)</Label>
                    <Input 
                        value={formData.nome} 
                        onChange={e => setFormData({...formData, nome: e.target.value})}
                        placeholder="Ex: João Financeiro"
                    />
                </div>
            </div>

            <div className="space-y-3">
                <Label className="text-base font-semibold flex items-center gap-2">
                    <Shield className="w-4 h-4 text-slate-500" />
                    Permissões de Acesso
                </Label>
                <p className="text-sm text-slate-500">Selecione as empresas que este usuário poderá acessar e seu nível de permissão.</p>
                
                <div className="border rounded-lg divide-y bg-slate-50/50">
                    {myCompanies.length === 0 && (
                        <div className="p-4 text-center text-sm text-slate-500">
                            Você não possui empresas para compartilhar.
                        </div>
                    )}
                    
                    {myCompanies.map(company => {
                        const isSelected = !!formData.permissions[company.id];
                        const currentRole = formData.permissions[company.id] || 'viewer';

                        return (
                            <div key={company.id} className={`p-3 flex items-center gap-4 transition-colors ${isSelected ? 'bg-white' : ''}`}>
                                <Checkbox 
                                    id={`comp-${company.id}`}
                                    checked={isSelected}
                                    onCheckedChange={() => handleToggleCompany(company.id)}
                                />
                                
                                <div className="flex-1">
                                    <Label 
                                        htmlFor={`comp-${company.id}`}
                                        className="font-medium cursor-pointer flex items-center gap-2"
                                    >
                                        <Building2 className="w-4 h-4 text-slate-400" />
                                        {company.nome}
                                    </Label>
                                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                                        {company.cnpj || company.cpf || 'Sem documento'}
                                    </p>
                                </div>

                                {isSelected && (
                                    <div className="w-40">
                                        <Select 
                                            value={currentRole} 
                                            onValueChange={(val) => handleRoleChange(company.id, val)}
                                        >
                                            <SelectTrigger className="h-8 text-xs bg-white">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="admin">Administrador</SelectItem>
                                                <SelectItem value="editor">Editor</SelectItem>
                                                <SelectItem value="viewer">Visualizador</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
                <Button type="submit" disabled={isLoading} className="bg-brand hover:bg-brand-hover">
                    {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Salvar Permissões
                </Button>
            </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}