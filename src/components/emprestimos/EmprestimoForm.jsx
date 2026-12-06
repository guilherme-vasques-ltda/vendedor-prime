import React, { useState, useEffect } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Calculator, Download, Upload, Plus, Trash2, Check, ChevronsUpDown } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from "@/lib/utils";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { addMonths, format, parseISO } from 'date-fns';
import * as XLSX from 'xlsx';
import { ajustarParaDiaUtil } from '@/components/utils/diasUteis';
import ImportMapperDialog from '@/components/emprestimos/ImportMapperDialog';
import { TIPO_CONTA_LABELS } from '@/utils/financeConstants';

const formatBRL = (value) => {
  if (value === '' || value === null || value === undefined) return '';
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

const parseBRL = (formatted) => {
  if (!formatted) return '';
  const cleaned = formatted.replace(/[R$\s.]/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) ? '' : num;
};

function CurrencyInput({ value, onChange, placeholder, ...props }) {
  const [localValue, setLocalValue] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = React.useRef(null);

  // Format number to BR display: 1234.56 -> "1.234,56"
  const numberToBRDisplay = (num) => {
    if (num === '' || num === null || num === undefined) return '';
    return Number(num).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  useEffect(() => {
    if (!isFocused) {
      setLocalValue(value ? numberToBRDisplay(value) : '');
    }
  }, [value, isFocused]);

  const parseLocalToNumber = (str) => {
    if (!str) return 0;
    // BR format: dots are thousands, comma is decimal
    const cleaned = str.replace(/\./g, '').replace(',', '.');
    const num = parseFloat(cleaned);
    return isNaN(num) ? 0 : num;
  };

  return (
    <Input
      {...props}
      ref={inputRef}
      inputMode="decimal"
      value={isFocused ? localValue : (value ? formatBRL(value) : '')}
      placeholder={placeholder || "0,00"}
      onChange={e => {
        // Allow digits, dots (thousands), and comma (decimal)
        const raw = e.target.value.replace(/[^0-9.,]/g, '');
        setLocalValue(raw);
      }}
      onFocus={() => {
        setIsFocused(true);
        // Show editable BR format (e.g. "1.234,56") not the R$ version
        setLocalValue(value ? numberToBRDisplay(value) : '');
      }}
      onBlur={() => {
        setIsFocused(false);
        const num = parseLocalToNumber(localValue);
        onChange(num || '');
      }}
    />
  );
}

export default function EmprestimoForm({ open, onClose }) {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("geral");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    numero_titulo: '',
    descricao: '',
    instituicao_financeira_id: '',
    valor_principal: '',
    data_contratacao: new Date().toISOString().split('T')[0],
    conta_id: '',
    numero_parcelas: '',
    valor_parcela: '',
    data_primeira_parcela: '',
    categoria_parcelas_id: '',
    carencia_meses: '0',
    taxa_juros_mensal: '0',
    sistema_amortizacao: 'MANUAL',
    indicador_tipo: 'prefixado',
    indicador_descricao: ''
  });

  const [parcelas, setParcelas] = useState([]);
  const [importMapper, setImportMapper] = useState(null); // { rawData, textData, fileColumns }

  useEffect(() => {
    if (open) {
      setFormData({
        numero_titulo: '',
        descricao: '',
        instituicao_financeira_id: '',
        valor_principal: '',
        data_contratacao: new Date().toISOString().split('T')[0],
        conta_id: '',
        numero_parcelas: '',
        valor_parcela: '',
        data_primeira_parcela: '',
        categoria_parcelas_id: '',
        carencia_meses: '0',
        taxa_juros_mensal: '0',
        sistema_amortizacao: 'MANUAL',
        indicador_tipo: 'prefixado',
        indicador_descricao: ''
      });
      setParcelas([]);
      setActiveTab('geral');
      setIsSubmitting(false);
      setImportMapper(null);
    }
  }, [open]);

  // Fetch Data Dependencies
  const { data: accounts = [] } = useQuery({
    queryKey: ['contas', empresaSelecionada?.id],
    queryFn: () => base44.entities.Conta.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const { data: banks = [] } = useQuery({
    queryKey: ['bancos', empresaSelecionada?.id],
    queryFn: () => base44.entities.Banco.list(),
    enabled: !!empresaSelecionada
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const { data: feriadosCustom = [] } = useQuery({
    queryKey: ['feriados', empresaSelecionada?.id],
    queryFn: () => base44.entities.Feriado.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const accountTypeLabels = TIPO_CONTA_LABELS;

  const calculatePMT = (rate, nper, pv) => {
    if (rate === 0) return pv / nper;
    return (pv * rate) / (1 - Math.pow(1 + rate, -nper));
  };

  const handleGerarParcelas = () => {
    const principal = Number(formData.valor_principal);
    const totalParcelas = Number(formData.numero_parcelas);
    const taxa = Number(formData.taxa_juros_mensal) / 100;
    const carencia = Number(formData.carencia_meses) || 0;
    const nAmortizacao = totalParcelas - carencia;
    const sistema = formData.sistema_amortizacao;
    const firstDateStr = formData.data_primeira_parcela;

    if (!principal || !totalParcelas || !firstDateStr) {
      toast.error("Preencha Valor Principal, Nº Parcelas e Data da 1ª Parcela");
      return;
    }

    if (carencia >= totalParcelas) {
      toast.error("A carência deve ser menor que o nº total de parcelas.");
      return;
    }

    let newParcelas = [];
    let saldoDevedor = principal;
    let currentDate = parseISO(firstDateStr);
    
    // Grace Period (Interest Only)
    for (let i = 0; i < carencia; i++) {
        const juros = saldoDevedor * taxa;
        newParcelas.push({
            numero: i + 1,
            data_vencimento: format(currentDate, 'yyyy-MM-dd'),
            valor_amortizacao: 0,
            valor_juros: Number(juros.toFixed(2)),
            valor: Number(juros.toFixed(2)),
            tipo: 'carencia'
        });
        currentDate = addMonths(currentDate, 1);
    }

    // Amortization Period (totalParcelas - carencia)
    if (sistema === 'PRICE') {
        const pmt = calculatePMT(taxa, nAmortizacao, saldoDevedor);
        for (let i = 0; i < nAmortizacao; i++) {
            const juros = saldoDevedor * taxa;
            const amortizacao = pmt - juros;
            saldoDevedor -= amortizacao;
            
            newParcelas.push({
                numero: carencia + i + 1,
                data_vencimento: format(currentDate, 'yyyy-MM-dd'),
                valor_amortizacao: Number(amortizacao.toFixed(2)),
                valor_juros: Number(juros.toFixed(2)),
                valor: Number(pmt.toFixed(2)),
                tipo: 'amortizacao'
            });
            currentDate = addMonths(currentDate, 1);
        }
    } else if (sistema === 'SAC') {
        const amortizacaoFixa = saldoDevedor / nAmortizacao;
        for (let i = 0; i < nAmortizacao; i++) {
            const juros = saldoDevedor * taxa;
            const parcela = amortizacaoFixa + juros;
            saldoDevedor -= amortizacaoFixa;

            newParcelas.push({
                numero: carencia + i + 1,
                data_vencimento: format(currentDate, 'yyyy-MM-dd'),
                valor_amortizacao: Number(amortizacaoFixa.toFixed(2)),
                valor_juros: Number(juros.toFixed(2)),
                valor: Number(parcela.toFixed(2)),
                tipo: 'amortizacao'
            });
            currentDate = addMonths(currentDate, 1);
        }
    } else { // MANUAL
        const valorParcela = Number(formData.valor_parcela) || (principal / nAmortizacao);
        for (let i = 0; i < nAmortizacao; i++) {
             newParcelas.push({
                numero: carencia + i + 1,
                data_vencimento: format(currentDate, 'yyyy-MM-dd'),
                valor_amortizacao: 0,
                valor_juros: 0,
                valor: Number(valorParcela.toFixed(2)),
                tipo: 'amortizacao'
            });
            currentDate = addMonths(currentDate, 1);
        }
    }

    // Ajustar vencimentos para dias úteis
    const adjustedParcelas = newParcelas.map(p => ({
      ...p,
      data_vencimento: ajustarParaDiaUtil(p.data_vencimento, feriadosCustom)
    }));

    setParcelas(adjustedParcelas);
    toast.success(`${adjustedParcelas.length} parcelas geradas (vencimentos ajustados para dias úteis)!`);
  };

  const handleExport = () => {
    const ws = XLSX.utils.json_to_sheet(parcelas.map(p => ({
        "Número": p.numero,
        "Vencimento": p.data_vencimento,
        "Amortização": p.valor_amortizacao,
        "Juros": p.valor_juros,
        "Total": p.valor
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Parcelas");
    XLSX.writeFile(wb, "parcelas_emprestimo.xlsx");
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary', cellDates: false, raw: true });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawData = XLSX.utils.sheet_to_json(ws, { raw: true });
        const textData = XLSX.utils.sheet_to_json(ws, { raw: false });
        const fileColumns = rawData.length > 0 ? Object.keys(rawData[0]) : [];
        setImportMapper({ rawData, textData, fileColumns });
    };
    reader.readAsBinaryString(file);
    e.target.value = '';
  };

  const handleImportConfirm = (parsedParcelas) => {
    setParcelas(parsedParcelas);
    setImportMapper(null);
    toast.success(`${parsedParcelas.length} parcelas importadas com sucesso!`);
  };

  const updateParcela = (index, field, value) => {
    const newParcelas = [...parcelas];
    if (field === 'data_vencimento') {
      newParcelas[index] = { ...newParcelas[index], [field]: value };
    } else {
      newParcelas[index] = { ...newParcelas[index], [field]: Number(value) || 0 };
      if (field === 'valor_amortizacao' || field === 'valor_juros') {
        const a = field === 'valor_amortizacao' ? Number(value) || 0 : Number(newParcelas[index].valor_amortizacao || 0);
        const j = field === 'valor_juros' ? Number(value) || 0 : Number(newParcelas[index].valor_juros || 0);
        newParcelas[index].valor = Number((a + j).toFixed(2));
      }
    }
    setParcelas(newParcelas);
  };

  const handleAddParcela = () => {
    const lastParcela = parcelas[parcelas.length - 1];
    const nextNumero = parcelas.length > 0 ? (lastParcela.numero || parcelas.length) + 1 : 1;
    let nextDate = '';
    if (lastParcela?.data_vencimento) {
      nextDate = format(addMonths(parseISO(lastParcela.data_vencimento), 1), 'yyyy-MM-dd');
    }
    setParcelas([...parcelas, {
      numero: nextNumero,
      data_vencimento: nextDate,
      valor_amortizacao: 0,
      valor_juros: 0,
      valor: 0,
      tipo: 'manual'
    }]);
  };

  const handleDownloadModelo = () => {
    const modelo = [
      { "Número": 1, "Vencimento": "2026-03-15", "Amortização": 1000, "Juros": 200, "Total": 1200 },
      { "Número": 2, "Vencimento": "2026-04-15", "Amortização": 1000, "Juros": 180, "Total": 1180 },
    ];
    const ws = XLSX.utils.json_to_sheet(modelo);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Parcelas");
    XLSX.writeFile(wb, "modelo_parcelas_emprestimo.xlsx");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (parcelas.length === 0) {
        toast.error("Gere as parcelas antes de salvar.");
        return;
    }

    setIsSubmitting(true);
    try {
      await base44.functions.invoke('manageEmprestimos', {
        action: 'create',
        payload: {
          ...formData,
          empresa_id: empresaSelecionada.id,
          parcelas_customizadas: parcelas
        }
      });
      toast.success('Simulação de empréstimo salva! Aprove para gerar o financeiro.');
      queryClient.invalidateQueries(['emprestimos']);
      onClose();
    } catch (error) {
      console.error(error);
      toast.error('Erro ao cadastrar empréstimo');
    } finally {
      setIsSubmitting(false);
    }
  };

  const totals = parcelas.reduce((acc, curr) => ({
      amortizacao: acc.amortizacao + (curr.valor_amortizacao || 0),
      juros: acc.juros + (curr.valor_juros || 0),
      total: acc.total + (curr.valor || 0)
  }), { amortizacao: 0, juros: 0, total: 0 });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[95vh] overflow-y-auto flex flex-col rounded-xl p-0">
        <div className="px-6 pt-6 pb-4 border-b">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold">Novo Empréstimo</DialogTitle>
            <p className="text-sm text-slate-500 mt-1">Preencha os dados do empréstimo</p>
          </DialogHeader>

          <div className="flex items-center gap-3 mt-5">
            <button
              type="button"
              onClick={() => setActiveTab("geral")}
              className={cn(
                "flex items-center gap-2.5 px-4 py-2 rounded-lg text-sm font-medium transition-all",
                activeTab === "geral"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
              )}
            >
              <span className={cn(
                "flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold",
                activeTab === "geral" ? "bg-white text-slate-900" : "bg-slate-300 text-slate-600"
              )}>1</span>
              Dados Gerais
            </button>
            <div className="flex-1 h-px bg-slate-200" />
            <button
              type="button"
              onClick={() => setActiveTab("parcelas")}
              className={cn(
                "flex items-center gap-2.5 px-4 py-2 rounded-lg text-sm font-medium transition-all",
                activeTab === "parcelas"
                  ? "bg-slate-900 text-white shadow-sm"
                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
              )}
            >
              <span className={cn(
                "flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold",
                activeTab === "parcelas" ? "bg-white text-slate-900" : "bg-slate-300 text-slate-600"
              )}>2</span>
              Parcelas {parcelas.length > 0 && <span className="ml-1 text-xs opacity-70">({parcelas.length})</span>}
            </button>
          </div>
        </div>

        {activeTab === "geral" && (
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <div className="space-y-6">

              <div>
                <div className="pb-2 mb-4 border-b border-slate-100">
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Identificação</span>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Número do Título</Label>
                    <Input
                      value={formData.numero_titulo}
                      onChange={e => setFormData({...formData, numero_titulo: e.target.value})}
                      placeholder="Ex: 001/2026"
                    />
                  </div>
                  <div className="space-y-1.5 col-span-2">
                    <Label className="text-sm font-medium">Descrição do Empréstimo</Label>
                    <Input
                      value={formData.descricao}
                      onChange={e => setFormData({...formData, descricao: e.target.value})}
                      placeholder="Ex: Capital de Giro"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 mt-4">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Instituição Financeira</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            className={cn(
                              "w-full justify-between pl-3 text-left font-normal h-10",
                              !formData.instituicao_financeira_id && "text-muted-foreground"
                            )}
                          >
                            {formData.instituicao_financeira_id
                              ? banks.find((b) => b.id === formData.instituicao_financeira_id)?.nome
                              : "Selecione..."}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[400px] p-0" align="start">
                          <Command>
                            <CommandInput placeholder="Buscar banco..." />
                            <CommandList>
                              <CommandEmpty>Nenhum banco encontrado.</CommandEmpty>
                              <CommandGroup>
                                {banks.map((b) => (
                                  <CommandItem
                                    value={b.nome}
                                    key={b.id}
                                    onSelect={() => {
                                      setFormData({...formData, instituicao_financeira_id: b.id})
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4",
                                        b.id === formData.instituicao_financeira_id ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    {b.nome}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Conta de Crédito</Label>
                      <Select
                        value={formData.conta_id}
                        onValueChange={v => setFormData({...formData, conta_id: v})}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Onde entrou o dinheiro?" />
                        </SelectTrigger>
                        <SelectContent>
                          {accounts.map(c => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.nome} <span className="text-muted-foreground text-xs ml-1">({accountTypeLabels[c.tipo] || c.tipo})</span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

              <div>
                <div className="pb-2 mb-4 border-b border-slate-100">
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Valores e Datas</span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Valor Principal (R$)</Label>
                    <CurrencyInput
                      value={formData.valor_principal}
                      onChange={v => setFormData({...formData, valor_principal: v})}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Data Contratação</Label>
                    <Input
                      type="date"
                      value={formData.data_contratacao}
                      onChange={e => setFormData({...formData, data_contratacao: e.target.value})}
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
                    <Label className="text-sm font-medium">Sistema de Amortização</Label>
                    <Select
                      value={formData.sistema_amortizacao}
                      onValueChange={v => setFormData({...formData, sistema_amortizacao: v})}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MANUAL">Manual / Simples</SelectItem>
                        <SelectItem value="PRICE">Tabela PRICE (Parcelas Fixas)</SelectItem>
                        <SelectItem value="SAC">Tabela SAC (Amortização Constante)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Taxa de Juros Mensal (%)</Label>
                    <Input
                      type="number" step="0.0001"
                      value={formData.taxa_juros_mensal}
                      onChange={e => setFormData({...formData, taxa_juros_mensal: e.target.value})}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Indicador / Indexador</Label>
                    <Select
                      value={formData.indicador_tipo}
                      onValueChange={v => setFormData({...formData, indicador_tipo: v, indicador_descricao: v !== 'outro' ? '' : formData.indicador_descricao})}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="prefixado">Prefixado</SelectItem>
                        <SelectItem value="selic">Selic</SelectItem>
                        <SelectItem value="ipca">IPCA</SelectItem>
                        <SelectItem value="cdi">CDI</SelectItem>
                        <SelectItem value="outro">Outro</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {formData.indicador_tipo === 'outro' && (
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Qual indicador?</Label>
                      <Input
                        value={formData.indicador_descricao}
                        onChange={e => setFormData({...formData, indicador_descricao: e.target.value})}
                        placeholder="Ex: TJLP, TR, IGP-M..."
                      />
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div className="pb-2 mb-4 border-b border-slate-100">
                  <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Parcelas</span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Nº Total de Parcelas</Label>
                    <Input
                      type="number"
                      value={formData.numero_parcelas}
                      onChange={e => setFormData({...formData, numero_parcelas: e.target.value})}
                    />
                    <p className="text-[10px] text-muted-foreground">Inclui parcelas de carência + amortização.</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Carência (Meses)</Label>
                    <Input
                      type="number"
                      value={formData.carencia_meses}
                      onChange={e => setFormData({...formData, carencia_meses: e.target.value})}
                      placeholder="Ex: 0"
                    />
                    <p className="text-[10px] text-muted-foreground">Meses pagando apenas juros antes da amortização.</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Valor Parcela Estimado (R$)</Label>
                    <CurrencyInput
                      value={formData.valor_parcela}
                      onChange={v => setFormData({...formData, valor_parcela: v})}
                      placeholder="Opcional se usar cálculo auto"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium">Vencimento 1ª Parcela</Label>
                    <Input
                      type="date"
                      value={formData.data_primeira_parcela}
                      onChange={e => setFormData({...formData, data_primeira_parcela: e.target.value})}
                    />
                  </div>
                  <div className="col-span-2 space-y-1.5 flex flex-col">
                    <Label className="text-sm font-medium">Categoria das Parcelas</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          className={cn(
                            "w-full justify-between pl-3 text-left font-normal",
                            !formData.categoria_parcelas_id && "text-muted-foreground"
                          )}
                        >
                          {formData.categoria_parcelas_id
                            ? categories.find((c) => c.id === formData.categoria_parcelas_id)?.nome
                            : "Selecione..."}
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[400px] p-0" align="start">
                        <Command>
                          <CommandInput placeholder="Buscar categoria..." />
                          <CommandList>
                            <CommandEmpty>Nenhuma categoria encontrada.</CommandEmpty>
                            <CommandGroup>
                              {categories.map((c) => (
                                <CommandItem
                                  value={c.nome}
                                  key={c.id}
                                  onSelect={() => {
                                    setFormData({...formData, categoria_parcelas_id: c.id})
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4",
                                      c.id === formData.categoria_parcelas_id ? "opacity-100" : "opacity-0"
                                    )}
                                  />
                                  {c.nome}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-6">
                <Button onClick={() => setActiveTab("parcelas")} className="px-6">
                  Próximo <Calculator className="ml-2 w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "parcelas" && (
          <div className="flex-1 flex flex-col min-h-0 px-6 py-5">
            <div className="grid grid-cols-3 gap-4 mb-5">
              <div className="rounded-xl bg-blue-50 border border-blue-100 p-4">
                <p className="text-xs uppercase tracking-wider text-blue-400 font-semibold mb-1">Amortização</p>
                <p className="text-lg font-bold text-blue-700 font-mono">{formatBRL(totals.amortizacao)}</p>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-100 p-4">
                <p className="text-xs uppercase tracking-wider text-amber-400 font-semibold mb-1">Juros</p>
                <p className="text-lg font-bold text-amber-700 font-mono">{formatBRL(totals.juros)}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4">
                <p className="text-xs uppercase tracking-wider text-emerald-400 font-semibold mb-1">Total</p>
                <p className="text-lg font-bold text-emerald-700 font-mono">{formatBRL(totals.total)}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 mb-4 flex-wrap">
              <Button variant="outline" size="sm" onClick={handleGerarParcelas} className="h-8">
                <Calculator className="w-3.5 h-3.5 mr-2" /> Gerar / Recalcular
              </Button>
              <Button variant="outline" size="sm" onClick={handleAddParcela} className="h-8">
                <Plus className="w-3.5 h-3.5 mr-2" /> Adicionar Parcela
              </Button>
              <div className="flex-1" />
              <Button variant="outline" size="sm" onClick={handleExport} disabled={parcelas.length === 0} className="h-8">
                <Download className="w-3.5 h-3.5 mr-2" /> Exportar
              </Button>
              <Button variant="outline" size="sm" onClick={handleDownloadModelo} className="h-8">
                <Download className="w-3.5 h-3.5 mr-2" /> Modelo
              </Button>
              <div className="relative">
                <input type="file" onChange={handleImport} className="absolute inset-0 opacity-0 cursor-pointer" accept=".xlsx, .xls, .csv" />
                <Button variant="outline" size="sm" className="h-8">
                  <Upload className="w-3.5 h-3.5 mr-2" /> Importar
                </Button>
              </div>
            </div>

            <div className="border rounded-xl flex-1 overflow-auto min-h-[300px]">
              <Table>
                <TableHeader className="sticky top-0 bg-white z-10 shadow-sm">
                  <TableRow>
                    <TableHead className="w-[60px] text-center">#</TableHead>
                    <TableHead className="w-[150px]">Vencimento</TableHead>
                    <TableHead>Amortização</TableHead>
                    <TableHead>Juros</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parcelas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center h-32 text-muted-foreground">
                        Nenhuma parcela. Clique em "Adicionar Parcela", "Gerar" ou importe uma planilha.
                      </TableCell>
                    </TableRow>
                  ) : (
                    parcelas.map((p, idx) => (
                      <TableRow key={idx}>
                        <TableCell className="text-center font-medium text-slate-500">{p.numero}</TableCell>
                        <TableCell>
                          <Input
                            type="date"
                            value={p.data_vencimento}
                            onChange={e => updateParcela(idx, 'data_vencimento', e.target.value)}
                            className="h-8 w-full"
                          />
                        </TableCell>
                        <TableCell>
                          <CurrencyInput
                            value={p.valor_amortizacao}
                            onChange={v => updateParcela(idx, 'valor_amortizacao', v)}
                            className="h-8 w-full"
                          />
                        </TableCell>
                        <TableCell>
                          <CurrencyInput
                            value={p.valor_juros}
                            onChange={v => updateParcela(idx, 'valor_juros', v)}
                            className="h-8 w-full"
                          />
                        </TableCell>
                        <TableCell>
                          <CurrencyInput
                            value={p.valor}
                            onChange={v => updateParcela(idx, 'valor', v)}
                            className="h-8 w-full font-bold"
                          />
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-700"
                            onClick={() => {
                              const newP = [...parcelas];
                              newP.splice(idx, 1);
                              setParcelas(newP);
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="flex justify-between items-center pt-5 border-t mt-5">
              <Button variant="outline" onClick={() => setActiveTab("geral")}>Voltar</Button>
              <div className="flex items-center gap-2">
                <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancelar</Button>
                <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-emerald-600 hover:bg-emerald-700 px-6">
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Salvar Empréstimo
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>

      {importMapper && (
        <ImportMapperDialog
          open={!!importMapper}
          onClose={() => setImportMapper(null)}
          rawData={importMapper.rawData}
          textData={importMapper.textData}
          fileColumns={importMapper.fileColumns}
          onConfirm={handleImportConfirm}
        />
      )}
    </Dialog>
  );
}