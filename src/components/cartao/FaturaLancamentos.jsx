import React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { format } from 'date-fns';
import { MoreVertical, Pencil, Trash2, Plus } from 'lucide-react';
import { formatCurrencyBRL } from '@/utils/cartaoConstants';

export default function FaturaLancamentos({ lancamentos, categories, fatura, onAdd, onEdit, onDelete }) {
  const isAberta = fatura?.status === 'aberta';
  const total = lancamentos.reduce((sum, l) => sum + (l.valor || 0), 0);

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="font-semibold text-slate-800">Lançamentos da Fatura</h3>
          <p className="text-sm text-slate-500">{lancamentos.length} lançamentos • Total: {formatCurrencyBRL(total)}</p>
        </div>
        {isAberta && (
          <Button size="sm" onClick={onAdd} className="bg-brand hover:bg-brand-hover text-white gap-1">
            <Plus className="w-4 h-4" /> Novo Gasto
          </Button>
        )}
      </div>

      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              {isAberta && <TableHead className="w-[50px]"></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {lancamentos.length === 0 ? (
              <TableRow>
                <TableCell colSpan={isAberta ? 5 : 4} className="h-24 text-center text-slate-400">
                  Nenhum lançamento nesta fatura.
                </TableCell>
              </TableRow>
            ) : (
              lancamentos.map(item => (
                <TableRow key={item.id}>
                  <TableCell className="text-sm">{format(new Date(item.data_competencia || item.data_vencimento), 'dd/MM/yyyy')}</TableCell>
                  <TableCell>
                    <span className="font-medium text-slate-700">{item.descricao}</span>
                    {item.parcela_atual && (
                      <span className="text-xs text-slate-400 ml-1">({item.parcela_atual}/{item.total_parcelas})</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-normal text-slate-600">
                      {categories.find(c => c.id === item.categoria_id)?.nome || '-'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-bold text-red-600">{formatCurrencyBRL(item.valor)}</TableCell>
                  {isAberta && (
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="w-4 h-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => onEdit(item)}><Pencil className="w-4 h-4 mr-2" /> Editar</DropdownMenuItem>
                          <DropdownMenuItem className="text-red-600" onClick={() => onDelete(item)}><Trash2 className="w-4 h-4 mr-2" /> Excluir</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}