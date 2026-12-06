import React, { useState, useMemo } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { ChevronLeft, ChevronRight, Plus, Trash2, CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { getFeriadosNacionais, buildFeriadoSet } from '@/components/utils/diasUteis';
import { format, getDay, getDaysInMonth } from 'date-fns';

const MONTH_NAMES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const DAY_NAMES = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

export default function Calendario() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [year, setYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [newFeriado, setNewFeriado] = useState({ nome: '', data: '', recorrente: false });

  const { data: feriadosCustom = [] } = useQuery({
    queryKey: ['feriados', empresaSelecionada?.id],
    queryFn: () => base44.entities.Feriado.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada
  });

  const feriadosNacionais = useMemo(() => getFeriadosNacionais(year), [year]);
  const feriadoSet = useMemo(() => buildFeriadoSet(year, feriadosCustom), [year, feriadosCustom]);

  // All holidays for the selected year (national + custom)
  const allFeriados = useMemo(() => {
    const customs = feriadosCustom.filter(f => {
      if (f.recorrente) return true;
      return f.data?.startsWith(`${year}`);
    }).map(f => ({
      ...f,
      data: f.recorrente ? `${year}-${f.data.substring(5)}` : f.data,
      tipo: 'custom'
    }));
    return [...feriadosNacionais, ...customs].sort((a, b) => a.data.localeCompare(b.data));
  }, [feriadosNacionais, feriadosCustom, year]);

  const handleAddFeriado = async () => {
    if (!newFeriado.nome || !newFeriado.data) {
      toast.error('Preencha nome e data');
      return;
    }
    await base44.entities.Feriado.create({
      empresa_id: empresaSelecionada.id,
      nome: newFeriado.nome,
      data: newFeriado.data,
      tipo: 'custom',
      recorrente: newFeriado.recorrente
    });
    toast.success('Feriado cadastrado!');
    queryClient.invalidateQueries(['feriados']);
    setShowAddDialog(false);
    setNewFeriado({ nome: '', data: '', recorrente: false });
  };

  const handleDeleteFeriado = async (id) => {
    await base44.entities.Feriado.delete(id);
    toast.success('Feriado removido');
    queryClient.invalidateQueries(['feriados']);
  };

  // Calendar grid for a month
  const renderMonth = (monthIdx) => {
    const firstDay = new Date(year, monthIdx, 1);
    const daysInMonth = getDaysInMonth(firstDay);
    const startDay = getDay(firstDay); // 0=Sun
    const cells = [];

    // Empty cells before start
    for (let i = 0; i < startDay; i++) {
      cells.push(<div key={`empty-${i}`} className="h-8" />);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayOfWeek = getDay(new Date(year, monthIdx, d));
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const isFeriado = feriadoSet.has(dateStr);
      const feriadoInfo = allFeriados.find(f => f.data === dateStr);
      const isToday = dateStr === format(new Date(), 'yyyy-MM-dd');

      cells.push(
        <div
          key={d}
          title={feriadoInfo ? feriadoInfo.nome : isWeekend ? (dayOfWeek === 0 ? 'Domingo' : 'Sábado') : ''}
          className={cn(
            "h-8 w-8 flex items-center justify-center text-xs rounded-md relative cursor-default transition-colors",
            isToday && "ring-2 ring-slate-800 font-bold",
            isFeriado && "bg-red-100 text-red-700 font-semibold",
            isWeekend && !isFeriado && "bg-slate-100 text-slate-400",
            !isWeekend && !isFeriado && "text-slate-700"
          )}
        >
          {d}
        </div>
      );
    }

    return cells;
  };

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Calendário</h1>
          <p className="text-slate-500 text-sm">Feriados nacionais, finais de semana e feriados personalizados</p>
        </div>
        <Button onClick={() => setShowAddDialog(true)} className="bg-brand hover:bg-brand-hover">
          <Plus className="w-4 h-4 mr-2" /> Novo Feriado
        </Button>
      </div>

      {/* Year nav */}
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={() => setYear(y => y - 1)}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <span className="text-xl font-bold text-slate-800 min-w-[80px] text-center">{year}</span>
        <Button variant="outline" size="icon" onClick={() => setYear(y => y + 1)}>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>

      {/* 12 months grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {MONTH_NAMES.map((name, idx) => (
          <Card key={idx} className={cn("cursor-pointer hover:shadow-md transition-shadow", selectedMonth === idx && "ring-2 ring-brand")} onClick={() => setSelectedMonth(idx)}>
            <CardHeader className="pb-2 pt-3 px-3">
              <CardTitle className="text-sm font-semibold text-slate-700">{name}</CardTitle>
            </CardHeader>
            <CardContent className="px-3 pb-3">
              <div className="grid grid-cols-7 gap-0.5">
                {DAY_NAMES.map(d => (
                  <div key={d} className="h-6 flex items-center justify-center text-[10px] font-medium text-slate-400">{d}</div>
                ))}
                {renderMonth(idx)}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Legenda */}
      <div className="flex gap-4 text-xs text-slate-500">
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-red-100 border border-red-200" /> Feriado</div>
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-slate-100 border border-slate-200" /> Fim de semana</div>
        <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded ring-2 ring-slate-800" /> Hoje</div>
      </div>

      {/* List of holidays for selected month */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{MONTH_NAMES[selectedMonth]} {year} — Feriados</CardTitle>
        </CardHeader>
        <CardContent>
          {(() => {
            const monthStr = String(selectedMonth + 1).padStart(2, '0');
            const monthFeriados = allFeriados.filter(f => f.data.substring(5, 7) === monthStr);
            if (monthFeriados.length === 0) return <p className="text-sm text-slate-400">Nenhum feriado neste mês.</p>;
            return (
              <div className="space-y-2">
                {monthFeriados.map((f, i) => (
                  <div key={i} className="flex items-center justify-between py-2 px-3 rounded-lg bg-slate-50">
                    <div className="flex items-center gap-3">
                      <CalendarDays className="w-4 h-4 text-red-500" />
                      <div>
                        <p className="text-sm font-medium text-slate-700">{f.nome}</p>
                        <p className="text-xs text-slate-400">{f.data.split('-').reverse().join('/')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={f.tipo === 'nacional' ? 'text-blue-600 border-blue-200 bg-blue-50' : 'text-purple-600 border-purple-200 bg-purple-50'}>
                        {f.tipo === 'nacional' ? 'Nacional' : 'Personalizado'}
                      </Badge>
                      {f.tipo === 'custom' && f.id && (
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-red-400 hover:text-red-600" onClick={() => handleDeleteFeriado(f.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </CardContent>
      </Card>

      {/* Add dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Novo Feriado</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input value={newFeriado.nome} onChange={e => setNewFeriado({ ...newFeriado, nome: e.target.value })} placeholder="Ex: Aniversário da cidade" />
            </div>
            <div className="space-y-2">
              <Label>Data</Label>
              <Input type="date" value={newFeriado.data} onChange={e => setNewFeriado({ ...newFeriado, data: e.target.value })} />
            </div>
            <div className="flex items-center justify-between">
              <Label>Repete todo ano?</Label>
              <Switch checked={newFeriado.recorrente} onCheckedChange={v => setNewFeriado({ ...newFeriado, recorrente: v })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>Cancelar</Button>
            <Button onClick={handleAddFeriado} className="bg-brand hover:bg-brand-hover">Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}