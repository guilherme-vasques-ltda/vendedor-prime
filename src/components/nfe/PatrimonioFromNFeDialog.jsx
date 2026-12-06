import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { Loader2, Package } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { formatCurrency as formatBRL } from '@/lib/formatters';

export default function PatrimonioFromNFeDialog({ nota, open, onClose, empresaId, queryClient }) {
  const [creating, setCreating] = useState(false);
  const [vidaUtilDias, setVidaUtilDias] = useState(3650);

  const { data: itens, isLoading: loadingItens } = useQuery({
    queryKey: ['nfe-itens-patrimonio', nota?.id],
    queryFn: async () => {
      const res = await fetch(`/api/nfe/${nota.id}/itens`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
    enabled: !!nota?.id,
  });

  const { data: existingAssets, isLoading: loadingAssets, refetch: refetchAssets } = useQuery({
    queryKey: ['nfe-patrimonio-assets', nota?.id],
    queryFn: async () => {
      const res = await fetch(`/api/entities/PatrimonioAtivo?nota_fiscal_id=${nota.id}&empresa_id=${empresaId}`, { credentials: 'include' });
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!nota?.id && !!empresaId,
  });

  const hasAssets = existingAssets && existingAssets.length > 0;

  const calcCustoFinal = (item) => {
    const vProd = Number(item.v_prod || 0);
    const icmsVst = Number(item.icms_vst || 0);
    const ipiVipi = Number(item.ipi_vipi || 0);
    return vProd + (icmsVst > 0 ? icmsVst : 0) + (ipiVipi > 0 ? ipiVipi : 0);
  };

  const handleCriar = async () => {
    if (!vidaUtilDias || Number(vidaUtilDias) <= 0) {
      toast.error('Informe o período de depreciação em dias');
      return;
    }
    setCreating(true);
    try {
      await base44.functions.invoke('criarAtivosFromNFe', {
        notaFiscalId: nota.id,
        empresaId,
        vidaUtilDias: Number(vidaUtilDias),
      });
      toast.success('Ativos criados com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['nfe-patrimonio-map'] });
      queryClient.invalidateQueries({ queryKey: ['nfe-patrimonio-assets'] });
      refetchAssets();
    } catch (err) {
      toast.error('Erro ao criar ativos: ' + (err.data?.error || err.message));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Package className="w-5 h-5 text-orange-600" />
            Criar Ativos - NF {nota?.nnf || ''}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="bg-slate-50 rounded-lg p-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <div><span className="text-slate-400">Fornecedor:</span> <span className="font-medium">{nota?.emit_x_nome || '-'}</span></div>
              <div><span className="text-slate-400">Valor NF:</span> <span className="font-medium">{formatBRL(nota?.total_vnf)}</span></div>
            </div>
          </div>

          {loadingItens || loadingAssets ? (
            <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 animate-spin text-brand" /></div>
          ) : hasAssets ? (
            <div>
              <div className="text-sm font-semibold text-slate-700 mb-2">Ativos Já Criados</div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left text-xs text-slate-400 uppercase py-2 pr-3">Código</th>
                      <th className="text-left text-xs text-slate-400 uppercase py-2 pr-3">Descrição</th>
                      <th className="text-right text-xs text-slate-400 uppercase py-2 pr-3">Valor</th>
                      <th className="text-center text-xs text-slate-400 uppercase py-2">Vida Útil</th>
                    </tr>
                  </thead>
                  <tbody>
                    {existingAssets.map((a) => (
                      <tr key={a.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 pr-3 font-mono text-xs">{a.codigo}</td>
                        <td className="py-2 pr-3">{a.descricao}</td>
                        <td className="py-2 pr-3 text-right font-medium">{formatBRL(a.valor_aquisicao)}</td>
                        <td className="py-2 text-center">{a.vida_util_meses} meses</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex justify-end">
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
              <div className="text-sm font-semibold text-slate-700 mb-2">Itens da NF-e</div>
              {itens && itens.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left text-xs text-slate-400 uppercase py-2 pr-3">Nº</th>
                        <th className="text-left text-xs text-slate-400 uppercase py-2 pr-3">Produto</th>
                        <th className="text-right text-xs text-slate-400 uppercase py-2 pr-3">Qtd</th>
                        <th className="text-right text-xs text-slate-400 uppercase py-2">Custo Final</th>
                      </tr>
                    </thead>
                    <tbody>
                      {itens.map((item, idx) => (
                        <tr key={idx} className="border-b border-slate-100 last:border-0">
                          <td className="py-2 pr-3">{item.n_item}</td>
                          <td className="py-2 pr-3">{item.x_prod}</td>
                          <td className="py-2 pr-3 text-right">{Number(item.q_com || 0).toLocaleString('pt-BR')} {item.u_com || ''}</td>
                          <td className="py-2 text-right font-medium">{formatBRL(calcCustoFinal(item))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Nenhum item encontrado.</p>
              )}

              <div className="mt-4 space-y-3">
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1 block">Período de Depreciação (dias)</label>
                  <Input
                    type="number"
                    min="1"
                    value={vidaUtilDias}
                    onChange={(e) => setVidaUtilDias(e.target.value)}
                    placeholder="Ex: 3650 (10 anos)"
                    className="w-48"
                  />
                  <span className="text-xs text-slate-400 mt-1 block">
                    {vidaUtilDias > 0 ? `≈ ${Math.ceil(Number(vidaUtilDias) / 30)} meses (${(Number(vidaUtilDias) / 365).toFixed(1)} anos)` : ''}
                  </span>
                </div>

                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={onClose}>Cancelar</Button>
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    disabled={creating || !vidaUtilDias || Number(vidaUtilDias) <= 0}
                    onClick={handleCriar}
                  >
                    {creating ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Package className="w-4 h-4 mr-1" />}
                    Criar Ativos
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
