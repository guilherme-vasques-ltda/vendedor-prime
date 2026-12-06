import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { Building2, User, MoreVertical, Pencil, Trash2, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function EmpresaCard({ empresa, isSelected, onEdit, onDelete, onSelect }) {
  const isPessoal = empresa.tipo_conta === 'pessoal';
  const Icon = isPessoal ? User : Building2;
  const documento = isPessoal ? empresa.cpf : empresa.cnpj;

  return (
    <Card className={cn(
      "group relative transition-all duration-200 hover:shadow-md flex flex-col h-full",
      isSelected && "ring-2 ring-brand ring-offset-2 bg-slate-50/50"
    )}>
      <CardContent className="p-5 flex flex-col h-full">
        <div className="flex justify-between items-start mb-4">
          <div className={cn(
            "w-12 h-12 rounded-xl flex items-center justify-center transition-colors shrink-0 shadow-sm",
            isSelected 
              ? "bg-brand text-white" 
              : isPessoal
                ? "bg-purple-50 text-purple-600 group-hover:bg-purple-100"
                : "bg-white border border-slate-100 text-slate-600 group-hover:bg-slate-50"
          )}>
            <Icon className="w-6 h-6" />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 -mr-2 text-slate-400 hover:text-slate-600">
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {!isSelected && (
                <DropdownMenuItem onClick={() => onSelect(empresa)} className="gap-2 cursor-pointer">
                  <CheckCircle className="w-4 h-4" />
                  Selecionar
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => onEdit(empresa)} className="gap-2 cursor-pointer">
                <Pencil className="w-4 h-4" />
                Editar
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => onDelete(empresa)} 
                className="gap-2 cursor-pointer text-red-600 focus:text-red-600"
              >
                <Trash2 className="w-4 h-4" />
                Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex-1 mb-4">
          <h3 className="font-semibold text-slate-800 text-lg leading-tight mb-1 line-clamp-2" title={empresa.nome}>
            {empresa.nome}
          </h3>
          <p className="text-sm text-slate-500 font-mono truncate" title={documento}>
            {documento || <span className="text-slate-400 italic">Sem documento</span>}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-auto">
          <Badge variant="outline" className={cn(
            "font-normal",
            isPessoal ? "border-purple-200 text-purple-700 bg-purple-50" : "border-slate-200 text-slate-700 bg-slate-50"
          )}>
            {isPessoal ? 'Pessoal' : 'Empresarial'}
          </Badge>

          {isSelected && (
            <Badge variant="secondary" className="bg-green-100 text-green-700 border border-green-200 shadow-sm">
              <CheckCircle className="w-3 h-3 mr-1" />
              Selecionada
            </Badge>
          )}
        </div>

        {!isSelected && (
          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => onSelect(empresa)}
            className="mt-4 w-full opacity-0 group-hover:opacity-100 transition-opacity border-slate-200 hover:border-brand hover:text-brand"
          >
            Selecionar
          </Button>
        )}
      </CardContent>
    </Card>
  );
}