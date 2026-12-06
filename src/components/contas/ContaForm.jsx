import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Loader2, Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useEmpresa } from '@/components/context/EmpresaContext';

const TIPOS_CONTA = [
  { value: 'corrente', label: 'Conta Corrente' },
  { value: 'poupanca', label: 'Conta Poupança' },
  { value: 'investimento', label: 'Investimento' },
  { value: 'carteira_digital', label: 'Carteira Digital' },
  { value: 'caixa', label: 'Caixa / Outros' },
  { value: 'cartao_credito', label: 'Cartão de Crédito' },
];

export default function ContaForm({ open, onClose, conta, onSave, isLoading }) {
  const { empresaSelecionada } = useEmpresa();
  const [formData, setFormData] = useState({
    nome: '',
    tipo: 'corrente',
    saldo_inicial: 0,
    data_saldo_inicial: new Date().toISOString().split('T')[0],
    banco_id: '',
    agencia: '',
    numero_conta: '',
    instituicao: '',
    corretora: ''
  });

  // Fetch banks for selection
  const { data: bancos = [] } = useQuery({
    queryKey: ['bancos-all', empresaSelecionada?.id],
    queryFn: () => base44.entities.Banco.filter({ empresa_id: empresaSelecionada.id }),
    enabled: !!empresaSelecionada && open
  });

  useEffect(() => {
    if (conta) {
      setFormData({
        nome: conta.nome || '',
        tipo: conta.tipo || 'corrente',
        saldo_inicial: conta.saldo_inicial || 0,
        data_saldo_inicial: conta.data_saldo_inicial || new Date().toISOString().split('T')[0],
        banco_id: conta.banco_id || '',
        agencia: conta.agencia || '',
        numero_conta: conta.numero_conta || '',
        instituicao: conta.instituicao || '',
        corretora: conta.corretora || ''
      });
    } else {
      setFormData({
        nome: '',
        tipo: 'corrente',
        saldo_inicial: 0,
        data_saldo_inicial: new Date().toISOString().split('T')[0],
        banco_id: '',
        agencia: '',
        numero_conta: '',
        instituicao: '',
        corretora: ''
      });
    }
  }, [conta, open]);

  const [bancoOpen, setBancoOpen] = useState(false);

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>{conta ? 'Editar Conta' : 'Nova Conta'}</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-6 py-4">
          
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="tipo">Tipo de Conta</Label>
              <Select 
                value={formData.tipo} 
                onValueChange={(val) => handleChange('tipo', val)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o tipo" />
                </SelectTrigger>
                <SelectContent>
                  {TIPOS_CONTA.map(t => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="nome">Nome da Conta</Label>
              <Input
                id="nome"
                value={formData.nome}
                onChange={(e) => handleChange('nome', e.target.value)}
                placeholder="Ex: Conta Principal"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="saldo_inicial">Saldo Inicial (R$)</Label>
              <Input
                id="saldo_inicial"
                type="number"
                step="0.01"
                value={formData.saldo_inicial}
                onChange={(e) => handleChange('saldo_inicial', parseFloat(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="data_saldo_inicial">Data do Saldo Inicial</Label>
              <Input
                id="data_saldo_inicial"
                type="date"
                value={formData.data_saldo_inicial}
                onChange={(e) => handleChange('data_saldo_inicial', e.target.value)}
                required
              />
            </div>
          </div>

          {/* Conditional Fields */}
          {(formData.tipo === 'corrente' || formData.tipo === 'poupanca') && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="space-y-2">
                <Label htmlFor="banco">Banco</Label>
                <Popover open={bancoOpen} onOpenChange={setBancoOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={bancoOpen}
                      className="w-full justify-between font-normal"
                    >
                      {formData.banco_id
                        ? (() => { const b = bancos.find(b => b.id === formData.banco_id); return b ? `${b.codigo} - ${b.nome}` : 'Selecione o banco'; })()
                        : 'Selecione o banco'}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Buscar por nome ou código..." />
                      <CommandList>
                        <CommandEmpty>Nenhum banco encontrado.</CommandEmpty>
                        <CommandGroup>
                          {bancos.map(b => (
                            <CommandItem
                              key={b.id}
                              value={`${b.codigo} ${b.nome}`}
                              onSelect={() => {
                                handleChange('banco_id', b.id);
                                setBancoOpen(false);
                              }}
                            >
                              <Check className={cn("mr-2 h-4 w-4", formData.banco_id === b.id ? "opacity-100" : "opacity-0")} />
                              {b.codigo} - {b.nome}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="agencia">Agência</Label>
                  <Input
                    id="agencia"
                    value={formData.agencia}
                    onChange={(e) => handleChange('agencia', e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="numero_conta">Conta</Label>
                  <Input
                    id="numero_conta"
                    value={formData.numero_conta}
                    onChange={(e) => handleChange('numero_conta', e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {formData.tipo === 'carteira_digital' && (
             <div className="space-y-2 pt-2 border-t border-slate-100">
               <Label htmlFor="instituicao">Instituição Digital</Label>
               <Input
                 id="instituicao"
                 placeholder="Ex: PayPal, Mercado Pago"
                 value={formData.instituicao}
                 onChange={(e) => handleChange('instituicao', e.target.value)}
               />
             </div>
          )}

          {formData.tipo === 'investimento' && (
             <div className="space-y-2 pt-2 border-t border-slate-100">
               <Label htmlFor="corretora">Corretora</Label>
               <Input
                 id="corretora"
                 placeholder="Ex: XP, BTG"
                 value={formData.corretora}
                 onChange={(e) => handleChange('corretora', e.target.value)}
               />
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