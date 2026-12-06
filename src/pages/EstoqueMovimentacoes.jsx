import React, { useState, useMemo } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Search } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/Spinner';
import { PageLayout, PageHeader } from '@/components/ui/PageLayout';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { useDebounce } from '@/hooks/useDebounce';
import { usePagination } from '@/hooks/usePagination';
import { formatCurrency, formatNumber, formatDate } from '@/lib/formatters';

const PAGE_SIZE = 50;
const TIPO_LABELS = {
  'entrada': 'Entrada NF-e', 'entrada_manual': 'Entrada Manual', 'ajuste_positivo': 'Ajuste +',
  'saida': 'Saída', 'saida_nfe': 'Saída NF-e', 'venda': 'Venda', 'perda': 'Perda', 'ajuste_negativo': 'Ajuste -',
  'transferencia_saida': 'Transf. Saída', 'transferencia_entrada': 'Transf. Entrada'
};

const GREEN_TYPES = ['entrada', 'entrada_manual', 'ajuste_positivo', 'transferencia_entrada'];
const BLUE_TYPES = ['transferencia_saida'];

function getBadgeClass(tipo) {
  if (GREEN_TYPES.includes(tipo)) return 'bg-emerald-100 text-emerald-800';
  if (BLUE_TYPES.includes(tipo)) return 'bg-blue-100 text-blue-800';
  return 'bg-red-100 text-red-800';
}

export default function EstoqueMovimentacoes() {
  const { empresaSelecionada } = useEmpresa();
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('');

  const debouncedSearch = useDebounce(searchTerm, 350);

  const { data: movimentacoesData, isLoading } = useQuery({
    queryKey: ['estoque-movimentacoes', empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada) return null;
      const res = await fetch(`/api/estoque/movimentacoes?empresa_id=${empresaSelecionada.id}&limit=500`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch movements');
      return res.json();
    },
    enabled: !!empresaSelecionada
  });

  const movimentacoes = movimentacoesData || [];

  const tiposUnicos = useMemo(() => {
    const tipos = [...new Set(movimentacoes.map(m => m.tipo))];
    return tipos.sort();
  }, [movimentacoes]);

  const filteredMovimentacoes = useMemo(() => {
    let result = movimentacoes;
    if (filtroTipo) {
      result = result.filter(m => m.tipo === filtroTipo);
    }
    if (debouncedSearch) {
      const term = debouncedSearch.toLowerCase();
      result = result.filter(m =>
        (m.produto_nome || '').toLowerCase().includes(term) ||
        (m.nf_numero || '').toLowerCase().includes(term) ||
        (m.nf_fornecedor || '').toLowerCase().includes(term) ||
        (m.deposito_nome || '').toLowerCase().includes(term)
      );
    }
    return result;
  }, [movimentacoes, filtroTipo, debouncedSearch]);

  const { pagedData, page, setPage, totalPages, totalItems } = usePagination(filteredMovimentacoes, PAGE_SIZE);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <Spinner size="lg" />
        <p className="text-slate-500 text-sm">Carregando movimentações...</p>
      </div>
    );
  }

  return (
    <PageLayout>
      <PageHeader
        title="Movimentações de Estoque"
        subtitle="Histórico de todas as movimentações de inventário"
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Buscar por produto, NF-e, fornecedor..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={filtroTipo || '__all__'} onValueChange={(v) => setFiltroTipo(v === '__all__' ? '' : v)}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="Tipo de Movimentação" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todos os Tipos</SelectItem>
            {tiposUnicos.map(t => (
              <SelectItem key={t} value={t}>{TIPO_LABELS[t] || t}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-sm text-slate-500">{totalItems} registros</span>
      </div>

      <Card>
        <CardContent className="pt-6 p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Depósito</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                  <TableHead className="text-right">Custo Unit.</TableHead>
                  <TableHead className="text-right">Custo Total</TableHead>
                  <TableHead>NF-e</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-10 text-slate-400">
                      {searchTerm ? 'Nenhum resultado para a busca.' : 'Nenhuma movimentação encontrada.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedData.map((mov, idx) => (
                    <TableRow key={idx}>
                      <TableCell>{formatDate(mov.data_movimento)}</TableCell>
                      <TableCell>
                        <Badge className={getBadgeClass(mov.tipo)}>
                          {TIPO_LABELS[mov.tipo] || mov.tipo}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">{mov.produto_nome || '-'}</TableCell>
                      <TableCell>
                        <div>
                          <div>{mov.deposito_nome || '-'}</div>
                          {mov.deposito_destino_nome && (
                            <div className="text-xs text-slate-500">→ {mov.deposito_destino_nome}</div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">{formatNumber(mov.quantidade || 0)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(mov.custo_unitario || 0)}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(mov.custo_total || 0)}</TableCell>
                      <TableCell>
                        {mov.nf_numero ? (
                          <div>
                            <div className="font-mono text-xs">{mov.nf_numero}</div>
                            {mov.nf_fornecedor && <div className="text-xs text-slate-500">{mov.nf_fornecedor}</div>}
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>
    </PageLayout>
  );
}
