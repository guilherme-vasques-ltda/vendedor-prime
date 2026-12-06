import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { BANDEIRAS } from '@/utils/cartaoConstants';

export default function CartaoForm({ open, onClose, cartao, onSave, isLoading }) {
  const { empresaSelecionada } = useEmpresa();
  const [formData, setFormData] = useState({
    nome: '', bandeira: 'visa', limite_total: 0,
    dia_fechamento: 1, dia_vencimento: 10, conta_pagamento_id: ''
  });

  const { data: contas = [] } = useQuery({
    queryKey: ['contas-pagamento', empresaSelecionada?.id],
    queryFn: async () => {
      const all = await base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id });
      return all.filter(c => c.tipo !== 'cartao_credito');
    },
    enabled: !!empresaSelecionada && open
  });

  useEffect(() => {
    if (cartao) {
      setFormData({
        nome: cartao.nome || '', bandeira: cartao.bandeira || 'visa',
        limite_total: cartao.limite_total || 0, dia_fechamento: cartao.dia_fechamento || 1,
        dia_vencimento: cartao.dia_vencimento || 10,
        conta_pagamento_id: cartao.conta_pagamento_id || ''
      });
    } else {
      setFormData({ nome: '', bandeira: 'visa', limite_total: 0, dia_fechamento: 1, dia_vencimento: 10, conta_pagamento_id: '' });
    }
  }, [cartao, open]);

  const handleChange = (field, value) => setFormData(prev => ({ ...prev, [field]: value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({ ...formData, limite_total: parseFloat(formData.limite_total) || 0 });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <DialogTitle>{cartao ? 'Editar Cartão' : 'Novo Cartão de Crédito'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Nome / Apelido</Label>
              <Input value={formData.nome} onChange={e => handleChange('nome', e.target.value)} placeholder="Ex: Nubank" required />
            </div>
            <div className="space-y-2">
              <Label>Bandeira</Label>
              <Select value={formData.bandeira} onValueChange={v => handleChange('bandeira', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BANDEIRAS.map(b => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Limite Total (R$)</Label>
            <Input type="number" step="0.01" value={formData.limite_total} onChange={e => handleChange('limite_total', e.target.value)} required />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Dia de Fechamento</Label>
              <Input type="number" min="1" max="28" value={formData.dia_fechamento} onChange={e => handleChange('dia_fechamento', parseInt(e.target.value) || 1)} required />
              <p className="text-xs text-slate-500">Dia do mês que a fatura fecha</p>
            </div>
            <div className="space-y-2">
              <Label>Dia de Vencimento</Label>
              <Input type="number" min="1" max="28" value={formData.dia_vencimento} onChange={e => handleChange('dia_vencimento', parseInt(e.target.value) || 10)} required />
              <p className="text-xs text-slate-500">Dia do mês que a fatura vence</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Conta para Pagamento da Fatura</Label>
            <Select value={formData.conta_pagamento_id} onValueChange={v => handleChange('conta_pagamento_id', v)}>
              <SelectTrigger><SelectValue placeholder="Selecione uma conta..." /></SelectTrigger>
              <SelectContent>
                {contas.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-slate-500">Conta onde será debitado o pagamento da fatura</p>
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