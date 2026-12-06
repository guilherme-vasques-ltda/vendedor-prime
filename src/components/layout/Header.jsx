import React from 'react';
import { useEmpresa } from '../context/EmpresaContext';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { LogOut, User, ChevronDown, Building2, Loader2 } from 'lucide-react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger } from '@/components/ui/select';
import { useAuth } from '@/lib/AuthContext';

export default function Header({ user }) {
  const { empresas, empresaSelecionada, selecionarEmpresa, isLoading } = useEmpresa();
  const { logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    window.location.href = '/login';
  };

  const handleEmpresaChange = (empresaId) => {
    const empresa = empresas.find(e => e.id === empresaId);
    if (empresa) {
      selecionarEmpresa(empresa);
    }
  };

  const getInitials = (name) => {
    if (!name) return 'U';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const themeColor = empresaSelecionada?.cor_tema || '#1e3a5f';

  return (
    <header 
      className="h-16 flex items-center justify-between px-8 z-10 relative border-b border-transparent shrink-0 shadow-sm transition-colors duration-300"
      style={{ backgroundColor: themeColor }}
    >
      {/* Company Selector */}
      <div className="w-[300px]">
        {isLoading ? (
          <div className="flex items-center h-10">
            <Loader2 className="w-4 h-4 animate-spin text-white/50" />
          </div>
        ) : empresas.length > 0 && (
          <Select 
            value={empresaSelecionada?.id || ''} 
            onValueChange={handleEmpresaChange}
          >
            <SelectTrigger 
              className="w-full border-white/20 bg-white/10 hover:bg-white/20 focus:ring-0 text-white h-10 transition-colors"
            >
              <div className="flex items-center gap-3 overflow-hidden text-left w-full px-1">
                <div className="flex flex-col overflow-hidden">
                  <span className="font-medium text-sm truncate leading-none text-white">
                    {empresaSelecionada?.nome}
                  </span>
                  <span className="text-[10px] text-white/70 truncate leading-none mt-1">
                    {empresaSelecionada?.tipo_conta === 'pessoal' ? empresaSelecionada?.cpf : empresaSelecionada?.cnpj}
                  </span>
                </div>
              </div>
            </SelectTrigger>
            <SelectContent>
              {(() => {
                const pj = empresas.filter(e => e.tipo_conta !== 'pessoal');
                const pf = empresas.filter(e => e.tipo_conta === 'pessoal');
                return (
                  <>
                    {pj.length > 0 && (
                      <SelectGroup>
                        <SelectLabel className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-2 py-1.5 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5" />
                          Pessoa Jurídica
                        </SelectLabel>
                        {pj.map((empresa) => (
                          <SelectItem key={empresa.id} value={empresa.id}>
                            <div className="flex flex-col text-left">
                              <span className="font-medium">{empresa.nome}</span>
                              <span className="text-xs text-slate-500">{empresa.cnpj}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    )}
                    {pf.length > 0 && (
                      <SelectGroup>
                        <SelectLabel className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-2 py-1.5 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5" />
                          Pessoa Física
                        </SelectLabel>
                        {pf.map((empresa) => (
                          <SelectItem key={empresa.id} value={empresa.id}>
                            <div className="flex flex-col text-left">
                              <span className="font-medium">{empresa.nome}</span>
                              <span className="text-xs text-slate-500">{empresa.cpf}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    )}
                  </>
                );
              })()}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* User Menu */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-white/10 transition-colors">
            <Avatar className="w-9 h-9 border-2 border-white/20">
              <AvatarFallback className="bg-white/10 text-white text-sm font-medium">
                {getInitials(user?.full_name)}
              </AvatarFallback>
            </Avatar>
            <div className="text-left hidden sm:block">
              <p className="text-sm font-medium text-white">{user?.full_name || 'Usuário'}</p>
              <p className="text-xs text-white/70">{user?.email}</p>
            </div>
            <ChevronDown className="w-4 h-4 text-white/70" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <div className="px-3 py-2 border-b border-slate-100">
            <p className="text-sm font-medium text-slate-700">{user?.full_name}</p>
            <p className="text-xs text-slate-500">{user?.email}</p>
          </div>
          <DropdownMenuItem className="gap-2 cursor-pointer">
            <User className="w-4 h-4" />
            Meu Perfil
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleLogout} className="gap-2 cursor-pointer text-red-600 focus:text-red-600">
            <LogOut className="w-4 h-4" />
            Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
