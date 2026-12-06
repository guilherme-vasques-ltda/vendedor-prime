import React, { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { Loader2, ChevronDown, X, Search } from 'lucide-react';
import { MOVEMENT_TYPES } from '@/utils/finimpConstants';

function buildCategoryOptions(categories) {
  const catMap = new Map();
  categories.forEach(c => catMap.set(c.id, c));

  const parentIds = new Set(categories.filter(c => !c.parent_id).map(c => c.id));
  const childCategories = categories.filter(c => {
    const hasChildren = categories.some(other => other.parent_id === c.id);
    return !hasChildren;
  });

  return childCategories.map(cat => {
    let label = cat.nome;
    if (cat.parent_id && catMap.has(cat.parent_id)) {
      const parent = catMap.get(cat.parent_id);
      label = `${parent.nome} > ${cat.nome}`;
    }
    return { id: cat.id, label };
  }).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
}

function CategorySelect({ value, onChange, options, allCategories }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [openUp, setOpenUp] = useState(false);
  const ref = useRef(null);
  const btnRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const handleOpen = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUp(spaceBelow < 270);
    }
    setOpen(!open);
    setSearch('');
  };

  const selectedLabel = value
    ? options.find(o => o.id === value)?.label || 'Categoria removida'
    : 'Nenhuma';

  const filtered = search
    ? options.filter(o => o.label.toLowerCase().includes(search.toLowerCase()))
    : options;

  return (
    <div className="relative w-[300px]" ref={ref}>
      <button
        ref={btnRef}
        type="button"
        className="flex items-center justify-between w-full h-9 px-3 border rounded-md bg-white text-sm text-left hover:bg-slate-50"
        onClick={handleOpen}
      >
        <span className={value ? 'text-slate-800' : 'text-slate-500'}>{selectedLabel}</span>
        <div className="flex items-center gap-1">
          {value && (
            <X
              className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600"
              onClick={(e) => { e.stopPropagation(); onChange(null); }}
            />
          )}
          <ChevronDown className="w-4 h-4 text-slate-400" />
        </div>
      </button>
      {open && (
        <div className={`absolute z-50 w-full bg-white border rounded-md shadow-lg max-h-[250px] flex flex-col ${openUp ? 'bottom-full mb-1' : 'top-full mt-1'}`}>
          <div className="flex items-center gap-2 px-2 py-1.5 border-b">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              autoFocus
              className="w-full text-sm outline-none bg-transparent placeholder:text-slate-400"
              placeholder="Buscar categoria..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="overflow-y-auto flex-1">
            <div
              className="px-3 py-1.5 text-sm text-slate-500 hover:bg-slate-100 cursor-pointer"
              onClick={() => { onChange(null); setOpen(false); }}
            >
              Nenhuma
            </div>
            {filtered.map(cat => (
              <div
                key={cat.id}
                className={`px-3 py-1.5 text-sm cursor-pointer hover:bg-slate-100 ${cat.id === value ? 'bg-slate-50 font-medium' : ''}`}
                onClick={() => { onChange(cat.id); setOpen(false); }}
              >
                {cat.label}
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="px-3 py-3 text-sm text-slate-400 text-center">Nenhuma categoria encontrada</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function FinimpCategoriasModal({ open, onOpenChange }) {
  const { empresaSelecionada } = useEmpresa();
  const [mapping, setMapping] = useState({});
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !empresaSelecionada?.id) return;

    setLoading(true);
    Promise.all([
      base44.entities.Categoria.filter({ empresa_id: empresaSelecionada.id }),
      fetch(`/api/functions/getFinimpCategorias?empresa_id=${empresaSelecionada.id}`, {
        credentials: 'include'
      }).then(r => r.json())
    ]).then(([cats, data]) => {
      setCategories(cats || []);
      setMapping(data.categorias || {});
    }).catch(err => {
      console.error(err);
      toast.error('Erro ao carregar dados');
    }).finally(() => {
      setLoading(false);
    });
  }, [open, empresaSelecionada?.id]);

  const handleSave = async () => {
    if (!empresaSelecionada?.id) return;
    setSaving(true);
    try {
      const resp = await fetch('/api/functions/saveFinimpCategorias', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          empresa_id: empresaSelecionada.id,
          categorias: mapping
        })
      });
      const result = await resp.json();
      if (!resp.ok) throw new Error(result.error || 'Erro ao salvar');
      toast.success('Categorias salvas e lançamentos existentes atualizados');
      onOpenChange(false);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao salvar categorias');
    } finally {
      setSaving(false);
    }
  };

  const updateMapping = (key, value) => {
    setMapping(prev => {
      const next = { ...prev };
      if (!value) {
        delete next[key];
      } else {
        next[key] = value;
      }
      return next;
    });
  };

  const categoryOptions = buildCategoryOptions(categories);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Categorias Padrão FINIMP</DialogTitle>
          <p className="text-sm text-slate-500 mt-1">
            Defina a categoria padrão para cada tipo de movimentação FINIMP. Ao criar lançamentos, a categoria será aplicada automaticamente.
          </p>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-brand" />
          </div>
        ) : (
          <div className="space-y-3 py-2">
            {MOVEMENT_TYPES.map(mt => (
              <div key={mt.key} className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 last:border-0">
                <Label className="text-sm font-medium text-slate-700 min-w-[180px]">
                  {mt.label}
                </Label>
                <CategorySelect
                  value={mapping[mt.key] || null}
                  onChange={v => updateMapping(mt.key, v)}
                  options={categoryOptions}
                  allCategories={categories}
                />
              </div>
            ))}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving || loading}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
