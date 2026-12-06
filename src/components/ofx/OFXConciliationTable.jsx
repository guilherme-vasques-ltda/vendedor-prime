import React, { useState, useMemo } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { format } from 'date-fns';
import { Link2, Plus, Check, ArrowUpCircle, ArrowDownCircle, ChevronsUpDown, ArrowUp, ArrowDown, Sparkles } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import OFXQuickContatoDialog from './OFXQuickContatoDialog';
import OFXQuickCategoriaDialog from './OFXQuickCategoriaDialog';
import { buildHierarchicalCategoryOptions } from './buildCategoryTree';

export default function OFXConciliationTable({ 
  transactions, 
  onChangeStatus, 
  onUpdateTransaction,
  selectedIds, 
  onToggleSelect, 
  onToggleSelectAll,
  categories = [],
  costCenters = [],
  contacts = [],
  onCreateRule,
  empresaId,
  onContatoCreated,
  onCategoriaCreated,
}) {
  const [quickContatoOpen, setQuickContatoOpen] = useState(false);
  const [quickContatoTrnId, setQuickContatoTrnId] = useState(null);
  const [quickCategoriaOpen, setQuickCategoriaOpen] = useState(false);
  const [quickCategoriaTrnId, setQuickCategoriaTrnId] = useState(null);
  const [sortField, setSortField] = useState(null); // 'date', 'description', 'value'
  const [sortDir, setSortDir] = useState('asc');

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const sortedTransactions = useMemo(() => {
    if (!sortField) return transactions;
    return [...transactions].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'date') cmp = (a.dtPosted || '').localeCompare(b.dtPosted || '');
      else if (sortField === 'description') cmp = (a.name || '').localeCompare(b.name || '');
      else if (sortField === 'value') cmp = a.amount - b.amount;
      return sortDir === 'desc' ? -cmp : cmp;
    });
  }, [transactions, sortField, sortDir]);

  const SortIcon = ({ field }) => {
    if (sortField !== field) return <ChevronsUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
  };

  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  const formatDate = (d) => d ? format(new Date(d + 'T12:00:00'), 'dd/MM/yyyy') : '-';

  // Helper for Combobox
  const Combobox = ({ options, value, onChange, placeholder, searchPlaceholder }) => {
    const [open, setOpen] = React.useState(false);
    const [search, setSearch] = React.useState('');
    const selectedOption = options.find(opt => opt.value === value);

    const filteredOptions = options.filter(opt =>
      opt.label.toLowerCase().includes(search.toLowerCase())
    );

    return (
      <Popover open={open} onOpenChange={(v) => { setOpen(v); if (!v) setSearch(''); }}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className={cn("w-full justify-between h-8 text-xs px-2 font-normal", value ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-red-50 border-red-200 text-red-400")}
          >
            <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
            <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[220px] p-0">
          <Command shouldFilter={false}>
            <CommandInput 
              placeholder={searchPlaceholder} 
              className="h-8 text-xs" 
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty>Não encontrado.</CommandEmpty>
              <CommandGroup>
                {filteredOptions.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={option.value}
                    onSelect={() => {
                      onChange(option.value);
                      setOpen(false);
                      setSearch('');
                    }}
                    className="text-xs"
                  >
                    <Check
                      className={cn(
                        "mr-2 h-3 w-3",
                        value === option.value ? "opacity-100" : "opacity-0"
                      )}
                    />
                    {option.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    );
  };

  const categoryOptions = buildHierarchicalCategoryOptions(categories);
  const costCenterOptions = [...costCenters].sort((a, b) => (a.nome || '').localeCompare(b.nome || '')).map(c => ({ value: c.id, label: c.nome }));
  const contactOptions = [...contacts].sort((a, b) => (a.nome || '').localeCompare(b.nome || '')).map(c => ({ value: c.id, label: c.nome }));

  return (
    <div className="rounded-md border bg-white">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[40px]">
              <Checkbox 
                checked={transactions.length > 0 && selectedIds.length === transactions.length}
                onCheckedChange={onToggleSelectAll}
              />
            </TableHead>
            <TableHead className="w-[90px]">
              <button className="flex items-center gap-1 hover:text-slate-900" onClick={() => toggleSort('date')}>
                Data <SortIcon field="date" />
              </button>
            </TableHead>
            <TableHead className="w-[200px]">
              <button className="flex items-center gap-1 hover:text-slate-900" onClick={() => toggleSort('description')}>
                Descrição <SortIcon field="description" />
              </button>
            </TableHead>
            <TableHead>Detalhes (Categoria / C. Custo / Fornecedor)</TableHead>
            <TableHead className="text-right w-[100px]">
              <button className="flex items-center gap-1 ml-auto hover:text-slate-900" onClick={() => toggleSort('value')}>
                Valor <SortIcon field="value" />
              </button>
            </TableHead>
            <TableHead className="w-[120px]">Status</TableHead>
            <TableHead className="w-[100px]">Ação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {transactions.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="h-32 text-center text-slate-500">
                Nenhuma transação encontrada no arquivo OFX.
              </TableCell>
            </TableRow>
          ) : (
            sortedTransactions.map((trn) => (
              <TableRow key={trn.id} className={
                trn.status === 'conciliado' ? 'bg-emerald-50/50' : 
                trn.status === 'criar' ? 'bg-blue-50/50' : ''
              }>
                <TableCell>
                  <Checkbox 
                    checked={selectedIds.includes(trn.id)}
                    onCheckedChange={() => onToggleSelect(trn.id)}
                  />
                </TableCell>
                <TableCell className="font-medium text-sm">{formatDate(trn.dtPosted)}</TableCell>
                <TableCell>
                  <div className="max-w-[250px]">
                    <p className="text-sm font-medium text-slate-700 truncate">{trn.name || trn.memo || '-'}</p>
                    {trn.name && trn.memo && trn.memo !== trn.name && (
                      <p className="text-xs text-slate-400 truncate">{trn.memo}</p>
                    )}
                    {trn.fitId && <p className="text-xs text-slate-300">ID: {trn.fitId}</p>}
                  </div>
                </TableCell>
                <TableCell>
                  {trn.status === 'criar' ? (
                    <div className="space-y-2 min-w-[200px]">
                      <div className="flex gap-2">
                        <div className="flex-1 flex gap-1">
                          <div className="flex-1">
                            <Combobox 
                              options={categoryOptions} 
                              value={trn.categoria_id} 
                              onChange={(val) => onUpdateTransaction(trn.id, 'categoria_id', val)}
                              placeholder="Categoria"
                              searchPlaceholder="Buscar categoria..."
                            />
                          </div>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            title="Cadastrar nova categoria"
                            onClick={() => { setQuickCategoriaTrnId(trn.id); setQuickCategoriaOpen(true); }}
                          >
                            <Plus className="w-3 h-3" />
                          </Button>
                        </div>
                         <div className="w-1/2">
                           <Combobox 
                             options={costCenterOptions} 
                             value={trn.centro_custo_id} 
                             onChange={(val) => onUpdateTransaction(trn.id, 'centro_custo_id', val)}
                             placeholder="C. Custo"
                             searchPlaceholder="Buscar centro de custo..."
                           />
                         </div>
                      </div>
                      <div className="flex gap-1">
                        <div className="flex-1">
                          <Combobox 
                            options={contactOptions} 
                            value={trn.contato_id} 
                            onChange={(val) => onUpdateTransaction(trn.id, 'contato_id', val)}
                            placeholder="Fornecedor / Cliente"
                            searchPlaceholder="Buscar contato..."
                          />
                        </div>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-8 w-8 shrink-0"
                          title="Cadastrar novo contato"
                          onClick={() => { setQuickContatoTrnId(trn.id); setQuickContatoOpen(true); }}
                        >
                          <Plus className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        {trn.tipo === 'entrada' ? (
                          <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 gap-1 text-[10px] h-5 px-1.5">
                            <ArrowUpCircle className="w-3 h-3" /> Entrada
                          </Badge>
                        ) : (
                          <Badge className="bg-red-100 text-red-700 hover:bg-red-100 gap-1 text-[10px] h-5 px-1.5">
                            <ArrowDownCircle className="w-3 h-3" /> Saída
                          </Badge>
                        )}
                      </div>
                      
                      {trn.matchedLancamento ? (
                        <div className="text-xs mt-1 p-1 bg-slate-50 rounded border border-slate-100">
                          <p className="font-medium text-slate-700 truncate max-w-[200px] flex items-center gap-1">
                            <Link2 className="w-3 h-3 text-emerald-600" />
                            Match: {trn.matchedLancamento.descricao}
                          </p>
                          <p className="text-slate-400">{formatCurrency(trn.matchedLancamento.valor)}</p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Sem match automático</span>
                      )}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <span className={`font-bold ${trn.tipo === 'entrada' ? 'text-emerald-600' : 'text-red-600'}`}>
                    {formatCurrency(trn.amount)}
                  </span>
                </TableCell>
                <TableCell>
                  {trn.status === 'conciliado' && (
                    <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 gap-1">
                      <Link2 className="w-3 h-3" /> Conciliado
                    </Badge>
                  )}
                  {trn.status === 'criar' && (
                    <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100 gap-1">
                      <Plus className="w-3 h-3" /> Criar Novo
                    </Badge>
                  )}
                  {trn.status === 'pendente' && (
                    <Badge variant="outline" className="text-slate-500">
                      Pendente
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    {trn.status !== 'conciliado' && trn.matchedLancamento && (
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="h-7 px-2 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                        onClick={() => onChangeStatus(trn.id, 'conciliado')}
                        title="Conciliar com lançamento encontrado"
                      >
                        <Check className="w-3 h-3 mr-1" /> Conciliar
                      </Button>
                    )}
                    {trn.status !== 'criar' && !trn.matchedLancamento && (
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="h-7 px-2 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                        onClick={() => onChangeStatus(trn.id, 'criar')}
                        title="Marcar para criar novo lançamento"
                      >
                        <Plus className="w-3 h-3 mr-1" /> Criar
                      </Button>
                    )}
                    {trn.status !== 'pendente' && (
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="h-7 px-2 text-slate-400 hover:text-slate-600"
                        onClick={() => onChangeStatus(trn.id, 'pendente')}
                      >
                        Desfazer
                      </Button>
                    )}
                    {trn.status === 'criar' && onCreateRule && (
                      <Button
                        size="sm"
                        variant={trn.appliedRule ? "secondary" : "ghost"}
                        className={cn(
                          "h-7 px-2",
                          trn.appliedRule 
                            ? "bg-purple-100 text-purple-700 hover:bg-purple-200" 
                            : "text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                        )}
                        onClick={() => onCreateRule(trn)}
                        title={trn.appliedRule ? `Regra aplicada: ${trn.appliedRule.nome}. Clique para editar.` : "Criar regra a partir desta transação"}
                      >
                        {trn.appliedRule ? <Check className="w-3 h-3 mr-1" /> : <Sparkles className="w-3 h-3 mr-1" />}
                        {trn.appliedRule ? 'Regra Aplicada' : 'Regra'}
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <OFXQuickCategoriaDialog
        open={quickCategoriaOpen}
        onOpenChange={setQuickCategoriaOpen}
        empresaId={empresaId}
        categories={categories}
        onCreated={(created) => {
          if (onCategoriaCreated) onCategoriaCreated(created);
          if (quickCategoriaTrnId) {
            onUpdateTransaction(quickCategoriaTrnId, 'categoria_id', created.id);
          }
          setQuickCategoriaTrnId(null);
        }}
      />
      <OFXQuickContatoDialog
        open={quickContatoOpen}
        onOpenChange={setQuickContatoOpen}
        empresaId={empresaId}
        onCreated={(created) => {
          if (onContatoCreated) onContatoCreated(created);
          if (quickContatoTrnId) {
            onUpdateTransaction(quickContatoTrnId, 'contato_id', created.id);
          }
          setQuickContatoTrnId(null);
        }}
      />
    </div>
  );
}