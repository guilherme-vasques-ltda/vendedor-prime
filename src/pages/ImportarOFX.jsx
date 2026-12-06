import React, { useState, useMemo, useRef } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectGroup, SelectLabel } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { ArrowLeft, Check, Loader2, UploadCloud } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { parseOFX } from '@/components/ofx/ofxParser';
import OFXSummary from '@/components/ofx/OFXSummary';
import OFXConciliationTable from '@/components/ofx/OFXConciliationTable';
import OFXBulkEditBar from '@/components/ofx/OFXBulkEditBar';
import OFXCreateRuleDialog from '@/components/ofx/OFXCreateRuleDialog';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '@/components/ui/card';
import OFXImportHistory from '@/components/ofx/OFXImportHistory';

// --- Helper Logic ---

function matchTransactions(ofxTransactions, lancamentos) {
  return ofxTransactions.map(trn => {
    const matches = lancamentos.filter(l => {
      const valorMatch = Math.abs(l.valor - trn.amount) < 0.01;
      const tipoMatch = l.tipo === trn.tipo;
      const dateMatch = l.data_vencimento === trn.dtPosted || l.data_pagamento === trn.dtPosted;
      return valorMatch && tipoMatch && dateMatch;
    });

    if (matches.length === 1) {
      return { ...trn, matchedLancamento: matches[0], status: 'conciliado' };
    } else if (matches.length > 1) {
      return { ...trn, matchedLancamento: matches[0], status: 'pendente' };
    }
    return { ...trn, matchedLancamento: null, status: 'criar' };
  });
}

