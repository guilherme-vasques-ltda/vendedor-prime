import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';

export default function BancoForm({ open, onClose, data, onSave, isLoading }) {
  const [formData, setFormData] = useState({ codigo: '', nome: '' });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (data) {
      setFormData({ codigo: data.codigo || '', nome: data.nome || '' });
    } else {
      setFormData({ codigo: '', nome: '' });
    }
    setErrors({});
  }, [data, open]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: null }));
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.nome.trim()) newErrors.nome = 'Nome é obrigatório';
    if (!formData.codigo.trim()) newErrors.codigo = 'Código é obrigatório';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate()) onSave(formData);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{data ? 'Editar Banco' : 'Novo Banco'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="grid grid-cols-4 gap-4">
            <div className="col-span-1 space-y-2">
              <Label htmlFor="codigo">Código</Label>
              <Input
                id="codigo"
                name="codigo"
                value={formData.codigo}
                onChange={handleChange}
                placeholder="000"
                className={errors.codigo ? 'border-red-500' : ''}
              />
            </div>
            <div className="col-span-3 space-y-2">
              <Label htmlFor="nome">Nome do Banco</Label>
              <Input
                id="nome"
                name="nome"
                value={formData.nome}
                onChange={handleChange}
                placeholder="Ex: Banco do Brasil"
                className={errors.nome ? 'border-red-500' : ''}
              />
            </div>
          </div>
          {errors.nome && <p className="text-sm text-red-500">{errors.nome}</p>}
          {errors.codigo && <p className="text-sm text-red-500">{errors.codigo}</p>}
          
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