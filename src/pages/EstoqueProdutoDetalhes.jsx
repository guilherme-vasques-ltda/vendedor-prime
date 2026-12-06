import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2, ArrowLeft, Boxes, DollarSign, Warehouse } from 'lucide-react';
import { Link } from 'react-router-dom';
import { createPageUrl } from '@/utils';

export default function EstoqueProdutoDetalhes() {
  const { empresaSelecionada } = useEmpresa();
  const [searchParams] = useSearchParams();
  const produtoId = searchParams.get('id');

  const formatCurrency = (val) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
  const formatNumber = (val) => new Intl.NumberFormat('pt-BR').format(val || 0);
  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('pt-BR');
  };

  const getTipoLabel = (tipo) => {
    const labels = {
      'entrada': 'Entrada NF-e',
      'entrada_manual': 'Entrada Manual',
      'ajuste_positivo': 'Ajuste +',
      'saida': 'Saída',
      'venda': 'Venda',
      'perda': 'Perda',
      'ajuste_negativo': 'Ajuste -',
      'transferencia_saida': 'Transf. Saída',
      'transferencia_entrada': 'Transf. Entrada'
    };
    return labels[tipo] || tipo;
  };

  const getTipoBadgeColor = (tipo) => {
    const greenTypes = ['entrada', 'entrada_manual', 'ajuste_positivo', 'transferencia_entrada'];
    const redTypes = ['saida', 'venda', 'perda', 'ajuste_negativo'];
    const blueTypes = ['transferencia_saida'];
    
    if (greenTypes.includes(tipo)) {
      return 'bg-emerald-100 text-emerald-800';
    }
    if (redTypes.includes(tipo)) {
      return 'bg-red-100 text-red-800';
    }
    if (blueTypes.includes(tipo)) {
      return 'bg-blue-100 text-blue-800';
    }
    return 'bg-slate-100 text-slate-800';
  };

  const { data: detalhesData, isLoading } = useQuery({
    queryKey: ['estoque-produto-detalhes', produtoId, empresaSelecionada?.id],
    queryFn: async () => {
      if (!empresaSelecionada || !produtoId) return null;
      const res = await fetch(`/api/estoque/produto/${produtoId}?empresa_id=${empresaSelecionada.id}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch product details');
      return res.json();
    },
    enabled: !!empresaSelecionada && !!produtoId
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand" />
      </div>
    );
  }

  if (!detalhesData) {
    return (
      <div className="p-6 lg:p-8">
        <div className="text-center py-12">
          <p className="text-slate-500">Produto não encontrado</p>
        </div>
      </div>
    );
  }

  const { produto, saldos, movimentacoes, totais } = detalhesData;

  return (
    <div className="p-6 lg:p-8 space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" asChild>
          <Link to={createPageUrl('EstoqueVisaoGeral')} className="gap-2">
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </Link>
        </Button>
      </div>

      <div>
        <h1 className="text-2xl font-bold text-slate-800">{produto?.nome || '-'}</h1>
        <p className="text-slate-500">SKU: {produto?.sku || '-'}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Quantidade Total</CardTitle>
            <Boxes className="w-4 h-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(totais?.quantidade || 0)}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Valor Total</CardTitle>
            <DollarSign className="w-4 h-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totais?.valor || 0)}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">Depósitos</CardTitle>
            <Warehouse className="w-4 h-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{saldos?.length || 0}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Saldos por Depósito</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Depósito</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                  <TableHead className="text-right">Custo Médio (R$)</TableHead>
                  <TableHead className="text-right">Valor Total (R$)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {saldos && saldos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-6 text-slate-500">
                      Nenhum saldo cadastrado
                    </TableCell>
                  </TableRow>
                ) : (
                  saldos?.map((saldo, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="font-medium">{saldo.deposito_nome || '-'}</TableCell>
                      <TableCell>{saldo.deposito_tipo || '-'}</TableCell>
                      <TableCell className="text-right">{formatNumber(saldo.quantidade || 0)}</TableCell>
                      <TableCell className="text-right">{formatCurrency(saldo.custo_medio || 0)}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(saldo.valor_total || 0)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Movimentações</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Depósito</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                  <TableHead className="text-right">Custo Unit. (R$)</TableHead>
                  <TableHead className="text-right">Custo Total (R$)</TableHead>
                  <TableHead>Referência</TableHead>
                  <TableHead>NF-e</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movimentacoes && movimentacoes.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-6 text-slate-500">
                      Nenhuma movimentação registrada
                    </TableCell>
                  </TableRow>
                ) : (
                  movimentacoes?.map((mov, idx) => (
                    <TableRow key={idx}>
                      <TableCell>{formatDate(mov.data_movimento)}</TableCell>
                      <TableCell>
                        <Badge className={getTipoBadgeColor(mov.tipo)}>
                          {getTipoLabel(mov.tipo)}
                        </Badge>
                      </TableCell>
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
                      <TableCell>{mov.referencia || '-'}</TableCell>
                      <TableCell>
                        <div>
                          {mov.nf_numero ? (
                            <div>
                              <div className="font-mono text-xs">{mov.nf_numero}</div>
                              {mov.nf_fornecedor && <div className="text-xs text-slate-500">{mov.nf_fornecedor}</div>}
                            </div>
                          ) : (
                            <span className="text-slate-500">-</span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
