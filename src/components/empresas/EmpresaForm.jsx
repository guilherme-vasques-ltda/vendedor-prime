import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2, Building2, User, Check } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

const TIPOS_EMPRESA = [
  { value: 'mei', label: 'MEI' },
  { value: 'simples_nacional', label: 'Simples Nacional' },
  { value: 'lucro_presumido', label: 'Lucro Presumido' },
  { value: 'lucro_real', label: 'Lucro Real' },
];

export default function EmpresaForm({ open, onClose, empresa, onSave, isLoading }) {
  const [formData, setFormData] = useState({
    nome: '',
    tipo_conta: 'empresarial',
    tipo_empresa: '',
    cnpj: '',
    cpf: '',
    cor_tema: '#1e3a5f'
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (empresa) {
      setFormData({
        nome: empresa.nome || '',
        tipo_conta: empresa.tipo_conta || 'empresarial',
        tipo_empresa: empresa.tipo_empresa || '',
        cnpj: empresa.cnpj || '',
        cpf: empresa.cpf || '',
        cor_tema: empresa.cor_tema || '#1e3a5f'
      });
    } else {
      setFormData({ nome: '', tipo_conta: 'empresarial', tipo_empresa: '', cnpj: '', cpf: '', cor_tema: '#1e3a5f' });
    }
    setErrors({});
  }, [empresa, open]);

  const formatCNPJ = (value) => {
    const numbers = value.replace(/\D/g, '');
    return numbers
      .replace(/^(\d{2})(\d)/, '$1.$2')
      .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1/$2')
      .replace(/(\d{4})(\d)/, '$1-$2')
      .slice(0, 18);
  };

  const formatCPF = (value) => {
    const numbers = value.replace(/\D/g, '');
    return numbers
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2')
      .slice(0, 14);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'cnpj') {
      setFormData(prev => ({ ...prev, [name]: formatCNPJ(value) }));
    } else if (name === 'cpf') {
      setFormData(prev => ({ ...prev, [name]: formatCPF(value) }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: null }));
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.nome.trim()) {
      newErrors.nome = 'Nome é obrigatório';
    }
    if (formData.tipo_conta === 'empresarial') {
      if (!formData.cnpj.trim()) {
        newErrors.cnpj = 'CNPJ é obrigatório';
      } else if (formData.cnpj.replace(/\D/g, '').length !== 14) {
        newErrors.cnpj = 'CNPJ inválido';
      }
    } else {
      if (!formData.cpf.trim()) {
        newErrors.cpf = 'CPF é obrigatório';
      } else if (formData.cpf.replace(/\D/g, '').length !== 11) {
        newErrors.cpf = 'CPF inválido';
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate()) {
      const dataToSave = {
        nome: formData.nome,
        tipo_conta: formData.tipo_conta,
        tipo_empresa: formData.tipo_empresa || null,
        cor_tema: formData.cor_tema,
      };
      if (formData.tipo_conta === 'empresarial') {
        dataToSave.cnpj = formData.cnpj;
        dataToSave.cpf = '';
      } else {
        dataToSave.cpf = formData.cpf;
        dataToSave.cnpj = '';
      }
      onSave(dataToSave);
    }
  };

  const isEmpresarial = formData.tipo_conta === 'empresarial';
  
  const CORES_TEMA = [
    { value: '#1e3a5f', label: 'Azul Clássico' },
    { value: '#0f172a', label: 'Slate Escuro' },
    { value: '#1e40af', label: 'Azul Royal' },
    { value: '#2563eb', label: 'Azul Vibrante' },
    { value: '#0891b2', label: 'Ciano' },
    { value: '#0d9488', label: 'Teal' },
    { value: '#10b981', label: 'Esmeralda' },
    { value: '#16a34a', label: 'Verde' },
    { value: '#65a30d', label: 'Lima' },
    { value: '#7c3aed', label: 'Violeta' },
    { value: '#9333ea', label: 'Púrpura' },
    { value: '#a855f7', label: 'Lilás' },
    { value: '#e11d48', label: 'Rose' },
    { value: '#dc2626', label: 'Vermelho' },
    { value: '#ea580c', label: 'Laranja' },
    { value: '#f59e0b', label: 'Âmbar' },
    { value: '#ca8a04', label: 'Dourado' },
    { value: '#78716c', label: 'Cinza Quente' },
    { value: '#334155', label: 'Cinza Azulado' },
    { value: '#be185d', label: 'Pink' },
  ];

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold text-slate-800">
            {empresa ? 'Editar Conta' : 'Nova Conta'}
          </DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-5 py-4">
          {/* Tipo de Conta */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-slate-700">Tipo de Conta</Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, tipo_conta: 'empresarial' }))}
                className={cn(
                  "flex items-center gap-3 p-3 rounded-lg border-2 transition-all text-left",
                  isEmpresarial
                    ? "border-brand bg-brand/5"
                    : "border-slate-200 hover:border-slate-300"
                )}
              >
                <Building2 className={cn("w-5 h-5", isEmpresarial ? "text-brand" : "text-slate-400")} />
                <div>
                  <p className={cn("font-medium text-sm", isEmpresarial ? "text-brand" : "text-slate-600")}>Empresarial</p>
                  <p className="text-xs text-slate-400">CNPJ</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, tipo_conta: 'pessoal' }))}
                className={cn(
                  "flex items-center gap-3 p-3 rounded-lg border-2 transition-all text-left",
                  !isEmpresarial
                    ? "border-brand bg-brand/5"
                    : "border-slate-200 hover:border-slate-300"
                )}
              >
                <User className={cn("w-5 h-5", !isEmpresarial ? "text-brand" : "text-slate-400")} />
                <div>
                  <p className={cn("font-medium text-sm", !isEmpresarial ? "text-brand" : "text-slate-600")}>Pessoal</p>
                  <p className="text-xs text-slate-400">CPF</p>
                </div>
              </button>
            </div>
          </div>

          {/* Nome */}
          <div className="space-y-2">
            <Label htmlFor="nome" className="text-sm font-medium text-slate-700">
              {isEmpresarial ? 'Nome da Empresa' : 'Nome Completo'}
            </Label>
            <Input
              id="nome"
              name="nome"
              value={formData.nome}
              onChange={handleChange}
              placeholder={isEmpresarial ? 'Ex: Minha Empresa Ltda' : 'Ex: João da Silva'}
              className={errors.nome ? 'border-red-500 focus-visible:ring-red-500' : ''}
            />
            {errors.nome && <p className="text-sm text-red-500">{errors.nome}</p>}
          </div>

          {/* CNPJ ou CPF */}
          {isEmpresarial ? (
            <div className="space-y-2">
              <Label htmlFor="cnpj" className="text-sm font-medium text-slate-700">CNPJ</Label>
              <Input
                id="cnpj"
                name="cnpj"
                value={formData.cnpj}
                onChange={handleChange}
                placeholder="XX.XXX.XXX/XXXX-XX"
                className={errors.cnpj ? 'border-red-500 focus-visible:ring-red-500' : ''}
              />
              {errors.cnpj && <p className="text-sm text-red-500">{errors.cnpj}</p>}
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="cpf" className="text-sm font-medium text-slate-700">CPF</Label>
              <Input
                id="cpf"
                name="cpf"
                value={formData.cpf}
                onChange={handleChange}
                placeholder="XXX.XXX.XXX-XX"
                className={errors.cpf ? 'border-red-500 focus-visible:ring-red-500' : ''}
              />
              {errors.cpf && <p className="text-sm text-red-500">{errors.cpf}</p>}
            </div>
          )}

          {/* Tipo de Empresa */}
          {isEmpresarial && (
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700">Regime Tributário</Label>
              <Select
                value={formData.tipo_empresa || ''}
                onValueChange={(val) => setFormData(prev => ({ ...prev, tipo_empresa: val }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o regime tributário" />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_EMPRESA.map(t => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Cor do Tema */}
          <div className="space-y-3">
            <Label className="text-sm font-medium text-slate-700">Cor do Tema</Label>
            <div className="flex flex-wrap gap-3">
              {CORES_TEMA.map((cor) => (
                <button
                  key={cor.value}
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, cor_tema: cor.value }))}
                  className={cn(
                    "w-8 h-8 rounded-full transition-all flex items-center justify-center ring-offset-2",
                    formData.cor_tema === cor.value 
                      ? "ring-2 scale-110 shadow-sm" 
                      : "hover:scale-110 opacity-70 hover:opacity-100"
                  )}
                  style={{ backgroundColor: cor.value, outlineColor: cor.value }}
                  title={cor.label}
                >
                  {formData.cor_tema === cor.value && <Check className="w-4 h-4 text-white" strokeWidth={3} />}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500">Essa cor será usada para identificar esta empresa no sistema.</p>
          </div>

          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancelar
            </Button>
            <Button 
              type="submit" 
              disabled={isLoading}
              className="text-white hover:opacity-90"
              style={{ backgroundColor: formData.cor_tema }}
            >
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {empresa ? 'Salvar Alterações' : 'Criar Conta'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}