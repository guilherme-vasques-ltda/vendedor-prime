import React, { useState, useEffect } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from "@/lib/utils";
import { TIPO_CONTA_LABELS } from '@/utils/finimpConstants';

export default function FinimpForm({ open, onClose }) {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("contrato");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const getInitialFormData = () => ({
    numero_contrato: '',
    descricao: '',
    titular: empresaSelecionada?.nome || '',
    cnpj: empresaSelecionada?.cnpj || '',
    tipo_financiamento: '',
    conta_id: '',
    valor_financiar: '',
    taxa_cambio_contratacao: '',
    valor_financiar_brl: '',
    encargos_remuneratorios: '',
    tempo_financiamento: '',
    previsao_embarque: '',
    data_contratacao: new Date().toISOString().split('T')[0],
    data_final: '',
    tarifa_contrato: '',
    juros: '',
    ir: '',
    iof_credito: '',
    iof_credito_diario: '',
    total_encargos_usd: '',
    fornecedor: '',
    beneficiario: '',
    swift: '',
    conta_beneficiario: '',
    despesas_banqueiro_exterior: '',
    observacoes: ''
  });

  const [formData, setFormData] = useState(getInitialFormData());

  useEffect(() => {
    if (open) {
      setFormData(getInitialFormData());
      setActiveTab("contrato");
    }
  }, [open, empresaSelecionada]);

  useEffect(() => {
    const val = Number(formData.valor_financiar) || 0;
    const taxa = Number(formData.taxa_cambio_contratacao) || 0;
    const brl = val * taxa;
    setFormData(prev => ({ ...prev, valor_financiar_brl: brl ? Number(brl.toFixed(2)) : '' }));
  }, [formData.valor_financiar, formData.taxa_cambio_contratacao]);

  useEffect(() => {
    const tarifa = Number(formData.tarifa_contrato) || 0;
    const juros = Number(formData.juros) || 0;
    const ir = Number(formData.ir) || 0;
    const iof = Number(formData.iof_credito) || 0;
    const iofDiario = Number(formData.iof_credito_diario) || 0;
    const total = tarifa + juros + ir + iof + iofDiario;
    setFormData(prev => ({ ...prev, total_encargos_usd: total ? Number(total.toFixed(2)) : '' }));
  }, [formData.tarifa_contrato, formData.juros, formData.ir, formData.iof_credito, formData.iof_credito_diario]);

  const { data: accounts = [] } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Validation
    const missingFields = [];
    if (!formData.numero_contrato) missingFields.push('Nº Contrato');
    if (!formData.tipo_financiamento) missingFields.push('Tipo de Financiamento');
    if (!formData.valor_financiar || Number(formData.valor_financiar) <= 0) missingFields.push('Valor a Financiar (USD)');
    if (!formData.data_contratacao) missingFields.push('Data Contratação');

    if (missingFields.length > 0) {
      toast.error(`Preencha os campos obrigatórios: ${missingFields.join(', ')}`);
      
      // Switch to the appropriate tab where the first missing field is
      if (missingFields.includes('Nº Contrato') || missingFields.includes('Tipo de Financiamento')) {
        setActiveTab('contrato');
      } else if (missingFields.includes('Valor a Financiar (USD)') || missingFields.includes('Data Contratação')) {
        setActiveTab('valores');
      }
      
      return;
    }

    setIsSubmitting(true);
    try {
      await base44.functions.invoke('manageFinimp', {
        action: 'create',
        payload: {
          ...formData,
          empresa_id: empresaSelecionada.id
        }
      });
      toast.success('Contrato FINIMP cadastrado com sucesso!');
      queryClient.invalidateQueries(['finimp']);
      onClose();
    } catch (error) {
      console.error(error);
      toast.error('Erro ao cadastrar contrato FINIMP');
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateField = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const tabs = [
    { id: 'contrato', label: 'Contrato', step: 1 },
    { id: 'valores', label: 'Valores', step: 2 },
    { id: 'fornecedor', label: 'Fornecedor', step: 3 }
  ];

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[95vh] overflow-y-auto flex flex-col rounded-xl p-0" onInteractOutside={e => e.preventDefault()} onPointerDownOutside={e => e.preventDefault()}>
        <div className="px-6 pt-6 pb-4 border-b">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold">Novo Contrato FINIMP</DialogTitle>
            <p className="text-sm text-slate-500 mt-1">Financiamento de Importação</p>
          </DialogHeader>

          <div className="flex items-center gap-3 mt-5">
            {tabs.map((tab, idx) => (
              <React.Fragment key={tab.id}>
                {idx > 0 && <div className="flex-1 h-px bg-slate-200" />}
                <button
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex items-center gap-2.5 px-4 py-2 rounded-lg text-sm font-medium transition-all",
                    activeTab === tab.id
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  )}
                >
                  <span className={cn(
                    "flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold",
                    activeTab === tab.id ? "bg-white text-slate-900" : "bg-slate-300 text-slate-600"
                  )}>{tab.step}</span>
                  {tab.label}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} onKeyDown={e => { if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); } }} className="flex flex-col flex-1">
          {activeTab === "contrato" && (
            <div className="flex-1 overflow-y-auto px-6 py-5">
              <div className="space-y-6">
                <div>
                  <div className="pb-2 mb-4 border-b border-slate-100">
                    <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Identificação</span>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Nº Contrato<span className="text-red-500 ml-0.5">*</span></Label>
                      <Input
                        value={formData.numero_contrato}
                        onChange={e => updateField('numero_contrato', e.target.value)}
                        placeholder="Ex: FINIMP-001/2026"
                      />
                    </div>
                    <div className="space-y-1.5 col-span-2">
                      <Label className="text-sm font-medium">Descrição</Label>
                      <Input
                        value={formData.descricao}
                        onChange={e => updateField('descricao', e.target.value)}
                        placeholder="Descrição do financiamento"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="pb-2 mb-4 border-b border-slate-100">
                    <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Dados do Titular</span>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Titular</Label>
                      <Input
                        value={formData.titular}
                        onChange={e => updateField('titular', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">CNPJ</Label>
                      <Input
                        value={formData.cnpj}
                        onChange={e => updateField('cnpj', e.target.value)}
                        placeholder="00.000.000/0000-00"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Conta Bancária</Label>
                      <Select
                        value={formData.conta_id}
                        onValueChange={v => updateField('conta_id', v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione a conta..." />
                        </SelectTrigger>
                        <SelectContent>
                          {accounts.map(c => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.nome} ({TIPO_CONTA_LABELS[c.tipo] || c.tipo})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="pb-2 mb-4 border-b border-slate-100">
                    <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Tipo de Operação</span>
                  </div>
                  <div className="grid grid-cols-1 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Tipo de Financiamento<span className="text-red-500 ml-0.5">*</span></Label>
                      <Select
                        value={formData.tipo_financiamento}
                        onValueChange={v => updateField('tipo_financiamento', v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="mercadorias">Mercadorias</SelectItem>
                          <SelectItem value="gastos_locais">Gastos Locais</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "valores" && (
            <div className="flex-1 overflow-y-auto px-6 py-5">
              <div className="space-y-6">
                <div>
                  <div className="pb-2 mb-4 border-b border-slate-100">
                    <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Valores do Financiamento</span>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Valor a Financiar (USD)<span className="text-red-500 ml-0.5">*</span></Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.valor_financiar}
                        onChange={e => updateField('valor_financiar', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Taxa de Câmbio</Label>
                      <Input
                        type="number"
                        step="0.0001"
                        value={formData.taxa_cambio_contratacao}
                        onChange={e => updateField('taxa_cambio_contratacao', e.target.value)}
                        placeholder="0.0000"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Valor em BRL (auto)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.valor_financiar_brl}
                        readOnly
                        className="bg-slate-50"
                        placeholder="Calculado automaticamente"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="pb-2 mb-4 border-b border-slate-100">
                    <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Condições</span>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Encargos Remuneratórios (% a.a.)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.encargos_remuneratorios}
                        onChange={e => updateField('encargos_remuneratorios', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Tempo de Financiamento</Label>
                      <Input
                        value={formData.tempo_financiamento}
                        onChange={e => updateField('tempo_financiamento', e.target.value)}
                        placeholder="Ex: 180 dias"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="pb-2 mb-4 border-b border-slate-100">
                    <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Datas</span>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Previsão Embarque</Label>
                      <Input
                        type="date"
                        value={formData.previsao_embarque}
                        onChange={e => updateField('previsao_embarque', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Data Contratação<span className="text-red-500 ml-0.5">*</span></Label>
                      <Input
                        type="date"
                        value={formData.data_contratacao}
                        onChange={e => updateField('data_contratacao', e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Data Final</Label>
                      <Input
                        type="date"
                        value={formData.data_final}
                        onChange={e => updateField('data_final', e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="pb-2 mb-4 border-b border-slate-100">
                    <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Encargos (USD)</span>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Tarifa Contrato (USD)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.tarifa_contrato}
                        onChange={e => updateField('tarifa_contrato', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Juros (USD)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.juros}
                        onChange={e => updateField('juros', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">IR (USD)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.ir}
                        onChange={e => updateField('ir', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">IOF Crédito (USD)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.iof_credito}
                        onChange={e => updateField('iof_credito', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">IOF Crédito Diário (USD)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.iof_credito_diario}
                        onChange={e => updateField('iof_credito_diario', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Total Encargos USD (auto)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.total_encargos_usd}
                        readOnly
                        className="bg-slate-50 font-semibold"
                        placeholder="Calculado automaticamente"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "fornecedor" && (
            <div className="flex-1 overflow-y-auto px-6 py-5">
              <div className="space-y-6">
                <div>
                  <div className="pb-2 mb-4 border-b border-slate-100">
                    <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Dados do Fornecedor</span>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5 col-span-2">
                      <Label className="text-sm font-medium">Fornecedor</Label>
                      <Input
                        value={formData.fornecedor}
                        onChange={e => updateField('fornecedor', e.target.value)}
                        placeholder="Nome do fornecedor"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Beneficiário</Label>
                      <Input
                        value={formData.beneficiario}
                        onChange={e => updateField('beneficiario', e.target.value)}
                        placeholder="Nome do beneficiário"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">SWIFT</Label>
                      <Input
                        value={formData.swift}
                        onChange={e => updateField('swift', e.target.value)}
                        placeholder="Código SWIFT"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Conta do Beneficiário</Label>
                      <Input
                        value={formData.conta_beneficiario}
                        onChange={e => updateField('conta_beneficiario', e.target.value)}
                        placeholder="Número da conta"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Despesas Bancárias OUR (USD)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.despesas_banqueiro_exterior}
                        onChange={e => updateField('despesas_banqueiro_exterior', e.target.value)}
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                  <div className="mt-4 space-y-1.5">
                    <Label className="text-sm font-medium">Observações</Label>
                    <Textarea
                      value={formData.observacoes}
                      onChange={e => updateField('observacoes', e.target.value)}
                      placeholder="Observações sobre o contrato..."
                      rows={4}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="px-6 py-4 border-t flex justify-between items-center">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <div className="flex gap-2">
              {activeTab !== "contrato" && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const currentIdx = tabs.findIndex(t => t.id === activeTab);
                    if (currentIdx > 0) setActiveTab(tabs[currentIdx - 1].id);
                  }}
                >
                  Voltar
                </Button>
              )}
              {activeTab !== "fornecedor" ? (
                <Button
                  type="button"
                  onClick={() => {
                    const currentIdx = tabs.findIndex(t => t.id === activeTab);
                    if (currentIdx < tabs.length - 1) setActiveTab(tabs[currentIdx + 1].id);
                  }}
                >
                  Próximo
                </Button>
              ) : (
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Salvar Contrato
                </Button>
              )}
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
