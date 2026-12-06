import React, { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Upload, FileText } from 'lucide-react';

export default function OFXUpload({ onFileParsed, isLoading }) {
  const fileInputRef = useRef(null);

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target.result;
      onFileParsed(content, file.name);
    };
    // Try UTF-8 first, fallback encodings handled by browser
    reader.readAsText(file, 'ISO-8859-1'); // Brazilian banks often use ISO-8859-1
    
    // Reset input so same file can be re-selected
    e.target.value = '';
  };

  return (
    <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center hover:border-brand transition-colors">
      <input
        ref={fileInputRef}
        type="file"
        accept=".ofx,.OFX"
        className="hidden"
        onChange={handleFileChange}
      />
      <div className="flex flex-col items-center gap-4">
        <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center">
          <FileText className="w-8 h-8 text-slate-400" />
        </div>
        <div>
          <h3 className="font-semibold text-slate-700 mb-1">Importar Extrato OFX</h3>
          <p className="text-sm text-slate-500 mb-4">
            Selecione o arquivo OFX do seu banco para iniciar a conciliação
          </p>
        </div>
        <Button 
          onClick={() => fileInputRef.current?.click()} 
          disabled={isLoading}
          className="bg-brand hover:bg-brand-hover gap-2"
        >
          <Upload className="w-4 h-4" />
          Selecionar Arquivo .OFX
        </Button>
      </div>
    </div>
  );
}