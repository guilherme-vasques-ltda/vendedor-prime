import React, { useState, useMemo } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Loader2, DollarSign, Calendar, ChevronRight, Trash2, Ship, Globe, Filter, LayoutGrid, List, Settings } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import FinimpForm from '@/components/finimp/FinimpForm';
import FinimpCategoriasModal from '@/components/finimp/FinimpCategoriasModal';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from 'sonner';
import { Link, useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { Badge } from '@/components/ui/badge';
import { formatUSD, formatBRL } from '@/utils/finimpConstants';

export default function Finimp() {
  const { empresaSelecionada } = useEmpresa();
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const [showCategorias, setShowCategorias] = useState(false);
  const [finimpToDelete, setFinimpToDelete] = useState(null);
  const [filtroStatus, setFiltroStatus] = useState('todos');
  const [filtroAno, setFiltroAno] = useState('todos');
  const [filtroMes, setFiltroMes] = useState('todos');
  const [viewMode, setViewMode] = useState('list');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;
  const queryClient = useQueryClient();

  const handleDelete = async () => {
    if (!finimpToDelete) return;
    try {
      await base44.functions.invoke('manageFinimp', {
        action: 'delete',
        payload: { finimp_id: finimpToDelete, empresa_id: empresaSelecionada.id }
      });
      toast.success("FINIMP excluído com sucesso");
      queryClient.invalidateQueries(['finimp']);
    } catch (error) {
      console.error(error);
      toast.error("Erro ao excluir FINIMP");
    } finally {
      setFinimpToDelete(null);
    }
  };

  const { data: finimpsData = [], isLoading } = useQuery({
    queryKey: ['finimp', empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada) return [];
      const resp = await fetch(`/api/functions/getFinimpList?empresa_id=${empresaSelecionada.id}`, { credentials: 'include' });
      if (!resp.ok) throw new Error('Failed to fetch FINIMP list');
      return resp.json();
    },
    enabled: !!empresaSelecionada
  });
  const anosDisponiveis = useMemo(() => {
    const anos = new Set();
    (finimpsData || []).forEach(f => {
      if (f.data_contratacao) anos.add(new Date(f.data_contratacao).getFullYear());
    });
    return [...anos].sort((a, b) => b - a);
  }, [finimpsData]);

  const mesesNomes = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

  const finimps = useMemo(() => {
    let list = finimpsData || [];
    if (filtroStatus !== 'todos') {
      list = list.filter(f => f.status === filtroStatus);
    }
    if (filtroAno !== 'todos') {
      list = list.filter(f => f.data_contratacao && new Date(f.data_contratacao).getFullYear() === Number(filtroAno));
    }
    if (filtroMes !== 'todos') {
      list = list.filter(f => f.data_contratacao && (new Date(f.data_contratacao).getMonth() + 1) === Number(filtroMes));
    }
    return list;
  }, [finimpsData, filtroStatus, filtroAno, filtroMes]);


  if (isLoading) {
    return <div className="min-h-screen flex flex-col items-center justify-center gap-3"><Loader2 className="w-8 h-8 animate-spin text-brand" /><p className="text-slate-500 text-sm">Carregando...</p></div>;
  }

  return (
    <div className="p-6 lg:p-8 w-full space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">FINIMP</h1>
          <p className="text-slate-500">Gerencie seus financiamentos de importação</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowCategorias(true)} className="gap-2">
            <Settings className="w-4 h-4" /> Categorias
          </Button>
          <Button onClick={() => setShowForm(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Adicionar FINIMP
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 bg-white rounded-lg border p-3">
        <Filter className="w-4 h-4 text-slate-400" />
        <Select value={filtroStatus} onValueChange={setFiltroStatus}>
          <SelectTrigger className="w-[140px] h-9">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos</SelectItem>
            <SelectItem value="ativo">Ativos</SelectItem>
            <SelectItem value="liquidado">Liquidados</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filtroAno} onValueChange={(v) => { setFiltroAno(v); if (v === 'todos') setFiltroMes('todos'); }}>
          <SelectTrigger className="w-[120px] h-9">
            <SelectValue placeholder="Ano" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos Anos</SelectItem>
            {anosDisponiveis.map(a => (
              <SelectItem key={a} value={String(a)}>{a}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filtroMes} onValueChange={setFiltroMes} disabled={filtroAno === 'todos'}>
          <SelectTrigger className="w-[140px] h-9">
            <SelectValue placeholder="Mês" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos Meses</SelectItem>
            {mesesNomes.map((m, i) => (
              <SelectItem key={i+1} value={String(i+1)}>{m}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(filtroStatus !== 'todos' || filtroAno !== 'todos') && (
          <Button variant="ghost" size="sm" className="h-9 text-xs text-slate-500" onClick={() => { setFiltroStatus('todos'); setFiltroAno('todos'); setFiltroMes('todos'); }}>
            Limpar filtros
          </Button>
        )}
        <div className="ml-auto flex items-center gap-1 border rounded-md p-0.5">
          <Button variant={viewMode === 'cards' ? 'secondary' : 'ghost'} size="icon" className="h-8 w-8" onClick={() => setViewMode('cards')}>
            <LayoutGrid className="w-4 h-4" />
          </Button>
          <Button variant={viewMode === 'list' ? 'secondary' : 'ghost'} size="icon" className="h-8 w-8" onClick={() => setViewMode('list')}>
            <List className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {finimps.length > 0 && (() => {
        const totalFinanciado = finimps.reduce((s, f) => s + (parseFloat(f.valor_financiar) || 0), 0);
        const totalEncargos = finimps.reduce((s, f) => s + (f.total_taxas_usd || 0), 0);
        const totalSaldoDevedor = finimps.reduce((s, f) => s + (f.saldo_devedor_calc || 0), 0);
        const totalFaltaPagar = finimps.reduce((s, f) => s + (f.falta_pagar_brl || 0), 0);
        const contratosAtivos = finimps.filter(f => f.status === 'ativo').length;
        
        return (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <div className="bg-white rounded-lg border p-4">
              <p className="text-xs text-slate-500 mb-1">Total Financiado (USD)</p>
              <p className="text-lg font-semibold text-slate-800">{formatUSD(totalFinanciado)}</p>
            </div>
            <div className="bg-white rounded-lg border p-4">
              <p className="text-xs text-slate-500 mb-1">Total Taxas (USD)</p>
              <p className="text-lg font-semibold text-slate-800">{formatUSD(totalEncargos)}</p>
            </div>
            <div className="bg-white rounded-lg border p-4">
              <p className="text-xs text-slate-500 mb-1">Saldo Devedor (USD)</p>
              <p className={`text-lg font-semibold ${totalSaldoDevedor > 0 ? 'text-red-600' : 'text-emerald-600'}`}>{formatUSD(totalSaldoDevedor)}</p>
            </div>
            <div className="bg-white rounded-lg border p-4">
              <p className="text-xs text-slate-500 mb-1">Falta Pagar (R$)</p>
              <p className="text-lg font-semibold text-amber-600">{formatBRL(totalFaltaPagar)}</p>
            </div>
            <div className="bg-white rounded-lg border p-4">
              <p className="text-xs text-slate-500 mb-1">Contratos Ativos</p>
              <p className="text-lg font-semibold text-emerald-600">{contratosAtivos}</p>
            </div>
          </div>
        );
      })()}

      {viewMode === 'list' ? (() => {
        const totalPages = Math.ceil(finimps.length / itemsPerPage);
        const paginatedFinimps = finimps.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
        return (
          <div className="space-y-3">
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Código</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead>Contrato</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Financiado (USD)</TableHead>
                      <TableHead className="text-right">Taxas (USD)</TableHead>
                      <TableHead className="text-right">Saldo Devedor</TableHead>
                      <TableHead className="text-right">Falta Pagar (R$)</TableHead>
                      <TableHead>Contratação</TableHead>
                      <TableHead>Término</TableHead>
                      <TableHead className="w-[80px]">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedFinimps.map(finimp => (
                      <TableRow
                        key={finimp.id}
                        className="text-sm group cursor-pointer hover:bg-slate-50"
                        onClick={() => navigate(createPageUrl(`FinimpDetalhes?id=${finimp.id}`))}
                      >
                        <TableCell className="font-mono text-xs text-slate-500">{finimp.codigo || '—'}</TableCell>
                        <TableCell className="font-medium text-slate-800">{finimp.descricao}</TableCell>
                        <TableCell className="text-slate-600">{finimp.numero_contrato}</TableCell>
                        <TableCell>
                          <Badge className={finimp.tipo_financiamento === 'mercadorias' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}>
                            {finimp.tipo_financiamento === 'mercadorias' ? 'Mercadorias' : 'Gastos Locais'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge className={finimp.status === 'ativo' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}>
                            {finimp.status === 'ativo' ? 'Ativo' : 'Liquidado'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-medium">{formatUSD(finimp.valor_financiar)}</TableCell>
                        <TableCell className="text-right">{formatUSD(finimp.total_taxas_usd)}</TableCell>
                        <TableCell className={`text-right font-medium ${finimp.saldo_devedor_calc > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                          {formatUSD(finimp.saldo_devedor_calc)}
                        </TableCell>
                        <TableCell className={`text-right font-medium ${finimp.falta_pagar_brl > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {formatBRL(finimp.falta_pagar_brl)}
                        </TableCell>
                        <TableCell>{finimp.data_contratacao ? new Date(finimp.data_contratacao).toLocaleDateString('pt-BR') : '—'}</TableCell>
                        <TableCell>{finimp.data_final ? new Date(finimp.data_final).toLocaleDateString('pt-BR') : '—'}</TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-slate-400 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8"
                            onClick={(e) => { e.stopPropagation(); setFinimpToDelete(finimp.id); }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {finimps.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={12} className="text-center py-12 text-slate-500">
                          Nenhum FINIMP cadastrado.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            {totalPages > 1 && (
              <div className="flex items-center justify-between text-sm text-slate-500">
                <span>Mostrando {((currentPage - 1) * itemsPerPage) + 1}–{Math.min(currentPage * itemsPerPage, finimps.length)} de {finimps.length}</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setCurrentPage(p => p - 1)}>Anterior</Button>
                  <span>Página {currentPage} de {totalPages}</span>
                  <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setCurrentPage(p => p + 1)}>Próxima</Button>
                </div>
              </div>
            )}
          </div>
        );
      })() : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {finimps.map(finimp => {
              const tipoIcon = finimp.tipo_financiamento === 'mercadorias' ? <Ship className="w-4 h-4" /> : <Globe className="w-4 h-4" />;
              const tipoBadgeColor = finimp.tipo_financiamento === 'mercadorias' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800';
              
              return (
                  <Card key={finimp.id} className="hover:shadow-md transition-shadow">
                      <CardHeader className="pb-3 relative group">
                          <div className="flex justify-between items-start gap-2 pr-8">
                              <CardTitle className="text-lg font-semibold truncate">{finimp.descricao}</CardTitle>
                              <div className={`px-2 py-0.5 rounded text-xs font-medium ${finimp.status === 'ativo' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-800'}`}>
                                  {finimp.status === 'ativo' ? 'Ativo' : 'Liquidado'}
                              </div>
                          </div>
                          <CardDescription>{finimp.codigo ? `${finimp.codigo} · ` : ''}{finimp.numero_contrato}</CardDescription>
                          
                          <Button 
                              variant="ghost" 
                              size="icon" 
                              className="absolute top-3 right-3 text-slate-400 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setFinimpToDelete(finimp.id);
                              }}
                          >
                              <Trash2 className="w-4 h-4" />
                          </Button>
                      </CardHeader>
                      <CardContent className="space-y-4">
                          <div className="flex items-center gap-2">
                              <Badge className={tipoBadgeColor}>
                                  {tipoIcon}
                                  <span className="ml-1">
                                    {finimp.tipo_financiamento === 'mercadorias' ? 'Mercadorias' : 'Gastos Locais'}
                                  </span>
                              </Badge>
                          </div>

                          <div className="pt-2 space-y-3">
                              <div className="flex items-center justify-between text-sm">
                                  <span className="text-slate-500 flex items-center gap-2">
                                      <DollarSign className="w-4 h-4" /> Valor Financiado
                                  </span>
                                  <span className="font-medium text-slate-800">{formatUSD(finimp.valor_financiar)}</span>
                              </div>
                              <div className="flex items-center justify-between text-sm">
                                  <span className="text-slate-500 flex items-center gap-2">
                                      <DollarSign className="w-4 h-4" /> Total Taxas
                                  </span>
                                  <span className="font-medium text-slate-800">{formatUSD(finimp.total_taxas_usd)}</span>
                              </div>
                              <div className="flex items-center justify-between text-sm">
                                  <span className="text-slate-500 flex items-center gap-2">
                                      <DollarSign className="w-4 h-4" /> Saldo Devedor
                                  </span>
                                  <span className={`font-medium ${finimp.saldo_devedor_calc > 0 ? 'text-red-600' : 'text-emerald-600'}`}>{formatUSD(finimp.saldo_devedor_calc)}</span>
                              </div>
                              <div className="flex items-center justify-between text-sm">
                                  <span className="text-slate-500 flex items-center gap-2">
                                      <DollarSign className="w-4 h-4" /> Falta Pagar
                                  </span>
                                  <span className={`font-medium ${finimp.falta_pagar_brl > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{formatBRL(finimp.falta_pagar_brl)}</span>
                              </div>
                              {finimp.data_contratacao && (
                                  <div className="flex items-center justify-between text-sm">
                                      <span className="text-slate-500 flex items-center gap-2">
                                          <Calendar className="w-4 h-4" /> Contratação
                                      </span>
                                      <span className="font-medium">{new Date(finimp.data_contratacao).toLocaleDateString('pt-BR')}</span>
                                  </div>
                              )}
                              {finimp.data_final && (
                                  <div className="flex items-center justify-between text-sm">
                                      <span className="text-slate-500 flex items-center gap-2">
                                          <Calendar className="w-4 h-4" /> Término
                                      </span>
                                      <span className="font-medium">{new Date(finimp.data_final).toLocaleDateString('pt-BR')}</span>
                                  </div>
                              )}
                              {finimp.data_liquidacao && (
                                  <div className="flex items-center justify-between text-sm">
                                      <span className="text-slate-500 flex items-center gap-2">
                                          <Calendar className="w-4 h-4" /> Liquidação
                                      </span>
                                      <span className="font-medium text-emerald-600">{new Date(finimp.data_liquidacao).toLocaleDateString('pt-BR')}</span>
                                  </div>
                              )}
                          </div>

                          <Button asChild variant="outline" className="w-full mt-4">
                              <Link to={createPageUrl(`FinimpDetalhes?id=${finimp.id}`)}>
                                  Ver Detalhes <ChevronRight className="w-4 h-4 ml-1" />
                              </Link>
                          </Button>
                      </CardContent>
                  </Card>
              );
          })}
          
          {finimps.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500 bg-white rounded-lg border border-dashed border-slate-300">
                  Nenhum FINIMP cadastrado.
              </div>
          )}
        </div>
      )}

      <FinimpForm open={showForm} onClose={() => setShowForm(false)} />
      <FinimpCategoriasModal open={showCategorias} onOpenChange={setShowCategorias} />

      <AlertDialog open={!!finimpToDelete} onOpenChange={() => setFinimpToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir FINIMP</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir este FINIMP? Esta ação é irreversível e excluirá todos os dados vinculados a ele.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