export default function ImportarOFX() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  
  const [step, setStep] = useState(1); // 1: Upload, 2: Review
  const [ofxData, setOfxData] = useState(null);
  const [fileName, setFileName] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [contaId, setContaId] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [ruleDialogOpen, setRuleDialogOpen] = useState(false);
  const [ruleTransaction, setRuleTransaction] = useState(null);
  const [editingRule, setEditingRule] = useState(null);
  const fileInputRef = useRef(null);

  // Reset on company change
  const empresaId = empresaSelecionada?.id;
  React.useEffect(() => {
    handleReset();
  }, [empresaId]);

  // --- Queries ---
  const { data: contasData } = useQuery({
    queryKey: ['contas', empresaId],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaId }),
    enabled: !!empresaId
  });
  const contas = Array.isArray(contasData) ? contasData : [];

  const { data: lancamentosData } = useQuery({
    queryKey: ['lancamentos-conciliacao', empresaId],
    queryFn: () => base44.entities.Lancamento.filter({ empresa_id: empresaId }),
    enabled: !!empresaId
  });
  const lancamentos = Array.isArray(lancamentosData) ? lancamentosData : [];

  const { data: categoriesData } = useQuery({
    queryKey: ['categorias', empresaId],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaId }),
    enabled: !!empresaId
  });
  const categories = Array.isArray(categoriesData) ? categoriesData : [];

  const { data: costCentersData } = useQuery({
    queryKey: ['centrosCusto', empresaId],
    queryFn: () => base44.entities.CentroCusto.filter({ empresa_id: empresaId }),
    enabled: !!empresaId
  });
  const costCenters = Array.isArray(costCentersData) ? costCentersData : [];

  const { data: contactsData } = useQuery({
    queryKey: ['contatos', empresaId],
    queryFn: () => base44.entities.Contato.filter({ empresa_id: empresaId }),
    enabled: !!empresaId
  });
  const contacts = Array.isArray(contactsData) ? contactsData : [];

  const { data: rulesData } = useQuery({
    queryKey: ['regrasOFX', empresaId],
    queryFn: () => base44.entities.RegraOFX.filter({ empresa_id: empresaId }),
    enabled: !!empresaId
  });
  const rules = Array.isArray(rulesData) ? rulesData : [];

  const groupedContas = useMemo(() => {
    const groups = {
      corrente: [], poupanca: [], investimento: [], 
      carteira_digital: [], caixa: [], cartao_credito: []
    };
    const labels = {
      corrente: 'Conta Corrente', poupanca: 'Conta Poupança', investimento: 'Investimento',
      carteira_digital: 'Carteira Digital', caixa: 'Caixa', cartao_credito: 'Cartão de Crédito'
    };
    
    contas.forEach(c => {
      if (groups[c.tipo]) groups[c.tipo].push(c);
      else {
        // Fallback for unknown types if any
        if (!groups['outros']) groups['outros'] = [];
        groups['outros'].push(c);
        labels['outros'] = 'Outros';
      }
    });

    return Object.entries(groups)
      .filter(([_, items]) => items && items.length > 0)
      .map(([type, items]) => ({ label: labels[type], items }));
  }, [contas]);

  // --- Logic ---

  function applyRulesToTransactions(matched, currentRules, selectedContaId) {
    const centroPadrao = costCenters.find(cc => cc.is_padrao);
    return matched.map(trn => {
      if (trn.status !== 'criar') return trn;
      
      let updatedTrn = { ...trn };
      if (!updatedTrn.centro_custo_id && centroPadrao) {
        updatedTrn.centro_custo_id = centroPadrao.id;
      }

      const normalize = (str) => (str || '').trim().toUpperCase().replace(/\s+/g, ' ');
      const trnName = normalize(updatedTrn.name);
      const trnMemo = normalize(updatedTrn.memo);
      const trnFitId = normalize(updatedTrn.fitId);
      const trnAllText = `${trnName} ${trnMemo} ${trnFitId}`.trim();

      for (const rule of currentRules) {
        if (rule.conta_id && rule.conta_id !== selectedContaId) continue;
        const ruleDesc = normalize(rule.padrao);
        const ruleMemo = normalize(rule.campo_memo);
        
        const descMatch = ruleDesc && trnAllText.includes(ruleDesc);
        const memoMatch = !ruleMemo || trnMemo.includes(ruleMemo) || trnFitId.includes(ruleMemo);
        
        if (descMatch && memoMatch) {
          return {
            ...updatedTrn,
            categoria_id: rule.categoria_id || updatedTrn.categoria_id,
            centro_custo_id: rule.centro_custo_id || updatedTrn.centro_custo_id,
            contato_id: rule.contato_id || updatedTrn.contato_id,
            appliedRule: rule,
          };
        }
      }
      return updatedTrn;
    });
  }

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target.result;
      const parsed = parseOFX(content);
      
      if (!parsed.transactions || parsed.transactions.length === 0) {
        toast.error('Nenhuma transação encontrada no arquivo OFX.');
        return;
      }

      setOfxData(parsed);
      setFileName(file.name);
      
      let matched = matchTransactions(parsed.transactions, lancamentos);
      matched = applyRulesToTransactions(matched, rules, contaId);

      setTransactions(matched);
      setSelectedIds([]);
      setStep(2);
      
      const conciliados = matched.filter(t => t.status === 'conciliado').length;
      toast.success(`${parsed.transactions.length} transações importadas.`);
    };
    reader.readAsText(file, 'ISO-8859-1');
    e.target.value = '';
  };

  const handleProcessar = async () => {
    if (!contaId) {
      toast.error('Selecione a conta bancária.');
      return;
    }

    const toConciliate = transactions.filter(t => t.status === 'conciliado' && t.matchedLancamento);
    const toCreate = transactions.filter(t => t.status === 'criar');

    if (toConciliate.length === 0 && toCreate.length === 0) {
      toast.error('Nada para processar.');
      return;
    }

    setIsProcessing(true);

    try {
      // 1. Conciliate
      for (const trn of toConciliate) {
        await base44.entities.Lancamento.update(trn.matchedLancamento.id, {
          status: 'pago',
          data_pagamento: trn.dtPosted,
          conta_id: contaId,
        });
      }

      // 2. Create
      if (toCreate.length > 0) {
        const newLancamentos = toCreate.map(trn => ({
          descricao: trn.name || trn.memo || 'Transação OFX',
          valor: trn.amount,
          tipo: trn.tipo,
          status: 'pago',
          data_vencimento: trn.dtPosted,
          data_competencia: trn.dtPosted,
          data_pagamento: trn.dtPosted,
          conta_id: contaId,
          categoria_id: trn.categoria_id,
          centro_custo_id: trn.centro_custo_id,
          contato_id: trn.contato_id,
          empresa_id: empresaSelecionada.id,
          observacoes: `Importado de OFX | FITID: ${trn.fitId || '-'} | ${trn.memo || ''}`.trim(),
        }));
        await base44.entities.Lancamento.bulkCreate(newLancamentos);
      }

      // 3. Save History
      await base44.entities.HistoricoImportacaoOFX.create({
        empresa_id: empresaSelecionada.id,
        conta_id: contaId,
        arquivo_nome: fileName,
        total_transacoes: transactions.length,
        conciliados: toConciliate.length,
        novos: toCreate.length,
        data_importacao: new Date().toISOString(),
      });

      await queryClient.invalidateQueries({ queryKey: ['lancamentos'] });
      await queryClient.invalidateQueries({ queryKey: ['lancamentos-conciliacao'] });
      await queryClient.invalidateQueries({ queryKey: ['historico-ofx'] });
      
      toast.success('Processamento concluído com sucesso!');
      handleReset();
    } catch (error) {
      console.error(error);
      toast.error('Erro ao processar transações.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setOfxData(null);
    setTransactions([]);
    setFileName('');
    setSelectedIds([]);
    setStep(1);
    // Keep contaId if possible, or reset if needed? keeping it is better UX
  };

  // --- Handlers for Table ---
  const handleChangeStatus = (id, status) => setTransactions(p => p.map(t => t.id === id ? { ...t, status } : t));
  const handleUpdateTransaction = (id, field, value) => setTransactions(p => p.map(t => t.id === id ? { ...t, [field]: value } : t));
  const toggleSelect = (id) => setSelectedIds(p => p.includes(id) ? p.filter(x => x !== id) : [...p, id]);
  const toggleSelectAll = (checked) => setSelectedIds(checked ? transactions.map(t => t.id) : []);

  const summary = useMemo(() => ({
    conciliados: transactions.filter(t => t.status === 'conciliado').length,
    aCriar: transactions.filter(t => t.status === 'criar').length,
    pendentes: transactions.filter(t => t.status === 'pendente').length
  }), [transactions]);

  // --- Render ---

  return (
    <div className="min-h-screen bg-slate-50/50 p-6 lg:p-10">
      <div className="space-y-8">
        
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to={createPageUrl('meus-lancamentos')}>
              <Button variant="ghost" size="icon" className="h-10 w-10 rounded-full hover:bg-slate-200/50">
                <ArrowLeft className="w-5 h-5 text-slate-600" />
              </Button>
            </Link>
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900">Importação OFX</h1>
              <p className="text-slate-500 mt-1">Concilie seu extrato bancário de forma inteligente</p>
            </div>
          </div>
          
          {step === 2 && (
             <Button variant="outline" onClick={handleReset} className="hidden sm:flex">
               Cancelar Importação
             </Button>
          )}
        </div>

        <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.div
              key="step1"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="max-w-2xl mx-auto mt-10"
            >
              <Card className="p-8 shadow-sm border-slate-200">
                <div className="space-y-6">
                  <div className="space-y-2">
                    <Label className="text-base font-semibold text-slate-800">1. Selecione a Conta</Label>
                    <Select value={contaId} onValueChange={setContaId}>
                      <SelectTrigger className="h-12 text-base bg-slate-50 border-slate-200 focus:ring-slate-400">
                        <SelectValue placeholder="Selecione a conta bancária..." />
                      </SelectTrigger>
                      <SelectContent>
                        {groupedContas.map((group) => (
                          <SelectGroup key={group.label}>
                            <SelectLabel>{group.label}</SelectLabel>
                            {group.items.map(c => (
                              <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                            ))}
                          </SelectGroup>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className={`space-y-2 transition-opacity duration-300 ${!contaId ? 'opacity-50 pointer-events-none' : ''}`}>
                    <Label className="text-base font-semibold text-slate-800">2. Envie o arquivo OFX</Label>
                    <div 
                      onClick={() => contaId && fileInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-300 rounded-xl p-10 text-center hover:border-slate-800 hover:bg-slate-50 transition-all cursor-pointer group"
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".ofx,.OFX"
                        className="hidden"
                        onChange={handleFileChange}
                      />
                      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
                        <UploadCloud className="w-8 h-8 text-slate-500 group-hover:text-slate-800" />
                      </div>
                      <h3 className="text-lg font-medium text-slate-700">Clique para selecionar</h3>
                      <p className="text-sm text-slate-400 mt-2">Suporta arquivos .OFX de qualquer banco</p>
                    </div>
                  </div>
                </div>
              </Card>

              <OFXImportHistory empresaId={empresaId} contas={contas} />
            </motion.div>
          ) : (
            <motion.div
              key="step2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6"
            >
              {/* Summary Bar */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8">
                   <OFXSummary ofxData={ofxData} fileName={fileName} />
                </div>
                
                <div className="lg:col-span-4 flex flex-col justify-between space-y-4">
                   <Card className="p-4 border-slate-200 h-full flex flex-col justify-center">
                      <div className="flex justify-between items-center mb-4">
                         <span className="text-sm font-medium text-slate-500">Resumo da Importação</span>
                         <span className="text-xs px-2 py-1 bg-slate-100 rounded-full text-slate-600">{transactions.length} total</span>
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="flex items-center gap-2 text-sm text-emerald-700">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Conciliados
                          </span>
                          <span className="font-bold text-emerald-700">{summary.conciliados}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="flex items-center gap-2 text-sm text-blue-700">
                            <span className="w-2 h-2 rounded-full bg-blue-500" /> Novos
                          </span>
                          <span className="font-bold text-blue-700">{summary.aCriar}</span>
                        </div>
                        {summary.pendentes > 0 && (
                          <div className="flex justify-between items-center">
                            <span className="flex items-center gap-2 text-sm text-amber-700">
                              <span className="w-2 h-2 rounded-full bg-amber-500" /> Pendentes
                            </span>
                            <span className="font-bold text-amber-700">{summary.pendentes}</span>
                          </div>
                        )}
                      </div>
                      
                      <Button 
                        onClick={handleProcessar} 
                        disabled={isProcessing}
                        className="w-full mt-6 bg-slate-900 hover:bg-slate-800 text-white shadow-lg shadow-slate-900/10"
                        size="lg"
                      >
                        {isProcessing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />}
                        Confirmar Importação
                      </Button>
                   </Card>
                </div>
              </div>

              {/* Toolbar & Bulk Actions */}
              <div className="sticky top-4 z-20 bg-white/80 backdrop-blur-md border border-slate-200 shadow-sm rounded-xl p-4">
                <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                   <div className="flex items-center gap-2 text-sm text-slate-600">
                      <span className="font-medium">Conta Destino:</span>
                      <Select value={contaId} onValueChange={setContaId}>
                        <SelectTrigger className="h-8 w-[200px] bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                           {groupedContas.map((group) => (
                             <SelectGroup key={group.label}>
                               <SelectLabel>{group.label}</SelectLabel>
                               {group.items.map(c => (
                                 <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                               ))}
                             </SelectGroup>
                           ))}
                        </SelectContent>
                      </Select>
                   </div>
                   
                   {selectedIds.length > 0 && (
                     <OFXBulkEditBar
                        selectedCount={selectedIds.length}
                        categories={categories}
                        costCenters={costCenters}
                        contacts={contacts}
                        onApplyBulk={(updates) => {
                           setTransactions(prev => prev.map(t => selectedIds.includes(t.id) ? { ...t, ...updates } : t));
                           toast.success('Alterações aplicadas em massa');
                           setSelectedIds([]);
                        }}
                        onBulkSetStatus={(status) => {
                           setTransactions(prev => prev.map(t => selectedIds.includes(t.id) ? { ...t, status } : t));
                           setSelectedIds([]);
                        }}
                        onClearSelection={() => setSelectedIds([])}
                     />
                   )}
                </div>
              </div>

              {/* Table */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <OFXConciliationTable 
                  transactions={transactions}
                  onChangeStatus={handleChangeStatus}
                  onUpdateTransaction={handleUpdateTransaction}
                  selectedIds={selectedIds}
                  onToggleSelect={toggleSelect}
                  onToggleSelectAll={toggleSelectAll}
                  categories={categories}
                  costCenters={costCenters}
                  contacts={contacts}
                  onCreateRule={(trn) => { 
                    setRuleTransaction(trn); 
                    setEditingRule(trn.appliedRule || null);
                    setRuleDialogOpen(true); 
                  }}
                  empresaId={empresaId}
                  onCategoriaCreated={() => queryClient.invalidateQueries({ queryKey: ['categorias', empresaId] })}
                  onContatoCreated={() => queryClient.invalidateQueries({ queryKey: ['contatos', empresaId] })}
                />
              </div>

            </motion.div>
          )}
        </AnimatePresence>

        <OFXCreateRuleDialog
            open={ruleDialogOpen}
            onOpenChange={setRuleDialogOpen}
            transaction={ruleTransaction}
            existingRule={editingRule}
            empresaId={empresaId}
            contaId={contaId}
            categories={categories}
            costCenters={costCenters}
            contacts={contacts}
            contas={contas}
            onRuleSaved={(ruleData) => {
              const ruleDesc = (ruleData.padrao || '').toUpperCase();
              const ruleMemo = (ruleData.campo_memo || '').toUpperCase();
              if (!ruleDesc) return;

              const normalize = (s) => (s || '').trim().toUpperCase().replace(/\s+/g, ' ');
              setTransactions(prev => prev.map(trn => {
                if (trn.status !== 'criar') return trn;
                if (ruleData.conta_id && ruleData.conta_id !== contaId) return trn;
                
                const trnAllText = `${normalize(trn.name)} ${normalize(trn.memo)} ${normalize(trn.fitId)}`.trim();
                const memoFitId = `${normalize(trn.memo)} ${normalize(trn.fitId)}`.trim();

                const descMatch = trnAllText.includes(normalize(ruleDesc));
                const memoMatch = !ruleMemo || memoFitId.includes(normalize(ruleMemo));

                if (descMatch && memoMatch) {
                  return {
                    ...trn,
                    categoria_id: ruleData.categoria_id || trn.categoria_id,
                    centro_custo_id: ruleData.centro_custo_id || trn.centro_custo_id,
                    contato_id: ruleData.contato_id || trn.contato_id,
                  };
                }
                return trn;
              }));
              toast.success(editingRule ? 'Regra atualizada e re-aplicada!' : 'Regra criada e aplicada!');
              setEditingRule(null);
            }}
          />

      </div>
    </div>
  );
}