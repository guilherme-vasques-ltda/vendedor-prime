import React, { useState } from 'react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, Loader2, Box, TrendingDown, Calculator } from 'lucide-react';
import AtivoForm from '@/components/patrimonio/AtivoForm';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { toast } from 'sonner';
import { usePagination } from '@/hooks/usePagination';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { formatCurrency } from '@/lib/formatters';

const PAGE_SIZE = 50;

export default function Patrimonio() {
  const { empresaSelecionada } = useEmpresa();
  const [showForm, setShowForm] = useState(false);
  const [isCalculating, setIsCalculating] = useState(false);
  const queryClient = useQueryClient();

  const handleCalcularDepreciacao = async () => {
    if (!empresaSelecionada) return;
    setIsCalculating(true);
    try {
      await base44.functions.invoke('calculateDepreciation', { empresaId: empresaSelecionada.id });
      toast.success('Depreciação calculada com sucesso!');
      queryClient.invalidateQueries(['balancoPatrimonial']);
    } catch (error) {
      toast.error('Erro ao calcular depreciação');
    } finally {
      setIsCalculating(false);
    }
  };

  // Fetch Report Data to populate Dashboard and Table
  const { data, isLoading } = useQuery({
    queryKey: ['balancoPatrimonial', empresaSelecionada?.id],
    queryFn: async () => {
        if (!empresaSelecionada) return null;
        const res = await base44.functions.invoke('getBalancoPatrimonial', { empresaId: empresaSelecionada.id });
        return res.data;
    },
    enabled: !!empresaSelecionada
  });

  const { data: reportData = [], summary = {} } = data || {};

  // Flatten items for the table
  const allAssets = Array.isArray(reportData) ? reportData.flatMap(cat => cat.itens || []) : [];
  const { pagedData, page, setPage, totalPages, totalItems } = usePagination(allAssets, PAGE_SIZE);

  if (isLoading) {
    return <div className="min-h-screen flex flex-col items-center justify-center gap-3"><Loader2 className="w-8 h-8 animate-spin text-brand" /><p className="text-slate-500 text-sm">Carregando...</p></div>;
  }

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Patrimônio</h1>
          <p className="text-slate-500">Gestão de Ativos Imobilizados</p>
        </div>
        <div className="flex gap-2">
            <Button variant="outline" asChild>
                <Link to={createPageUrl('BalancoPatrimonial')}>Ver Balanço Patrimonial</Link>
            </Button>
            <Button variant="outline" onClick={handleCalcularDepreciacao} disabled={isCalculating} className="gap-2">
              {isCalculating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
              Calcular Depreciação
            </Button>
            <Button onClick={() => setShowForm(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Adicionar Ativo
            </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Valor de Aquisição</CardTitle>
                <Box className="w-4 h-4 text-slate-500" />
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold">{formatCurrency(summary.total_aquisicao || 0)}</div>
            </CardContent>
        </Card>
        <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Depreciação Acumulada</CardTitle>
                <TrendingDown className="w-4 h-4 text-red-500" />
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold text-red-600">{formatCurrency(summary.total_depreciacao || 0)}</div>
            </CardContent>
        </Card>
        <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Valor Contábil Atual</CardTitle>
                <Box className="w-4 h-4 text-emerald-500" />
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold text-emerald-600">{formatCurrency(summary.valor_contabil_total || 0)}</div>
            </CardContent>
        </Card>
      </div>

      {/* Assets Table */}
      <Card>
        <CardHeader>
            <CardTitle>Ativos Cadastrados</CardTitle>
        </CardHeader>
        <CardContent>
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Código</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Categoria</TableHead>
                        <TableHead>Aquisição</TableHead>
                        <TableHead className="text-right">Valor Aquis.</TableHead>
                        <TableHead className="text-right">Valor Atual</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead></TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {allAssets.length === 0 ? (
                        <TableRow><TableCell colSpan={8} className="text-center py-6 text-slate-500">Nenhum ativo cadastrado.</TableCell></TableRow>
                    ) : (
                        pagedData.map(asset => (
                            <TableRow key={asset.id}>
                                <TableCell className="font-mono text-xs">{asset.codigo || '-'}</TableCell>
                                <TableCell className="font-medium">{asset.descricao}</TableCell>
                                <TableCell>{asset.categoria}</TableCell>
                                <TableCell>{new Date(asset.data_aquisicao).toLocaleDateString('pt-BR')}</TableCell>
                                <TableCell className="text-right">{formatCurrency(asset.valor_aquisicao)}</TableCell>
                                <TableCell className="text-right font-bold text-slate-700">{formatCurrency(asset.valor_contabil)}</TableCell>
                                <TableCell>
                                    <Badge variant={asset.status === 'em_uso' ? 'success' : 'secondary'} className={asset.status === 'em_uso' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-800'}>
                                        {asset.status === 'em_uso' ? 'Em Uso' : asset.status}
                                    </Badge>
                                </TableCell>
                                <TableCell>
                                    <Button variant="ghost" size="sm" asChild>
                                        <Link to={createPageUrl(`AtivoDetalhes?id=${asset.id}`)}>Detalhes</Link>
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
            <PaginationBar page={page} totalPages={totalPages} totalItems={totalItems} pageSize={PAGE_SIZE} onPageChange={setPage} />
        </CardContent>
      </Card>

      <AtivoForm open={showForm} onClose={() => setShowForm(false)} />
    </div>
  );
}