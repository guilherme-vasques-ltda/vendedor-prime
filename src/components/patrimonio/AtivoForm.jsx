import React, { useState, useEffect } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { PATRIMONIO_CATEGORIAS, getVidaUtilByCategoria } from '@/utils/patrimonioConstants';

export default function AtivoForm({ open, onClose }) {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    descricao: '',
    codigo: '',
    categoria: '',
    localizacao: '',
    data_aquisicao: new Date().toISOString().split('T')[0],
    valor_aquisicao: '',
    fornecedor_id: '',
    numero_nf: '',
    inicio_depreciacao: '',
    vida_util_meses: 60,
    valor_residual: 0,
    conta_origem_id: ''
  });

  useEffect(() => {
    if (open) {
        setFormData({
            descricao: '', codigo: '', categoria: '', localizacao: '',
            data_aquisicao: new Date().toISOString().split('T')[0],
            valor_aquisicao: '', fornecedor_id: '', numero_nf: '',
            inicio_depreciacao: '', vida_util_meses: 60, valor_residual: 0,
            conta_origem_id: ''
        });
    }
  }, [open]);

  const { data: contacts = [] } = useQuery({
    queryKey: ['fornecedores', empresaSelecionada?.id],
    queryFn: () => base44.entities.Contato.filter({ empresa_id: empresaSelecionada?.id, is_fornecedor: true }),
    enabled: !!empresaSelecionada
  });

  const { data: accounts = [] } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const handleCategoryChange = (val) => {
    setFormData(prev => ({ ...prev, categoria: val, vida_util_meses: getVidaUtilByCategoria(val) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await base44.functions.invoke('managePatrimonio', {
        action: 'create',
        payload: {
          ...formData,
          empresa_id: empresaSelecionada.id
        }
      });
      toast.success('Ativo cadastrado com sucesso!');
      queryClient.invalidateQueries(['balancoPatrimonial']);
      onClose();
    } catch (error) {
      console.error(error);
      toast.error('Erro ao cadastrar ativo');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Novo Ativo Imobilizado</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6">
          
          <div className="space-y-4">
            <h3 className="font-semibold text-slate-700 border-b pb-2">Identificação</h3>
            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label>Descrição do Bem</Label>
                    <Input value={formData.descricao} onChange={e => setFormData({...formData, descricao: e.target.value})} required />
                </div>
                <div className="space-y-2">
                    <Label>Código / Plaqueta</Label>
                    <Input value={formData.codigo} onChange={e => setFormData({...formData, codigo: e.target.value})} placeholder="Ex: AT-001" />
                </div>
                <div className="space-y-2">
                    <Label>Categoria</Label>
                    <Select value={formData.categoria} onValueChange={handleCategoryChange} required>
                        <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                        <SelectContent>
                            {PATRIMONIO_CATEGORIAS.map(cat => (
                                <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label>Localização</Label>
                    <Input value={formData.localizacao} onChange={e => setFormData({...formData, localizacao: e.target.value})} />
                </div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-semibold text-slate-700 border-b pb-2">Aquisição</h3>
            <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                    <Label>Data Aquisição</Label>
                    <Input type="date" value={formData.data_aquisicao} onChange={e => setFormData({...formData, data_aquisicao: e.target.value})} required />
                </div>
                <div className="space-y-2">
                    <Label>Valor Aquisição (R$)</Label>
                    <Input type="number" step="0.01" value={formData.valor_aquisicao} onChange={e => setFormData({...formData, valor_aquisicao: e.target.value})} required />
                </div>
                <div className="space-y-2">
                    <Label>Conta de Pagamento</Label>
                    <Select value={formData.conta_origem_id} onValueChange={v => setFormData({...formData, conta_origem_id: v})} required>
                        <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                        <SelectContent>
                            {accounts.map(a => <SelectItem key={a.id} value={a.id}>{a.nome}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2 col-span-2">
                    <Label>Fornecedor</Label>
                    <Select value={formData.fornecedor_id} onValueChange={v => setFormData({...formData, fornecedor_id: v})}>
                        <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                        <SelectContent>
                            {contacts.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label>Número NF</Label>
                    <Input value={formData.numero_nf} onChange={e => setFormData({...formData, numero_nf: e.target.value})} />
                </div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-semibold text-slate-700 border-b pb-2">Depreciação</h3>
            <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                    <Label>Início Depreciação</Label>
                    <Input type="date" value={formData.inicio_depreciacao} onChange={e => setFormData({...formData, inicio_depreciacao: e.target.value})} required />
                </div>
                <div className="space-y-2">
                    <Label>Vida Útil (Meses)</Label>
                    <Input type="number" value={formData.vida_util_meses} onChange={e => setFormData({...formData, vida_util_meses: e.target.value})} required />
                </div>
                <div className="space-y-2">
                    <Label>Valor Residual (R$)</Label>
                    <Input type="number" step="0.01" value={formData.valor_residual} onChange={e => setFormData({...formData, valor_residual: e.target.value})} />
                </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar Ativo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}