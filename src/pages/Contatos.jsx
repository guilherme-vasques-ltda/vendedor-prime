import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import ContatoForm from '@/components/contatos/ContatoForm';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Search, Loader2, AlertTriangle, Pencil, Trash2, Plus, Users, Truck, Building, Copy } from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip';

const PAGE_SIZE = 50;

export default function Contatos() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [page, setPage] = useState(1);
  const [sortDir, setSortDir] = useState('asc');
  const [deduplicating, setDeduplicating] = useState(false);

  const [deleteItem, setDeleteItem] = useState(null);
  const [dependencies, setDependencies] = useState(null);
  const [loadingDeps, setLoadingDeps] = useState(false);
  const [deleteMode, setDeleteMode] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [substituirSearch, setSubstituirSearch] = useState('');
  const [substituirResults, setSubstituirResults] = useState([]);
  const [substituirSelected, setSubstituirSelected] = useState(null);
  const [loadingSubstituir, setLoadingSubstituir] = useState(false);
  const substituirTimer = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    setPage(1);
  }, [filterType]);

  const buildFilterParams = useCallback(() => {
    const params = { empresa_id: empresaSelecionada?.id };
    if (filterType === 'cliente') params.is_cliente = true;
    if (filterType === 'fornecedor') params.is_fornecedor = true;
    return params;
  }, [empresaSelecionada?.id, filterType]);

  const sortValue = sortDir === 'asc' ? 'nome' : '-nome';

  const { data: queryResult, isLoading } = useQuery({
    queryKey: ['contatos', empresaSelecionada?.id, debouncedSearch, filterType, page, sortDir],
    queryFn: () => base44.entities.Contato.paginate(
      buildFilterParams(),
      {
        page,
        pageSize: PAGE_SIZE,
        sort: sortValue,
        search: debouncedSearch || undefined,
        searchFields: debouncedSearch ? 'nome,cpf_cnpj,email' : undefined,
      }
    ),
    enabled: !!empresaSelecionada,
    keepPreviousData: true,
  });

  const contatos = queryResult?.data || queryResult || [];
  const total = queryResult?.total ?? contatos.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Contato.create({ ...data, empresa_id: empresaSelecionada.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contatos'] });
      setShowForm(false);
      toast.success('Contato criado com sucesso');
    },
    onError: (err) => toast.error('Erro ao criar: ' + err.message)
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Contato.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contatos'] });
      setShowForm(false);
      setEditingItem(null);
      toast.success('Contato atualizado com sucesso');
    },
    onError: (err) => toast.error('Erro ao atualizar: ' + err.message)
  });

  const handleSave = (data) => {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleDeduplicar = async () => {
    if (!confirm('Deseja remover contatos duplicados? O contato mais antigo será mantido e os vínculos serão transferidos.')) return;
    setDeduplicating(true);
    try {
      const res = await fetch('/api/contatos/deduplicar', { method: 'POST', credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao deduplicar');
      const result = await res.json();
      toast.success(`${result.duplicatesRemoved} contato(s) duplicado(s) removido(s) de ${result.groupsProcessed} grupo(s)`);
      queryClient.invalidateQueries({ queryKey: ['contatos'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeduplicating(false);
    }
  };

  const handleDeleteClick = async (item) => {
    setDeleteItem(item);
    setDependencies(null);
    setDeleteMode(null);
    setSubstituirSearch('');
    setSubstituirResults([]);
    setSubstituirSelected(null);
    setLoadingDeps(true);
    try {
      const res = await fetch(`/api/contatos/${item.id}/dependencies`, { credentials: 'include' });
      if (!res.ok) throw new Error('Erro ao verificar dependências');
      const deps = await res.json();
      setDependencies(deps);
    } catch {
      toast.error('Erro ao verificar dependências');
      setDeleteItem(null);
    } finally {
      setLoadingDeps(false);
    }
  };

  const executeDelete = async (substituir_por) => {
    if (!deleteItem) return;
    setDeletingId(deleteItem.id);
    try {
      const body = substituir_por ? JSON.stringify({ substituir_por }) : undefined;
      const res = await fetch(`/api/contatos/${deleteItem.id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Erro ao excluir');
      }
      queryClient.invalidateQueries({ queryKey: ['contatos'] });
      toast.success('Contato excluído com sucesso');
      setDeleteItem(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  const searchSubstituir = useCallback((term) => {
    setSubstituirSearch(term);
    setSubstituirSelected(null);
    if (substituirTimer.current) clearTimeout(substituirTimer.current);
    if (!term || term.length < 2) {
      setSubstituirResults([]);
      return;
    }
    substituirTimer.current = setTimeout(async () => {
      setLoadingSubstituir(true);
      try {
        const results = await base44.entities.Contato.paginate(
          { empresa_id: empresaSelecionada?.id },
          { page: 1, pageSize: 10, search: term, searchFields: 'nome,cpf_cnpj' }
        );
        const list = results?.data || results || [];
        setSubstituirResults(list.filter(c => c.id !== deleteItem?.id));
      } catch {
        setSubstituirResults([]);
      } finally {
        setLoadingSubstituir(false);
      }
    }, 300);
  }, [empresaSelecionada?.id, deleteItem?.id]);

  const toggleSort = () => {
    setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    setPage(1);
  };

  const buildDepMessage = () => {
    if (!dependencies) return '';
    const parts = [];
    if (dependencies.lancamentos > 0) parts.push(`${dependencies.lancamentos} lançamento${dependencies.lancamentos > 1 ? 's' : ''}`);
    if (dependencies.regras_ofx > 0) parts.push(`${dependencies.regras_ofx} regra${dependencies.regras_ofx > 1 ? 's' : ''} OFX`);
    if (dependencies.patrimonio_ativos > 0) parts.push(`${dependencies.patrimonio_ativos} ativo${dependencies.patrimonio_ativos > 1 ? 's' : ''}`);
    return `Este contato possui ${parts.join(', ')} vinculado${dependencies.total > 1 ? 's' : ''}.`;
  };

  const showDeleteDialog = !!deleteItem;
  const isSimpleDelete = dependencies && dependencies.total === 0;
  const isSmartDelete = dependencies && dependencies.total > 0;

  const getFilterIcon = (key) => {
    switch (key) {
      case 'cliente': return Users;
      case 'fornecedor': return Truck;
      default: return Building;
    }
  };

  const getPaginationPages = () => {
    const pages = [];
    if (totalPages <= 5) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (page > 3) pages.push('...');
      const start = Math.max(2, page - 1);
      const end = Math.min(totalPages - 1, page + 1);
      for (let i = start; i <= end; i++) pages.push(i);
      if (page < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  return (
    <TooltipProvider>
      <div className="p-6 lg:p-8 space-y-8 bg-slate-50/50 min-h-screen">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900">Contatos</h1>
              <p className="text-slate-500 mt-1">Gerencie sua base de clientes e fornecedores.</p>
            </div>
            {total > 0 && (
              <Badge variant="secondary" className="text-sm px-3 py-1 bg-slate-100 text-slate-600">
                {total}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  onClick={handleDeduplicar}
                  disabled={deduplicating}
                  className="shadow-sm"
                >
                  {deduplicating ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Copy className="w-4 h-4 mr-2" />}
                  Deduplicar
                </Button>
              </TooltipTrigger>
              <TooltipContent>Remove contatos duplicados automaticamente, mantendo o mais antigo e transferindo os vínculos</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  onClick={() => { setEditingItem(null); setShowForm(true); }}
                  className="bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all hover:shadow-md"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Novo Contato
                </Button>
              </TooltipTrigger>
              <TooltipContent>Cadastrar um novo contato (cliente ou fornecedor) manualmente</TooltipContent>
            </Tooltip>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="border-slate-100 shadow-sm">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-slate-100">
                <Building className="w-5 h-5 text-slate-600" />
              </div>
              <div>
                <p className="text-sm text-slate-500">Total de Contatos</p>
                <p className="text-2xl font-bold text-slate-900">{total}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-blue-100 shadow-sm">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-50">
                <Users className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-slate-500">Clientes</p>
                <p className="text-2xl font-bold text-blue-700">
                  {filterType === 'cliente' ? total : '—'}
                </p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-purple-100 shadow-sm">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-purple-50">
                <Truck className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-slate-500">Fornecedores</p>
                <p className="text-2xl font-bold text-purple-700">
                  {filterType === 'fornecedor' ? total : '—'}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-slate-100 shadow-sm">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="flex p-1 bg-slate-100 rounded-lg w-full sm:w-auto">
                {[
                  { key: 'all', label: 'Todos' },
                  { key: 'cliente', label: 'Clientes' },
                  { key: 'fornecedor', label: 'Fornecedores' },
                ].map(tab => {
                  const Icon = getFilterIcon(tab.key);
                  return (
                    <button
                      key={tab.key}
                      onClick={() => setFilterType(tab.key)}
                      className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all flex-1 sm:flex-none justify-center ${filterType === tab.key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'
                        }`}
                    >
                      <Icon className="w-4 h-4" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  type="text"
                  placeholder="Buscar por nome, CPF/CNPJ..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 bg-slate-50 border-slate-200 focus:bg-white transition-colors"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                  <TableHead
                    className="w-[40%] font-semibold text-slate-700 cursor-pointer select-none hover:text-slate-900 transition-colors"
                    onClick={toggleSort}
                  >
                    <div className="flex items-center gap-2">
                      Nome / Razão Social
                      {sortDir === 'asc' ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </TableHead>
                  <TableHead className="font-semibold text-slate-700">CPF / CNPJ</TableHead>
                  <TableHead className="font-semibold text-slate-700">Email</TableHead>
                  <TableHead className="font-semibold text-slate-700">Telefone</TableHead>
                  <TableHead className="font-semibold text-slate-700">Tipo</TableHead>
                  <TableHead className="text-right font-semibold text-slate-700">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-48 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                        <p className="text-sm">Carregando contatos...</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : contatos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-48 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Users className="w-12 h-12 text-slate-200" />
                        <p>Nenhum registro encontrado</p>
                        {searchTerm && (
                          <p className="text-sm text-slate-400">
                            Tente buscar com outros termos
                          </p>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  contatos.map((item) => (
                    <TableRow key={item.id} className="group hover:bg-slate-50/80 transition-colors">
                      <TableCell className="font-medium text-slate-700">
                        {item.nome}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-slate-500">
                        {item.cpf_cnpj || '-'}
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {item.email || '-'}
                      </TableCell>
                      <TableCell className="text-slate-600">
                        {item.telefone || '-'}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          {item.is_cliente && (
                            <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-100 hover:bg-blue-100">
                              Cliente
                            </Badge>
                          )}
                          {item.is_fornecedor && (
                            <Badge variant="secondary" className="bg-purple-50 text-purple-700 border-purple-100 hover:bg-purple-100">
                              Fornecedor
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => { setEditingItem(item); setShowForm(true); }}
                                className="h-8 w-8 text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                              >
                                <Pencil className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Editar este contato</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDeleteClick(item)}
                                className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Excluir este contato</TooltipContent>
                          </Tooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </Card>

        {totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">
              Mostrando <strong>{contatos.length}</strong> de <strong>{total}</strong> registros
            </p>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="h-8 w-8 p-0"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              {getPaginationPages().map((p, idx) => (
                p === '...' ? (
                  <span key={`dots-${idx}`} className="px-2 text-sm text-slate-400">...</span>
                ) : (
                  <Button
                    key={p}
                    variant={p === page ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setPage(p)}
                    className={`h-8 w-8 p-0 ${p === page ? 'bg-blue-600 hover:bg-blue-700 text-white' : ''}`}
                  >
                    {p}
                  </Button>
                )
              ))}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="h-8 w-8 p-0"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        <ContatoForm
          open={showForm}
          onClose={() => setShowForm(false)}
          contato={editingItem}
          onSave={handleSave}
          isLoading={createMutation.isPending || updateMutation.isPending}
        />

        <Dialog open={showDeleteDialog} onOpenChange={(open) => { if (!open) setDeleteItem(null); }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-red-600">
                <AlertTriangle className="w-5 h-5" />
                Excluir Contato
              </DialogTitle>
              <DialogDescription>
                {deleteItem && `Deseja excluir o contato "${deleteItem.nome}"?`}
              </DialogDescription>
            </DialogHeader>

            {loadingDeps && (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="w-8 h-8 animate-spin text-brand" />
              </div>
            )}

            {isSimpleDelete && (
              <div className="space-y-4">
                <p className="text-sm text-slate-600">Este contato não possui vínculos. Deseja prosseguir com a exclusão?</p>
                <DialogFooter className="gap-2 sm:gap-0">
                  <Button variant="outline" onClick={() => setDeleteItem(null)} disabled={!!deletingId}>
                    Cancelar
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => executeDelete()}
                    disabled={!!deletingId}
                    className="bg-red-600 hover:bg-red-700"
                  >
                    {deletingId && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Excluir
                  </Button>
                </DialogFooter>
              </div>
            )}

            {isSmartDelete && (
              <div className="space-y-4">
                <div className="p-3 bg-red-50 text-red-800 text-sm rounded-md border border-red-100">
                  {buildDepMessage()}
                </div>

                {!deleteMode && (
                  <div className="flex flex-col gap-2">
                    <Button
                      variant="destructive"
                      onClick={() => setDeleteMode('force')}
                      className="w-full justify-start bg-red-600 hover:bg-red-700"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Excluir tudo (desvincular registros)
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setDeleteMode('replace')}
                      className="w-full justify-start hover:bg-slate-50"
                    >
                      <Users className="w-4 h-4 mr-2" />
                      Substituir por outro contato
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setDeleteItem(null)}
                      className="w-full justify-start"
                    >
                      Cancelar
                    </Button>
                  </div>
                )}

                {deleteMode === 'force' && (
                  <div className="space-y-3">
                    <p className="text-sm text-slate-600 font-medium">
                      Atenção: Os lançamentos e ativos terão o contato removido (ficará em branco), e as regras OFX serão excluídas permanentemente.
                    </p>
                    <DialogFooter className="gap-2 sm:gap-0">
                      <Button variant="outline" onClick={() => setDeleteMode(null)} disabled={!!deletingId}>
                        Voltar
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => executeDelete()}
                        disabled={!!deletingId}
                        className="bg-red-600 hover:bg-red-700"
                      >
                        {deletingId && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        Confirmar Exclusão
                      </Button>
                    </DialogFooter>
                  </div>
                )}

                {deleteMode === 'replace' && (
                  <div className="space-y-3">
                    <p className="text-sm text-slate-600">Selecione o contato que substituirá os vínculos:</p>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <Input
                        placeholder="Buscar contato..."
                        value={substituirSearch}
                        onChange={(e) => searchSubstituir(e.target.value)}
                        className="pl-9"
                      />
                      {loadingSubstituir && (
                        <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-slate-400" />
                      )}
                    </div>

                    {substituirResults.length > 0 && !substituirSelected && (
                      <div className="border rounded-md max-h-48 overflow-y-auto bg-white shadow-sm">
                        {substituirResults.map(c => (
                          <button
                            key={c.id}
                            onClick={() => {
                              setSubstituirSelected(c);
                              setSubstituirSearch(c.nome);
                              setSubstituirResults([]);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-50 text-sm border-b last:border-b-0 transition-colors"
                          >
                            <span className="font-medium text-slate-700">{c.nome}</span>
                            {c.cpf_cnpj && <span className="text-slate-400 ml-2 text-xs">{c.cpf_cnpj}</span>}
                          </button>
                        ))}
                      </div>
                    )}

                    {substituirSelected && (
                      <div className="flex items-center gap-2 p-2 bg-green-50 border border-green-200 rounded-md text-sm">
                        <span className="font-medium text-green-800">{substituirSelected.nome}</span>
                        <button
                          onClick={() => {
                            setSubstituirSelected(null);
                            setSubstituirSearch('');
                          }}
                          className="ml-auto text-green-600 hover:text-green-800 text-xs font-medium"
                        >
                          Alterar
                        </button>
                      </div>
                    )}

                    <DialogFooter className="gap-2 sm:gap-0">
                      <Button variant="outline" onClick={() => setDeleteMode(null)} disabled={!!deletingId}>
                        Voltar
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => executeDelete(substituirSelected?.id)}
                        disabled={!!deletingId || !substituirSelected}
                        className="bg-red-600 hover:bg-red-700"
                      >
                        {deletingId && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        Substituir e Excluir
                      </Button>
                    </DialogFooter>
                  </div>
                )}
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}
