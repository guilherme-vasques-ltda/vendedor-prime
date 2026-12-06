import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Loader2, Sparkles, ChevronsUpDown, Check, Plus, UserPlus, FolderPlus } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { base44 } from '@/api/base44Client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { buildHierarchicalCategoryOptions } from './buildCategoryTree';

function RuleCombobox({ options, value, onChange, placeholder, searchPlaceholder }) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const selectedOption = options.find(opt => opt.value === value);
  const filteredOptions = options.filter(opt =>
    opt.label.toLowerCase().includes(search.toLowerCase())
  );
  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (!v) setSearch(''); }}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between h-9 text-sm mt-1 font-normal">
          <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
          <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[250px] p-0">
        <Command shouldFilter={false}>
          <CommandInput placeholder={searchPlaceholder} className="h-8 text-xs" value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>Não encontrado.</CommandEmpty>
            <CommandGroup>
              {filteredOptions.map((option) => (
                <CommandItem
                  key={option.value || '_none'}
                  value={option.value}
                  onSelect={() => { onChange(option.value); setOpen(false); setSearch(''); }}
                  className="text-xs"
                >
                  <Check className={cn("mr-2 h-3 w-3", value === option.value ? "opacity-100" : "opacity-0")} />
                  {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export default function OFXCreateRuleDialog({
  open,
  onOpenChange,
  transaction,
  empresaId,
  contaId,
  categories = [],
  costCenters = [],
  contacts = [],
  contas = [],
  onRuleSaved,
  existingRule = null,
}) {
  const queryClient = useQueryClient();
  const [rule, setRule] = useState({});
  const [showNewContato, setShowNewContato] = useState(false);
  const [newContato, setNewContato] = useState({ nome: '', tipo: 'PJ', cpf_cnpj: '' });
  const [showNewCategoria, setShowNewCategoria] = useState(false);
  const [newCategoria, setNewCategoria] = useState({ nome: '', parent_id: 'root' });

  useEffect(() => {
    if (open) {
      if (existingRule) {
        // Edit mode
        setRule({
          ...existingRule,
          // Ensure fields are not null/undefined for inputs
          conta_id: existingRule.conta_id || '',
          categoria_id: existingRule.categoria_id || '',
          centro_custo_id: existingRule.centro_custo_id || '',
          contato_id: existingRule.contato_id || '',
        });
      } else if (transaction) {
        // Create mode
        const rawName = (transaction.name || '').trim();
        const rawMemo = (transaction.memo || '').trim();
        const nameIsGeneric = !rawName || rawName === '-' || rawName.length <= 5;
        const descParts = (nameIsGeneric && rawMemo) ? rawMemo : (rawName || rawMemo);
        const memoParts = rawMemo;
        
        setRule({
          nome: descParts.substring(0, 50) || 'Nova Regra',
          padrao: descParts,
          campo_memo: memoParts,
          conta_id: contaId || '',
          categoria_id: transaction.categoria_id || '',
          centro_custo_id: transaction.centro_custo_id || '',
          contato_id: transaction.contato_id || '',
        });
      }
      
      setShowNewContato(false);
      setNewContato({ nome: '', tipo: 'PJ', cpf_cnpj: '' });
      setShowNewCategoria(false);
      setNewCategoria({ nome: '', parent_id: 'root' });
    }
  }, [transaction, open, contaId, existingRule]);

  const saveMutation = useMutation({
    mutationFn: (data) => {
      if (existingRule) {
        // Update
        const { id, created_at, ...updateData } = data;
        return base44.entities.RegraOFX.update(existingRule.id, updateData);
      } else {
        // Create
        return base44.entities.RegraOFX.create({ ...data, empresa_id: empresaId });
      }
    },
    onSuccess: (saved, variables) => {
      queryClient.invalidateQueries({ queryKey: ['regrasOFX'] });
      toast.success(existingRule ? 'Regra OFX atualizada!' : 'Regra OFX criada!');
      onOpenChange(false);
      if (onRuleSaved) {
        onRuleSaved(variables);
      }
    },
  });

  const createCategoriaMutation = useMutation({
    mutationFn: (data) => {
      const payload = { 
        nome: data.nome, 
        empresa_id: empresaId 
      };
      if (data.parent_id && data.parent_id !== 'root') {
        payload.parent_id = data.parent_id;
      }
      return base44.entities.Categoria.create(payload);
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      toast.success('Categoria criada!');
      setRule(prev => ({ ...prev, categoria_id: created.id }));
      setShowNewCategoria(false);
      setNewCategoria({ nome: '', parent_id: 'root' });
    },
  });

  const handleCreateCategoria = () => {
    if (!newCategoria.nome.trim()) {
      toast.error('Informe o nome da categoria');
      return;
    }
    createCategoriaMutation.mutate(newCategoria);
  };

  const createContatoMutation = useMutation({
    mutationFn: (data) => base44.entities.Contato.create(data),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['contatos'] });
      toast.success('Contato cadastrado!');
      setRule(prev => ({ ...prev, contato_id: created.id }));
      setShowNewContato(false);
      setNewContato({ nome: '', tipo: 'PJ', cpf_cnpj: '' });
    },
  });

  const handleCreateContato = () => {
    if (!newContato.nome.trim()) {
      toast.error('Informe o nome do contato');
      return;
    }

    const cleanDoc = newContato.cpf_cnpj.replace(/\D/g, '');
    if (cleanDoc) {
      const exists = contacts.find(c => {
        const cDoc = (c.cpf_cnpj || '').replace(/\D/g, '');
        return cDoc === cleanDoc;
      });
      
      if (exists) {
        toast.error(`Já existe um contato com este documento: ${exists.nome}`);
        return;
      }
    }

    createContatoMutation.mutate({
      nome: newContato.nome.trim(),
      tipo: newContato.tipo,
      cpf_cnpj: newContato.cpf_cnpj || '-',
      empresa_id: empresaId,
      is_fornecedor: true,
    });
  };

  const handleSave = () => {
    if (!rule.nome || !rule.padrao) {
      toast.error('Nome e "Descrição contém" são obrigatórios');
      return;
    }
    saveMutation.mutate(rule);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className={cn("w-5 h-5", existingRule ? "text-purple-500" : "text-amber-500")} />
            {existingRule ? "Editar Regra OFX" : "Criar Regra OFX a partir desta transação"}
          </DialogTitle>
        </DialogHeader>

        {transaction && (
          <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1 border">
            <p className="text-slate-500">Transação de referência:</p>
            <p className="font-medium text-slate-700">{transaction.name || '-'}</p>
            {transaction.memo && transaction.memo !== transaction.name && (
              <p className="text-slate-400">Memo: {transaction.memo}</p>
            )}
            {transaction.fitId && (
              <p className="text-slate-400">ID: {transaction.fitId}</p>
            )}
          </div>
        )}

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label className="text-xs">Nome da Regra *</Label>
              <Input className="h-9 text-sm mt-1" value={rule.nome || ''} onChange={e => setRule({...rule, nome: e.target.value})} />
            </div>
            <div>
              <Label className="text-xs">Descrição contém *</Label>
              <Textarea className="text-sm mt-1 min-h-[60px] resize-none" placeholder="Texto na descrição" value={rule.padrao || ''} onChange={e => setRule({...rule, padrao: e.target.value})} />
            </div>
            <div>
              <Label className="text-xs">Memo contém</Label>
              <Textarea className="text-sm mt-1 min-h-[60px] resize-none" placeholder="Texto no memo (opcional)" value={rule.campo_memo || ''} onChange={e => setRule({...rule, campo_memo: e.target.value})} />
            </div>
            <div className="col-span-2">
              <Label className="text-xs">Conta Bancária</Label>
              <Select value={rule.conta_id || 'todas'} onValueChange={v => setRule({...rule, conta_id: v === 'todas' ? '' : v})}>
                <SelectTrigger className="h-9 text-sm mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas as contas</SelectItem>
                  {contas.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-xs">Categoria</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs text-blue-600 hover:text-blue-700"
                  onClick={() => setShowNewCategoria(!showNewCategoria)}
                >
                  <FolderPlus className="w-3 h-3 mr-1" />
                  {showNewCategoria ? 'Cancelar' : 'Nova'}
                </Button>
              </div>
              
              {showNewCategoria ? (
                <div className="mt-1 p-3 border rounded-lg bg-slate-50 space-y-3">
                  <div>
                    <Label className="text-xs">Nome da Categoria *</Label>
                    <Input
                      className="h-9 text-sm mt-1"
                      placeholder="Ex: Alimentação"
                      value={newCategoria.nome}
                      onChange={e => setNewCategoria({ ...newCategoria, nome: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Categoria Pai (Opcional)</Label>
                    <RuleCombobox
                      options={[
                        { value: 'root', label: 'Nenhuma (Raiz)' },
                        ...categories
                          .filter(c => !c.parent_id)
                          .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''))
                          .map(c => ({ value: c.id, label: c.nome }))
                      ]}
                      value={newCategoria.parent_id}
                      onChange={(v) => setNewCategoria({...newCategoria, parent_id: v})}
                      placeholder="Selecione a categoria pai..."
                      searchPlaceholder="Buscar categoria pai..."
                    />
                  </div>
                  <Button
                    size="sm"
                    className="w-full bg-brand hover:bg-brand-hover h-8 text-xs"
                    onClick={handleCreateCategoria}
                    disabled={createCategoriaMutation.isPending}
                  >
                    {createCategoriaMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Plus className="w-3 h-3 mr-1" />}
                    Criar Categoria
                  </Button>
                </div>
              ) : (
                <RuleCombobox
                  options={[{ value: '', label: 'Nenhuma' }, ...buildHierarchicalCategoryOptions(categories)]}
                  value={rule.categoria_id || ''}
                  onChange={(v) => setRule({...rule, categoria_id: v})}
                  placeholder="Selecione..."
                  searchPlaceholder="Buscar categoria..."
                />
              )}
            </div>
            <div>
              <Label className="text-xs">Centro de Custo</Label>
              <Select value={rule.centro_custo_id || 'none'} onValueChange={v => setRule({...rule, centro_custo_id: v === 'none' ? '' : v})}>
                <SelectTrigger className="h-9 text-sm mt-1"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {costCenters.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs">Fornecedor / Cliente</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-xs text-blue-600 hover:text-blue-700"
                  onClick={() => setShowNewContato(!showNewContato)}
                >
                  <Plus className="w-3 h-3 mr-1" />
                  {showNewContato ? 'Cancelar' : 'Novo'}
                </Button>
              </div>
              {showNewContato ? (
                <div className="mt-1 p-3 border rounded-lg bg-slate-50 space-y-3">
                  <div>
                    <Label className="text-xs">Nome *</Label>
                    <Input
                      className="h-9 text-sm mt-1"
                      placeholder="Nome do fornecedor/cliente"
                      value={newContato.nome}
                      onChange={e => setNewContato({ ...newContato, nome: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Tipo de Pessoa</Label>
                    <RadioGroup
                      value={newContato.tipo}
                      onValueChange={v => setNewContato({ ...newContato, tipo: v })}
                      className="flex gap-4 mt-1"
                    >
                      <div className="flex items-center gap-1.5">
                        <RadioGroupItem value="PJ" id="pj" />
                        <Label htmlFor="pj" className="text-xs font-normal cursor-pointer">Pessoa Jurídica (PJ)</Label>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <RadioGroupItem value="PF" id="pf" />
                        <Label htmlFor="pf" className="text-xs font-normal cursor-pointer">Pessoa Física (PF)</Label>
                      </div>
                    </RadioGroup>
                  </div>
                  <div>
                    <Label className="text-xs">CPF / CNPJ</Label>
                    <Input
                      className="h-9 text-sm mt-1"
                      placeholder={newContato.tipo === 'PJ' ? '00.000.000/0000-00' : '000.000.000-00'}
                      value={newContato.cpf_cnpj}
                      onChange={e => setNewContato({ ...newContato, cpf_cnpj: e.target.value })}
                    />
                  </div>
                  <Button
                    size="sm"
                    className="w-full bg-brand hover:bg-brand-hover h-8 text-xs"
                    onClick={handleCreateContato}
                    disabled={createContatoMutation.isPending}
                  >
                    {createContatoMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <UserPlus className="w-3 h-3 mr-1" />}
                    Cadastrar e Vincular
                  </Button>
                </div>
              ) : (
                <RuleCombobox
                  options={[
                    { value: '', label: 'Nenhum' },
                    ...[...contacts]
                      .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''))
                      .map(c => ({ value: c.id, label: c.nome }))
                  ]}
                  value={rule.contato_id || ''}
                  onChange={(v) => setRule({...rule, contato_id: v})}
                  placeholder="Selecione..."
                  searchPlaceholder="Buscar contato..."
                />
              )}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button className="bg-brand hover:bg-brand-hover" onClick={handleSave} disabled={saveMutation.isPending}>
            {saveMutation.isPending && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
            {existingRule ? "Atualizar Regra" : "Criar Regra"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}