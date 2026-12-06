import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Check, ChevronsUpDown } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export default function CreditoRotativoForm({ open, onClose, onSuccess, editData }) {
  const { empresaSelecionada } = useEmpresa();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [form, setForm] = useState(editData || {
    numero_titulo: '',
    descricao: '',
    instituicao_financeira_id: '',
    conta_id: '',
    categoria_id: '',
    centro_custo_id: '',
    situacao: 'normal',
    data_liberacao: new Date().toISOString().split('T')[0],
    data_vencimento: '',
    valor_limite: '',
    saldo_devedor: 0,
    taxa_juros_mensal: '',
    taxa_juros_inadimplente: '',
    correcao_monetaria: 'CDI',
    correcao_monetaria_inadimplente: 'CDI',
    observacoes: ''
  });

  const { data: banks = [] } = useQuery({
    queryKey: ['bancos'],
    queryFn: () => base44.entities.Banco.list(),
    enabled: !!empresaSelecionada
  });

  const { data: contas = [] } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const { data: categorias = [] } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const { data: centrosCusto = [] } = useQuery({
    queryKey: ['centrosCusto', empresaSelecionada?.id],
    queryFn: () => base44.entities.CentroCusto.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const set = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const handleSubmit = async () => {
    if (!form.numero_titulo || !form.valor_limite || !form.data_liberacao || !form.taxa_juros_mensal) {
      toast.error('Preencha os campos obrigatórios');
      return;
    }
    setIsSubmitting(true);
    try {
      const payload = {
        ...form,
        empresa_id: empresaSelecionada.id,
        valor_limite: Number(form.valor_limite),
        saldo_devedor: Number(form.saldo_devedor) || 0,
        taxa_juros_mensal: Number(form.taxa_juros_mensal),
        taxa_juros_inadimplente: Number(form.taxa_juros_inadimplente) || 0,
      };

      if (editData?.id) {
        await base44.entities.CreditoRotativo.update(editData.id, payload);
        toast.success('Crédito rotativo atualizado!');
      } else {
        const created = await base44.entities.CreditoRotativo.create(payload);
        
        // Se tem saldo devedor inicial, gerar lançamentos de entrada (liberação) e saída (devolução)
        if (payload.saldo_devedor > 0) {
          const tituloRef = payload.descricao || payload.numero_titulo;
          const dataVenc = payload.data_vencimento || payload.data_liberacao;
          
          // Criar lançamento de entrada (paid) para a liberação do crédito
          const lancamentoEntrada = await base44.entities.Lancamento.create({
            empresa_id: payload.empresa_id,
            descricao: `Liberação Rotativo - ${tituloRef}`,
            valor: payload.saldo_devedor,
            tipo: 'entrada',
            status: 'pago',
            data_vencimento: payload.data_liberacao,
            data_pagamento: payload.data_liberacao,
            data_competencia: payload.data_liberacao,
            conta_id: payload.conta_id,
            categoria_id: payload.categoria_id,
            centro_custo_id: payload.centro_custo_id || undefined,
            contato_id: payload.instituicao_financeira_id,
            credito_rotativo_id: created.id,
          });

          await base44.entities.Lancamento.create({
            empresa_id: payload.empresa_id,
            descricao: `Devolução Rotativo - ${tituloRef}`,
            valor: payload.saldo_devedor,
            tipo: 'saida',
            status: 'pendente',
            data_vencimento: dataVenc,
            data_competencia: payload.data_liberacao,
            conta_id: payload.conta_id,
            categoria_id: payload.categoria_id,
            centro_custo_id: payload.centro_custo_id || undefined,
            contato_id: payload.instituicao_financeira_id,
            credito_rotativo_id: created.id,
          });

          // Criar movimentação de liberação inicial linkada ao lançamento de entrada
          const createdMov = await base44.entities.MovimentacaoRotativo.create({
            empresa_id: payload.empresa_id,
            credito_rotativo_id: created.id,
            data_movimentacao: payload.data_liberacao,
            tipo: 'liberacao',
            descricao: `Liberação inicial - ${tituloRef}`,
            valor: payload.saldo_devedor,
            saldo_devedor: payload.saldo_devedor,
          });

          // Linkar a movimentação ao lançamento de entrada
          await base44.entities.MovimentacaoRotativo.update(createdMov.id, { lancamento_id: lancamentoEntrada.id });
        }
        
        toast.success('Crédito rotativo cadastrado!');
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error('Erro ao salvar');
    } finally {
      setIsSubmitting(false);
    }
  };

  const contaOptions = contas.filter(c => c.tipo !== 'cartao_credito');

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editData?.id ? 'Editar' : 'Novo'} Crédito Rotativo</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-4 py-4">
          <div className="space-y-2">
            <Label>Nº do Título *</Label>
            <Input value={form.numero_titulo} onChange={e => set('numero_titulo', e.target.value)} placeholder="Ex: C416337194" />
          </div>

          <div className="space-y-2">
            <Label>Situação</Label>
            <Select value={form.situacao} onValueChange={v => set('situacao', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="normal">Normal</SelectItem>
                <SelectItem value="inadimplente">Inadimplente</SelectItem>
                <SelectItem value="vencido">Vencido</SelectItem>
                <SelectItem value="quitado">Quitado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="col-span-2 space-y-2">
            <Label>Descrição</Label>
            <Input value={form.descricao} onChange={e => set('descricao', e.target.value)} placeholder="Ex: Crédito Rotativo Banco XYZ" />
          </div>

          <div className="space-y-2 flex flex-col">
            <Label>Banco / Instituição *</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-between pl-3 text-left font-normal", !form.instituicao_financeira_id && "text-muted-foreground")}>
                  {form.instituicao_financeira_id ? banks.find(b => b.id === form.instituicao_financeira_id)?.nome : "Selecione..."}
                  <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[350px] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Buscar banco..." />
                  <CommandList>
                    <CommandEmpty>Nenhum encontrado.</CommandEmpty>
                    <CommandGroup>
                      {banks.map(b => (
                        <CommandItem key={b.id} value={b.nome} onSelect={() => set('instituicao_financeira_id', b.id)}>
                          <Check className={cn("mr-2 h-4 w-4", b.id === form.instituicao_financeira_id ? "opacity-100" : "opacity-0")} />
                          {b.nome}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label>Conta Bancária</Label>
            <Select value={form.conta_id} onValueChange={v => set('conta_id', v)}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                {contaOptions.map(c => {
                  const tipoLabel = { corrente: 'CC', poupanca: 'Poup.', investimento: 'Invest.', carteira_digital: 'Digital', caixa: 'Caixa' };
                  return (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome} <span className="text-muted-foreground text-xs ml-1">({tipoLabel[c.tipo] || c.tipo})</span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Valor Limite (R$) *</Label>
            <Input type="number" step="0.01" value={form.valor_limite} onChange={e => set('valor_limite', e.target.value)} placeholder="0,00" />
          </div>

          <div className="space-y-2">
            <Label>Saldo Devedor Atual (R$)</Label>
            <Input type="number" step="0.01" value={form.saldo_devedor} onChange={e => set('saldo_devedor', e.target.value)} placeholder="0,00" />
          </div>

          <div className="space-y-2">
            <Label>Data Liberação *</Label>
            <Input type="date" value={form.data_liberacao} onChange={e => set('data_liberacao', e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Data Vencimento</Label>
            <Input type="date" value={form.data_vencimento} onChange={e => set('data_vencimento', e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Taxa de Juros Mensal (%) *</Label>
            <Input type="number" step="0.01" value={form.taxa_juros_mensal} onChange={e => set('taxa_juros_mensal', e.target.value)} placeholder="1,95" />
          </div>

          <div className="space-y-2">
            <Label>Taxa Juros Inadimplente (%)</Label>
            <Input type="number" step="0.01" value={form.taxa_juros_inadimplente} onChange={e => set('taxa_juros_inadimplente', e.target.value)} placeholder="2,95" />
          </div>

          <div className="space-y-2">
            <Label>Correção Monetária</Label>
            <Select value={form.correcao_monetaria} onValueChange={v => set('correcao_monetaria', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {['CDI','SELIC','IPCA','TR','IGPM','prefixado','outro'].map(o => (
                  <SelectItem key={o} value={o}>{o}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Correção Inadimplente</Label>
            <Select value={form.correcao_monetaria_inadimplente} onValueChange={v => set('correcao_monetaria_inadimplente', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {['CDI','SELIC','IPCA','TR','IGPM','prefixado','outro'].map(o => (
                  <SelectItem key={o} value={o}>{o}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 flex flex-col">
            <Label>Categoria (Juros/Taxas)</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-between pl-3 text-left font-normal", !form.categoria_id && "text-muted-foreground")}>
                  {form.categoria_id ? categorias.find(c => c.id === form.categoria_id)?.nome : "Selecione..."}
                  <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[350px] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Buscar categoria..." />
                  <CommandList>
                    <CommandEmpty>Nenhuma encontrada.</CommandEmpty>
                    <CommandGroup>
                      {categorias.map(c => (
                        <CommandItem key={c.id} value={c.nome} onSelect={() => set('categoria_id', c.id)}>
                          <Check className={cn("mr-2 h-4 w-4", c.id === form.categoria_id ? "opacity-100" : "opacity-0")} />
                          {c.nome}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label>Centro de Custo Padrão</Label>
            <Select value={form.centro_custo_id || '__none__'} onValueChange={v => set('centro_custo_id', v === '__none__' ? '' : v)}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Nenhum</SelectItem>
                {centrosCusto.map(cc => (
                  <SelectItem key={cc.id} value={cc.id}>{cc.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="col-span-2 space-y-2">
            <Label>Observações</Label>
            <Textarea value={form.observacoes} onChange={e => set('observacoes', e.target.value)} rows={2} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            {editData?.id ? 'Salvar Alterações' : 'Cadastrar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}