import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Pencil, Loader2 } from 'lucide-react';

export default function EditableCProd({ item }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(item.c_prod || '');
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();

  const save = async () => {
    const trimmed = value.trim();
    if (trimmed === (item.c_prod || '')) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/nfe/itens/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ c_prod: trimmed }),
      });
      if (!res.ok) throw new Error('Erro ao salvar');
      queryClient.invalidateQueries({ queryKey: ['nfe-itens', item.nota_fiscal_id] });
      toast.success('Código atualizado');
    } catch {
      toast.error('Erro ao atualizar código');
      setValue(item.c_prod || '');
    } finally {
      setSaving(false);
      setEditing(false);
    }
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <input
          autoFocus
          className="w-20 px-1.5 py-0.5 text-xs border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-400"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') { setValue(item.c_prod || ''); setEditing(false); }
          }}
          disabled={saving}
        />
        {saving && <Loader2 className="w-3 h-3 animate-spin text-slate-400" />}
      </div>
    );
  }

  return (
    <span
      className="group/cprod inline-flex items-center gap-1 cursor-pointer hover:text-blue-600"
      onClick={(e) => { e.stopPropagation(); setEditing(true); }}
    >
      {item.c_prod || '-'}
      <Pencil className="w-3 h-3 text-slate-300 opacity-0 group-hover/cprod:opacity-100 transition-opacity" />
    </span>
  );
}
