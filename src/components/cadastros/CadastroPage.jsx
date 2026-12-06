import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Search, Loader2 } from 'lucide-react';

export default function CadastroPage({ 
  title, 
  buttonText = "Adicionar Novo", 
  onAdd, 
  isLoading,
  children,
  searchTerm,
  onSearchChange,
  searchPlaceholder = "Buscar..."
}) {
  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{title}</h1>
        </div>
        <Button 
          onClick={onAdd}
          className="bg-brand hover:bg-brand-hover text-white gap-2"
        >
          <Plus className="w-4 h-4" />
          {buttonText}
        </Button>
      </div>

      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          placeholder={searchPlaceholder}
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-10 max-w-md"
        />
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-brand" />
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
          {children}
        </div>
      )}
    </div>
  );
}