import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Loader2, Plus, Trash2, Paperclip, FileText, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { formatDate } from '@/utils/finimpConstants';

export default function FinimpAnexosSection({ anexos, finimp, finimpId }) {
  const queryClient = useQueryClient();

  const [anexoDialog, setAnexoDialog] = useState(false);
  const [anexoForm, setAnexoForm] = useState({ nome: '', data: new Date().toISOString().split('T')[0] });
  const [anexoFile, setAnexoFile] = useState(null);
  const [isUploadingAnexo, setIsUploadingAnexo] = useState(false);

  const handleUploadAnexo = async () => {
    if (!anexoFile || !anexoForm.nome) {
      toast.error('Preencha o nome e selecione um arquivo.');
      return;
    }
    setIsUploadingAnexo(true);
    try {
      const formData = new FormData();
      formData.append('file', anexoFile);
      const resp = await fetch('/api/upload', { method: 'POST', body: formData, credentials: 'include' });
      if (!resp.ok) throw new Error('Upload failed');
      const fileData = await resp.json();
      const currentAnexos = Array.isArray(finimp?.anexos) ? finimp.anexos : [];
      const novoAnexo = { id: Date.now().toString(), nome: anexoForm.nome, data: anexoForm.data, arquivo: fileData.path, nomeOriginal: fileData.originalname };
      await base44.entities.Finimp.update(finimpId, { anexos: [...currentAnexos, novoAnexo] });
      toast.success('Anexo adicionado!');
      queryClient.invalidateQueries(['finimpDetalhes', finimpId]);
      setAnexoDialog(false);
      setAnexoForm({ nome: '', data: new Date().toISOString().split('T')[0] });
      setAnexoFile(null);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao enviar anexo.');
    } finally {
      setIsUploadingAnexo(false);
    }
  };

  const handleDeleteAnexo = async (anexoId) => {
    try {
      const currentAnexos = Array.isArray(finimp?.anexos) ? finimp.anexos : [];
      const updated = currentAnexos.filter(a => a.id !== anexoId);
      await base44.entities.Finimp.update(finimpId, { anexos: updated });
      toast.success('Anexo removido!');
      queryClient.invalidateQueries(['finimpDetalhes', finimpId]);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao remover anexo.');
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Paperclip className="w-5 h-5" /> Anexos ({anexos.length})</CardTitle>
          <Button size="sm" onClick={() => setAnexoDialog(true)}>
            <Plus className="w-4 h-4 mr-1" /> Anexar
          </Button>
        </CardHeader>
        <CardContent>
          {anexos.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">Nenhum anexo vinculado.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Arquivo</TableHead>
                  <TableHead className="w-[80px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {anexos.map(a => (
                  <TableRow key={a.id}>
                    <TableCell className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-500" />
                      {a.nome}
                    </TableCell>
                    <TableCell>{formatDate(a.data)}</TableCell>
                    <TableCell>
                      <a href={`/api/files/${a.arquivo}`} target="_blank" rel="noopener noreferrer"
                         className="text-blue-600 hover:underline flex items-center gap-1 text-xs">
                        <ExternalLink className="w-3 h-3" /> {a.nomeOriginal || 'Abrir'}
                      </a>
                    </TableCell>
                    <TableCell>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-red-500 hover:text-red-700 hover:bg-red-50"
                        onClick={() => handleDeleteAnexo(a.id)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={anexoDialog} onOpenChange={setAnexoDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adicionar Anexo</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome</Label>
              <Input value={anexoForm.nome} onChange={e => setAnexoForm(p => ({ ...p, nome: e.target.value }))} placeholder="Ex: Contrato, Invoice, Swift..." />
            </div>
            <div>
              <Label>Data</Label>
              <Input type="date" value={anexoForm.data} onChange={e => setAnexoForm(p => ({ ...p, data: e.target.value }))} />
            </div>
            <div>
              <Label>Arquivo</Label>
              <Input type="file" onChange={e => setAnexoFile(e.target.files?.[0] || null)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAnexoDialog(false)}>Cancelar</Button>
            <Button onClick={handleUploadAnexo} disabled={isUploadingAnexo || !anexoForm.nome || !anexoFile}>
              {isUploadingAnexo ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Paperclip className="w-4 h-4 mr-1" />}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
