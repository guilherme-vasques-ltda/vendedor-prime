import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useEmpresa } from '@/components/context/EmpresaContext';

export default function GastoCartaoForm({ open, onClose, lancamento, onSave, isLoading, cartaoId }) {
  const { empresaSelecionada } = useEmpresa();
  const [formData, setFormData] = useState({
    descricao: '', valor: '', data_competencia: new Date().toISOString().split('T')[0],
    categoria_id: '', contato_id: '', parcelado: false, total_parcelas: 2
  });

  const { data: categorias = [] } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada && open
  });

  const { data: contatos = [] } = useQuery({
    queryKey: ['contatos', empresaSelecionada?.id],
    queryFn: () => base44.entities.Contato.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada && open
  });

  useEffect(() => {
    if (lancamento) {
      setFormData({
        descricao: lancamento.descricao || '', valor: lancamento.valor || '',
        data_competencia: lancamento.data_competencia || lancamento.data_vencimento || '',
        categoria_id: lancamento.categoria_id || '', contato_id: lancamento.contato_id || '',
        parcelado: false, total_parcelas: 2
      });
    } else {
      setFormData({
        descricao: '', valor: '', data_competencia: new Date().toISOString().split('T')[0],
        categoria_id: '', contato_id: '', parcelado: false, total_parcelas: 2
      });
    }
  }, [lancamento, open]);

  const handleChange = (field, value) => setFormData(prev => ({ ...prev, [field]: value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      ...formData,
      valor: parseFloat(formData.valor) || 0,
      total_parcelas: formData.parcelado ? parseInt(formData.total_parcelas) || 2 : null,
      cartao_id: cartaoId
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{lancamento ? 'Editar Gasto' : 'Novo Gasto no Cartão'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Descrição</Label>
            <Input value={formData.descricao} onChange={e => handleChange('descricao', e.target.value)} placeholder="Ex: Supermercado" required />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Valor (R$)</Label>
              <Input type="number" step="0.01" value={formData.valor} onChange={e => handleChange('valor', e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Data da Compra</Label>
              <Input type="date" value={formData.data_competencia} onChange={e => handleChange('data_competencia', e.target.value)} required />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Categoria</Label>
              <Select value={formData.categoria_id} onValueChange={v => handleChange('categoria_id', v)}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {categorias.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Fornecedor</Label>
              <Select value={formData.contato_id} onValueChange={v => handleChange('contato_id', v)}>
                <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                <SelectContent>
                  {contatos.filter(c => c.is_fornecedor).map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {!lancamento && (
            <div className="space-y-3 pt-3 border-t">
              <div className="flex items-center justify-between">
                <Label>Parcelar?</Label>
                <Switch checked={formData.parcelado} onCheckedChange={v => handleChange('parcelado', v)} />
              </div>
              {formData.parcelado && (
                <div className="space-y-2 bg-slate-50 p-3 rounded-lg">
                  <Label>Número de Parcelas</Label>
                  <Input type="number" min="2" max="48" value={formData.total_parcelas} onChange={e => handleChange('total_parcelas', e.target.value)} />
                  <p className="text-xs text-slate-500">
                    {formData.valor && formData.total_parcelas > 1 
                      ? `${formData.total_parcelas}x de R$ ${(parseFloat(formData.valor) / parseInt(formData.total_parcelas)).toFixed(2)}` 
                      : ''}
                  </p>
                </div>
              )}
            </div>
          )}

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