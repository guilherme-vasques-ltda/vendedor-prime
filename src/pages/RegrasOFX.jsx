import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Settings2, Plus, Trash2, Loader2, Pencil, Search } from 'lucide-react';
import { toast } from 'sonner';
import { useDebounce } from '@/hooks/useDebounce';
import { usePagination } from '@/hooks/usePagination';
import { PaginationBar } from '@/components/ui/PaginationBar';

const PAGE_SIZE = 50;

export default function RegrasOFX() {
  const { empresaSelecionada } = useEmpresa();
  const queryClient = useQueryClient();
  const [editingRule, setEditingRule] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [searchText, setSearchText] = useState('');

  const { data: rules = [], isLoading } = useQuery({
    queryKey: ['regrasOFX', empresaSelecionada?.id],
    queryFn: () => base44.entities.RegraOFX.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada?.id,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categorias', empresaSelecionada?.id],
    queryFn: () => base44.entities.Categoria.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada?.id,
  });

  const { data: costCenters = [] } = useQuery({
    queryKey: ['centrosCusto', empresaSelecionada?.id],
    queryFn: () => base44.entities.CentroCusto.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada?.id,
  });

  const { data: contacts = [] } = useQuery({
    queryKey: ['contatos', empresaSelecionada?.id],
    queryFn: () => base44.entities.Contato.filter({ empresa_id: empresaSelecionada?.id }),
    enabled: !!empresaSelecionada?.id,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.RegraOFX.create({ ...data, empresa_id: empresaSelecionada.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regrasOFX'] });
      setEditingRule(null);
      setIsCreating(false);
      toast.success('Regra criada com sucesso');
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.RegraOFX.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regrasOFX'] });
      setEditingRule(null);
      toast.success('Regra atualizada');
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.RegraOFX.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['regrasOFX'] });
      toast.success('Regra removida');
    }
  });

  const handleSave = () => {
    if (!editingRule?.padrao) {
      toast.error('O padrão é obrigatório');
      return;
    }
    if (isCreating) {
      createMutation.mutate(editingRule);
    } else {
      updateMutation.mutate({ id: editingRule.id, data: editingRule });
    }
  };

  const getCategoryName = (id) => categories.find(c => c.id === id)?.nome || '-';
  const getCostCenterName = (id) => costCenters.find(c => c.id === id)?.nome || '-';
  const getContactName = (id) => contacts.find(c => c.id === id)?.nome || '-';

  const debouncedSearch = useDebounce(searchText, 350);

  const filteredRules = rules.filter(r => {
    if (!debouncedSearch) return true;
    const s = debouncedSearch.toLowerCase();
    return r.padrao?.toLowerCase().includes(s) ||
      r.descricao_personalizada?.toLowerCase().includes(s) ||
      r.nome?.toLowerCase().includes(s) ||
      r.campo_memo?.toLowerCase().includes(s);
  });

  const { pagedData, page, setPage, totalPages, totalItems } = usePagination(filteredRules, PAGE_SIZE);

  const RuleForm = () => (
    <div className="border rounded-lg p-5 bg-slate-50 space-y-4">
      <p className="font-semibold text-sm text-slate-800">{isCreating ? 'Nova Regra' : 'Editar Regra'}</p>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <Label className="text-xs">Nome da Regra</Label>
          <Input className="h-9 text-sm mt-1" placeholder="Ex: Pagamento Visa" value={editingRule?.nome || ''} onChange={e => setEditingRule({...editingRule, nome: e.target.value})} />
        </div>
        <div>
          <Label className="text-xs">Padrão (texto para buscar no OFX) *</Label>
          <Input className="h-9 text-sm mt-1" placeholder="Ex: SUB CR VISA" value={editingRule?.padrao || ''} onChange={e => setEditingRule({...editingRule, padrao: e.target.value})} />
        </div>
        <div>
          <Label className="text-xs">Memo contém</Label>
          <Input className="h-9 text-sm mt-1" placeholder="Texto no campo memo (opcional)" value={editingRule?.campo_memo || ''} onChange={e => setEditingRule({...editingRule, campo_memo: e.target.value})} />
        </div>
        <div>
          <Label className="text-xs">Descrição Personalizada</Label>
          <Input className="h-9 text-sm mt-1" placeholder="Ex: PIX Visa" value={editingRule?.descricao_personalizada || ''} onChange={e => setEditingRule({...editingRule, descricao_personalizada: e.target.value})} />
        </div>
        <div>
          <Label className="text-xs">Tipo</Label>
          <Select value={editingRule?.tipo || 'none'} onValueChange={v => setEditingRule({...editingRule, tipo: v === 'none' ? '' : v})}>
            <SelectTrigger className="h-9 text-sm mt-1"><SelectValue placeholder="Selecione..." /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Nenhum</SelectItem>
              <SelectItem value="entrada">Entrada</SelectItem>
              <SelectItem value="saida">Saída</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Categoria</Label>
          <Select value={editingRule?.categoria_id || 'none'} onValueChange={v => setEditingRule({...editingRule, categoria_id: v === 'none' ? '' : v})}>
            <SelectTrigger className="h-9 text-sm mt-1"><SelectValue placeholder="Selecione..." /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Nenhuma</SelectItem>
              {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Centro de Custo</Label>
          <Select value={editingRule?.centro_custo_id || 'none'} onValueChange={v => setEditingRule({...editingRule, centro_custo_id: v === 'none' ? '' : v})}>
            <SelectTrigger className="h-9 text-sm mt-1"><SelectValue placeholder="Selecione..." /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Nenhum</SelectItem>
              {costCenters.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Fornecedor / Cliente</Label>
          <Select value={editingRule?.contato_id || 'none'} onValueChange={v => setEditingRule({...editingRule, contato_id: v === 'none' ? '' : v})}>
            <SelectTrigger className="h-9 text-sm mt-1"><SelectValue placeholder="Selecione..." /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Nenhum</SelectItem>
              {contacts.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-3 pt-5">
          <Switch
            checked={editingRule?.ativo !== false}
            onCheckedChange={v => setEditingRule({...editingRule, ativo: v})}
          />
          <Label className="text-xs">Regra ativa</Label>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" size="sm" onClick={() => { setEditingRule(null); setIsCreating(false); }}>Cancelar</Button>
        <Button size="sm" className="bg-brand hover:bg-brand-hover" onClick={handleSave} disabled={createMutation.isPending || updateMutation.isPending}>
          {(createMutation.isPending || updateMutation.isPending) && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
          {isCreating ? 'Criar Regra' : 'Salvar Alterações'}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="p-6 lg:p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Settings2 className="w-6 h-6" /> Regras OFX
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Defina padrões para classificar automaticamente transações importadas do OFX.
          </p>
        </div>
        {!editingRule && (
          <Button className="bg-brand hover:bg-brand-hover gap-2" onClick={() => { setEditingRule({ ativo: true }); setIsCreating(true); }}>
            <Plus className="w-4 h-4" /> Nova Regra
          </Button>
        )}
      </div>

      {editingRule && <RuleForm />}

      <div className="flex flex-wrap items-center gap-3 mt-6 mb-4">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="h-9 pl-9 w-[250px] text-sm" placeholder="Buscar regras..." value={searchText} onChange={e => setSearchText(e.target.value)} />
        </div>
        <span className="text-xs text-slate-500">{totalItems} regra(s)</span>
      </div>

      <div className="rounded-lg border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Padrão</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead>C. Custo</TableHead>
              <TableHead>Contato</TableHead>
              <TableHead>Ativo</TableHead>
              <TableHead className="w-[90px]">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-slate-400" />
                </TableCell>
              </TableRow>
            ) : filteredRules.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-slate-400 text-sm">
                  Nenhuma regra encontrada
                </TableCell>
              </TableRow>
            ) : (
              pagedData.map(rule => (
                <TableRow key={rule.id}>
                  <TableCell className="font-medium text-sm">
                    {rule.nome && <span className="block text-xs text-slate-700 font-semibold mb-0.5">{rule.nome}</span>}
                    <Badge variant="outline" className="font-mono text-xs">{rule.padrao}</Badge>
                    {rule.campo_memo && <Badge variant="outline" className="font-mono text-xs ml-1 text-slate-400">memo: {rule.campo_memo}</Badge>}
                    {rule.descricao_personalizada && (
                      <span className="block text-xs text-slate-400 mt-0.5">{rule.descricao_personalizada}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    {rule.tipo ? (
                      <Badge className={rule.tipo === 'entrada' ? 'bg-green-100 text-green-700 hover:bg-green-100' : 'bg-red-100 text-red-700 hover:bg-red-100'}>
                        {rule.tipo === 'entrada' ? 'Entrada' : 'Saída'}
                      </Badge>
                    ) : <span className="text-slate-300">-</span>}
                  </TableCell>
                  <TableCell className="text-sm text-slate-600">{rule.categoria_id ? getCategoryName(rule.categoria_id) : '-'}</TableCell>
                  <TableCell className="text-sm text-slate-600">{rule.centro_custo_id ? getCostCenterName(rule.centro_custo_id) : '-'}</TableCell>
                  <TableCell className="text-sm text-slate-600">{rule.contato_id ? getContactName(rule.contato_id) : '-'}</TableCell>
                  <TableCell>
                    <Badge className={rule.ativo !== false ? 'bg-green-100 text-green-700 hover:bg-green-100' : 'bg-slate-100 text-slate-500 hover:bg-slate-100'}>
                      {rule.ativo !== false ? 'Sim' : 'Não'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-slate-700"
                        onClick={() => { setEditingRule({ ...rule }); setIsCreating(false); }}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-red-400 hover:text-red-600 hover:bg-red-50"
                        onClick={() => deleteMutation.mutate(rule.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <PaginationBar page={page} totalPages={totalPages} totalItems={totalItems} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>
    </div>
  );
}