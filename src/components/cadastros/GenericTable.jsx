import React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Pencil, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function GenericTable({ columns, data, onEdit, onDelete, idField = "id" }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="bg-slate-50 hover:bg-slate-50">
          {columns.map((col, index) => (
            <TableHead key={index} className={cn("font-semibold text-slate-700", col.className)}>
              {col.header}
            </TableHead>
          ))}
          <TableHead className="w-[100px] text-right">Ações</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columns.length + 1} className="h-24 text-center text-slate-500">
              Nenhum registro encontrado.
            </TableCell>
          </TableRow>
        ) : (
          data.map((item) => (
            <TableRow key={item[idField]} className="hover:bg-slate-50/50">
              {columns.map((col, index) => (
                <TableCell key={index} className={col.className}>
                  {col.render ? col.render(item) : item[col.accessorKey]}
                </TableCell>
              ))}
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-2">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    onClick={() => onEdit(item)}
                    className="h-8 w-8 text-slate-500 hover:text-brand"
                  >
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    onClick={() => onDelete(item)}
                    className="h-8 w-8 text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}