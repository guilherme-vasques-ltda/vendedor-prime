import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Check, Plus, X } from 'lucide-react';

export default function OFXBulkEditBar({ 
  selectedCount, 
  categories, 
  costCenters, 
  contacts, 
  onApplyBulk, 
  onBulkSetStatus, 
  onClearSelection 
}) {
  const [bulkCategoria, setBulkCategoria] = useState('');
  const [bulkCentroCusto, setBulkCentroCusto] = useState('');
  const [bulkContato, setBulkContato] = useState('');

  const handleApply = () => {
    const updates = {};
    if (bulkCategoria) updates.categoria_id = bulkCategoria;
    if (bulkCentroCusto) updates.centro_custo_id = bulkCentroCusto;
    if (bulkContato) updates.contato_id = bulkContato;
    
    if (Object.keys(updates).length === 0) return;
    onApplyBulk(updates);
    setBulkCategoria('');
    setBulkCentroCusto('');
    setBulkContato('');
  };

  return (
    <div className="flex flex-wrap items-center gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg animate-in fade-in">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-blue-700">{selectedCount} selecionados</span>
        <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-blue-400 hover:text-blue-600" onClick={onClearSelection}>
          <X className="w-3 h-3" />
        </Button>
      </div>
      
      <div className="h-6 w-px bg-blue-200" />

      <div className="flex flex-wrap items-center gap-2">
        <Select value={bulkCategoria} onValueChange={setBulkCategoria}>
          <SelectTrigger className="h-8 w-[150px] text-xs bg-white"><SelectValue placeholder="Categoria" /></SelectTrigger>
          <SelectContent>{categories.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={bulkCentroCusto} onValueChange={setBulkCentroCusto}>
          <SelectTrigger className="h-8 w-[140px] text-xs bg-white"><SelectValue placeholder="C. Custo" /></SelectTrigger>
          <SelectContent>{costCenters.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={bulkContato} onValueChange={setBulkContato}>
          <SelectTrigger className="h-8 w-[150px] text-xs bg-white"><SelectValue placeholder="Fornecedor" /></SelectTrigger>
          <SelectContent>{contacts.map(c => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
        </Select>
        <Button size="sm" className="h-8 bg-blue-600 hover:bg-blue-700 text-xs" onClick={handleApply}>
          Aplicar
        </Button>
      </div>

      <div className="h-6 w-px bg-blue-200" />

      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" className="text-emerald-600 border-emerald-200 bg-emerald-50 h-8 text-xs" onClick={() => onBulkSetStatus('conciliado')}>
          <Check className="w-3 h-3 mr-1" /> Conciliar
        </Button>
        <Button size="sm" variant="outline" className="text-blue-600 border-blue-200 bg-white h-8 text-xs" onClick={() => onBulkSetStatus('criar')}>
          <Plus className="w-3 h-3 mr-1" /> Criar
        </Button>
      </div>
    </div>
  );
}