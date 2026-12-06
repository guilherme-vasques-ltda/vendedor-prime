import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { FileText, Loader2, History } from 'lucide-react';

export default function OFXImportHistory({ empresaId, contas }) {
  const { data: historyRaw, isLoading } = useQuery({
    queryKey: ['historico-ofx', empresaId],
    queryFn: async () => {
      const result = await base44.entities.HistoricoImportacaoOFX.filter(
        { empresa_id: empresaId }, 
        '-data_importacao', 
        10
      );
      return Array.isArray(result) ? result : (result?.data || []);
    },
    enabled: !!empresaId
  });
  const history = historyRaw || [];

  if (isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="w-6 h-6 animate-spin text-brand" />
      </div>
    );
  }

  if (history.length === 0) {
    return null;
  }

  const getContaNome = (id) => {
      const conta = contas.find(c => c.id === id);
      return conta ? conta.nome : 'Conta não encontrada';
  };

  return (
    <Card className="border-slate-200 shadow-sm mt-8">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-slate-500" />
          <CardTitle className="text-lg font-medium text-slate-800">Histórico de Importações</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[180px]">Data</TableHead>
                <TableHead>Arquivo</TableHead>
                <TableHead>Conta</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right text-emerald-600">Conciliados</TableHead>
                <TableHead className="text-right text-blue-600">Novos</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-slate-600">
                    {item.data_importacao ? format(new Date(item.data_importacao), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR }) : '-'}
                  </TableCell>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2 text-slate-700">
                      <FileText className="w-4 h-4 text-slate-400" />
                      {item.arquivo_nome}
                    </div>
                  </TableCell>
                  <TableCell className="text-slate-600">
                    {getContaNome(item.conta_id)}
                  </TableCell>
                  <TableCell className="text-right font-medium text-slate-700">
                    {item.total_transacoes}
                  </TableCell>
                  <TableCell className="text-right text-emerald-600 font-medium">
                    {item.conciliados}
                  </TableCell>
                  <TableCell className="text-right text-blue-600 font-medium">
                    {item.novos}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}