import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';

const ESTADOS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
];

export default function ContatoForm({ open, onClose, contato, onSave, isLoading }) {
  const [loadingCep, setLoadingCep] = useState(false);

  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm({
    defaultValues: {
      tipo: 'PF',
      is_cliente: false,
      is_fornecedor: false
    }
  });

  const tipoPessoa = watch('tipo');

  useEffect(() => {
    if (contato) {
      reset(contato);
    } else {
      reset({
        tipo: 'PF',
        is_cliente: false,
        is_fornecedor: false,
        nome: '',
        cpf_cnpj: '',
        inscricao_estadual: '',
        email: '',
        telefone: '',
        cep: '',
        logradouro: '',
        numero: '',
        complemento: '',
        bairro: '',
        cidade: '',
        uf: ''
      });
    }
  }, [contato, open, reset]);

  const handleCepSearch = async () => {
    const cep = watch('cep')?.replace(/\D/g, '');
    if (!cep || cep.length !== 8) {
      toast.error('CEP inválido');
      return;
    }

    setLoadingCep(true);
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await response.json();
      
      if (data.erro) {
        toast.error('CEP não encontrado');
        return;
      }

      setValue('logradouro', data.logradouro);
      setValue('bairro', data.bairro);
      setValue('cidade', data.localidade);
      setValue('uf', data.uf);
      document.getElementById('numero')?.focus();
    } catch (error) {
      toast.error('Erro ao buscar CEP');
    } finally {
      setLoadingCep(false);
    }
  };

  const formatCpfCnpj = (value) => {
    if (!value) return '';
    const nums = value.replace(/\D/g, '');
    if (tipoPessoa === 'PF') {
      return nums.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4').slice(0, 14);
    }
    return nums.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5').slice(0, 18);
  };

  const formatPhone = (value) => {
    if (!value) return '';
    const nums = value.replace(/\D/g, '');
    if (nums.length <= 10) {
      return nums.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3').slice(0, 14);
    }
    return nums.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3').slice(0, 15);
  };

  const formatCep = (value) => {
    if (!value) return '';
    return value.replace(/\D/g, '').replace(/(\d{5})(\d{3})/, '$1-$2').slice(0, 9);
  };

  const onSubmit = (data) => {
    onSave(data);
  };

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent className="w-[100%] sm:max-w-[600px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{contato ? 'Editar Contato' : 'Novo Contato'}</SheetTitle>
        </SheetHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="py-6 space-y-8">
          {/* Identificação */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Identificação</h3>
            
            <RadioGroup 
              defaultValue="PF" 
              value={tipoPessoa}
              onValueChange={(val) => setValue('tipo', val)}
              className="flex gap-4"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="PF" id="pf" />
                <Label htmlFor="pf">Pessoa Física</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="PJ" id="pj" />
                <Label htmlFor="pj">Pessoa Jurídica</Label>
              </div>
            </RadioGroup>

            <div className="space-y-2">
              <Label htmlFor="nome">Nome / Razão Social</Label>
              <Input 
                id="nome" 
                {...register('nome', { required: 'Nome é obrigatório' })} 
                className={errors.nome ? 'border-red-500' : ''}
              />
              {errors.nome && <p className="text-xs text-red-500">{errors.nome.message}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="cpf_cnpj">{tipoPessoa === 'PF' ? 'CPF' : 'CNPJ'}</Label>
                <Input 
                  id="cpf_cnpj"
                  {...register('cpf_cnpj', { required: 'Documento é obrigatório' })}
                  onChange={(e) => setValue('cpf_cnpj', formatCpfCnpj(e.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ie">Inscrição Estadual</Label>
                <Input id="ie" {...register('inscricao_estadual')} />
              </div>
            </div>
          </section>

          {/* Classificação */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Classificação</h3>
            <div className="flex gap-6">
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="is_cliente" 
                  onCheckedChange={(checked) => setValue('is_cliente', checked)}
                  checked={watch('is_cliente')}
                />
                <Label htmlFor="is_cliente">É Cliente?</Label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox 
                  id="is_fornecedor" 
                  onCheckedChange={(checked) => setValue('is_fornecedor', checked)}
                  checked={watch('is_fornecedor')}
                />
                <Label htmlFor="is_fornecedor">É Fornecedor?</Label>
              </div>
            </div>
          </section>

          {/* Contato */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Contato</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email Principal</Label>
                <Input type="email" id="email" {...register('email')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="telefone">Telefone</Label>
                <Input 
                  id="telefone" 
                  {...register('telefone')}
                  onChange={(e) => setValue('telefone', formatPhone(e.target.value))}
                />
              </div>
            </div>
          </section>

          {/* Endereço */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Endereço</h3>
            
            <div className="grid grid-cols-2 gap-4 items-end">
              <div className="space-y-2">
                <Label htmlFor="cep">CEP</Label>
                <div className="flex gap-2">
                  <Input 
                    id="cep" 
                    {...register('cep')} 
                    onChange={(e) => setValue('cep', formatCep(e.target.value))}
                  />
                  <Button type="button" size="icon" variant="outline" onClick={handleCepSearch} disabled={loadingCep}>
                    {loadingCep ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="uf">UF</Label>
                <Select 
                  value={watch('uf')} 
                  onValueChange={(val) => setValue('uf', val)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="UF" />
                  </SelectTrigger>
                  <SelectContent>
                    {ESTADOS.map((uf) => (
                      <SelectItem key={uf} value={uf}>{uf}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="logradouro">Logradouro</Label>
              <Input id="logradouro" {...register('logradouro')} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="numero">Número</Label>
                <Input id="numero" {...register('numero')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="complemento">Complemento</Label>
                <Input id="complemento" {...register('complemento')} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="bairro">Bairro</Label>
                <Input id="bairro" {...register('bairro')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cidade">Cidade</Label>
                <Input id="cidade" {...register('cidade')} />
              </div>
            </div>
          </section>

          <SheetFooter className="pt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Cancelar</Button>
            <Button type="submit" disabled={isLoading} className="bg-brand hover:bg-brand-hover text-white">
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {contato ? 'Salvar Alterações' : 'Criar Contato'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}