import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';

export default function SimpleForm({ open, onClose, data, onSave, isLoading, title, label }) {
  const [nome, setNome] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    setNome(data?.nome || '');
    setError(null);
  }, [data, open]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!nome.trim()) {
      setError('Nome é obrigatório');
      return;
    }
    onSave({ ...data, nome });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{data ? `Editar ${title}` : `Novo ${title}`}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="nome">{label}</Label>
            <Input
              id="nome"
              value={nome}
              onChange={(e) => {
                setNome(e.target.value);
                if (error) setError(null);
              }}
              placeholder={`Ex: ${title} A`}
              className={error ? 'border-red-500' : ''}
            />
            {error && <p className="text-sm text-red-500">{error}</p>}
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