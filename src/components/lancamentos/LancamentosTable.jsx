import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { format, startOfMonth, endOfMonth, subMonths, addMonths, startOfYear, endOfYear, startOfWeek, endOfWeek, addDays, startOfDay, endOfDay } from 'date-fns';
import { Filter, Pencil, Trash2, CheckCircle2, MoreVertical, FileText, Calendar as CalendarIcon, ChevronDown, AlertCircle, Clock, DollarSign, X, Eye } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { formatCurrency } from '@/lib/formatters';

const PAGE_SIZE = 50;

const MONTHS = [
  { value: '0', label: 'Janeiro' }, { value: '1', label: 'Fevereiro' }, { value: '2', label: 'Março' },
  { value: '3', label: 'Abril' }, { value: '4', label: 'Maio' }, { value: '5', label: 'Junho' },
  { value: '6', label: 'Julho' }, { value: '7', label: 'Agosto' }, { value: '8', label: 'Setembro' },
  { value: '9', label: 'Outubro' }, { value: '10', label: 'Novembro' }, { value: '11', label: 'Dezembro' }
];

function getYearRange() {
  const current = new Date().getFullYear();
  const years = [];
  for (let y = current - 3; y <= current + 2; y++) years.push(y);
  return years;
}

export default function LancamentosTable({
  data,
  onEdit,
  onDelete,
  onBulkPay,
  onBulkDelete,
  onBulkEdit,
  filters,
  setFilters,
  categories = [],
  accounts = [],
  costCenters = [],
  pageKey = 'default',
  showSummary = true
}) {
  const safeAccounts = Array.isArray(accounts) ? accounts : [];
  const safeCategories = Array.isArray(categories) ? categories : [];
  const safeCostCenters = Array.isArray(costCenters) ? costCenters : [];

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkCategoria, setBulkCategoria] = useState('__nao_alterar__');
  const [bulkConta, setBulkConta] = useState('__nao_alterar__');
  const [bulkCentroCusto, setBulkCentroCusto] = useState('__nao_alterar__');
  const [catSearch, setCatSearch] = useState('');
  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const [localStartDate, setLocalStartDate] = useState(filters.startDate || '');
  const [localEndDate, setLocalEndDate] = useState(filters.endDate || '');
  const [localDescricao, setLocalDescricao] = useState(filters.descricao || '');
  const dateDebounceRef = useRef(null);
  const descDebounceRef = useRef(null);

  useEffect(() => {
    setLocalStartDate(filters.startDate || '');
    setLocalEndDate(filters.endDate || '');
  }, [filters.startDate, filters.endDate]);

  useEffect(() => {
    setLocalDescricao(filters.descricao || '');
  }, [filters.descricao]);

  useEffect(() => {
    return () => {
      if (dateDebounceRef.current) clearTimeout(dateDebounceRef.current);
      if (descDebounceRef.current) clearTimeout(descDebounceRef.current);
    };
  }, []);

  const handleDateChange = (field, value) => {
    if (field === 'startDate') setLocalStartDate(value);
    else setLocalEndDate(value);
    if (dateDebounceRef.current) clearTimeout(dateDebounceRef.current);
    dateDebounceRef.current = setTimeout(() => {
      setFilters(prev => ({ ...prev, [field]: value }));
    }, 1200);
  };

  const handleDescricaoChange = (value) => {
    setLocalDescricao(value);
    if (descDebounceRef.current) clearTimeout(descDebounceRef.current);
    descDebounceRef.current = setTimeout(() => {
      setFilters(prev => ({ ...prev, descricao: value }));
    }, 400);
  };

  const totalItems = data.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedData = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return data.slice(start, start + PAGE_SIZE);
  }, [data, safePage]);

  React.useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
  }, [filters, data.length]);

  const childCategories = useMemo(() => {
    const catMap = {};
    safeCategories.forEach(c => { catMap[c.id] = c; });
    return safeCategories
      .filter(c => c.parent_id)
      .map(c => {
        const parent = catMap[c.parent_id];
        return { ...c, displayName: parent ? `${parent.nome} → ${c.nome}` : c.nome };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR'));
  }, [safeCategories]);

  const filteredChildCategories = useMemo(() => {
    if (!catSearch.trim()) return childCategories;
    const q = catSearch.toLowerCase();
    return childCategories.filter(c => c.displayName.toLowerCase().includes(q));
  }, [childCategories, catSearch]);

  const toggleSelectAll = (checked) => {
    if (checked) {
      setSelectedIds(paginatedData.map(item => item.id));
    } else {
      setSelectedIds([]);
    }
  };

  const toggleSelectOne = (id, checked) => {
    if (checked) {
      setSelectedIds(prev => [...prev, id]);
    } else {
      setSelectedIds(prev => prev.filter(item => item !== id));
    }
  };


  const setDateRange = (start, end) => {
    setFilters(prev => ({
      ...prev,
      startDate: format(start, 'yyyy-MM-dd'),
      endDate: format(end, 'yyyy-MM-dd')
    }));
  };

  const isRangeActive = (start, end) => {
    return filters.startDate === format(start, 'yyyy-MM-dd') && filters.endDate === format(end, 'yyyy-MM-dd');
  };

  const totalValue = data.reduce((s, i) => s + (parseFloat(i.valor) || 0), 0);
  const totalPago = data.filter(i => i.status === 'pago').reduce((s, i) => s + (parseFloat(i.valor) || 0), 0);
  const totalPendente = data.filter(i => i.status !== 'pago').reduce((s, i) => s + (parseFloat(i.valor) || 0), 0);

  const today = new Date();

  const [specialFilter, setSpecialFilter] = useState(() => {
    if (filters.startDate === null && filters.endDate === null) return 'ver_tudo';
    return null;
  });

  const isVerTudo = filters.startDate === null && filters.endDate === null;

  const applyQuickFilter = (type) => {
    if (specialFilter === type) {
      setSpecialFilter(null);
      setDateRange(startOfMonth(today), endOfMonth(today));
      setFilters(prev => ({ ...prev, status: 'all' }));
      return;
    }
    setSpecialFilter(type);
    if (type === 'hoje') {
      setDateRange(startOfDay(today), endOfDay(today));
      setFilters(prev => ({ ...prev, status: 'all' }));
    } else if (type === 'amanha') {
      const tomorrow = addDays(today, 1);
      setDateRange(startOfDay(tomorrow), endOfDay(tomorrow));
      setFilters(prev => ({ ...prev, status: 'all' }));
    } else if (type === 'semana') {
      const weekStart = startOfWeek(today, { weekStartsOn: 1 });
      const weekEnd = endOfWeek(today, { weekStartsOn: 1 });
      setDateRange(weekStart, weekEnd);
      setFilters(prev => ({ ...prev, status: 'all' }));
    } else if (type === 'atrasados') {
      setDateRange(new Date(2020, 0, 1), addDays(today, -1));
      setFilters(prev => ({ ...prev, status: 'pendente' }));
    } else if (type === 'ver_tudo') {
      setFilters(prev => ({ ...prev, startDate: null, endDate: null, status: 'all' }));
    } else {
      setSpecialFilter(null);
    }
  };

  const applyDatePreset = (type) => {
    setSpecialFilter(null);
    setFilters(prev => ({ ...prev, status: 'all' }));
    if (type === 'este_mes') setDateRange(startOfMonth(today), endOfMonth(today));
    else if (type === 'mes_passado') setDateRange(startOfMonth(subMonths(today, 1)), endOfMonth(subMonths(today, 1)));
    else if (type === 'proximo_mes') setDateRange(startOfMonth(addMonths(today, 1)), endOfMonth(addMonths(today, 1)));
    else if (type === 'este_ano') setDateRange(startOfYear(today), endOfYear(today));
  };

  const applyYearMonthFilter = (year, month) => {
    setSpecialFilter(null);
    setFilters(prev => ({ ...prev, status: 'all' }));
    if (month === 'all') {
      const date = new Date(year, 0, 1);
      setDateRange(startOfYear(date), endOfYear(date));
    } else {
      const date = new Date(year, parseInt(month), 1);
      setDateRange(startOfMonth(date), endOfMonth(date));
    }
  };

  const currentFilterYear = (filters.startDate && !isVerTudo) ? filters.startDate.substring(0, 4) : String(today.getFullYear());
  const currentFilterMonth = (() => {
    if (isVerTudo || !filters.startDate || !filters.endDate) return 'all';
    const startMonth = filters.startDate.substring(5, 7);
    const endMonth = filters.endDate.substring(5, 7);
    if (filters.startDate.substring(5) === '01-01' && filters.endDate.substring(5) === '12-31') return 'all';
    if (startMonth === endMonth && filters.startDate.substring(8) === '01') return String(parseInt(startMonth) - 1);
    return 'custom';
  })();

  const hasActiveFilters = filters.status !== 'all' || filters.conta_id !== 'all' || (filters.categoria_id && filters.categoria_id !== 'all') || (filters.centro_custo_id && filters.centro_custo_id !== 'all') || (filters.descricao && filters.descricao.trim()) || specialFilter || isVerTudo;

  const clearAllFilters = () => {
    setSpecialFilter(null);
    setFilters(prev => ({
      ...prev,
      startDate: format(startOfMonth(today), 'yyyy-MM-dd'),
      endDate: format(endOfMonth(today), 'yyyy-MM-dd'),
      status: 'all',
      conta_id: 'all',
      categoria_id: 'all',
      centro_custo_id: 'all',
      descricao: ''
    }));
  };

  return (
    <div className="space-y-4">
      {showSummary && (
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-lg border border-slate-200 p-3.5">
            <div className="flex items-center gap-2 text-slate-500 mb-1">
              <DollarSign className="w-3.5 h-3.5" />
              <span className="text-[10px] uppercase tracking-wide font-medium">Total</span>
            </div>
            <span className="text-lg font-semibold text-slate-900">{formatCurrency(totalValue)}</span>
          </div>
          <div className="bg-white rounded-lg border border-slate-200 p-3.5">
            <div className="flex items-center gap-2 text-emerald-600 mb-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="text-[10px] uppercase tracking-wide font-medium">Pago</span>
            </div>
            <span className="text-lg font-semibold text-emerald-600">{formatCurrency(totalPago)}</span>
          </div>
          <div className="bg-white rounded-lg border border-slate-200 p-3.5">
            <div className="flex items-center gap-2 text-amber-600 mb-1">
              <Clock className="w-3.5 h-3.5" />
              <span className="text-[10px] uppercase tracking-wide font-medium">Pendente</span>
            </div>
            <span className="text-lg font-semibold text-amber-600">{formatCurrency(totalPendente)}</span>
          </div>
        </div>
      )}

      <div className="bg-white p-1.5 rounded-lg border border-slate-200 flex flex-wrap items-center gap-1">
        <Button
          variant="ghost" size="sm"
          className={cn("h-8 text-xs", (specialFilter === 'ver_tudo' || isVerTudo) && "bg-slate-900 text-white hover:bg-slate-800 hover:text-white")}
          onClick={() => applyQuickFilter('ver_tudo')}
        >
          <Eye className="w-3 h-3 mr-1" /> Ver Tudo
        </Button>

        <div className="h-4 w-px bg-slate-200 mx-0.5" />

        <Button
          variant="ghost" size="sm"
          className={cn("h-8 text-xs", specialFilter === 'hoje' && "bg-slate-900 text-white hover:bg-slate-800 hover:text-white")}
          onClick={() => applyQuickFilter('hoje')}
        >
          Hoje
        </Button>
        <Button
          variant="ghost" size="sm"
          className={cn("h-8 text-xs", specialFilter === 'amanha' && "bg-slate-900 text-white hover:bg-slate-800 hover:text-white")}
          onClick={() => applyQuickFilter('amanha')}
        >
          Amanhã
        </Button>
        <Button
          variant="ghost" size="sm"
          className={cn("h-8 text-xs", specialFilter === 'semana' && "bg-slate-900 text-white hover:bg-slate-800 hover:text-white")}
          onClick={() => applyQuickFilter('semana')}
        >
          Essa Semana
        </Button>
        <Button
          variant="ghost" size="sm"
          className={cn("h-8 text-xs", specialFilter === 'atrasados' && "bg-red-600 text-white hover:bg-red-700 hover:text-white")}
          onClick={() => applyQuickFilter('atrasados')}
        >
          <AlertCircle className="w-3 h-3 mr-1" /> Atrasados
        </Button>

        <div className="h-4 w-px bg-slate-200 mx-0.5" />

        <Button
          variant="ghost" size="sm"
          className={cn("h-8 text-xs", !specialFilter && !isVerTudo && isRangeActive(startOfMonth(today), endOfMonth(today)) && "bg-slate-100 font-medium text-slate-900")}
          onClick={() => applyDatePreset('este_mes')}
        >
          Este Mês
        </Button>
        <Button
          variant="ghost" size="sm"
          className={cn("h-8 text-xs", !specialFilter && !isVerTudo && isRangeActive(startOfMonth(subMonths(today, 1)), endOfMonth(subMonths(today, 1))) && "bg-slate-100 font-medium text-slate-900")}
          onClick={() => applyDatePreset('mes_passado')}
        >
          Mês Passado
        </Button>
        <Button
          variant="ghost" size="sm"
          className={cn("h-8 text-xs", !specialFilter && !isVerTudo && isRangeActive(startOfMonth(addMonths(today, 1)), endOfMonth(addMonths(today, 1))) && "bg-slate-100 font-medium text-slate-900")}
          onClick={() => applyDatePreset('proximo_mes')}
        >
          Próximo Mês
        </Button>
        <Button
          variant="ghost" size="sm"
          className={cn("h-8 text-xs", !specialFilter && !isVerTudo && isRangeActive(startOfYear(today), endOfYear(today)) && "bg-slate-100 font-medium text-slate-900")}
          onClick={() => applyDatePreset('este_ano')}
        >
          Este Ano
        </Button>

        <div className="h-4 w-px bg-slate-200 mx-0.5" />

        <div className="flex items-center gap-1 bg-slate-50 rounded-md px-1">
          <CalendarIcon className="w-3.5 h-3.5 text-slate-400 ml-1" />
          <Select value={currentFilterYear} onValueChange={v => applyYearMonthFilter(parseInt(v), currentFilterMonth === 'custom' ? 'all' : currentFilterMonth)}>
            <SelectTrigger className="w-[75px] h-8 border-none bg-transparent focus:ring-0 text-xs font-medium">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {getYearRange().map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={currentFilterMonth === 'custom' ? 'all' : currentFilterMonth} onValueChange={v => applyYearMonthFilter(parseInt(currentFilterYear), v)}>
            <SelectTrigger className="w-[100px] h-8 border-none bg-transparent focus:ring-0 text-xs font-medium">
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Ano Inteiro</SelectItem>
              {MONTHS.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="h-4 w-px bg-slate-200 mx-0.5" />

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 text-xs gap-2 text-slate-600">
              <CalendarIcon className="w-3.5 h-3.5" />
              {filters.startDate && filters.endDate && !isVerTudo ? `${format(new Date(filters.startDate + 'T12:00:00'), 'dd/MM')} - ${format(new Date(filters.endDate + 'T12:00:00'), 'dd/MM')}` : 'Período'}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-4" align="start">
            <div className="flex flex-col gap-4">
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Selecionar Período</h4>
                <div className="flex items-center gap-2">
                  <Input
                    type="date"
                    className="h-8 text-xs"
                    value={localStartDate}
                    onChange={e => { setSpecialFilter(null); handleDateChange('startDate', e.target.value); }}
                  />
                  <span className="text-slate-400">-</span>
                  <Input
                    type="date"
                    className="h-8 text-xs"
                    value={localEndDate}
                    onChange={e => { setSpecialFilter(null); handleDateChange('endDate', e.target.value); }}
                  />
                </div>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        {hasActiveFilters && (
          <>
            <div className="h-4 w-px bg-slate-200 mx-0.5" />
            <Button
              variant="ghost" size="sm"
              className="h-8 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
              onClick={clearAllFilters}
            >
              <X className="w-3 h-3 mr-1" /> Limpar Filtros
            </Button>
          </>
        )}
      </div>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-lg border border-slate-200">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="gap-2">
                <Filter className="w-4 h-4" />
                Filtros
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-4">
              <div className="space-y-4">
                <h4 className="font-medium leading-none">Filtrar Lançamentos</h4>
                <div className="space-y-2">
                  <Label>Período (Vencimento)</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="date" value={localStartDate} onChange={e => handleDateChange('startDate', e.target.value)} />
                    <Input type="date" value={localEndDate} onChange={e => handleDateChange('endDate', e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Status</Label>
                  <Select value={filters.status} onValueChange={val => setFilters({ ...filters, status: val })}>
                    <SelectTrigger><SelectValue placeholder="Todos" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos</SelectItem>
                      <SelectItem value="pendente">Pendente</SelectItem>
                      <SelectItem value="pago">Pago</SelectItem>
                      <SelectItem value="atrasado">Atrasado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Conta</Label>
                  <Select value={filters.conta_id} onValueChange={val => setFilters({ ...filters, conta_id: val })}>
                    <SelectTrigger><SelectValue placeholder="Todas" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas</SelectItem>
                      {safeAccounts.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}{c.tipo ? ` (${c.tipo})` : ''}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <Button className="w-full" onClick={() => setFilters({ ...filters })}>Aplicar</Button>
              </div>
            </PopoverContent>
          </Popover>

          <Input placeholder="Descrição" value={localDescricao} onChange={e => handleDescricaoChange(e.target.value)} className="h-9 w-40 text-xs" />
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="h-9 w-44 text-xs justify-between font-normal">
                <span className="truncate">
                  {filters.categoria_id === '__none__'
                    ? 'Sem Categoria'
                    : filters.categoria_id && filters.categoria_id !== 'all'
                    ? (childCategories.find(c => c.id === filters.categoria_id)?.displayName || 'Categoria')
                    : 'Todas Categorias'}
                </span>
                <ChevronDown className="h-3 w-3 ml-1 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-2" align="start">
              <Input
                placeholder="Buscar categoria..."
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                className="h-8 text-xs mb-2"
                autoFocus
              />
              <div className="max-h-60 overflow-y-auto space-y-0.5">
                <button
                  className={cn("w-full text-left text-xs px-2 py-1.5 rounded hover:bg-slate-100", (!filters.categoria_id || filters.categoria_id === 'all') && "bg-slate-100 font-medium")}
                  onClick={() => { setFilters({ ...filters, categoria_id: 'all' }); setCatSearch(''); }}
                >
                  Todas Categorias
                </button>
                <button
                  className={cn("w-full text-left text-xs px-2 py-1.5 rounded hover:bg-slate-100 text-orange-600", filters.categoria_id === '__none__' && "bg-orange-50 font-medium")}
                  onClick={() => { setFilters({ ...filters, categoria_id: '__none__' }); setCatSearch(''); }}
                >
                  Sem Categoria
                </button>
                {filteredChildCategories.map(c => (
                  <button
                    key={c.id}
                    className={cn("w-full text-left text-xs px-2 py-1.5 rounded hover:bg-slate-100", filters.categoria_id === c.id && "bg-slate-100 font-medium")}
                    onClick={() => { setFilters({ ...filters, categoria_id: c.id }); setCatSearch(''); }}
                  >
                    {c.displayName}
                  </button>
                ))}
                {filteredChildCategories.length === 0 && catSearch && (
                  <p className="text-xs text-slate-400 px-2 py-2">Nenhuma categoria encontrada</p>
                )}
              </div>
            </PopoverContent>
          </Popover>
          <Select value={filters.conta_id || 'all'} onValueChange={val => setFilters({ ...filters, conta_id: val })}>
            <SelectTrigger className="h-9 w-36 text-xs"><SelectValue placeholder="Conta" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas Contas</SelectItem>
              <SelectItem value="__none__" className="text-orange-600">Sem Conta</SelectItem>
              {safeAccounts.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}{c.tipo ? ` (${c.tipo})` : ''}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filters.centro_custo_id || 'all'} onValueChange={val => setFilters({ ...filters, centro_custo_id: val })}>
            <SelectTrigger className="h-9 w-40 text-xs"><SelectValue placeholder="Centro de Custo" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos Centros</SelectItem>
              <SelectItem value="__none__" className="text-orange-600">Sem Centro de Custo</SelectItem>
              {safeCostCenters.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 animate-in fade-in slide-in-from-left-4">
              <span className="text-sm text-slate-500">{selectedIds.length} selecionados</span>
              <Button size="sm" variant="outline" className="text-green-600 border-green-200 bg-green-50 hover:bg-green-100" onClick={() => { onBulkPay(selectedIds); setSelectedIds([]); }}>
                <CheckCircle2 className="w-4 h-4 mr-1" /> Marcar como Pago
              </Button>
              {onBulkDelete && (
                <Button size="sm" variant="outline" className="text-red-600 border-red-200 bg-red-50 hover:bg-red-100" onClick={() => { onBulkDelete(selectedIds); setSelectedIds([]); }}>
                  <Trash2 className="w-4 h-4 mr-1" /> Excluir
                </Button>
              )}
              {onBulkEdit && (
                <Popover onOpenChange={(open) => { if (open) { setBulkCategoria('__nao_alterar__'); setBulkConta('__nao_alterar__'); setBulkCentroCusto('__nao_alterar__'); } }}>
                  <PopoverTrigger asChild>
                    <Button size="sm" variant="outline" className="text-indigo-600 border-indigo-200 bg-indigo-50 hover:bg-indigo-100">
                      <Pencil className="w-4 h-4 mr-1" /> Editar em Massa
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-72 p-4" align="start">
                    <div className="space-y-3">
                      <h4 className="font-medium text-sm">Editar em Massa</h4>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Categoria</Label>
                        <Popover open={catDropdownOpen} onOpenChange={(open) => { setCatDropdownOpen(open); if (open) setCatSearch(''); }}>
                          <PopoverTrigger asChild>
                            <Button variant="outline" className="w-full h-8 text-xs justify-between font-normal">
                              {bulkCategoria === '__nao_alterar__' ? 'Não alterar' : (childCategories.find(c => c.id === bulkCategoria)?.displayName || 'Não alterar')}
                              <ChevronDown className="w-3 h-3 ml-1 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-80 p-0" align="start">
                            <div className="p-2 border-b">
                              <Input placeholder="Buscar categoria..." value={catSearch} onChange={(e) => setCatSearch(e.target.value)} className="h-7 text-xs" autoFocus />
                            </div>
                            <div className="max-h-48 overflow-y-auto p-1">
                              <button className={cn("w-full text-left px-2 py-1.5 text-xs rounded hover:bg-slate-100", bulkCategoria === '__nao_alterar__' && "bg-slate-100 font-medium")} onClick={() => { setBulkCategoria('__nao_alterar__'); setCatDropdownOpen(false); }}>Não alterar</button>
                              {filteredChildCategories.map(c => (
                                <button key={c.id} className={cn("w-full text-left px-2 py-1.5 text-xs rounded hover:bg-slate-100", bulkCategoria === c.id && "bg-indigo-50 text-indigo-700 font-medium")} onClick={() => { setBulkCategoria(c.id); setCatDropdownOpen(false); }}>
                                  {c.displayName}
                                </button>
                              ))}
                              {filteredChildCategories.length === 0 && catSearch && <p className="text-xs text-slate-400 px-2 py-2">Nenhuma categoria encontrada</p>}
                            </div>
                          </PopoverContent>
                        </Popover>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Conta</Label>
                        <Select value={bulkConta} onValueChange={setBulkConta}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Não alterar" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__nao_alterar__">Não alterar</SelectItem>
                            {safeAccounts.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}{c.tipo ? ` (${c.tipo})` : ''}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Centro de Custo</Label>
                        <Select value={bulkCentroCusto} onValueChange={setBulkCentroCusto}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Não alterar" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__nao_alterar__">Não alterar</SelectItem>
                            {safeCostCenters.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <Button size="sm" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white" onClick={() => {
                        const updateData = {};
                        if (bulkCategoria && bulkCategoria !== '__nao_alterar__') updateData.categoria_id = bulkCategoria;
                        if (bulkConta && bulkConta !== '__nao_alterar__') updateData.conta_id = bulkConta;
                        if (bulkCentroCusto && bulkCentroCusto !== '__nao_alterar__') updateData.centro_custo_id = bulkCentroCusto;
                        if (Object.keys(updateData).length === 0) {
                          toast.error('Selecione pelo menos um campo para alterar');
                          return;
                        }
                        onBulkEdit(selectedIds, updateData);
                        setSelectedIds([]);
                      }}>
                        Aplicar
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
        <Table>
          <TableHeader className="bg-slate-50/50">
            <TableRow className="hover:bg-transparent border-slate-100">
              <TableHead className="w-[40px]">
                <Checkbox
                  checked={paginatedData.length > 0 && paginatedData.every(item => selectedIds.includes(item.id))}
                  onCheckedChange={toggleSelectAll}
                />
              </TableHead>
              <TableHead>Data Venc.</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead>Conta</TableHead>
              <TableHead>Centro de Custo</TableHead>
              <TableHead>Valor</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[50px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paginatedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="h-48 text-center text-slate-500">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <FileText className="w-8 h-8 text-slate-300" />
                    <p>Nenhum lançamento encontrado</p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              paginatedData.map((item) => {
                const isLate = item.status === 'pendente' && new Date(item.data_vencimento) < new Date(new Date().setHours(0, 0, 0, 0));
                const displayStatus = isLate ? 'atrasado' : item.status;

                return (
                  <TableRow
                    key={item.id}
                    className="hover:bg-slate-50/60 transition-colors border-slate-100 cursor-pointer"
                    onClick={() => onEdit(item)}
                  >
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(item.id)}
                        onCheckedChange={(checked) => toggleSelectOne(item.id, checked)}
                        onClick={(e) => e.stopPropagation()}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">{format(new Date(item.data_vencimento), 'dd/MM/yyyy')}</span>
                        {item.parcela_atual && (
                          <span className="text-xs text-slate-400">Parc. {item.parcela_atual}/{item.total_parcelas}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col max-w-[300px]">
                        <span className="font-medium text-slate-700 truncate" title={item.descricao}>{item.descricao}</span>
                        {item.observacoes && (
                          <span className="text-xs text-slate-500 truncate" title={item.observacoes}>
                            {item.observacoes}
                          </span>
                        )}
                        {item.anexo_url && (
                          <a href={item.anexo_url} target="_blank" className="text-xs text-blue-500 hover:underline flex items-center gap-1 mt-0.5" onClick={(e) => e.stopPropagation()}>
                            <FileText className="w-3 h-3" /> Ver anexo
                          </a>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-normal text-slate-600">
                        {safeCategories.find(c => c.id === item.categoria_id)?.nome || '-'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {(() => {
                        const conta = safeAccounts.find(a => a.id === item.conta_id);
                        const tipoLabel = conta ? ({ corrente: 'Conta Corrente', poupanca: 'Poupança', carteira_digital: 'Carteira Digital', investimento: 'Investimento', caixa: 'Caixa' }[conta.tipo] || '') : '';
                        return (
                          <div className="flex flex-col">
                            <span className="text-sm text-slate-700 font-medium">{conta?.nome || '-'}</span>
                            {tipoLabel && <span className="text-xs text-slate-400">{tipoLabel}</span>}
                          </div>
                        );
                      })()}
                    </TableCell>
                    <TableCell>
                      <span className="text-sm text-slate-600">
                        {safeCostCenters.find(cc => cc.id === item.centro_custo_id)?.nome || '-'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className={`font-bold ${item.tipo === 'entrada' ? 'text-emerald-600' : 'text-red-600'}`}>
                        {item.tipo === 'saida' ? '-' : ''}{formatCurrency(item.valor)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge className={`
                        ${displayStatus === 'pago' ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100' : ''}
                        ${displayStatus === 'pendente' ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-100' : ''}
                        ${displayStatus === 'atrasado' ? 'bg-red-100 text-red-700 hover:bg-red-100' : ''}
                      `}>
                        {displayStatus === 'pago' ? 'Pago' : displayStatus === 'atrasado' ? 'Atrasado' : 'Pendente'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => e.stopPropagation()}>
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => onEdit(item)}>
                            <Pencil className="w-4 h-4 mr-2" /> Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem className="text-red-600" onClick={() => onDelete(item)}>
                            <Trash2 className="w-4 h-4 mr-2" /> Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {totalItems > PAGE_SIZE && (
        <div className="flex items-center justify-between px-4 py-3 bg-white border border-slate-200 rounded-lg">
          <span className="text-sm text-slate-500">
            Mostrando {((safePage - 1) * PAGE_SIZE) + 1}-{Math.min(safePage * PAGE_SIZE, totalItems)} de {totalItems} lançamentos
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={safePage <= 1}
            >
              <ChevronDown className="w-4 h-4 rotate-90" /> Anterior
            </Button>
            <span className="text-sm text-slate-700 px-2">Página {safePage} de {totalPages}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
            >
              Próxima <ChevronDown className="w-4 h-4 -rotate-90" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
