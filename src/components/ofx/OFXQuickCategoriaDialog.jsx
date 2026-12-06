import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { base44 } from '@/api/base44Client';
import { Loader2, Check, ChevronsUpDown } from 'lucide-react';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { toast } from 'sonner';

export default function OFXQuickCategoriaDialog({ open, onOpenChange, empresaId, categories = [], onCreated }) {
  const [saving, setSaving] = useState(false);
  const [nome, setNome] = useState('');
  const [parentId, setParentId] = useState('');
  const [openCombobox, setOpenCombobox] = useState(false);

  const parentCategories = categories
    .filter(c => !c.parent_id)
    .sort((a, b) => a.nome.localeCompare(b.nome));

  const handleSave = async () => {
    if (!nome.trim()) {
      toast.error('Informe o nome da categoria.');
      return;
    }
    setSaving(true);
    const data = {
      nome: nome.trim(),
      empresa_id: empresaId,
    };
    if (parentId) data.parent_id = parentId;
    const created = await base44.entities.Categoria.create(data);
    setSaving(false);
    toast.success(parentId ? 'Subcategoria cadastrada!' : 'Categoria cadastrada!');
    onCreated(created);
    onOpenChange(false);
    setNome('');
    setParentId('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cadastrar Categoria</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label className="text-xs">Categoria Pai (opcional - para subcategoria)</Label>
            <Popover open={openCombobox} onOpenChange={setOpenCombobox}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={openCombobox}
                  className="w-full justify-between mt-1 font-normal"
                >
                  {parentId && parentId !== 'none'
                    ? parentCategories.find((c) => c.id === parentId)?.nome
                    : "Nenhuma (categoria raiz)"}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
                <Command>
                  <CommandInput placeholder="Buscar categoria..." />
                  <CommandList>
                    <CommandEmpty>Nenhuma categoria encontrada.</CommandEmpty>
                    <CommandGroup>
                      <CommandItem
                        value="Nenhuma (categoria raiz)"
                        onSelect={() => {
                          setParentId("");
                          setOpenCombobox(false);
                        }}
                      >
                        <Check
                          className={cn(
                            "mr-2 h-4 w-4",
                            !parentId || parentId === 'none' ? "opacity-100" : "opacity-0"
                          )}
                        />
                        Nenhuma (categoria raiz)
                      </CommandItem>
                      {parentCategories.map((category) => (
                        <CommandItem
                          key={category.id}
                          value={category.nome}
                          onSelect={() => {
                            setParentId(category.id);
                            setOpenCombobox(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              parentId === category.id ? "opacity-100" : "opacity-0"
                            )}
                          />
                          {category.nome}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
          <div>
            <Label className="text-xs">{parentId && parentId !== 'none' ? 'Nome da Subcategoria' : 'Nome da Categoria'}</Label>
            <Input
              className="mt-1"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Despesas Administrativas"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving} className="bg-brand hover:bg-brand-hover">
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}