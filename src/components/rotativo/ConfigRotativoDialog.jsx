import React, { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Loader2, Check, ChevronsUpDown, ChevronRight, ChevronDown } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ROTATIVO_TIPO_OPTIONS as tipoOptions } from '@/utils/financeConstants';

function CategoryTreeCombobox({ value, onChange, categorias }) {
  const [open, setOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [search, setSearch] = useState('');

  const catMap = useMemo(() => {
    const map = {};
    categorias.forEach(c => { map[c.id] = c; });
    return map;
  }, [categorias]);

  const parentIds = useMemo(() => {
    const ids = new Set();
    categorias.forEach(c => {
      if (c.parent_id) ids.add(c.parent_id);
    });
    return ids;
  }, [categorias]);

  const roots = useMemo(() =>
    categorias
      .filter(c => !c.parent_id)
      .sort((a, b) => a.nome.localeCompare(b.nome)),
    [categorias]
  );

  const getChildren = (parentId) =>
    categorias
      .filter(c => c.parent_id === parentId)
      .sort((a, b) => a.nome.localeCompare(b.nome));

  const isParent = (catId) => parentIds.has(catId);

  const toggleExpand = (id) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const getFullName = (cat) => {
    const parts = [];
    let current = cat;
    const visited = new Set();
    while (current) {
      if (visited.has(current.id)) break;
      visited.add(current.id);
      parts.unshift(current.nome);
      current = current.parent_id ? catMap[current.parent_id] : null;
    }
    return parts.join(' > ');
  };

  const selectedLabel = useMemo(() => {
    if (!value || value === '__none__') return 'Nenhuma';
    const cat = catMap[value];
    return cat ? getFullName(cat) : 'Nenhuma';
  }, [value, catMap]);

  const matchesSearch = (cat) => {
    if (!search) return true;
    const term = search.toLowerCase();
    if (cat.nome.toLowerCase().includes(term)) return true;
    const children = getChildren(cat.id);
    return children.some(child => matchesSearch(child));
  };

  useEffect(() => {
    if (search) {
      const idsToExpand = new Set();
      categorias.forEach(c => {
        if (c.nome.toLowerCase().includes(search.toLowerCase()) && c.parent_id) {
          idsToExpand.add(c.parent_id);
        }
      });
      setExpandedIds(idsToExpand);
    }
  }, [search, categorias]);

  const renderNode = (cat, level = 0) => {
    if (!matchesSearch(cat)) return null;

    const children = getChildren(cat.id);
    const hasChildren = children.length > 0;
    const isExpanded = expandedIds.has(cat.id);
    const isLeaf = !isParent(cat.id);

    return (
      <div key={cat.id}>
        <div
          className={cn(
            "flex items-center gap-1 px-2 py-1.5 text-sm rounded-md cursor-pointer transition-colors",
            isLeaf ? "hover:bg-slate-100" : "hover:bg-slate-50",
            value === cat.id && isLeaf && "bg-slate-100"
          )}
          style={{ paddingLeft: 8 + level * 16 }}
          onClick={() => {
            if (isLeaf) {
              onChange(cat.id);
              setOpen(false);
              setSearch('');
            } else {
              toggleExpand(cat.id);
            }
          }}
        >
          {hasChildren ? (
            <button
              className="w-4 h-4 flex items-center justify-center text-slate-400"
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(cat.id);
              }}
            >
              {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            </button>
          ) : (
            <span className="w-4" />
          )}

          {isLeaf && (
            <Check
              className={cn(
                "w-3.5 h-3.5 shrink-0",
                value === cat.id ? "opacity-100 text-green-600" : "opacity-0"
              )}
            />
          )}

          <span className={cn(
            "break-words whitespace-normal",
            !isLeaf && "font-semibold text-slate-700",
            isLeaf && "text-slate-600",
            !isLeaf && "cursor-default"
          )}>
            {cat.nome}
          </span>

          {hasChildren && (
            <span className="text-[10px] text-slate-400 ml-auto">{children.length}</span>
          )}
        </div>

        {hasChildren && isExpanded && (
          <div>
            {children.map(child => renderNode(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal text-sm h-9"
        >
          <span className="truncate">{selectedLabel}</span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[420px] p-0" align="start">
        <div className="flex flex-col max-h-[300px]">
          <div className="p-2 border-b">
            <input
              type="text"
              placeholder="Buscar categoria..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-2 py-1.5 text-sm border rounded-md outline-none focus:ring-1 focus:ring-slate-300"
              autoFocus
            />
          </div>
          <div className="overflow-y-auto p-1">
            <div
              className={cn(
                "flex items-center gap-1 px-2 py-1.5 text-sm rounded-md cursor-pointer hover:bg-slate-100 transition-colors",
                (!value || value === '__none__') && "bg-slate-100"
              )}
              onClick={() => {
                onChange('__none__');
                setOpen(false);
                setSearch('');
              }}
            >
              <span className="w-4" />
              <Check
                className={cn(
                  "w-3.5 h-3.5 shrink-0",
                  (!value || value === '__none__') ? "opacity-100 text-green-600" : "opacity-0"
                )}
              />
              <span className="text-slate-600">Nenhuma</span>
            </div>

            {roots.length === 0 && (
              <div className="px-3 py-2 text-sm text-slate-400 text-center">
                Nenhuma categoria encontrada.
              </div>
            )}

            {roots.map(root => renderNode(root))}

            {search && roots.every(r => !matchesSearch(r)) && (
              <div className="px-3 py-2 text-sm text-slate-400 text-center">
                Nenhuma categoria encontrada.
              </div>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function ConfigRotativoDialog({ open, onClose, empresaSelecionada }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mapping, setMapping] = useState({});
  const queryClient = useQueryClient();

  useEffect(() => {
    if (open && empresaSelecionada) {
      setMapping(empresaSelecionada.rotativo_categorias_padrao || {});
    }
  }, [open, empresaSelecionada]);

  const { data: categorias = [] } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada && open,
  });

  const updateMapping = (tipo, categoriaId) => {
    setMapping(prev => {
      const next = { ...prev };
      if (categoriaId === '__none__') {
        delete next[tipo];
      } else {
        next[tipo] = categoriaId;
      }
      return next;
    });
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      await base44.entities.Empresa.update(empresaSelecionada.id, {
        rotativo_categorias_padrao: mapping,
      });

      queryClient.invalidateQueries({ predicate: (query) => {
        const key = query.queryKey[0];
        return key === 'empresa' || key === 'empresas';
      }});
      toast.success('Categorias padrão atualizadas!');
      onClose();
    } catch (err) {
      console.error('Erro ao salvar categorias:', err);
      toast.error('Erro ao salvar: ' + (err?.message || ''));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Configurar Categorias Padrão</DialogTitle>
          <p className="text-sm text-slate-500 mt-1">
            Defina a categoria padrão para cada tipo de movimentação do crédito rotativo.
          </p>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {tipoOptions.map(tipo => (
            <div key={tipo.value} className="grid grid-cols-2 items-center gap-4">
              <Label className="text-sm font-medium">{tipo.label}</Label>
              <CategoryTreeCombobox
                value={mapping[tipo.value] || '__none__'}
                onChange={(v) => updateMapping(tipo.value, v)}
                categorias={categorias}
              />
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
