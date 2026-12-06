import React, { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Loader2, Upload, X, CreditCard } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { ajustarParaDiaUtil } from '@/components/utils/diasUteis';
import { SearchableSelect } from '@/components/ui/searchable-select';

export default function LancamentoForm({ open, onClose, lancamento, onSave, isLoading }) {
  const { empresaSelecionada } = useEmpresa();
  const [activeTab, setActiveTab] = useState('saida');
  const [uploading, setUploading] = useState(false);
  
  const { register, handleSubmit, control, watch, setValue, reset, formState: { errors } } = useForm({
    defaultValues: {
      tipo: 'saida',
      status: 'pendente',
      recurrence: { enabled: false, tipo: 'Fixo', frequencia: 'Mensal', quantidade: 12 }
    }
  });

  const recurrenceEnabled = watch('recurrence.enabled');
  const status = watch('status');
  const uploadedFile = watch('anexo_url');
  const selectedContaId = watch('conta_id');

  // Fetch dependencies
  const { data: contas = [] } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada && open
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

  const { data: centrosCusto = [] } = useQuery({
    queryKey: ['centrosCusto', empresaSelecionada?.id],
    queryFn: () => base44.entities.CentroCusto.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada && open
  });

  const { data: feriadosCustom = [] } = useQuery({
    queryKey: ['feriados', empresaSelecionada?.id],
    queryFn: () => base44.entities.Feriado.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada && open
  });

  const categoryOptions = React.useMemo(() => {
    if (!categorias.length) return [];
    const catMap = new Map(categorias.map(c => [c.id, c]));
    const childIds = new Set(categorias.filter(c => c.parent_id).map(c => c.parent_id));
    const leaves = categorias.filter(c => !childIds.has(c.id));
    
    return leaves.map(c => {
      let hierarchy = c.nome;
      let current = c;
      while (current.parent_id && catMap.has(current.parent_id)) {
        current = catMap.get(current.parent_id);
        hierarchy = current.nome + ' > ' + hierarchy;
      }
      const hasParent = hierarchy.includes(' > ');
      const parentPath = hasParent ? hierarchy.substring(0, hierarchy.lastIndexOf(' > ')) : '';
      return {
        value: c.id,
        label: hierarchy,
        searchLabel: c.nome,
        render: (
          <span className="text-sm">
            {hasParent && (
              <span className="text-muted-foreground">{parentPath} {'>'} </span>
            )}
            <span className="font-medium">{c.nome}</span>
          </span>
        )
      };
    }).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }, [categorias]);

  const contactOptions = React.useMemo(() => {
    return contatos
      .filter(c => activeTab === 'saida' ? c.is_fornecedor : c.is_cliente)
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'))
      .map(c => ({
        value: c.id,
        label: c.nome,
      }));
  }, [contatos, activeTab]);

  const defaultCCId = React.useMemo(() => {
    const cc = centrosCusto.find(c => c.is_padrao);
    return cc?.id;
  }, [centrosCusto]);

  const prevOpenRef = React.useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;

    if (!open) return;

    if (lancamento) {
      setActiveTab(lancamento.tipo);
      reset({
        ...lancamento,
        recurrence: { enabled: false, tipo: 'Fixo', frequencia: 'Mensal', quantidade: 12 }
      });
    } else if (justOpened) {
      reset({
        tipo: activeTab === 'transferencia' ? 'saida' : activeTab,
        status: 'pendente',
        data_competencia: new Date().toISOString().split('T')[0],
        data_vencimento: new Date().toISOString().split('T')[0],
        data_pagamento: new Date().toISOString().split('T')[0],
        centro_custo_id: defaultCCId || undefined,
        recurrence: { enabled: false, tipo: 'Fixo', frequencia: 'Mensal', quantidade: 2 }
      });
    } else if (defaultCCId && !watch('centro_custo_id')) {
      setValue('centro_custo_id', defaultCCId);
    }
  }, [lancamento, open, activeTab, defaultCCId]);

  const handleFileUpload = async (e) => {
    toast.info('Upload de arquivos será disponibilizado em breve');
    e.target.value = '';
  };

  const onSubmit = (data) => {
    // Transform data based on tab
    if (activeTab === 'transferencia') {
      onSave({
        type: 'transferencia',
        data: {
          empresa_id: empresaSelecionada.id,
          observacoes: data.observacoes,
        },
        transferData: {
          valor: parseFloat(data.valor),
          data: data.data_vencimento,
          contaOrigemId: data.conta_origem_id,
          contaDestinoId: data.conta_destino_id,
          contaOrigemNome: contas.find(c => c.id === data.conta_origem_id)?.nome,
          contaDestinoNome: contas.find(c => c.id === data.conta_destino_id)?.nome,
        }
      });
    } else {
      onSave({
        type: 'lancamento',
        data: {
          ...data,
          tipo: activeTab, // ensure type matches tab
          valor: parseFloat(data.valor),
          empresa_id: empresaSelecionada.id,
        },
        recurrence: data.recurrence
      });
    }
  };

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent className="w-[100%] sm:max-w-[700px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{lancamento ? 'Editar Lançamento' : 'Novo Lançamento'}</SheetTitle>
        </SheetHeader>

        {!lancamento && (
          <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-6 w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="saida" className="data-[state=active]:bg-red-100 data-[state=active]:text-red-700">Despesa</TabsTrigger>
              <TabsTrigger value="entrada" className="data-[state=active]:bg-emerald-100 data-[state=active]:text-emerald-700">Receita</TabsTrigger>
              <TabsTrigger value="transferencia">Transferência</TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="py-6 space-y-6">
          
          {activeTab !== 'transferencia' ? (
            <>
              {/* Common Fields for Despesa/Receita */}
              <div className="space-y-2">
                <Label htmlFor="descricao">Descrição</Label>
                <Input id="descricao" {...register('descricao', { required: 'Descrição obrigatória' })} />
                {errors.descricao && <p className="text-red-500 text-xs">{errors.descricao.message}</p>}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="valor">Valor</Label>
                  <Input 
                    id="valor" 
                    type="number" 
                    step="0.01" 
                    {...register('valor', { required: 'Valor obrigatório' })} 
                  />
                </div>
                <div className="space-y-2">
                   <Label htmlFor="conta">Conta / Carteira</Label>
                   <Controller
                     name="conta_id"
                     control={control}
                     rules={{ required: 'Conta obrigatória' }}
                     render={({ field }) => (
                       <Select onValueChange={field.onChange} value={field.value}>
                         <SelectTrigger>
                           <SelectValue placeholder="Selecione..." />
                         </SelectTrigger>
                         <SelectContent>
                           {contas.filter(c => c.tipo !== 'cartao_credito').map(c => {
                             const tipoLabel = { corrente: 'Conta Corrente', poupanca: 'Poupança', carteira_digital: 'Carteira Digital', investimento: 'Investimento', caixa: 'Caixa' }[c.tipo] || (c.tipo ? c.tipo.replace(/_/g, ' ') : '');
                             return <SelectItem key={c.id} value={c.id}>{c.nome}{tipoLabel ? ` (${tipoLabel})` : ''}</SelectItem>;
                           })}
                         </SelectContent>
                       </Select>
                     )}
                   />
                   {selectedContaId && contas.find(c => c.id === selectedContaId)?.tipo === 'cartao_credito' && (
                     <div className="flex items-center gap-2 text-xs bg-slate-50 p-2 rounded border">
                       <CreditCard className="w-3 h-3 text-slate-500" />
                       <span className="text-slate-600">Gastos de cartão devem ser registrados na</span>
                       <Link to={createPageUrl('CartoesCredito')} className="text-brand font-medium hover:underline">área de cartões</Link>
                     </div>
                   )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="data_competencia">Data Competência</Label>
                  <Input type="date" {...register('data_competencia')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="data_vencimento">Data Vencimento</Label>
                  <Input 
                    type="date" 
                    {...register('data_vencimento')} 
                    onBlur={(e) => {
                      const val = e.target.value;
                      if (val) {
                        const adjusted = ajustarParaDiaUtil(val, feriadosCustom);
                        if (adjusted !== val) {
                          setValue('data_vencimento', adjusted);
                          toast.info(`Vencimento ajustado para dia útil: ${adjusted.split('-').reverse().join('/')}`);
                        }
                      }
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                   <Label htmlFor="categoria">Categoria</Label>
                   <Controller
                     name="categoria_id"
                     control={control}
                     render={({ field }) => (
                       <SearchableSelect
                         value={field.value}
                         onValueChange={field.onChange}
                         options={categoryOptions}
                         placeholder="Selecione..."
                       />
                     )}
                   />
                </div>
                <div className="space-y-2">
                   <Label htmlFor="contato">
                     {activeTab === 'saida' ? 'Fornecedor' : 'Cliente'}
                   </Label>
                   <Controller
                     name="contato_id"
                     control={control}
                     render={({ field }) => (
                       <SearchableSelect
                         value={field.value}
                         onValueChange={field.onChange}
                         options={contactOptions}
                         placeholder="Selecione..."
                       />
                     )}
                   />
                </div>
              </div>

              <div className="space-y-2">
                 <Label htmlFor="centro_custo">Centro de Custo (Opcional)</Label>
                 <Controller
                   name="centro_custo_id"
                   control={control}
                   render={({ field }) => (
                     <Select onValueChange={field.onChange} value={field.value}>
                       <SelectTrigger>
                         <SelectValue placeholder="Selecione..." />
                       </SelectTrigger>
                       <SelectContent>
                         {centrosCusto.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                       </SelectContent>
                     </Select>
                   )}
                 />
              </div>

              <div className="space-y-2">
                <Label>Status do Pagamento</Label>
                <div className="flex gap-4">
                  <div className="flex items-center space-x-2">
                    <input 
                      type="radio" 
                      value="pendente" 
                      id="st_pendente"
                      {...register('status')} 
                      className="accent-brand"
                    />
                    <Label htmlFor="st_pendente">Pendente</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <input 
                      type="radio" 
                      value="pago" 
                      id="st_pago"
                      {...register('status')} 
                      className="accent-brand"
                    />
                    <Label htmlFor="st_pago">Pago</Label>
                  </div>
                </div>
              </div>

              {status === 'pago' && (
                <div className="space-y-2 p-4 bg-slate-50 rounded-lg">
                  <Label htmlFor="data_pagamento">Data do Pagamento</Label>
                  <Input type="date" {...register('data_pagamento')} />
                </div>
              )}

              {!lancamento && (
                <div className="space-y-4 pt-4 border-t">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="repeat" className="font-semibold">Repetir Lançamento?</Label>
                    <Controller
                      name="recurrence.enabled"
                      control={control}
                      render={({ field }) => (
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      )}
                    />
                  </div>

                  {recurrenceEnabled && (
                    <div className="grid grid-cols-3 gap-4 bg-slate-50 p-4 rounded-lg">
                      <div className="space-y-2">
                        <Label>Tipo</Label>
                        <Controller
                          name="recurrence.tipo"
                          control={control}
                          render={({ field }) => (
                            <Select onValueChange={field.onChange} value={field.value}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Parcelado">Parcelado</SelectItem>
                                <SelectItem value="Fixo">Fixo (Recorrente)</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Frequência</Label>
                        <Controller
                          name="recurrence.frequencia"
                          control={control}
                          render={({ field }) => (
                            <Select onValueChange={field.onChange} value={field.value}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Mensal">Mensal</SelectItem>
                                <SelectItem value="Semanal">Semanal</SelectItem>
                                <SelectItem value="Anual">Anual</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Qtd.</Label>
                        <Input type="number" {...register('recurrence.quantidade')} min="2" />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2">
                 <Label>Anexo</Label>
                 <div className="flex items-center gap-4">
                   <div className="relative">
                     <input 
                       type="file" 
                       id="file-upload" 
                       className="hidden" 
                       onChange={handleFileUpload}
                       accept="image/*,application/pdf"
                     />
                     <Button type="button" variant="outline" onClick={() => document.getElementById('file-upload').click()} disabled={uploading}>
                       {uploading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Upload className="w-4 h-4 mr-2" />}
                       {uploadedFile ? 'Alterar Arquivo' : 'Anexar Comprovante'}
                     </Button>
                   </div>
                   {uploadedFile && (
                     <div className="flex items-center gap-2 text-sm text-green-600 bg-green-50 px-3 py-1 rounded-full">
                       <span>Arquivo anexado</span>
                       <button type="button" onClick={() => setValue('anexo_url', '')}><X className="w-3 h-3" /></button>
                     </div>
                   )}
                 </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="observacoes">Observações</Label>
                <Textarea id="observacoes" {...register('observacoes')} />
              </div>
            </>
          ) : (
            <>
              {/* Transferencia Fields */}
              <div className="space-y-2">
                <Label htmlFor="valor">Valor da Transferência</Label>
                <Input 
                  id="valor" 
                  type="number" 
                  step="0.01" 
                  {...register('valor', { required: 'Valor obrigatório' })} 
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="data_vencimento">Data da Transferência</Label>
                <Input type="date" {...register('data_vencimento')} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Conta de Origem (Sai)</Label>
                  <Controller
                     name="conta_origem_id"
                     control={control}
                     rules={{ required: 'Obrigatório' }}
                     render={({ field }) => (
                       <Select onValueChange={field.onChange} value={field.value}>
                         <SelectTrigger>
                           <SelectValue placeholder="Selecione..." />
                         </SelectTrigger>
                         <SelectContent>
                           {contas.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                         </SelectContent>
                       </Select>
                     )}
                   />
                </div>
                <div className="space-y-2">
                  <Label>Conta de Destino (Entra)</Label>
                  <Controller
                     name="conta_destino_id"
                     control={control}
                     rules={{ required: 'Obrigatório', validate: val => val !== watch('conta_origem_id') || 'Contas devem ser diferentes' }}
                     render={({ field }) => (
                       <Select onValueChange={field.onChange} value={field.value}>
                         <SelectTrigger>
                           <SelectValue placeholder="Selecione..." />
                         </SelectTrigger>
                         <SelectContent>
                           {contas.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                         </SelectContent>
                       </Select>
                     )}
                   />
                   {errors.conta_destino_id && <p className="text-red-500 text-xs">{errors.conta_destino_id.message}</p>}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="observacoes">Observações</Label>
                <Textarea id="observacoes" {...register('observacoes')} />
              </div>
            </>
          )}

          <SheetFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>Cancelar</Button>
            <Button type="submit" disabled={isLoading} className="bg-brand hover:bg-brand-hover text-white">
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Confirmar
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}