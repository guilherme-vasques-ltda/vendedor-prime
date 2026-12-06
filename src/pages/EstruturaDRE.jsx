import React, { useState, useEffect, useMemo } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, Plus, Edit2, Trash2, GripVertical, ChevronRight, ChevronDown, Check, ChevronsUpDown, X, RotateCcw, MoreHorizontal, Download, Upload } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';

// --- MultiSelect Component ---
function CategoryMultiSelect({ options, selected, onChange, allCategories }) {
  const [open, setOpen] = useState(false);

  const handleSelect = (value) => {
    if (selected.includes(value)) {
      onChange(selected.filter((item) => item !== value));
    } else {
      onChange([...selected, value]);
    }
  };

  const getDisplayName = (cat) => {
    if (!allCategories || !cat.parent_id) return cat.nome;
    const parent = allCategories.find(c => c.id === cat.parent_id);
    if (!parent) return cat.nome;
    return `${parent.nome} > ${cat.nome}`;
  };

  const sortedOptions = useMemo(() => {
    return [...options].sort((a, b) => {
      const nameA = getDisplayName(a).toLowerCase();
      const nameB = getDisplayName(b).toLowerCase();
      return nameA.localeCompare(nameB, 'pt-BR');
    });
  }, [options, allCategories]);
  
  const selectedLabels = sortedOptions
      .filter(opt => selected.includes(opt.id))
      .map(opt => getDisplayName(opt));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between h-auto min-h-[40px] px-3 py-2"
        >
            <div className="flex flex-wrap gap-1 text-left items-center">
                {selected.length === 0 && <span className="text-muted-foreground font-normal">Selecione categorias...</span>}
                {selected.length > 0 && selectedLabels.map(label => {
                    const option = sortedOptions.find(o => getDisplayName(o) === label);
                    return (
                    <Badge key={label} variant="secondary" className="mr-1">
                        {label}
                        <div 
                            className="ml-1 ring-offset-background rounded-full outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 cursor-pointer"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                            }}
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if(option) handleSelect(option.id);
                            }}
                        >
                            <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                        </div>
                    </Badge>
                )})}
            </div>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[460px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar categoria..." />
          <CommandList>
            <CommandEmpty>Nenhuma categoria encontrada.</CommandEmpty>
            <CommandGroup className="max-h-[300px] overflow-auto">
              {sortedOptions.map((option) => {
                const displayName = getDisplayName(option);
                return (
                  <CommandItem
                    key={option.id}
                    value={displayName}
                    onSelect={() => handleSelect(option.id)}
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4 shrink-0",
                        selected.includes(option.id) ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <span className="truncate">{displayName}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

// --- Form Component ---
function DreNodeForm({ open, onClose, node, parentId, empresaId, onSave, usedCategoryIds }) {
  const [formData, setFormData] = useState({
    nome: '',
    tipo: 'ITEM', // GRUPO or ITEM
    natureza: 'SAIDA', // ENTRADA or SAIDA
    categoria_ids: [],
    tipo_especial: '',
    parent_id: parentId || null
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categorias', empresaId],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaId }),
    enabled: open && !!empresaId
  });

  const availableCategories = useMemo(() => {
    if (!categories) return [];
    return categories.filter(cat => {
      // If not used anywhere, it's available
      if (!usedCategoryIds || !usedCategoryIds.has(cat.id)) return true;
      
      // If used, only available if it belongs to the current node being edited
      if (node) {
        const nodeIds = node.categoria_ids || [];
        if (nodeIds.includes(cat.id) || node.categoria_id === cat.id) return true;
      }
      
      return false;
    });
  }, [categories, usedCategoryIds, node]);

  useEffect(() => {
    if (node) {
      let ids = [];
      if (node.categoria_ids && Array.isArray(node.categoria_ids)) {
          ids = [...node.categoria_ids];
      } else if (node.categoria_id) {
          ids = [node.categoria_id];
      }

      setFormData({
        nome: node.nome,
        tipo: node.tipo,
        natureza: node.natureza,
        categoria_ids: ids,
        tipo_especial: node.tipo_especial || '',
        parent_id: node.parent_id
      });
    } else {
      setFormData({
        nome: '',
        tipo: 'ITEM',
        natureza: 'SAIDA',
        categoria_ids: [],
        tipo_especial: '',
        parent_id: parentId || null
      });
    }
  }, [node, parentId, open]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      ...formData,
      empresa_id: empresaId,
      // For backward compatibility, set categoria_id to the first one or null
      categoria_id: formData.tipo === 'ITEM' && formData.categoria_ids.length > 0 ? formData.categoria_ids[0] : null,
      categoria_ids: formData.tipo === 'ITEM' ? formData.categoria_ids : [],
      tipo_especial: formData.tipo_especial || null
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="overflow-visible">
        <DialogHeader>
          <DialogTitle>{node ? 'Editar Linha' : 'Nova Linha'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Nome da Linha</Label>
            <Input 
              value={formData.nome} 
              onChange={e => setFormData({...formData, nome: e.target.value})} 
              required
              placeholder="Ex: Despesas com Pessoal"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select 
                value={formData.tipo} 
                onValueChange={v => setFormData({...formData, tipo: v})}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="GRUPO">Grupo (Agrupador)</SelectItem>
                  <SelectItem value="ITEM">Item (Linha Final)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Natureza</Label>
              <Select 
                value={formData.natureza} 
                onValueChange={v => setFormData({...formData, natureza: v})}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ENTRADA">Entrada (+)</SelectItem>
                  <SelectItem value="SAIDA">Saída (-)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Tipo Especial (Opcional)</Label>
            <Select
              value={formData.tipo_especial || 'none'}
              onValueChange={v => setFormData({...formData, tipo_especial: v === 'none' ? '' : v})}
            >
              <SelectTrigger>
                <SelectValue placeholder="Nenhum" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum</SelectItem>
                <SelectItem value="cmv">CMV — Custo de Mercadoria Vendida</SelectItem>
                <SelectItem value="bonificacao">Bonificações Concedidas</SelectItem>
                <SelectItem value="devolucao_vendas">Devoluções de Vendas</SelectItem>
                <SelectItem value="receita_sem_canal">Receita sem Canal de Vendas</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-slate-500">
              Define como o sistema localiza este nó para lançamentos automáticos (CMV, bonificações, etc).
            </p>
          </div>

          {formData.tipo === 'ITEM' && (
            <div className="space-y-2">
              <Label>Vincular Categorias (Opcional)</Label>
              <CategoryMultiSelect
                options={availableCategories}
                selected={formData.categoria_ids}
                onChange={(ids) => setFormData({...formData, categoria_ids: ids})}
                allCategories={categories}
              />
              <p className="text-xs text-slate-500">
                Apenas categorias não utilizadas em outras linhas aparecem aqui.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit">Salvar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// --- Tree Item Component ---
function TreeItem({ node, level, onAdd, onEdit, onDelete, provided, snapshot, childrenNodes, allNodes, allCategories }) {
  const [expanded, setExpanded] = useState(true);
  
  return (
    <div
      ref={provided.innerRef}
      {...provided.draggableProps}
      className={cn(
        "mb-2 bg-white border border-slate-200 rounded-md shadow-sm transition-all",
        snapshot.isDragging && "opacity-50 ring-2 ring-indigo-500"
      )}
      style={provided.draggableProps.style}
    >
      <div className="flex items-center p-3 gap-3">
        <div {...provided.dragHandleProps} className="cursor-grab text-slate-400 hover:text-slate-600">
          <GripVertical className="w-5 h-5" />
        </div>
        
        {node.tipo === 'GRUPO' ? (
          <button onClick={() => setExpanded(!expanded)} className="p-1 hover:bg-slate-100 rounded">
            {expanded ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
          </button>
        ) : (
          <div className="w-6" /> // spacer
        )}

        <div className="flex-1 flex items-center gap-3">
          <span className="font-medium text-slate-700">{node.nome}</span>
          
          {level === 0 && <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">Cat</Badge>}
          {level === 1 && <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-200">Sub</Badge>}
          {level === 2 && <Badge variant="outline" className="bg-slate-50 text-slate-600">Item</Badge>}
          
          <Badge variant={node.natureza === 'ENTRADA' ? 'success' : 'destructive'} className={node.natureza === 'ENTRADA' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}>
             {node.natureza === 'ENTRADA' ? '+' : '-'}
          </Badge>
          
          {(() => {
            const catIds = node.categoria_ids?.length > 0 ? node.categoria_ids : (node.categoria_id ? [node.categoria_id] : []);
            if (catIds.length === 0 || !allCategories) return null;
            const catNames = catIds.map(id => {
              const cat = allCategories.find(c => c.id === id);
              return cat ? cat.nome : null;
            }).filter(Boolean);
            if (catNames.length === 0) return null;
            const MAX_SHOW = 2;
            const visible = catNames.slice(0, MAX_SHOW);
            const remaining = catNames.length - MAX_SHOW;
            return (
              <div className="flex items-center gap-1 flex-wrap">
                {visible.map((name, i) => (
                  <Badge key={i} variant="outline" className="text-xs font-normal bg-purple-50 text-purple-700 border-purple-200">
                    {name}
                  </Badge>
                ))}
                {remaining > 0 && (
                  <Badge variant="outline" className="text-xs font-normal bg-slate-50 text-slate-600 border-slate-200" title={catNames.slice(MAX_SHOW).join(', ')}>
                    +{remaining}
                  </Badge>
                )}
              </div>
            );
          })()}
        </div>

        <div className="flex gap-1">
          {node.tipo === 'GRUPO' && (
            <Button variant="ghost" size="icon" onClick={() => onAdd(node.id)} title="Adicionar Sub-item">
              <Plus className="w-4 h-4 text-slate-500" />
            </Button>
          )}
          <Button variant="ghost" size="icon" onClick={() => onEdit(node)} title="Editar">
            <Edit2 className="w-4 h-4 text-slate-500" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => onDelete(node.id)} className="hover:text-red-600" title="Excluir">
            <Trash2 className="w-4 h-4 text-slate-400 hover:text-red-600" />
          </Button>
        </div>
      </div>
      
      {node.tipo === 'GRUPO' && expanded && (
        <div className="pl-8 pr-2 pb-2">
           <Droppable droppableId={node.id} type={node.id}>
             {(provided) => (
               <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-2 min-h-[10px]">
                 {childrenNodes.sort((a,b) => a.ordem - b.ordem).map((child, index) => (
                    <Draggable key={child.id} draggableId={child.id} index={index}>
                      {(provided, snapshot) => (
                         <TreeItem 
                           node={child} 
                           level={level + 1}
                           onAdd={onAdd}
                           onEdit={onEdit}
                           onDelete={onDelete}
                           provided={provided}
                           snapshot={snapshot}
                           childrenNodes={allNodes.filter(n => n.parent_id === child.id)}
                           allNodes={allNodes}
                           allCategories={allCategories}
                         />
                      )}
                    </Draggable>
                 ))}
                 {provided.placeholder}
               </div>
             )}
           </Droppable>
        </div>
      )}
    </div>
  );
}

export default function EstruturaDRE() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  
  const [formOpen, setFormOpen] = useState(false);
  const [editingNode, setEditingNode] = useState(null);
  const [targetParentId, setTargetParentId] = useState(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [importConfirmOpen, setImportConfirmOpen] = useState(false);
  const [deleteAllConfirmOpen, setDeleteAllConfirmOpen] = useState(false);
  const [pendingImportStructure, setPendingImportStructure] = useState(null);
  const fileInputRef = React.useRef(null);

  const { data: nodes = [], isLoading } = useQuery({
    queryKey: ['dreEstrutura', empresaSelecionada?.id],
    queryFn: () => base44.entities.DreEstrutura.filter({ empresa_id: empresaSelecionada?.id }, 'ordem'),
    enabled: !!empresaSelecionada
  });

  const { data: allCategories = [] } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const usedCategoryIds = useMemo(() => {
    const ids = new Set();
    nodes.forEach(n => {
        if (n.categoria_ids && Array.isArray(n.categoria_ids)) {
            n.categoria_ids.forEach(id => ids.add(id));
        }
        if (n.categoria_id) ids.add(n.categoria_id);
    });
    return ids;
  }, [nodes]);

  const deleteAllMutation = useMutation({
    mutationFn: () => base44.functions.invoke('manageDreStructure', {
      action: 'deleteAll',
      payload: { empresaId: empresaSelecionada?.id }
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['dreEstrutura']);
      setDeleteAllConfirmOpen(false);
      toast.success('Toda a estrutura foi excluída com sucesso');
    },
    onError: (err) => {
      toast.error(`Erro ao excluir: ${err.message}`);
    }
  });

  const initializeMutation = useMutation({
    mutationFn: () => base44.functions.invoke('manageDreStructure', { 
      action: 'initialize', 
      payload: { empresaId: empresaSelecionada.id } 
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['dreEstrutura']);
      toast.success('Estrutura padrão criada com sucesso');
    },
    onError: (err) => {
      toast.error(`Erro ao criar estrutura: ${err.message}`);
    }
  });

  // Mutations
  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.DreEstrutura.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries(['dreEstrutura']);
      setFormOpen(false);
      toast.success('Criado com sucesso');
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.DreEstrutura.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries(['dreEstrutura']);
      setFormOpen(false);
      toast.success('Atualizado com sucesso');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.functions.invoke('manageDreStructure', { action: 'deleteNode', payload: { id, empresaId: empresaSelecionada?.id } }),
    onSuccess: () => {
      queryClient.invalidateQueries(['dreEstrutura']);
      toast.success('Excluído com sucesso');
    }
  });

  const reorderMutation = useMutation({
    mutationFn: (updates) => base44.functions.invoke('manageDreStructure', { action: 'updateOrder', payload: { updates, empresaId: empresaSelecionada?.id } }),
    onSuccess: () => queryClient.invalidateQueries(['dreEstrutura'])
  });

  const resetMutation = useMutation({
    mutationFn: () => base44.functions.invoke('manageDreStructure', { 
        action: 'resetToStandard', 
        payload: { empresaId: empresaSelecionada?.id } 
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['dreEstrutura']);
      setResetConfirmOpen(false);
      toast.success('Estrutura redefinida para o padrão E-commerce');
    }
  });

  const importMutation = useMutation({
    mutationFn: (structure) => base44.functions.invoke('manageDreStructure', {
      action: 'importStructure',
      payload: { empresaId: empresaSelecionada?.id, structure }
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['dreEstrutura']);
      setImportConfirmOpen(false);
      setPendingImportStructure(null);
      toast.success('Estrutura importada com sucesso!');
    },
    onError: (err) => {
      toast.error(`Erro ao importar: ${err.message}`);
    }
  });

  const handleExport = () => {
    const buildRows = (node, path) => {
      const currentPath = [...path, node.nome];
      const row = ['', '', '', ''];
      currentPath.forEach((name, i) => { if (i < 4) row[i] = name; });
      const rows = [[...row, node.tipo, node.natureza]];
      const children = nodes.filter(n => n.parent_id === node.id).sort((a, b) => a.ordem - b.ordem);
      children.forEach(child => {
        rows.push(...buildRows(child, currentPath));
      });
      return rows;
    };

    const header = 'Nível 1;Nível 2;Nível 3;Nível 4;Tipo;Natureza';
    const dataRows = rootNodes.flatMap(node => buildRows(node, []));
    const csvContent = [header, ...dataRows.map(r => r.join(';'))].join('\n');
    const bom = '\uFEFF';
    const blob = new Blob([bom + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const empresaNome = (empresaSelecionada?.nome || 'empresa').replace(/[^a-zA-Z0-9]/g, '_');
    link.href = url;
    link.download = `estrutura_dre_${empresaNome}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target.result.replace(/^\uFEFF/, '');
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 2) {
          toast.error('Erro ao importar: arquivo vazio ou inválido');
          return;
        }
        const dataLines = lines.slice(1);
        const tree = [];
        const nodeMap = {};

        dataLines.forEach(line => {
          const cols = line.split(';');
          const levels = cols.slice(0, 4).map(c => (c || '').trim());
          const tipo = (cols[4] || '').trim().toUpperCase() || 'ITEM';
          const natureza = (cols[5] || '').trim().toUpperCase() || 'SAIDA';

          let deepestLevel = -1;
          for (let i = 3; i >= 0; i--) {
            if (levels[i]) { deepestLevel = i; break; }
          }
          if (deepestLevel < 0) return;

          const pathParts = levels.slice(0, deepestLevel + 1);

          let parentChildren = tree;
          let parentKey = '';

          for (let i = 0; i < pathParts.length; i++) {
            const key = pathParts.slice(0, i + 1).join('|||');
            const isLeaf = i === deepestLevel;

            if (!nodeMap[key]) {
              const newNode = {
                nome: pathParts[i],
                tipo: isLeaf ? tipo : 'GRUPO',
                natureza: isLeaf ? natureza : (natureza || 'SAIDA'),
                children: []
              };
              parentChildren.push(newNode);
              nodeMap[key] = newNode;
            } else if (isLeaf && nodeMap[key].children.length === 0) {
              nodeMap[key].tipo = tipo;
              nodeMap[key].natureza = natureza;
            }

            parentChildren = nodeMap[key].children;
            parentKey = key;
          }
        });

        if (tree.length === 0) {
          toast.error('Erro ao importar: nenhuma estrutura válida encontrada no arquivo');
          return;
        }

        setPendingImportStructure(tree);
        setImportConfirmOpen(true);
      } catch (err) {
        toast.error(`Erro ao importar: ${err.message}`);
      }
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  const handleDragEnd = (result) => {
    if (!result.destination) return;
    
    const sourceParentId = result.source.droppableId === 'root' ? null : result.source.droppableId;
    const destParentId = result.destination.droppableId === 'root' ? null : result.destination.droppableId;
    
    // Only allow reordering within same parent for simplicity in this version
    // If we want to allow moving between parents, we need to handle it, but hello-pangea/dnd makes it tricky with nested recursive structures
    // Let's support same parent reorder primarily
    if (sourceParentId !== destParentId) {
        // Advanced: Support moving between groups?
        // Yes, let's try.
    }

    const siblings = nodes
      .filter(n => n.parent_id === destParentId) // items in destination
      .sort((a,b) => a.ordem - b.ordem);

    const movedNodeId = result.draggableId;
    const movedNode = nodes.find(n => n.id === movedNodeId);
    
    // Remove from source list (if different parent, technically we filter from destination siblings list which won't have it yet)
    // Actually we need to construct the new list of siblings for the destination
    
    let newSiblings = [...siblings];
    
    if (sourceParentId === destParentId) {
       const [removed] = newSiblings.splice(result.source.index, 1);
       newSiblings.splice(result.destination.index, 0, removed);
    } else {
       // Moving to a different group
       // Note: This requires the component logic to allow dragging between lists
       // In recursive components, Droppable IDs must be unique
       newSiblings.splice(result.destination.index, 0, movedNode);
    }

    const updates = newSiblings.map((node, index) => ({
      id: node.id,
      parent_id: destParentId,
      ordem: index
    }));
    
    // Optimistic update
    reorderMutation.mutate(updates);
  };

  const handleSave = (data) => {
    // If new item, calculate order (put at end)
    if (!editingNode) {
       const siblings = nodes.filter(n => n.parent_id === data.parent_id);
       const maxOrder = siblings.reduce((max, curr) => Math.max(max, curr.ordem), -1);
       data.ordem = maxOrder + 1;
       createMutation.mutate(data);
    } else {
       updateMutation.mutate({ id: editingNode.id, data });
    }
  };

  // Root nodes
  const rootNodes = nodes.filter(n => !n.parent_id).sort((a,b) => a.ordem - b.ordem);

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Estrutura do DRE</h1>
          <p className="text-slate-500">Customize o demonstrativo de resultados da sua empresa</p>
        </div>
        <div className="flex gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" title="Mais opções">
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={handleExport} className="cursor-pointer">
                  <Download className="w-4 h-4 mr-2" />
                  Exportar Estrutura
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => fileInputRef.current?.click()} className="cursor-pointer">
                  <Upload className="w-4 h-4 mr-2" />
                  Importar Estrutura
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setResetConfirmOpen(true)} className="text-orange-700 focus:text-orange-800 focus:bg-orange-50 cursor-pointer">
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Usar Padrão Ecommerce
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDeleteAllConfirmOpen(true)} className="text-red-700 focus:text-red-800 focus:bg-red-50 cursor-pointer">
                  <Trash2 className="w-4 h-4 mr-2" />
                  Excluir Toda Estrutura
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button onClick={() => { setEditingNode(null); setTargetParentId(null); setFormOpen(true); }} className="gap-2">
                <Plus className="w-4 h-4" /> Adicionar Grupo Raiz
            </Button>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="h-40 flex items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-brand" />
            </div>
          ) : rootNodes.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-center space-y-4">
              <p className="text-slate-500 text-lg">Nenhuma estrutura de DRE configurada.</p>
              <p className="text-slate-400 text-sm">Você pode criar uma estrutura do zero ou usar o modelo padrão E-commerce.</p>
              <div className="flex gap-3">
                <Button variant="outline" onClick={() => { setEditingNode(null); setTargetParentId(null); setFormOpen(true); }} className="gap-2">
                  <Plus className="w-4 h-4" /> Criar do Zero
                </Button>
                <Button onClick={() => initializeMutation.mutate()} disabled={initializeMutation.isPending} className="gap-2">
                  {initializeMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                  Usar Padrão E-commerce
                </Button>
              </div>
            </div>
          ) : (
            <DragDropContext onDragEnd={handleDragEnd}>
              <Droppable droppableId="root" type="root">
                {(provided) => (
                  <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-2 min-h-[50px]">
                    {rootNodes.map((node, index) => (
                       <Draggable key={node.id} draggableId={node.id} index={index}>
                         {(provided, snapshot) => (
                            <TreeItem 
                              node={node}
                              level={0}
                              onAdd={(id) => { setEditingNode(null); setTargetParentId(id); setFormOpen(true); }}
                              onEdit={(n) => { setEditingNode(n); setFormOpen(true); }}
                              onDelete={(id) => deleteMutation.mutate(id)}
                              provided={provided}
                              snapshot={snapshot}
                              childrenNodes={nodes.filter(n => n.parent_id === node.id)}
                              allNodes={nodes}
                              allCategories={allCategories}
                            />
                         )}
                       </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          )}
        </CardContent>
      </Card>

      <DreNodeForm 
        open={formOpen} 
        onClose={() => setFormOpen(false)}
        node={editingNode}
        parentId={targetParentId || editingNode?.parent_id}
        empresaId={empresaSelecionada?.id}
        onSave={handleSave}
        usedCategoryIds={usedCategoryIds}
      />

      <DeleteConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => resetMutation.mutate()}
        title="Redefinir Estrutura Padrão"
        description="Tem certeza? Isso APAGARÁ TODA a estrutura atual do DRE desta empresa e recriará o padrão E-commerce (Mercado Livre, Shopee, Ads, etc). Categorias vinculadas anteriormente precisarão ser revisadas."
        isLoading={resetMutation.isPending}
        confirmText="Sim, Redefinir"
      />

      <DeleteConfirmDialog
        open={deleteAllConfirmOpen}
        onClose={() => setDeleteAllConfirmOpen(false)}
        onConfirm={() => deleteAllMutation.mutate()}
        title="Excluir Toda Estrutura"
        description="Tem certeza que deseja EXCLUIR TODA a estrutura do DRE desta empresa? Esta ação é irreversível e todas as categorias vinculadas serão perdidas. A estrutura ficará completamente vazia."
        isLoading={deleteAllMutation.isPending}
        confirmText="Sim, Excluir Tudo"
      />

      <DeleteConfirmDialog
        open={importConfirmOpen}
        onClose={() => { setImportConfirmOpen(false); setPendingImportStructure(null); }}
        onConfirm={() => { if (pendingImportStructure) importMutation.mutate(pendingImportStructure); }}
        title="Importar Nova Estrutura"
        description="A estrutura atual será SUBSTITUÍDA pela estrutura do arquivo importado. Categorias vinculadas serão perdidas. Deseja continuar?"
        isLoading={importMutation.isPending}
        confirmText="Sim, Importar"
      />

      <input
        type="file"
        ref={fileInputRef}
        accept=".csv"
        className="hidden"
        onChange={handleImportFile}
      />
    </div>
  );
}