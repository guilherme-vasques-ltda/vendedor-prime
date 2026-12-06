import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Layers, Plus, Link2, Unlink, Loader2, ArrowLeftRight, Trash2, Package, Barcode } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

const UNIDADES = ['UN', 'CX', 'PC', 'KG', 'LT', 'MT', 'M2', 'M3', 'PAR', 'DZ', 'TON'];

const ORIGENS_FALLBACK = [
    { code: '0', description: 'Nacional, exceto as indicadas nos códigos 3, 4, 5 e 8' },
    { code: '1', description: 'Estrangeira – Importação direta' },
    { code: '2', description: 'Estrangeira – Adquirida no mercado interno' },
    { code: '3', description: 'Nacional, mercadoria ou bem com Conteúdo de Importação superior a 40%' },
    { code: '4', description: 'Nacional, cuja produção tenha sido feita em conformidade com os processos produtivos básicos (PPB)' },
    { code: '5', description: 'Nacional, mercadoria ou bem com Conteúdo de Importação inferior ou igual a 40%' },
    { code: '6', description: 'Estrangeira – Importação direta, sem similar nacional (lista CAMEX)' },
    { code: '7', description: 'Estrangeira – Adquirida no mercado interno, sem similar nacional (lista CAMEX)' },
    { code: '8', description: 'Nacional, mercadoria ou bem com Conteúdo de Importação superior a 70%' },
];

const emptyForm = {
    sku: '',
    nome: '',
    marca: '',
    ean1: '',
    ean2: '',
    ncm: '',
    origem_codigo: '',
    unidade_padrao: '',
    tipo: 'SIMPLES',
    ativo: true,
};

function SectionHeader({ icon: Icon, title }) {
    return (
        <div className="flex items-center gap-2 pb-1">
            <Icon className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</span>
            <div className="flex-1 h-px bg-slate-200" />
        </div>
    );
}

