import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Loader2, DollarSign } from 'lucide-react';

const formatBRL = (value) => {
  const num = Number(value);
  if (isNaN(num)) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num);
};

function LancarContasPagarDialog({ nota, open, onClose, contasList, selectedContaId, setSelectedContaId, empresaId, alreadyLaunched, onSuccess, categorias, centrosCusto, defaultCategoriaId, defaultCentroCustoId }) {
  const [launching, setLaunching] = useState(false);
  const [estornando, setEstornando] = useState(false);
  const [categoriaId, setCategoriaId] = useState(defaultCategoriaId || '');
  const [centroCustoId, setCentroCustoId] = useState(defaultCentroCustoId || '');

  const categoryOptions = React.useMemo(() => {
    if (!categorias || !categorias.length) return [];
    const catMap = new Map(categorias.map(c => [c.id, c]));
    const childIds = new Set(categorias.filter(c => c.parent_id).map(c => c.parent_id));
    const leaves = categorias.filter(c => !childIds.has(c.id));
    return leaves.map(c => {
      let hierarchy = c.nome;
      let current = c;
      while (current.parent_id && catMap.has(current.parent_id)) {
        current = catMap.get(current.parent_id);
        hierarchy = current.nome + ' > ' + hierarchy;
      }
      const hasParent = hierarchy.includes(' > ');
      const parentPath = hasParent ? hierarchy.substring(0, hierarchy.lastIndexOf(' > ')) : '';
      return {
        value: c.id,
        label: hierarchy,
        searchLabel: c.nome,
        render: (
          <span>
            {parentPath && <span className="text-xs text-muted-foreground mr-1">{parentPath} &gt;</span>}
            <span className="font-medium">{c.nome}</span>
          </span>
        ),
      };
    }).sort((a, b) => a.label.localeCompare(b.label));
  }, [categorias]);
  const isDevolucaoCompra = nota?.classificacao === 'devolucao_compra';
  const tituloFinanceiro = isDevolucaoCompra ? 'Contas a Receber' : 'Contas a Pagar';
  const queryClient = useQueryClient();

  const { data: duplicatas } = useQuery({
    queryKey: ['nfe-duplicatas-dialog', nota?.id],
    queryFn: () => fetch(`/api/nfe/${nota.id}/duplicatas`, { credentials: 'include' }).then(r => r.json()),
    enabled: !!nota?.id,
  });

  const { data: lancamentos, refetch: refetchLanc } = useQuery({
    queryKey: ['nfe-lancamentos-dialog', nota?.id],
    queryFn: () => fetch(`/api/nfe/${nota.id}/lancamentos`, { credentials: 'include' }).then(r => r.json()),
    enabled: !!nota?.id,
  });

  const hasLancamentos = lancamentos && lancamentos.length > 0;
  const allPaid = hasLancamentos && lancamentos.every(l => l.status === 'pago');
  const somePaid = hasLancamentos && lancamentos.some(l => l.status === 'pago');

  const handleLancar = async () => {
    if (!selectedContaId) {
      toast.error('Selecione uma conta para lançar');
      return;
    }
    setLaunching(true);
    try {
      await base44.functions.invoke('lancarContasPagarNFe', {
        notaFiscalId: nota.id,
        contaId: selectedContaId,
        empresaId,
        categoriaId: categoriaId || null,
        centroCustoId: centroCustoId || null,
      });
      toast.success(`${tituloFinanceiro} lançadas com sucesso!`);
      queryClient.invalidateQueries({ queryKey: ['nfe-lancamentos-map'] });
      queryClient.invalidateQueries({ queryKey: ['nfe-lancamentos-dialog'] });
      refetchLanc();
    } catch (err) {
      toast.error('Erro ao lançar: ' + err.message);
    } finally {
      setLaunching(false);
    }
  };

  const handleEstornar = async () => {
    setEstornando(true);
    try {
      await base44.functions.invoke('estornarContasPagarNFe', {
        notaFiscalId: nota.id,
        empresaId,
      });
      toast.success('Lançamentos estornados com sucesso');
      queryClient.invalidateQueries({ queryKey: ['nfe-lancamentos-map'] });
      queryClient.invalidateQueries({ queryKey: ['nfe-lancamentos-dialog'] });
      refetchLanc();
    } catch (err) {
      toast.error('Erro ao estornar: ' + err.message);
    } finally {
      setEstornando(false);
    }
  };

  const formatDateShort = (d) => {
    if (!d) return '-';
    try {
      const dt = typeof d === 'string' ? new Date(d.includes('T') ? d : d + 'T00:00:00') : d;
      return dt.toLocaleDateString('pt-BR');
    } catch { return d; }
  };

  return (
    <Dialog open={open} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-600" />
            {tituloFinanceiro} - NF {nota?.nnf || ''}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="bg-slate-50 rounded-lg p-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <div><span className="text-slate-400">Fornecedor:</span> <span className="font-medium">{nota?.emit_x_nome || '-'}</span></div>
              <div><span className="text-slate-400">Valor NF:</span> <span className="font-medium">{formatBRL(nota?.total_vnf)}</span></div>
            </div>
          </div>

          {hasLancamentos ? (
            <div>
              <div className="text-sm font-semibold text-slate-700 mb-2">Lançamentos Existentes</div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left text-xs text-slate-400 uppercase py-2 pr-3">Parcela</th>
                      <th className="text-left text-xs text-slate-400 uppercase py-2 pr-3">Vencimento</th>
                      <th className="text-left text-xs text-slate-400 uppercase py-2 pr-3">Conta</th>
                      <th className="text-right text-xs text-slate-400 uppercase py-2 pr-3">Valor</th>
                      <th className="text-center text-xs text-slate-400 uppercase py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lancamentos.map((l) => (
                      <tr key={l.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 pr-3">{l.parcela_atual}/{l.total_parcelas}</td>
                        <td className="py-2 pr-3">{formatDateShort(l.data_vencimento)}</td>
                        <td className="py-2 pr-3 text-slate-500">{l.conta_nome || '-'}</td>
                        <td className="py-2 pr-3 text-right font-medium">{formatBRL(l.valor)}</td>
                        <td className="py-2 text-center">
                          <Badge variant="outline" className={l.status === 'pago' ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-amber-300 bg-amber-50 text-amber-700'}>
                            {l.status === 'pago' ? 'Pago' : 'Pendente'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex justify-between">
                {!allPaid ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={estornando || somePaid}
                    onClick={handleEstornar}
                    title={somePaid ? 'Não é possível estornar com parcelas pagas' : 'Estornar lançamentos'}
                  >
                    {estornando ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
                    Estornar Lançamentos
                  </Button>
                ) : <div />}
                <Button
                  size="default"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-6"
                  onClick={() => onClose()}
                >
                  Concluir
                </Button>
              </div>
            </div>
          ) : (
            <div>
              <div className="text-sm font-semibold text-slate-700 mb-2">Duplicatas a Lançar</div>
              {duplicatas && duplicatas.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left text-xs text-slate-400 uppercase py-2 pr-3">Nº</th>
                        <th className="text-left text-xs text-slate-400 uppercase py-2 pr-3">Vencimento</th>
                        <th className="text-right text-xs text-slate-400 uppercase py-2">Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {duplicatas.map((dup, idx) => (
                        <tr key={idx} className="border-b border-slate-100 last:border-0">
                          <td className="py-2 pr-3">{dup.n_dup || '-'}</td>
                          <td className="py-2 pr-3">{formatDateShort(dup.d_venc)}</td>
                          <td className="py-2 text-right font-medium">{formatBRL(dup.v_dup)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Nenhuma duplicata encontrada. Será criado um lançamento único com o valor total da NF.</p>
              )}

              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium text-slate-700 mb-1 block">Conta para Lançamento</label>
                    <Select value={selectedContaId} onValueChange={setSelectedContaId}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Selecione a conta" />
                      </SelectTrigger>
                      <SelectContent>
                        {contasList.map((conta) => (
                          <SelectItem key={conta.id} value={conta.id}>
                            {conta.nome} {conta.conta_padrao ? '⭐' : ''} - {conta.tipo === 'corrente' ? 'CC' : conta.tipo === 'poupanca' ? 'Poup.' : conta.tipo}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-700 mb-1 block">Categoria</label>
                    <SearchableSelect
                      value={categoriaId}
                      onValueChange={setCategoriaId}
                      options={categoryOptions}
                      placeholder="Selecione..."
                    />
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1 block">Centro de Custo (Opcional)</label>
                  <Select value={centroCustoId} onValueChange={setCentroCustoId}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {centrosCusto.map(c => (
                        <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={onClose}>Cancelar</Button>
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    disabled={launching || !selectedContaId}
                    onClick={handleLancar}
                  >
                    {launching ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <DollarSign className="w-4 h-4 mr-1" />}
                    Lançar {tituloFinanceiro}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default LancarContasPagarDialog;
