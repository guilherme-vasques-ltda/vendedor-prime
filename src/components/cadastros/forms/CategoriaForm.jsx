import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';

export default function CategoriaForm({ open, onClose, data, defaultParentId, onSave, isLoading, categoriasPai = [] }) {
  const [formData, setFormData] = useState({ nome: '', parent_id: 'none' });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (data) {
      setFormData({ 
        nome: data.nome || '', 
        parent_id: data.parent_id || 'none' 
      });
    } else {
      setFormData({ nome: '', parent_id: defaultParentId || 'none' });
    }
    setErrors({});
  }, [data, open, defaultParentId]);

  const validate = () => {
    const newErrors = {};
    if (!formData.nome.trim()) newErrors.nome = 'Nome é obrigatório';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate()) {
      onSave({
        ...formData,
        parent_id: formData.parent_id === 'none' ? null : formData.parent_id
      });
    }
  };

  // Build full path name for display and filter out self + descendants to avoid cycles
  const catMap = {};
  categoriasPai.forEach(c => { catMap[c.id] = c; });

  const getFullName = (cat) => {
    const parts = [];
    let current = cat;
    while (current) {
      parts.unshift(current.nome);
      current = current.parent_id ? catMap[current.parent_id] : null;
    }
    return parts.join(' > ');
  };

  // Get all descendant IDs of the current category being edited
  const getDescendantIds = (id) => {
    const ids = new Set();
    const queue = [id];
    while (queue.length > 0) {
      const current = queue.shift();
      categoriasPai.filter(c => c.parent_id === current).forEach(c => {
        ids.add(c.id);
        queue.push(c.id);
      });
    }
    return ids;
  };

  const excludeIds = data ? new Set([data.id, ...getDescendantIds(data.id)]) : new Set();
  const parentOptions = categoriasPai
    .filter(c => !excludeIds.has(c.id))
    .sort((a, b) => getFullName(a).localeCompare(getFullName(b), 'pt-BR'));

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{data ? 'Editar Categoria' : 'Nova Categoria'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="nome">Nome da Categoria</Label>
            <Input
              id="nome"
              value={formData.nome}
              onChange={(e) => setFormData(prev => ({ ...prev, nome: e.target.value }))}
              placeholder="Ex: Despesas Administrativas"
              className={errors.nome ? 'border-red-500' : ''}
            />
            {errors.nome && <p className="text-sm text-red-500">{errors.nome}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="parent_id">Categoria Pai (Opcional)</Label>
            <Select
              value={formData.parent_id}
              onValueChange={(val) => setFormData(prev => ({ ...prev, parent_id: val }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione uma categoria pai" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhuma (Raiz)</SelectItem>
                {parentOptions.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>{getFullName(cat)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Cancelar</Button>
            <Button type="submit" disabled={isLoading} className="bg-brand hover:bg-brand-hover text-white">
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}