function ProdutoFornecedoresSection({ produtoId }) {
    const { data: fornecedores = [], isLoading } = useQuery({
        queryKey: ['produto_fornecedores', produtoId],
        queryFn: async () => {
            const res = await fetch(`/api/produtos/${produtoId}/fornecedores`, { credentials: 'include' });
            if (!res.ok) return [];
            return res.json();
        },
        enabled: !!produtoId,
    });

    if (isLoading) {
        return (
            <div className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-center gap-2 text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="text-sm">Carregando fornecedores...</span>
                </div>
            </div>
        );
    }

    if (fornecedores.length === 0) {
        return (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
                <Unlink className="w-5 h-5 text-slate-300 mx-auto mb-2" />
                <span className="text-sm text-slate-400">Nenhum fornecedor vinculado</span>
            </div>
        );
    }

    return (
        <div className="space-y-2">
            {fornecedores.map((f) => {
                const fator = Number(f.fator_conversao) || 1;
                const tipo = f.fator_tipo || 'multiplicar';
                return (
                    <div key={f.id} className="flex items-center gap-3 bg-white rounded-lg p-3 border border-slate-100 shadow-sm">
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-slate-800">{f.nome_fantasia || f.razao_social}</span>
                            </div>
                            <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                                <span>Cód: <span className="font-mono text-slate-700">{f.supplier_item_code}</span></span>
                                {f.supplier_ean && <span>EAN: <span className="font-mono text-slate-700">{f.supplier_ean}</span></span>}
                                {f.unidade_fornecedor && <span>Un: {f.unidade_fornecedor}</span>}
                            </div>
                            {f.supplier_description && (
                                <p className="text-xs text-slate-400 mt-0.5 truncate" title={f.supplier_description}>{f.supplier_description}</p>
                            )}
                        </div>
                        {fator !== 1 && (
                            <div className={`text-xs font-semibold px-2 py-1 rounded ${tipo === 'multiplicar' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                                {tipo === 'multiplicar' ? '×' : '÷'} {fator}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

function ProdutoDeParaSection({ produtoId, empresaId }) {
    const queryClient = useQueryClient();
    const [newSerieId, setNewSerieId] = useState('');
    const [newCodigo, setNewCodigo] = useState('');
    const [adding, setAdding] = useState(false);

    const { data: mappings = [], isLoading } = useQuery({
        queryKey: ['produto_sku_canal', produtoId],
        queryFn: async () => {
            const res = await fetch(`/api/produto-sku-canal/${produtoId}`, { credentials: 'include' });
            if (!res.ok) return [];
            return res.json();
        },
        enabled: !!produtoId,
    });

    const { data: series = [] } = useQuery({
        queryKey: ['nf_series'],
        queryFn: async () => {
            const res = await fetch('/api/nf-series', { credentials: 'include' });
            if (!res.ok) return [];
            return res.json();
        },
    });

    const handleAdd = async () => {
        if (!newSerieId || !newCodigo.trim()) {
            toast.error('Selecione a série e informe o código do canal');
            return;
        }
        setAdding(true);
        try {
            const res = await fetch('/api/produto-sku-canal', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ empresa_id: empresaId, produto_id: produtoId, serie_id: newSerieId, codigo_canal: newCodigo.trim() }),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || 'Erro ao adicionar');
            }
            queryClient.invalidateQueries({ queryKey: ['produto_sku_canal', produtoId] });
            setNewSerieId('');
            setNewCodigo('');
            toast.success('Código de canal adicionado');
        } catch (err) {
            toast.error(err.message);
        } finally {
            setAdding(false);
        }
    };

    const handleDelete = async (id) => {
        try {
            await fetch(`/api/produto-sku-canal/${id}`, { method: 'DELETE', credentials: 'include' });
            queryClient.invalidateQueries({ queryKey: ['produto_sku_canal', produtoId] });
            toast.success('Mapeamento removido');
        } catch (err) {
            toast.error('Erro ao remover');
        }
    };

    if (isLoading) {
        return (
            <div className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-center gap-2 text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="text-sm">Carregando DE-PARA...</span>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {mappings.length > 0 && (
                <div className="space-y-2">
                    {mappings.map((m) => (
                        <div key={m.id} className="flex items-center gap-3 bg-white rounded-lg p-3 border border-slate-100 shadow-sm">
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <Badge variant="outline" className="text-xs border-blue-300 text-blue-700">Série {m.serie}</Badge>
                                    <span className="text-sm font-medium text-slate-700">{m.nome_canal || ''}</span>
                                </div>
                                <div className="flex items-center gap-2 mt-1">
                                    <span className="text-xs text-slate-500">Código:</span>
                                    <span className="text-sm font-mono text-slate-800">{m.codigo_canal}</span>
                                </div>
                            </div>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDelete(m.id)}
                                className="h-8 w-8 text-red-400 hover:text-red-600"
                            >
                                <Trash2 className="w-4 h-4" />
                            </Button>
                        </div>
                    ))}
                </div>
            )}

            {series.length > 0 ? (
                <div className="flex items-end gap-2 pt-1">
                    <div className="flex-1">
                        <Label className="text-xs text-slate-500 mb-1">Série / Canal</Label>
                        <Select value={newSerieId} onValueChange={setNewSerieId}>
                            <SelectTrigger className="h-9 text-sm bg-white">
                                <SelectValue placeholder="Selecione a série" />
                            </SelectTrigger>
                            <SelectContent>
                                {series.map((s) => (
                                    <SelectItem key={s.id} value={s.id}>
                                        Série {s.serie} — {s.nome_canal}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="flex-1">
                        <Label className="text-xs text-slate-500 mb-1">Código no Canal</Label>
                        <Input
                            value={newCodigo}
                            onChange={(e) => setNewCodigo(e.target.value)}
                            placeholder="Ex: AMZ-123"
                            className="h-9 text-sm bg-white"
                        />
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleAdd}
                        disabled={adding}
                        className="h-9 bg-blue-600 hover:bg-blue-700 text-white"
                    >
                        <Plus className="w-3 h-3 mr-1" />
                        Adicionar
                    </Button>
                </div>
            ) : (
                <p className="text-sm text-slate-400 italic">Cadastre séries de NF primeiro para vincular códigos de canal.</p>
            )}
        </div>
    );
}

export default function ProdutoForm({
    editingItem,
    onClose,
    onSave,
    isLoading,
    empresaId,
    allEstrutura = [],
    allProdutos = [],
}) {
    const [formData, setFormData] = useState(emptyForm);
    const [estruturaItems, setEstruturaItems] = useState([]);

    const { data: origensCodigo = [] } = useQuery({
        queryKey: ['origensCodigo'],
        queryFn: () => base44.entities.OrigemCodigo.list(),
        staleTime: Infinity,
    });

    const origensEfetivas = origensCodigo.length > 0 ? origensCodigo : ORIGENS_FALLBACK;

    const editingItemId = editingItem?.id;

    useEffect(() => {
        if (editingItem) {
            setFormData({
                sku: editingItem.sku || '',
                nome: editingItem.nome || '',
                marca: editingItem.marca || '',
                ean1: editingItem.ean1 || '',
                ean2: editingItem.ean2 || '',
                ncm: editingItem.ncm || '',
                origem_codigo: editingItem.origem_codigo || '',
                unidade_padrao: editingItem.unidade_padrao || '',
                tipo: editingItem.tipo || 'SIMPLES',
                ativo: editingItem.ativo !== undefined ? editingItem.ativo : true,
            });

            if (editingItem.tipo === 'KIT') {
                const kitItems = allEstrutura.filter(e => e.kit_produto_id === editingItem.id);
                setEstruturaItems(kitItems.map(e => ({
                    id: e.id,
                    componente_produto_id: e.componente_produto_id,
                    quantidade: Number(e.quantidade) || 1,
                })));
            } else {
                setEstruturaItems([]);
            }
        } else {
            setFormData(emptyForm);
            setEstruturaItems([]);
        }
    }, [editingItem, allEstrutura]);

    const addEstruturaItem = () => {
        setEstruturaItems([...estruturaItems, { componente_produto_id: '', quantidade: 1 }]);
    };

    const removeEstruturaItem = (idx) => {
        setEstruturaItems(estruturaItems.filter((_, i) => i !== idx));
    };

    const updateEstruturaItem = (idx, field, value) => {
        setEstruturaItems(estruturaItems.map((item, i) =>
            i === idx ? { ...item, [field]: value } : item
        ));
    };

    const handleSubmit = () => {
        if (!formData.sku || !formData.nome) {
            toast.error('SKU e Nome do Produto são obrigatórios');
            return;
        }

        if (formData.tipo === 'KIT') {
            const validItems = estruturaItems.filter(e => e.componente_produto_id && e.quantidade > 0);
            if (validItems.length === 0) {
                toast.error('Um KIT precisa ter pelo menos um componente na estrutura');
                return;
            }
            if (editingItem && validItems.some(e => e.componente_produto_id === editingItem.id)) {
                toast.error('Um KIT não pode conter a si mesmo como componente');
                return;
            }
        }

        onSave(formData, estruturaItems);
    };

    const produtosSimples = useMemo(() => {
        return allProdutos.filter(p => (p.tipo || 'SIMPLES') === 'SIMPLES');
    }, [allProdutos]);

    return (
        <div className="flex flex-col">
            <div className="space-y-5 py-4 px-1">
                <SectionHeader icon={Package} title="Informações Básicas" />

                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="sku" className="text-sm font-medium text-slate-700">SKU <span className="text-red-400">*</span></Label>
                        <Input
                            id="sku"
                            value={formData.sku}
                            onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                            placeholder="Ex: PROD-001"
                            className="font-mono h-9"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="tipo" className="text-sm font-medium text-slate-700">Tipo <span className="text-red-400">*</span></Label>
                        <Select
                            value={formData.tipo}
                            onValueChange={(value) => {
                                setFormData({ ...formData, tipo: value });
                                if (value === 'SIMPLES') setEstruturaItems([]);
                            }}
                        >
                            <SelectTrigger className="h-9">
                                <SelectValue placeholder="Tipo" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="SIMPLES">Simples</SelectItem>
                                <SelectItem value="KIT">Kit</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="nome" className="text-sm font-medium text-slate-700">Nome do Produto <span className="text-red-400">*</span></Label>
                    <Input
                        id="nome"
                        value={formData.nome}
                        onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                        placeholder="Nome completo do produto"
                        className="h-9"
                    />
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="marca" className="text-sm text-slate-600">Marca</Label>
                        <Input
                            id="marca"
                            value={formData.marca}
                            onChange={(e) => setFormData({ ...formData, marca: e.target.value })}
                            placeholder="Marca do produto"
                            className="h-9"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="unidade_padrao" className="text-sm text-slate-600">Unidade Padrão</Label>
                        <Select
                            value={formData.unidade_padrao}
                            onValueChange={(value) => setFormData({ ...formData, unidade_padrao: value })}
                        >
                            <SelectTrigger className="h-9">
                                <SelectValue placeholder="Selecione" />
                            </SelectTrigger>
                            <SelectContent>
                                {UNIDADES.map((u) => (
                                    <SelectItem key={u} value={u}>{u}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <div className="flex items-center justify-between py-2 px-3 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-700">Produto Ativo</span>
                        <span className="text-xs text-slate-400">— Inativos não aparecem nas vendas</span>
                    </div>
                    <Switch
                        id="ativo"
                        checked={formData.ativo}
                        onCheckedChange={(checked) => setFormData({ ...formData, ativo: checked })}
                    />
                </div>

                <SectionHeader icon={Barcode} title="Códigos e Fiscal" />

                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="ean1" className="text-xs text-slate-500">EAN Principal</Label>
                        <Input
                            id="ean1"
                            value={formData.ean1}
                            onChange={(e) => setFormData({ ...formData, ean1: e.target.value })}
                            placeholder="GTIN / EAN"
                            className="font-mono h-9 text-sm"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="ean2" className="text-xs text-slate-500">EAN Secundário</Label>
                        <Input
                            id="ean2"
                            value={formData.ean2}
                            onChange={(e) => setFormData({ ...formData, ean2: e.target.value })}
                            placeholder="Opcional"
                            className="font-mono h-9 text-sm"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="ncm" className="text-xs text-slate-500">NCM</Label>
                        <Input
                            id="ncm"
                            value={formData.ncm}
                            onChange={(e) => setFormData({ ...formData, ncm: e.target.value })}
                            placeholder="Nomenclatura Mercosul"
                            className="h-9 text-sm"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="origem_codigo" className="text-xs text-slate-500">Origem da Mercadoria</Label>
                        <Select
                            value={formData.origem_codigo ? String(formData.origem_codigo) : ''}
                            onValueChange={(value) => setFormData({ ...formData, origem_codigo: value })}
                        >
                            <SelectTrigger className="h-9 text-sm">
                                <SelectValue placeholder="Selecione a origem" />
                            </SelectTrigger>
                            <SelectContent>
                                {origensEfetivas.map((o) => (
                                    <SelectItem key={o.code} value={String(o.code)}>
                                        <span className="font-mono text-slate-500 mr-2">{o.code}</span>
                                        {o.description}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {formData.tipo === 'KIT' && (
                    <>
                        <SectionHeader icon={Layers} title="Estrutura do Kit" />

                        <div className="space-y-2">
                            {estruturaItems.length === 0 ? (
                                <div className="text-center py-6 text-slate-400 rounded-lg border border-dashed border-slate-200 bg-slate-50/50">
                                    <Layers className="w-5 h-5 mx-auto mb-1.5 text-slate-300" />
                                    <p className="text-sm">Nenhum componente adicionado</p>
                                    <p className="text-xs mt-0.5 text-slate-300">Clique abaixo para montar o kit</p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {estruturaItems.map((item, idx) => (
                                        <div key={idx} className="flex items-center gap-2 rounded-lg p-2.5 border border-slate-100 bg-white shadow-sm">
                                            <div className="flex-1">
                                                <Select
                                                    value={item.componente_produto_id}
                                                    onValueChange={(v) => updateEstruturaItem(idx, 'componente_produto_id', v)}
                                                >
                                                    <SelectTrigger className="text-sm h-9">
                                                        <SelectValue placeholder="Selecione o produto" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {produtosSimples
                                                            .filter(p => p.id !== editingItemId)
                                                            .map(p => (
                                                                <SelectItem key={p.id} value={p.id}>
                                                                    <span className="font-medium">{p.sku}</span>
                                                                    <span className="text-slate-400 mx-2">—</span>
                                                                    <span className="text-slate-600">{p.nome.length > 50 ? p.nome.substring(0, 50) + '...' : p.nome}</span>
                                                                </SelectItem>
                                                            ))}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="w-20">
                                                <Input
                                                    type="number"
                                                    min="0.001"
                                                    step="1"
                                                    value={item.quantidade}
                                                    onChange={(e) => updateEstruturaItem(idx, 'quantidade', Number(e.target.value))}
                                                    className="text-sm text-center h-9"
                                                    placeholder="Qtd"
                                                />
                                            </div>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => removeEstruturaItem(idx)}
                                                className="h-9 w-9 text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={addEstruturaItem}
                                className="w-full h-8 text-xs border-dashed border-purple-300 text-purple-600 hover:bg-purple-50 hover:text-purple-700"
                            >
                                <Plus className="w-3 h-3 mr-1" />
                                Adicionar Componente
                            </Button>
                        </div>
                    </>
                )}

                {editingItem && (
                    <Tabs defaultValue="fornecedores" className="mt-2">
                        <TabsList className="w-full grid grid-cols-2">
                            <TabsTrigger value="fornecedores" className="text-xs gap-1.5">
                                <Link2 className="w-3.5 h-3.5" />
                                Fornecedores
                            </TabsTrigger>
                            <TabsTrigger value="depara" className="text-xs gap-1.5">
                                <ArrowLeftRight className="w-3.5 h-3.5" />
                                DE-PARA
                            </TabsTrigger>
                        </TabsList>
                        <TabsContent value="fornecedores" className="mt-3">
                            <ProdutoFornecedoresSection produtoId={editingItem.id} />
                        </TabsContent>
                        <TabsContent value="depara" className="mt-3">
                            <ProdutoDeParaSection produtoId={editingItem.id} empresaId={empresaId} />
                        </TabsContent>
                    </Tabs>
                )}
            </div>

            <DialogFooter className="sticky bottom-0 bg-white/95 backdrop-blur-sm py-3 px-4 border-t border-slate-100 -mx-6 -mb-6 mt-4 z-10 flex-col-reverse sm:flex-row gap-2">
                <Button variant="ghost" onClick={onClose} disabled={isLoading} className="text-slate-500">
                    Cancelar
                </Button>
                <Button
                    onClick={handleSubmit}
                    disabled={isLoading}
                    className="bg-blue-600 hover:bg-blue-700 text-white shadow-sm transition-all"
                >
                    {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    {isLoading ? 'Salvando...' : 'Salvar Produto'}
                </Button>
            </DialogFooter>
        </div>
    );
}
