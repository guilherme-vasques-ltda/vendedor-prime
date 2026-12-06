import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Edit, Save, X, Globe, Ship } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { formatUSD, formatBRL, formatDate, normalizeDate, TIPO_FIN_LABELS, TIPO_CONTA_LABELS } from '@/utils/finimpConstants';

export default function FinimpEditContractForm({ finimp, contas, finimpId }) {
  const queryClient = useQueryClient();
  const contaPadrao = contas.find(c => c.id === finimp.conta_id);

  const [editingContract, setEditingContract] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [isSavingContract, setIsSavingContract] = useState(false);

  const startEditingContract = () => {
    setEditForm({
      numero_contrato: finimp.numero_contrato || '',
      titular: finimp.titular || '',
      conta_id: finimp.conta_id || '',
      cnpj: finimp.cnpj || '',
      tipo_financiamento: finimp.tipo_financiamento || '',
      valor_financiar: finimp.valor_financiar || '',
      taxa_cambio_contratacao: finimp.taxa_cambio_contratacao || '',
      valor_financiar_brl: finimp.valor_financiar_brl || '',
      encargos_remuneratorios: finimp.encargos_remuneratorios || '',
      tempo_financiamento: finimp.tempo_financiamento || '',
      previsao_embarque: normalizeDate(finimp.previsao_embarque),
      data_contratacao: normalizeDate(finimp.data_contratacao),
      data_final: normalizeDate(finimp.data_final),
      tarifa_contrato: finimp.tarifa_contrato || '',
      juros: finimp.juros || '',
      ir: finimp.ir || '',
      iof_credito: finimp.iof_credito || '',
      iof_credito_diario: finimp.iof_credito_diario || '',
      fornecedor: finimp.fornecedor || '',
      beneficiario: finimp.beneficiario || '',
      swift: finimp.swift || '',
      conta_beneficiario: finimp.conta_beneficiario || '',
      despesas_banqueiro_exterior: finimp.despesas_banqueiro_exterior || ''
    });
    setEditingContract(true);
  };

  const updateEditField = (field, value) => {
    setEditForm(prev => {
      const next = { ...prev, [field]: value };
      if (field === 'valor_financiar' || field === 'taxa_cambio_contratacao') {
        const val = Number(field === 'valor_financiar' ? value : next.valor_financiar) || 0;
        const taxa = Number(field === 'taxa_cambio_contratacao' ? value : next.taxa_cambio_contratacao) || 0;
        next.valor_financiar_brl = val * taxa ? Number((val * taxa).toFixed(2)) : '';
      }
      return next;
    });
  };

  const handleSaveContract = async () => {
    setIsSavingContract(true);
    try {
      const tarifa = Number(editForm.tarifa_contrato) || 0;
      const juros = Number(editForm.juros) || 0;
      const ir = Number(editForm.ir) || 0;
      const iof = Number(editForm.iof_credito) || 0;
      const iofDiario = Number(editForm.iof_credito_diario) || 0;
      const total_encargos_usd = tarifa + juros + ir + iof + iofDiario;
      const saldo_devedor_usd = Number(editForm.valor_financiar) || 0;
      const val = Number(editForm.valor_financiar) || 0;
      const taxa = Number(editForm.taxa_cambio_contratacao) || 0;
      const valor_financiar_brl = val * taxa ? Number((val * taxa).toFixed(2)) : 0;

      await base44.functions.invoke('manageFinimp', {
        action: 'update',
        payload: {
          finimp_id: finimpId,
          empresa_id: finimp?.empresa_id,
          data: {
            ...editForm,
            total_encargos_usd: total_encargos_usd ? Number(total_encargos_usd.toFixed(2)) : 0,
            saldo_devedor_usd,
            valor_financiar_brl
          }
        }
      });
      toast.success('Contrato atualizado com sucesso!');
      queryClient.invalidateQueries(['finimpDetalhes', finimpId]);
      setEditingContract(false);
    } catch (error) {
      console.error(error);
      toast.error('Erro ao atualizar contrato.');
    } finally {
      setIsSavingContract(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2"><Globe className="w-4 h-4" /> Dados do Contrato</CardTitle>
          {!editingContract && (
            <Button variant="ghost" size="sm" className="h-8 text-blue-600 hover:text-blue-700" onClick={startEditingContract}>
              <Edit className="w-3.5 h-3.5 mr-1" /> Editar
            </Button>
          )}
          {editingContract && (
            <div className="flex gap-2">
              <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700" onClick={handleSaveContract} disabled={isSavingContract}>
                {isSavingContract && <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />}
                <Save className="w-3.5 h-3.5 mr-1" /> Salvar
              </Button>
              <Button variant="ghost" size="sm" className="h-8" onClick={() => setEditingContract(false)}>
                <X className="w-3.5 h-3.5 mr-1" /> Cancelar
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {!editingContract ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 text-sm">
              <div>
                <p className="text-slate-500 mb-0.5">Código</p>
                <p className="font-semibold">{finimp.codigo || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Número Contrato</p>
                <p className="font-semibold">{finimp.numero_contrato || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Titular</p>
                <p className="font-semibold">{finimp.titular || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Conta Bancária</p>
                <p className="font-semibold">{contaPadrao ? `${contaPadrao.nome} (${TIPO_CONTA_LABELS[contaPadrao.tipo] || contaPadrao.tipo})` : '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">CNPJ</p>
                <p className="font-semibold">{finimp.cnpj || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Tipo Financiamento</p>
                <p className="font-semibold">{TIPO_FIN_LABELS[finimp.tipo_financiamento] || finimp.tipo_financiamento || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Valor Financiar (USD)</p>
                <p className="font-semibold">{formatUSD(finimp.valor_financiar)}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Taxa Câmbio</p>
                <p className="font-semibold">{finimp.taxa_cambio_contratacao || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Valor BRL</p>
                <p className="font-semibold">{formatBRL(finimp.valor_financiar_brl)}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Encargos Remuneratórios (%)</p>
                <p className="font-semibold">{finimp.encargos_remuneratorios ? `${finimp.encargos_remuneratorios}%` : '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Tempo Financiamento</p>
                <p className="font-semibold">{finimp.tempo_financiamento || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Previsão Embarque</p>
                <p className="font-semibold">{finimp.previsao_embarque ? formatDate(finimp.previsao_embarque) : '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Data Contratação</p>
                <p className="font-semibold">{finimp.data_contratacao ? formatDate(finimp.data_contratacao) : '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Data Final</p>
                <p className="font-semibold">{finimp.data_final ? formatDate(finimp.data_final) : '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Tarifa Contrato</p>
                <p className="font-semibold">{formatUSD(finimp.tarifa_contrato)}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Juros</p>
                <p className="font-semibold">{formatUSD(finimp.juros)}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">IR</p>
                <p className="font-semibold">{formatUSD(finimp.ir)}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">IOF Crédito</p>
                <p className="font-semibold">{formatUSD(finimp.iof_credito)}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">IOF Crédito Diário</p>
                <p className="font-semibold">{formatUSD(finimp.iof_credito_diario)}</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 text-sm">
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Número Contrato</Label>
                <Input value={editForm.numero_contrato} onChange={e => updateEditField('numero_contrato', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Titular</Label>
                <Input value={editForm.titular} onChange={e => updateEditField('titular', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Conta Bancária</Label>
                <Select value={editForm.conta_id} onValueChange={v => updateEditField('conta_id', v)}>
                  <SelectTrigger><SelectValue placeholder="Selecione a conta" /></SelectTrigger>
                  <SelectContent>
                    {contas.map(c => (
                      <SelectItem key={c.id} value={c.id}>{c.nome} ({TIPO_CONTA_LABELS[c.tipo] || c.tipo})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">CNPJ</Label>
                <Input value={editForm.cnpj} onChange={e => updateEditField('cnpj', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Tipo Financiamento</Label>
                <Select value={editForm.tipo_financiamento} onValueChange={v => updateEditField('tipo_financiamento', v)}>
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="mercadorias">Mercadorias</SelectItem>
                    <SelectItem value="gastos_locais">Gastos Locais</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Valor Financiar (USD)</Label>
                <Input type="number" step="0.01" value={editForm.valor_financiar} onChange={e => updateEditField('valor_financiar', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Taxa Câmbio</Label>
                <Input type="number" step="0.0001" value={editForm.taxa_cambio_contratacao} onChange={e => updateEditField('taxa_cambio_contratacao', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Valor BRL (auto)</Label>
                <Input type="number" step="0.01" value={editForm.valor_financiar_brl} readOnly className="bg-slate-50" />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Encargos Remuneratórios (%)</Label>
                <Input type="number" step="0.01" value={editForm.encargos_remuneratorios} onChange={e => updateEditField('encargos_remuneratorios', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Tempo Financiamento</Label>
                <Input value={editForm.tempo_financiamento} onChange={e => updateEditField('tempo_financiamento', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Previsão Embarque</Label>
                <Input type="date" value={editForm.previsao_embarque} onChange={e => updateEditField('previsao_embarque', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Data Contratação</Label>
                <Input type="date" value={editForm.data_contratacao} onChange={e => updateEditField('data_contratacao', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Data Final</Label>
                <Input type="date" value={editForm.data_final} onChange={e => updateEditField('data_final', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Tarifa Contrato (USD)</Label>
                <Input type="number" step="0.01" value={editForm.tarifa_contrato} onChange={e => updateEditField('tarifa_contrato', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Juros (USD)</Label>
                <Input type="number" step="0.01" value={editForm.juros} onChange={e => updateEditField('juros', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">IR (USD)</Label>
                <Input type="number" step="0.01" value={editForm.ir} onChange={e => updateEditField('ir', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">IOF Crédito (USD)</Label>
                <Input type="number" step="0.01" value={editForm.iof_credito} onChange={e => updateEditField('iof_credito', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">IOF Crédito Diário (USD)</Label>
                <Input type="number" step="0.01" value={editForm.iof_credito_diario} onChange={e => updateEditField('iof_credito_diario', e.target.value)} />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between w-full">
            <CardTitle className="text-base flex items-center gap-2"><Ship className="w-4 h-4" /> Dados do Fornecedor</CardTitle>
            {!editingContract ? (
              <Button variant="ghost" size="sm" className="h-7 text-xs text-blue-600 hover:text-blue-700" onClick={startEditingContract}>
                <Edit className="w-3 h-3 mr-1" /> Editar
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700" onClick={handleSaveContract} disabled={isSavingContract}>
                  {isSavingContract && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
                  <Save className="w-3 h-3 mr-1" /> Salvar
                </Button>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEditingContract(false)}>
                  <X className="w-3 h-3 mr-1" /> Cancelar
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {!editingContract ? (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-sm">
              <div>
                <p className="text-slate-500 mb-0.5">Fornecedor</p>
                <p className="font-semibold">{finimp.fornecedor || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Beneficiário</p>
                <p className="font-semibold">{finimp.beneficiario || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">SWIFT</p>
                <p className="font-semibold">{finimp.swift || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Conta</p>
                <p className="font-semibold">{finimp.conta_beneficiario || '—'}</p>
              </div>
              <div>
                <p className="text-slate-500 mb-0.5">Despesas Bancárias OUR</p>
                <p className="font-semibold">{finimp.despesas_banqueiro_exterior || '—'}</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-sm">
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Fornecedor</Label>
                <Input value={editForm.fornecedor} onChange={e => updateEditField('fornecedor', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Beneficiário</Label>
                <Input value={editForm.beneficiario} onChange={e => updateEditField('beneficiario', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">SWIFT</Label>
                <Input value={editForm.swift} onChange={e => updateEditField('swift', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Conta</Label>
                <Input value={editForm.conta_beneficiario} onChange={e => updateEditField('conta_beneficiario', e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label className="text-slate-500 text-xs">Despesas Bancárias OUR (USD)</Label>
                <Input type="number" step="0.01" value={editForm.despesas_banqueiro_exterior} onChange={e => updateEditField('despesas_banqueiro_exterior', e.target.value)} />
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
