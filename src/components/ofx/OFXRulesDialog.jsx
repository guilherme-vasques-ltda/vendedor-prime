import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { Trash2, Plus, Settings2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export default function OFXRulesDialog({ open, onOpenChange, categories, costCenters, contacts }) {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [editingRule, setEditingRule] = useState(null);

  const { data: rules = [], isLoading } = useQuery({
    queryKey: ['regrasOFX', empresaSelecionada?.id],
    queryFn: () => base44.entities.RegraOFX.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada?.id && open,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.RegraOFX.create({ ...data, empresa_id: empresaSelecionada.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regrasOFX'] });
      setEditingRule(null);
      toast.success('Regra criada com sucesso');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.RegraOFX.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regrasOFX'] });
      toast.success('Regra removida');
    }
  });

  const handleSave = () => {
    if (!editingRule?.nome || !editingRule?.campo_descricao) {
      toast.error('Nome e campo descrição são obrigatórios');
      return;
    }
    createMutation.mutate(editingRule);
  };

  const getCategoryName = (id) => categories.find(c => c.id === id)?.nome || '-';
  const getCostCenterName = (id) => costCenters.find(c => c.id === id)?.nome || '-';
  const getContactName = (id) => contacts.find(c => c.id === id)?.nome || '-';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings2 className="w-5 h-5" />
            Regras de Classificação Automática OFX
          </DialogTitle>
        </DialogHeader>

        <p className="text-sm text-slate-500 -mt-2">
          Defina padrões para classificar automaticamente transações importadas do OFX com base na descrição e observação.
        </p>

        {/* Existing rules */}
        <div className="space-y-2">
          {isLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-brand" /></div>
          ) : rules.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-sm">Nenhuma regra cadastrada</div>
          ) : (
            rules.map(rule => (
              <div key={rule.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg border text-sm">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-700 truncate">{rule.nome}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                    <span>Descrição contém: <b className="text-slate-700">{rule.campo_descricao}</b></span>
                    {rule.campo_memo && <span>Memo contém: <b className="text-slate-700">{rule.campo_memo}</b></span>}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                    {rule.categoria_id && <span>Cat: <b className="text-slate-700">{getCategoryName(rule.categoria_id)}</b></span>}
                    {rule.centro_custo_id && <span>CC: <b className="text-slate-700">{getCostCenterName(rule.centro_custo_id)}</b></span>}
                    {rule.contato_id && <span>Contato: <b className="text-slate-700">{getContactName(rule.contato_id)}</b></span>}
                  </div>
                </div>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-red-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                  onClick={() => deleteMutation.mutate(rule.id)}>
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))
          )}
        </div>

        {/* Add new rule form */}
        {editingRule ? (
          <div className="border rounded-lg p-4 bg-blue-50/50 space-y-3">
            <p className="font-medium text-sm text-slate-700">Nova Regra</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Nome da Regra *</Label>
                <Input className="h-8 text-sm" placeholder="Ex: PIX Visa" value={editingRule.nome || ''} onChange={e => setEditingRule({...editingRule, nome: e.target.value})} />
              </div>
              <div>
                <Label className="text-xs">Descrição contém *</Label>
                <Input className="h-8 text-sm" placeholder="Ex: SUB CR VISA" value={editingRule.campo_descricao || ''} onChange={e => setEditingRule({...editingRule, campo_descricao: e.target.value})} />
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Memo/Observação contém (opcional)</Label>
                <Input className="h-8 text-sm" placeholder="Ex: 85478857000174" value={editingRule.campo_memo || ''} onChange={e => setEditingRule({...editingRule, campo_memo: e.target.value})} />
              </div>
              <div>
                <Label className="text-xs">Categoria</Label>
                <Select value={editingRule.categoria_id || ''} onValueChange={v => setEditingRule({...editingRule, categoria_id: v})}>
                  <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>{categories.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Centro de Custo</Label>
                <Select value={editingRule.centro_custo_id || ''} onValueChange={v => setEditingRule({...editingRule, centro_custo_id: v})}>
                  <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>{costCenters.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Fornecedor / Cliente</Label>
                <Select value={editingRule.contato_id || ''} onValueChange={v => setEditingRule({...editingRule, contato_id: v})}>
                  <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>{contacts.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditingRule(null)}>Cancelar</Button>
              <Button size="sm" className="bg-brand hover:bg-brand-hover" onClick={handleSave} disabled={createMutation.isPending}>
                {createMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
                Salvar Regra
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" className="w-full border-dashed" onClick={() => setEditingRule({})}>
            <Plus className="w-4 h-4 mr-2" /> Adicionar Nova Regra
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}