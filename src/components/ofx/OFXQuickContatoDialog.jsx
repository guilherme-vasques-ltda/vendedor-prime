import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { base44 } from '@/api/base44Client';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

export default function OFXQuickContatoDialog({ open, onOpenChange, empresaId, onCreated }) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    tipo: 'PF',
    nome: '',
    cpf_cnpj: '',
    is_cliente: false,
    is_fornecedor: true,
  });

  const handleSave = async () => {
    if (!form.nome.trim()) {
      toast.error('Informe o nome do contato.');
      return;
    }
    if (!form.cpf_cnpj.trim()) {
      toast.error('Informe o CPF/CNPJ.');
      return;
    }
    setSaving(true);
    const created = await base44.entities.Contato.create({
      ...form,
      empresa_id: empresaId,
    });
    setSaving(false);
    toast.success('Contato cadastrado!');
    onCreated(created);
    onOpenChange(false);
    setForm({ tipo: 'PF', nome: '', cpf_cnpj: '', is_cliente: false, is_fornecedor: true });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cadastrar Contato Rápido</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <Label className="text-xs">Tipo de Pessoa</Label>
            <Select value={form.tipo} onValueChange={(v) => setForm(prev => ({ ...prev, tipo: v }))}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PF">Pessoa Física</SelectItem>
                <SelectItem value="PJ">Pessoa Jurídica</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Nome / Razão Social</Label>
            <Input
              className="mt-1"
              value={form.nome}
              onChange={(e) => setForm(prev => ({ ...prev, nome: e.target.value }))}
              placeholder={form.tipo === 'PF' ? 'Nome completo' : 'Razão social'}
            />
          </div>
          <div>
            <Label className="text-xs">{form.tipo === 'PF' ? 'CPF' : 'CNPJ'}</Label>
            <Input
              className="mt-1"
              value={form.cpf_cnpj}
              onChange={(e) => setForm(prev => ({ ...prev, cpf_cnpj: e.target.value }))}
              placeholder={form.tipo === 'PF' ? '000.000.000-00' : '00.000.000/0000-00'}
            />
          </div>
          <div>
            <Label className="text-xs mb-2 block">Classificação</Label>
            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.is_cliente}
                  onCheckedChange={(v) => setForm(prev => ({ ...prev, is_cliente: !!v }))}
                />
                Cliente
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.is_fornecedor}
                  onCheckedChange={(v) => setForm(prev => ({ ...prev, is_fornecedor: !!v }))}
                />
                Fornecedor
              </label>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving} className="bg-brand hover:bg-brand-hover">
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}