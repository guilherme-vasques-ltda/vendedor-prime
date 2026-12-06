import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { Loader2, Settings } from 'lucide-react';

export default function NfeDefaultsDialog({ open, onClose, empresaId, contasList, categorias, centrosCusto }) {
  const [defaults, setDefaults] = useState({ conta_id: '', categoria_id: '', centro_custo_id: '', deposito_id: '' });
  const [saving, setSaving] = useState(false);

  const [depositosList, setDepositosList] = useState([]);
  useEffect(() => {
    if (open && empresaId) {
      fetch(`/api/entities/EstoqueDeposito?empresa_id=${empresaId}&ativo=true`, { credentials: 'include' })
        .then(r => r.json())
        .then(data => setDepositosList(Array.isArray(data) ? data : (data?.data || [])))
        .catch(() => setDepositosList([]));
    }
  }, [open, empresaId]);

  useEffect(() => {
    if (open && empresaId) {
      fetch(`/api/nfe-contas-pagar-defaults?empresa_id=${empresaId}`, { credentials: 'include' })
        .then(r => r.json())
        .then(data => {
          setDefaults({
            conta_id: data.conta_id || '',
            categoria_id: data.categoria_id || '',
            centro_custo_id: data.centro_custo_id || '',
            deposito_id: data.deposito_id || '',
          });
        })
        .catch(() => { });
    }
  }, [open, empresaId]);

  const categoryOptions = React.useMemo(() => {
    if (!categorias || !categorias.length) return [];
    const catMap = new Map(categorias.map(c => [c.id, c]));
    const childIds = new Set(categorias.filter(c => c.parent_id).map(c => c.parent_id));
    const leaves = categorias.filter(c => !childIds.has(c.id));
    return leaves.map(c => {
      let hierarchy = c.nome;
      let current = c;
      while (current.parent_id && catMap.has(current.parent_id)) {
        current = catMap.get(current.parent_id);
        hierarchy = current.nome + ' > ' + hierarchy;
      }
      const hasParent = hierarchy.includes(' > ');
      const parentPath = hasParent ? hierarchy.substring(0, hierarchy.lastIndexOf(' > ')) : '';
      return {
        value: c.id,
        label: hierarchy,
        searchLabel: c.nome,
        render: (
          <span>
            {parentPath && <span className="text-xs text-muted-foreground mr-1">{parentPath} &gt;</span>}
            <span className="font-medium">{c.nome}</span>
          </span>
        ),
      };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }, [categorias]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await fetch('/api/nfe-contas-pagar-defaults', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ empresa_id: empresaId, defaults }),
      });
      toast.success('Padrões salvos com sucesso!');
      onClose();
    } catch (err) {
      toast.error('Erro ao salvar padrões');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-slate-600" />
            Padrões para Notas Fiscais
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-slate-500">Defina os valores padrão para lançamento de contas a pagar e estoque a partir das notas fiscais.</p>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Conta</label>
            <Select value={defaults.conta_id} onValueChange={v => setDefaults(d => ({ ...d, conta_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione a conta padrão" /></SelectTrigger>
              <SelectContent>
                {contasList.map(c => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome} {c.conta_padrao ? '⭐' : ''} - {c.tipo === 'corrente' ? 'CC' : c.tipo === 'poupanca' ? 'Poup.' : c.tipo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Categoria</label>
            <SearchableSelect
              value={defaults.categoria_id}
              onValueChange={v => setDefaults(d => ({ ...d, categoria_id: v }))}
              options={categoryOptions}
              placeholder="Selecione a categoria padrão"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Centro de Custo</label>
            <Select value={defaults.centro_custo_id} onValueChange={v => setDefaults(d => ({ ...d, centro_custo_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione o centro de custo padrão" /></SelectTrigger>
              <SelectContent>
                {centrosCusto.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Separator />
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Depósito de Estoque</label>
            <p className="text-xs text-slate-400">Depósito padrão para lançamento de estoque das notas fiscais.</p>
            <Select value={defaults.deposito_id} onValueChange={v => setDefaults(d => ({ ...d, deposito_id: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione o depósito padrão" /></SelectTrigger>
              <SelectContent>
                {depositosList.map(d => (
                  <SelectItem key={d.id} value={d.id}>{d.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Salvar Padrões
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
