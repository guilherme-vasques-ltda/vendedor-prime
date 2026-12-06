import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Download, Upload, Loader2, CheckCircle2, AlertCircle, FileSpreadsheet } from 'lucide-react';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { useQueryClient } from '@tanstack/react-query';

export default function CategoriaImportExport({ categorias, empresaId }) {
  const queryClient = useQueryClient();
  const fileRef = useRef(null);
  const [showPreview, setShowPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [preview, setPreview] = useState(null); // { toCreate: [], duplicates: [], errors: [] }

  // ======== EXPORT (suporta 3 níveis) ========
  const handleExport = () => {
    const catMap = {};
    categorias.forEach(c => { catMap[c.id] = c; });

    const roots = categorias.filter(c => !c.parent_id).sort((a, b) => a.nome.localeCompare(b.nome));
    const getChildren = (parentId) => categorias.filter(c => c.parent_id === parentId).sort((a, b) => a.nome.localeCompare(b.nome));

    const rows = [];

    roots.forEach(root => {
      const level2 = getChildren(root.id);
      if (level2.length === 0) {
        rows.push({ 'Nível 1': root.nome, 'Nível 2': '', 'Nível 3': '' });
      } else {
        level2.forEach(sub => {
          const level3 = getChildren(sub.id);
          if (level3.length === 0) {
            rows.push({ 'Nível 1': root.nome, 'Nível 2': sub.nome, 'Nível 3': '' });
          } else {
            level3.forEach(item => {
              rows.push({ 'Nível 1': root.nome, 'Nível 2': sub.nome, 'Nível 3': item.nome });
            });
          }
        });
      }
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 35 }, { wch: 35 }, { wch: 40 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Categorias');
    XLSX.writeFile(wb, 'categorias.xlsx');
    toast.success('Arquivo exportado com sucesso');
  };

  // ======== IMPORT (parse & preview) ========
  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (evt) => {
      const wb = XLSX.read(evt.target.result, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });

      // Detect columns
      if (rows.length === 0) {
        toast.error('Planilha vazia');
        return;
      }

      const keys = Object.keys(rows[0]);
      // Detect columns: support both old (Categoria/Subcategoria) and new (Nível 1/2/3) formats
      const colNivel1 = keys.find(k => k.toLowerCase().includes('nível 1') || k.toLowerCase().includes('nivel 1'))
        || keys.find(k => k.toLowerCase().includes('categoria') && !k.toLowerCase().includes('sub'))
        || keys[0];
      const colNivel2 = keys.find(k => k.toLowerCase().includes('nível 2') || k.toLowerCase().includes('nivel 2'))
        || keys.find(k => k.toLowerCase().includes('sub'))
        || keys[1];
      const colNivel3 = keys.find(k => k.toLowerCase().includes('nível 3') || k.toLowerCase().includes('nivel 3'))
        || keys[2];

      if (!colNivel1) {
        toast.error('Coluna de categoria não encontrada');
        return;
      }

      // Build existing lookup (by full path)
      const catMap = {};
      categorias.forEach(c => { catMap[c.id] = c; });
      const existingByPath = {};
      categorias.forEach(c => {
        const parts = [];
        let current = c;
        while (current) {
          parts.unshift(current.nome.trim().toLowerCase());
          current = current.parent_id ? catMap[current.parent_id] : null;
        }
        existingByPath[parts.join('|||')] = c;
      });

      const toCreate = [];
      const duplicates = [];
      const errors = [];
      const newNodesMap = {}; // track nodes we'll create by path key

      rows.forEach((row, idx) => {
        const n1 = String(row[colNivel1] || '').trim();
        const n2 = colNivel2 ? String(row[colNivel2] || '').trim() : '';
        const n3 = colNivel3 ? String(row[colNivel3] || '').trim() : '';

        if (!n1) {
          errors.push({ line: idx + 2, reason: 'Nível 1 vazio' });
          return;
        }

        const levels = [n1, n2, n3].filter(Boolean);

        // Ensure each level in the path exists
        for (let i = 0; i < levels.length; i++) {
          const pathParts = levels.slice(0, i + 1).map(s => s.toLowerCase());
          const pathKey = pathParts.join('|||');
          const parentPathKey = i > 0 ? pathParts.slice(0, i).join('|||') : null;

          if (existingByPath[pathKey] || newNodesMap[pathKey]) continue;

          const levelType = i === 0 ? 'nivel1' : i === 1 ? 'nivel2' : 'nivel3';
          newNodesMap[pathKey] = levels[i];
          toCreate.push({
            type: levelType,
            nome: levels[i],
            parentKey: parentPathKey,
            pathKey,
            displayPath: levels.slice(0, i + 1).join(' > ')
          });
        }

        // Check for exact path duplicates
        const fullPathKey = levels.map(s => s.toLowerCase()).join('|||');
        if (existingByPath[fullPathKey] && !newNodesMap[fullPathKey]) {
          duplicates.push({ categoria: levels.join(' > '), subcategoria: '' });
        }
      });

      setPreview({
        toCreate,
        duplicates,
        errors,
        detectedColumns: {
          categoria: colNivel1,
          subcategoria: [colNivel2, colNivel3].filter(Boolean).join(', ') || '(não encontrada)'
        },
        existingByPath,
        newNodesMap
      });
      setShowPreview(true);
    };
    reader.readAsArrayBuffer(file);
    // Reset input
    e.target.value = '';
  };

  // ======== CONFIRM IMPORT (suporta 3 níveis) ========
  const handleConfirmImport = async () => {
    if (!preview) return;
    setImporting(true);

    try {
      const { toCreate, existingByPath } = preview;
      const createdByPath = {};

      // Copiar existentes para lookup
      for (const [path, cat] of Object.entries(existingByPath)) {
        createdByPath[path] = cat;
      }

      // Criar nível por nível (nivel1 → nivel2 → nivel3)
      const levels = ['nivel1', 'nivel2', 'nivel3'];
      let totalCreated = 0;

      for (const level of levels) {
        const itemsForLevel = toCreate.filter(t => t.type === level);
        for (const item of itemsForLevel) {
          const parentId = item.parentKey ? createdByPath[item.parentKey]?.id : null;
          const created = await base44.entities.Categoria.create({
            nome: item.nome,
            parent_id: parentId,
            empresa_id: empresaId
          });
          createdByPath[item.pathKey] = created;
          totalCreated++;
        }
      }

      queryClient.invalidateQueries({ queryKey: ['categorias'] });
      setImporting(false);
      setShowPreview(false);
      setPreview(null);
      toast.success(`Importação concluída! ${totalCreated} categorias criadas.`);
    } catch (err) {
      setImporting(false);
      toast.error('Erro na importação: ' + err.message);
    }
  };

  const totalToCreate = preview?.toCreate?.length || 0;
  const totalNewParents = preview?.toCreate?.filter(t => t.type === 'nivel1')?.length || 0;
  const totalNewChildren = preview?.toCreate?.filter(t => t.type !== 'nivel1')?.length || 0;

  return (
    <>
      <div className="flex gap-2">
        <Button variant="outline" onClick={handleExport} className="gap-2" size="sm">
          <Download className="w-4 h-4" /> Exportar Excel
        </Button>
        <Button variant="outline" onClick={() => fileRef.current?.click()} className="gap-2" size="sm">
          <Upload className="w-4 h-4" /> Importar Excel
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={handleFileSelect}
        />
      </div>

      {/* Preview / Confirm Modal */}
      <Dialog open={showPreview} onOpenChange={(v) => { if (!importing) { setShowPreview(v); setPreview(null); } }}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5" />
              Confirmar Importação
            </DialogTitle>
            <DialogDescription>
              Revise os dados antes de confirmar a importação.
            </DialogDescription>
          </DialogHeader>

          {preview && (
            <div className="space-y-4">
              {/* Detected Columns */}
              <div className="bg-slate-50 rounded-lg p-3 text-sm">
                <p className="font-medium text-slate-700 mb-1">Colunas identificadas:</p>
                <p className="text-slate-600">Categoria: <span className="font-medium">{preview.detectedColumns.categoria}</span></p>
                <p className="text-slate-600">Subcategoria: <span className="font-medium">{preview.detectedColumns.subcategoria}</span></p>
              </div>

              {/* Summary */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-center">
                  <CheckCircle2 className="w-5 h-5 text-green-600 mx-auto mb-1" />
                  <p className="text-lg font-bold text-green-700">{totalToCreate}</p>
                  <p className="text-xs text-green-600">A criar</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-center">
                  <FileSpreadsheet className="w-5 h-5 text-slate-500 mx-auto mb-1" />
                  <p className="text-lg font-bold text-slate-700">{preview.duplicates.length}</p>
                  <p className="text-xs text-slate-500">Já existem</p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-center">
                  <AlertCircle className="w-5 h-5 text-red-500 mx-auto mb-1" />
                  <p className="text-lg font-bold text-red-600">{preview.errors.length}</p>
                  <p className="text-xs text-red-500">Erros</p>
                </div>
              </div>

              {/* Detail: to create */}
              {totalToCreate > 0 && (
                <div>
                  <p className="text-sm font-medium text-slate-700 mb-2">
                    Serão criados: {totalNewParents > 0 && <span className="text-green-600">{totalNewParents} categorias</span>}
                    {totalNewParents > 0 && totalNewChildren > 0 && ' e '}
                    {totalNewChildren > 0 && <span className="text-green-600">{totalNewChildren} subcategorias</span>}
                  </p>
                  <div className="max-h-40 overflow-y-auto border rounded-lg divide-y">
                    {preview.toCreate.map((item, i) => (
                      <div key={i} className="px-3 py-1.5 text-sm flex items-center gap-2">
                        <span className={`text-xs px-1.5 py-0.5 rounded ${
                          item.type === 'nivel1' ? 'bg-blue-100 text-blue-700' :
                          item.type === 'nivel2' ? 'bg-indigo-100 text-indigo-700' :
                          'bg-green-100 text-green-700'
                        }`}>
                          {item.type === 'nivel1' ? 'N1' : item.type === 'nivel2' ? 'N2' : 'N3'}
                        </span>
                        <span className="text-slate-700">
                          {item.displayPath || item.nome}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Detail: duplicates */}
              {preview.duplicates.length > 0 && (
                <div>
                  <p className="text-sm font-medium text-slate-500 mb-2">Ignorados (já existem):</p>
                  <div className="max-h-32 overflow-y-auto border rounded-lg divide-y">
                    {preview.duplicates.map((d, i) => (
                      <div key={i} className="px-3 py-1.5 text-sm text-slate-500">
                        {d.categoria}{d.subcategoria ? ` → ${d.subcategoria}` : ''}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Detail: errors */}
              {preview.errors.length > 0 && (
                <div>
                  <p className="text-sm font-medium text-red-600 mb-2">Erros:</p>
                  <div className="max-h-32 overflow-y-auto border border-red-200 rounded-lg divide-y divide-red-100">
                    {preview.errors.map((e, i) => (
                      <div key={i} className="px-3 py-1.5 text-sm text-red-600">
                        Linha {e.line}: {e.reason}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { setShowPreview(false); setPreview(null); }} disabled={importing}>
              Cancelar
            </Button>
            <Button
              onClick={handleConfirmImport}
              disabled={importing || totalToCreate === 0}
              className="bg-brand hover:bg-brand-hover gap-2"
            >
              {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              {importing ? 'Importando...' : `Confirmar (${totalToCreate})`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}