import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Send, X, Plus, Trash2, User, Loader2, ChevronLeft, Paperclip, FileText, Sparkles, MessageSquare, ArrowRight, Shield, Lock } from 'lucide-react';
import { useEmpresa } from '@/components/context/EmpresaContext';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function MessageContent({ content, isUser }) {
  if (!content) return null;
  return (
    <div className="prose-chat">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => (
            <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>
          ),
          h1: ({ children }) => (
            <h1 className={`text-base font-bold mt-3 mb-1.5 ${isUser ? 'text-white' : 'text-slate-800'}`}>{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className={`text-sm font-bold mt-2.5 mb-1 ${isUser ? 'text-white' : 'text-slate-800'}`}>{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className={`text-sm font-semibold mt-2 mb-0.5 ${isUser ? 'text-white/90' : 'text-slate-700'}`}>{children}</h3>
          ),
          h4: ({ children }) => (
            <h4 className={`text-xs font-semibold mt-1.5 mb-0.5 uppercase tracking-wide ${isUser ? 'text-white/70' : 'text-slate-500'}`}>{children}</h4>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-4 my-1.5 space-y-0.5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-4 my-1.5 space-y-0.5">{children}</ol>
          ),
          li: ({ children }) => (
            <li className={`leading-relaxed ${isUser ? 'text-white/90' : 'text-slate-600'}`}>{children}</li>
          ),
          strong: ({ children }) => (
            <strong className={`font-semibold ${isUser ? 'text-white' : 'text-slate-800'}`}>{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic opacity-90">{children}</em>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={`underline decoration-1 underline-offset-2 ${isUser ? 'text-blue-200 hover:text-blue-100' : 'text-blue-600 hover:text-blue-700'} transition-colors`}
            >
              {children}
            </a>
          ),
          code: ({ children, className }) => {
            const isBlock = Boolean(className);
            if (isBlock) {
              return (
                <code className="font-mono text-[11.5px] text-emerald-300">
                  {children}
                </code>
              );
            }
            return (
              <code className={`${isUser ? 'bg-white/20 text-white' : 'bg-rose-50 text-rose-600 border border-rose-100'} rounded px-1.5 py-0.5 text-[11.5px] font-mono`}>
                {children}
              </code>
            );
          },
          pre: ({ children }) => (
            <pre className="bg-slate-900 text-slate-100 rounded-xl p-3.5 overflow-x-auto my-2.5 text-[11.5px] font-mono leading-relaxed border border-slate-700/50 shadow-inner">
              {children}
            </pre>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto my-3 rounded-lg border border-slate-200 shadow-sm">
              <table className="border-collapse text-xs w-full min-w-max">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-slate-50">{children}</thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-slate-100">{children}</tbody>
          ),
          tr: ({ children }) => (
            <tr className="hover:bg-slate-50/80 transition-colors">{children}</tr>
          ),
          th: ({ children }) => (
            <th className="px-3 py-2 text-left font-semibold text-slate-700 text-[11px] uppercase tracking-wide border-b border-slate-200 whitespace-nowrap">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 text-slate-600 border-slate-100 whitespace-nowrap">
              {children}
            </td>
          ),
          blockquote: ({ children }) => (
            <blockquote className={`border-l-[3px] ${isUser ? 'border-white/40 text-white/75' : 'border-indigo-300 text-slate-500 bg-indigo-50/40'} pl-3.5 pr-2 py-1 my-2 rounded-r-md italic text-[12px]`}>
              {children}
            </blockquote>
          ),
          hr: () => (
            <hr className={`my-3 ${isUser ? 'border-white/20' : 'border-slate-200'}`} />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function formatTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const now = new Date();
  const diff = now - d;
  if (diff < 86400000) return 'Hoje';
  if (diff < 172800000) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

function MessageAttachments({ attachments }) {
  if (!attachments || attachments.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {attachments.map((att, i) => (
        att.contentType?.startsWith('image/') ? (
          <a key={i} href={att.objectPath} target="_blank" rel="noopener noreferrer">
            <img src={att.objectPath} alt={att.fileName} className="w-20 h-20 object-cover rounded-lg border border-white/20 shadow-sm hover:shadow-md transition-shadow" />
          </a>
        ) : (
          <a key={i} href={att.objectPath} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1.5 bg-white/10 backdrop-blur-sm text-inherit text-[11px] px-2.5 py-1.5 rounded-lg hover:bg-white/20 transition-colors border border-white/10">
            <FileText className="w-3.5 h-3.5 flex-shrink-0 opacity-70" />
            <span className="truncate max-w-[120px]">{att.fileName}</span>
          </a>
        )
      ))}
    </div>
  );
}

function TypingIndicator({ mode }) {
  const dotColor = mode === 'finn' ? 'bg-red-400' : 'bg-emerald-400';
  return (
    <div className="flex items-center gap-1 px-1">
      <div className={`w-1.5 h-1.5 rounded-full ${dotColor} animate-bounce`} style={{ animationDelay: '0ms' }} />
      <div className={`w-1.5 h-1.5 rounded-full ${dotColor} animate-bounce`} style={{ animationDelay: '150ms' }} />
      <div className={`w-1.5 h-1.5 rounded-full ${dotColor} animate-bounce`} style={{ animationDelay: '300ms' }} />
    </div>
  );
}

function AssistantAvatar({ mode = 'lizz', size = 'sm' }) {
  const s = size === 'lg' ? 'w-10 h-10' : size === 'md' ? 'w-8 h-8' : 'w-7 h-7';
  const iconSize = size === 'lg' ? 'w-5 h-5' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const gradient = mode === 'finn'
    ? 'from-red-500 to-red-600'
    : 'from-emerald-500 to-teal-500';
  const Icon = mode === 'finn' ? Shield : Sparkles;
  return (
    <div className={`${s} rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center flex-shrink-0 shadow-sm`}>
      <Icon className={`${iconSize} text-white`} />
    </div>
  );
}

export default function ChatWidget() {
  const { empresaSelecionada } = useEmpresa();
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState('conversations');
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [assistantMode, setAssistantMode] = useState('lizz');
  const [finnPassword, setFinnPassword] = useState('');
  const [finnAuthenticated, setFinnAuthenticated] = useState(false);
  const [pendingAction, setPendingAction] = useState(null); // confirmação técnica do Finn
  const [showFinnPassword, setShowFinnPassword] = useState(false);
  const [finnPasswordError, setFinnPasswordError] = useState('');
  const finnValidatedPasswordRef = useRef(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  const empresaId = empresaSelecionada?.id;

  const isLizz = assistantMode === 'lizz';
  const isFinn = assistantMode === 'finn';

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const fetchConversations = useCallback(async () => {
    if (!empresaId) return;
    setLoadingConversations(true);
    try {
      const res = await fetch(`/api/ai/conversations?empresaId=${empresaId}&assistantMode=${assistantMode}`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Erro ao carregar conversas');
      const data = await res.json();
      setConversations(data || []);
    } catch (err) {
      console.error('Erro ao carregar conversas:', err);
    } finally {
      setLoadingConversations(false);
    }
  }, [empresaId, assistantMode]);

  useEffect(() => {
    if (isOpen && view === 'conversations') {
      fetchConversations();
    }
  }, [isOpen, view, fetchConversations]);

  const openConversation = async (conv) => {
    setActiveConversationId(conv.id);
    setMessages([]);
    setView('chat');
    setIsLoading(true);
    try {
      const res = await fetch(`/api/ai/conversations/${conv.id}/messages`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Erro ao carregar mensagens');
      const msgs = await res.json();
      setMessages(msgs || []);
    } catch (err) {
      console.error('Erro ao carregar mensagens:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const startNewConversation = () => {
    setActiveConversationId(null);
    setMessages([]);
    setView('chat');
  };

  const deleteConversation = async (e, convId) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/ai/conversations/${convId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Erro ao excluir');
      setConversations(prev => prev.filter(c => c.id !== convId));
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
        setView('conversations');
      }
    } catch (err) {
      console.error('Erro ao excluir conversa:', err);
    }
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const newFiles = files.map(f => ({
      file: f,
      id: Math.random().toString(36).slice(2),
      preview: f.type.startsWith('image/') ? URL.createObjectURL(f) : null,
    }));
    setPendingFiles(prev => [...prev, ...newFiles]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removePendingFile = (id) => {
    setPendingFiles(prev => {
      const file = prev.find(f => f.id === id);
      if (file?.preview) URL.revokeObjectURL(file.preview);
      return prev.filter(f => f.id !== id);
    });
  };

  const uploadFile = async (fileObj) => {
    const formData = new FormData();
    formData.append('file', fileObj.file);
    const res = await fetch('/api/ai/chat/upload', {
      method: 'POST',
      credentials: 'include',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Upload failed' }));
      throw new Error(err.error || 'Upload failed');
    }
    return res.json();
  };

  const handleSelectFinn = () => {
    if (finnAuthenticated) {
      setAssistantMode('finn');
      setView('conversations');
      setActiveConversationId(null);
      setMessages([]);
    } else {
      setShowFinnPassword(true);
      setFinnPasswordError('');
      setFinnPassword('');
    }
  };

  const handleFinnAuth = async () => {
    try {
      const res = await fetch('/api/ai/validate-finn-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          password: finnPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setFinnPasswordError(data.error || 'Senha incorreta');
        return;
      }
      finnValidatedPasswordRef.current = finnPassword;
      setFinnAuthenticated(true);
      setAssistantMode('finn');
      setShowFinnPassword(false);
      setFinnPasswordError('');
      setView('conversations');
      setActiveConversationId(null);
      setMessages([]);
    } catch {
      setFinnPasswordError('Erro ao verificar senha');
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    const actionData = pendingAction;
    setPendingAction(null);
    try {
      const res = await fetch('/api/ai/chat/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ token: actionData.token, conversationId: activeConversationId, empresaId }),
      });
      const data = await res.json();
      const resultMsg = data.success
        ? `✅ Operação executada com sucesso. ${data.message}`
        : `❌ Falha na operação: ${data.error}`;
      setMessages(prev => [...prev, { role: 'assistant', content: resultMsg, timestamp: new Date().toISOString(), assistantMode: 'finn' }]);
    } catch (err) {
      console.error('Erro ao confirmar ação:', err);
      setMessages(prev => [...prev, { role: 'assistant', content: '❌ Erro ao executar a operação. Tente novamente.', timestamp: new Date().toISOString(), assistantMode: 'finn' }]);
    }
  };

  const handleCancelAction = async () => {
    if (!pendingAction) return;
    const actionData = pendingAction;
    setPendingAction(null);
    try {
      await fetch('/api/ai/chat/cancel-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ token: actionData.token, conversationId: activeConversationId }),
      });
    } catch (err) {
      console.error('Erro ao cancelar ação:', err);
    }
    setMessages(prev => [...prev, { role: 'assistant', content: '⚠️ Operação cancelada.', timestamp: new Date().toISOString(), assistantMode: 'finn' }]);
  };

  const sendMessage = async () => {
    const trimmed = input.trim();
    if ((!trimmed && pendingFiles.length === 0) || isSending || !empresaId) return;

    let attachments = [];
    setIsSending(true);

    if (pendingFiles.length > 0) {
      setIsUploading(true);
      try {
        const results = await Promise.all(pendingFiles.map(f => uploadFile(f)));
        attachments = results.map(r => ({
          objectPath: r.objectPath,
          fileName: r.fileName,
          contentType: r.contentType,
        }));
      } catch (err) {
        console.error('Erro no upload:', err);
        setIsSending(false);
        setIsUploading(false);
        return;
      }
      setIsUploading(false);
    }

    const msgText = trimmed || (attachments.length > 0 ? `Enviou ${attachments.length} arquivo(s)` : '');

    const userMessage = {
      role: 'user',
      content: msgText,
      attachments: attachments.length > 0 ? attachments : undefined,
      timestamp: new Date().toISOString(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    pendingFiles.forEach(f => { if (f.preview) URL.revokeObjectURL(f.preview); });
    setPendingFiles([]);

    const aiMessage = {
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      assistantMode,
    };
    setMessages(prev => [...prev, aiMessage]);

    try {
      const body = {
        message: msgText,
        conversationId: activeConversationId,
        empresaId,
        attachments: attachments.length > 0 ? attachments : undefined,
        assistantMode,
      };
      if (assistantMode === 'finn' && finnAuthenticated) {
        body.assistantPassword = finnValidatedPasswordRef.current;
      }

      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error('Erro ao enviar mensagem');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullContent = '';
      let newConversationId = activeConversationId;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            try {
              const parsed = JSON.parse(data);
              if (parsed.type === 'action_pending') {
                setPendingAction(parsed);
              } else if (parsed.conversationId) {
                newConversationId = parsed.conversationId;
              } else if (parsed.content) {
                fullContent += parsed.content;
                setMessages(prev => {
                  const updated = [...prev];
                  updated[updated.length - 1] = {
                    ...updated[updated.length - 1],
                    content: fullContent,
                  };
                  return updated;
                });
              } else if (parsed.error) {
                fullContent = 'Desculpe, ocorreu um erro ao processar sua mensagem.';
                setMessages(prev => {
                  const updated = [...prev];
                  updated[updated.length - 1] = {
                    ...updated[updated.length - 1],
                    content: fullContent,
                  };
                  return updated;
                });
              }
            } catch {}
          }
        }
      }

      if (newConversationId && newConversationId !== activeConversationId) {
        setActiveConversationId(newConversationId);
      }
    } catch (err) {
      console.error('Erro ao enviar mensagem:', err);
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...updated[updated.length - 1],
          content: 'Desculpe, ocorreu um erro. Tente novamente.',
        };
        return updated;
      });
    } finally {
      setIsSending(false);
    }
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles = [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      const newFiles = imageFiles.map(f => ({
        file: f,
        id: Math.random().toString(36).slice(2),
        preview: URL.createObjectURL(f),
      }));
      setPendingFiles(prev => [...prev, ...newFiles]);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const goBackToConversations = () => {
    setView('conversations');
    setActiveConversationId(null);
    setMessages([]);
  };

  const headerGradient = isFinn
    ? 'from-red-600 via-red-500 to-red-600'
    : 'from-emerald-600 via-emerald-500 to-teal-600';

  const buttonGradient = isFinn
    ? 'from-red-500 to-red-600 hover:from-red-600 hover:to-red-700'
    : 'from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700';

  const sendButtonGradient = isFinn
    ? 'from-red-500 to-red-600 hover:from-red-600 hover:to-red-700'
    : 'from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700';

  const assistantName = isFinn ? 'Finn' : 'Lizz';
  const assistantSubtitle = isFinn ? 'Assistente Financeiro IA (Completo)' : 'Assistente Financeira IA';

  const welcomeMessage = isFinn
    ? 'Ol\u00e1! Sou o Finn. Tenho acesso completo ao sistema e posso consultar e modificar seus dados.'
    : 'Ol\u00e1! Sou a Lizz, sua consultora financeira. Posso analisar seus dados e responder suas d\u00favidas!';

  const suggestions = isFinn
    ? ['Criar um lan\u00e7amento de despesa', 'Atualizar um contato', 'Resumo financeiro do m\u00eas']
    : ['Qual meu saldo atual?', 'Resumo financeiro do m\u00eas', 'Analise minhas despesas'];

  const floatBtnGradient = isLizz
    ? 'from-emerald-500 via-emerald-600 to-teal-600'
    : 'from-red-500 via-red-600 to-red-600';

  const floatBtnShadow = isLizz
    ? 'shadow-emerald-500/25 hover:shadow-emerald-500/30'
    : 'shadow-red-500/25 hover:shadow-red-500/30';

  return (
    <>
      <div
        className={`fixed bottom-5 right-5 z-50 transition-all duration-300 ${isOpen ? 'opacity-0 pointer-events-none scale-50' : 'opacity-100 scale-100'}`}
      >
        <button
          onClick={() => setIsOpen(true)}
          className={`group relative w-14 h-14 rounded-2xl bg-gradient-to-br ${floatBtnGradient} text-white shadow-lg ${floatBtnShadow} hover:shadow-xl transition-all duration-300 flex items-center justify-center hover:scale-105 active:scale-95`}
        >
          <Sparkles className="w-6 h-6 transition-transform group-hover:rotate-12" />
          <div className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-emerald-400 rounded-full border-2 border-white animate-pulse" />
        </button>
      </div>

      <div
        className={`fixed z-50 transition-all duration-500 ease-out origin-bottom-right ${isOpen ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 pointer-events-none scale-95 translate-y-4'}`}
        style={{
          bottom: '20px',
          right: '20px',
          width: 'min(676px, calc(100vw - 40px))',
          height: 'min(740px, calc(100vh - 40px))',
        }}
      >
        <div className="bg-white rounded-2xl shadow-2xl shadow-slate-900/10 border border-slate-200/80 flex flex-col overflow-hidden h-full backdrop-blur-sm">

          <div className={`relative bg-gradient-to-r ${headerGradient} text-white px-5 py-4 flex flex-col flex-shrink-0`}>
            <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PGNpcmNsZSBjeD0iMzAiIGN5PSIzMCIgcj0iMiIvPjwvZz48L2c+PC9zdmc+')] opacity-50" />
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-3">
                {view === 'chat' && (
                  <button onClick={goBackToConversations} className="hover:bg-white/15 rounded-lg p-1.5 transition-colors -ml-1">
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}
                <AssistantAvatar mode={assistantMode} size="md" />
                <div>
                  <h3 className="font-bold text-base tracking-tight leading-none">{assistantName}</h3>
                  <p className="text-[11px] text-white/70 mt-0.5 font-medium">{assistantSubtitle}</p>
                </div>
              </div>
              <button onClick={() => setIsOpen(false)} className="hover:bg-white/15 rounded-lg p-1.5 transition-colors relative z-10">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-1 mt-3 relative z-10">
              <button
                onClick={() => { setAssistantMode('lizz'); setView('conversations'); setActiveConversationId(null); setMessages([]); }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
                  isLizz
                    ? 'bg-white/25 text-white shadow-sm'
                    : 'bg-white/10 text-white/60 hover:bg-white/15 hover:text-white/80'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                Lizz
              </button>
              <button
                onClick={handleSelectFinn}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
                  isFinn
                    ? 'bg-white/25 text-white shadow-sm'
                    : 'bg-white/10 text-white/60 hover:bg-white/15 hover:text-white/80'
                }`}
              >
                <Shield className="w-3 h-3" />
                Finn
                {!finnAuthenticated && <Lock className="w-2.5 h-2.5 opacity-60" />}
              </button>
            </div>
          </div>

          {showFinnPassword && (
            <div className="border-b border-slate-100 bg-slate-50 px-5 py-3 flex-shrink-0">
              <p className="text-xs font-medium text-slate-600 mb-2">Digite a senha do Finn:</p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={finnPassword}
                  onChange={(e) => { setFinnPassword(e.target.value); setFinnPasswordError(''); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleFinnAuth(); }}
                  className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-300"
                  placeholder="Senha"
                  autoFocus
                />
                <button
                  onClick={handleFinnAuth}
                  className="px-4 py-1.5 bg-gradient-to-r from-red-500 to-red-600 text-white text-xs font-semibold rounded-lg hover:from-red-600 hover:to-red-700 transition-all"
                >
                  Acessar
                </button>
                <button
                  onClick={() => { setShowFinnPassword(false); setFinnPasswordError(''); }}
                  className="px-2 py-1.5 text-slate-400 hover:text-slate-600 text-xs rounded-lg hover:bg-slate-100 transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {finnPasswordError && (
                <p className="text-xs text-red-500 mt-1.5 font-medium">{finnPasswordError}</p>
              )}
            </div>
          )}

          {view === 'conversations' ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="p-4 flex-shrink-0">
                <button
                  onClick={startNewConversation}
                  className={`w-full flex items-center justify-center gap-2 bg-gradient-to-r ${buttonGradient} text-white font-medium py-3 px-4 rounded-xl transition-all duration-200 shadow-sm hover:shadow-md active:scale-[0.98]`}
                >
                  <Plus className="w-4 h-4" />
                  Nova conversa
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-3 pb-3">
                {loadingConversations ? (
                  <div className="flex flex-col items-center justify-center py-16 gap-3">
                    <div className={`w-10 h-10 rounded-xl ${isLizz ? 'bg-emerald-50' : 'bg-red-50'} flex items-center justify-center`}>
                      <Loader2 className={`w-5 h-5 animate-spin ${isLizz ? 'text-emerald-500' : 'text-red-500'}`} />
                    </div>
                    <p className="text-slate-400 text-sm">Carregando...</p>
                  </div>
                ) : conversations.length === 0 ? (
                  <div className="text-center py-16 px-6">
                    <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${isLizz ? 'from-emerald-50 to-teal-50' : 'from-red-50 to-red-100'} flex items-center justify-center mx-auto mb-4`}>
                      {isLizz ? <Sparkles className="w-7 h-7 text-emerald-400" /> : <Shield className="w-7 h-7 text-red-400" />}
                    </div>
                    <h4 className="text-slate-700 font-semibold text-base mb-1.5">Conhe\u00e7a {isLizz ? 'a Lizz' : 'o Finn'}</h4>
                    <p className="text-slate-400 text-sm leading-relaxed">
                      {isLizz
                        ? 'Sua consultora financeira com intelig\u00eancia artificial. Analise dados, relat\u00f3rios e muito mais.'
                        : 'Assistente completo com acesso de leitura e escrita. Consulte e modifique dados do sistema.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {conversations.map(conv => (
                      <div
                        key={conv.id}
                        onClick={() => openConversation(conv)}
                        className="px-4 py-3 hover:bg-slate-50 rounded-xl cursor-pointer flex items-center justify-between group transition-all duration-150"
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className={`w-9 h-9 rounded-lg ${isLizz ? 'bg-emerald-50' : 'bg-red-50'} flex items-center justify-center flex-shrink-0`}>
                            <MessageSquare className={`w-4 h-4 ${isLizz ? 'text-emerald-500' : 'text-red-500'}`} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-700 truncate">
                              {conv.title || 'Conversa sem t\u00edtulo'}
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {conv.updated_at ? formatDate(conv.updated_at) : conv.updatedAt ? formatDate(conv.updatedAt) : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={(e) => deleteConversation(e, conv.id)}
                          className="opacity-0 group-hover:opacity-100 text-slate-300 hover:text-red-400 p-1.5 rounded-lg hover:bg-red-50 transition-all"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {isLoading && messages.length === 0 && (
                  <div className="flex items-center justify-center py-16">
                    <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                  </div>
                )}

                {!isLoading && messages.length === 0 && (
                  <div className="text-center py-12 px-4">
                    <AssistantAvatar mode={assistantMode} size="lg" />
                    <div className="mt-4 mb-6">
                      <h4 className="text-slate-700 font-semibold text-base">Como posso ajudar?</h4>
                      <p className="text-slate-400 text-sm mt-1">{welcomeMessage}</p>
                    </div>
                    <div className="flex flex-col gap-2 max-w-xs mx-auto">
                      {suggestions.map((suggestion, i) => (
                        <button
                          key={i}
                          onClick={() => { setInput(suggestion); }}
                          className={`text-left text-sm text-slate-600 bg-slate-50 ${isLizz ? 'hover:bg-emerald-50 hover:text-emerald-700' : 'hover:bg-red-50 hover:text-red-700'} px-4 py-2.5 rounded-xl transition-colors flex items-center justify-between group`}
                        >
                          <span>{suggestion}</span>
                          <ArrowRight className={`w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity ${isLizz ? 'text-emerald-400' : 'text-red-400'}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((msg, idx) => {
                  const msgMode = msg.assistantMode || msg.metadata?.assistantMode || assistantMode;
                  return (
                    <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`flex gap-2.5 max-w-[88%] ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                        {msg.role === 'assistant' && <AssistantAvatar mode={msgMode} />}
                        {msg.role === 'user' && (
                          <div className="w-7 h-7 rounded-xl bg-slate-700 flex items-center justify-center flex-shrink-0">
                            <User className="w-3.5 h-3.5 text-white" />
                          </div>
                        )}
                        <div className="space-y-1">
                          <div
                            className={`rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed ${
                              msg.role === 'user'
                                ? 'bg-slate-800 text-white rounded-tr-md'
                                : 'bg-slate-50 text-slate-700 rounded-tl-md border border-slate-100'
                            }`}
                          >
                            <MessageContent content={msg.content} isUser={msg.role === 'user'} />
                          </div>
                          {msg.role === 'user' && msg.attachments && (
                            <MessageAttachments attachments={msg.attachments} />
                          )}
                          {msg.role === 'user' && msg.metadata?.attachments && (
                            <MessageAttachments attachments={msg.metadata.attachments} />
                          )}
                          {msg.timestamp && (
                            <p className={`text-[10px] text-slate-300 mt-0.5 ${msg.role === 'user' ? 'text-right' : ''}`}>
                              {formatTime(msg.timestamp)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {isSending && messages.length > 0 && !messages[messages.length - 1]?.content && (
                  <div className="flex justify-start">
                    <div className="flex gap-2.5 items-end">
                      <AssistantAvatar mode={assistantMode} />
                      <div className="bg-slate-50 border border-slate-100 rounded-2xl rounded-tl-md px-4 py-3">
                        <TypingIndicator mode={assistantMode} />
                      </div>
                    </div>
                  </div>
                )}

                {pendingAction && (
                  <div className="flex justify-start">
                    <div className="flex gap-2.5 max-w-[90%]">
                      <AssistantAvatar mode="finn" />
                      <div className="rounded-2xl rounded-tl-md px-4 py-3 text-[13px] bg-amber-50 border border-amber-200">
                        <div className="flex items-center gap-2 mb-2">
                          <Shield className="w-4 h-4 text-amber-600 flex-shrink-0" />
                          <span className="font-semibold text-amber-800">Confirmação necessária</span>
                        </div>
                        <p className="text-slate-700 mb-1 leading-relaxed">{pendingAction.description}</p>
                        <p className="text-[11px] text-slate-400 mb-3 font-medium">Tipo: {pendingAction.actionType} · Esta ação modificará dados no sistema</p>
                        <div className="flex gap-2">
                          <button
                            onClick={handleConfirmAction}
                            className="px-4 py-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-semibold rounded-lg transition-colors"
                          >
                            Confirmar
                          </button>
                          <button
                            onClick={handleCancelAction}
                            className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold rounded-lg transition-colors"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              <div className="border-t border-slate-100 p-4 flex-shrink-0 bg-white">
                {pendingFiles.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pb-2.5 mb-2 scrollbar-thin">
                    {pendingFiles.map(f => (
                      <div key={f.id} className="relative flex-shrink-0 group">
                        {f.preview ? (
                          <img src={f.preview} alt={f.file.name} className="w-14 h-14 object-cover rounded-xl border border-slate-200 shadow-sm" />
                        ) : (
                          <div className="w-14 h-14 rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-1.5">
                            <FileText className="w-4 h-4 text-slate-400" />
                            <span className="text-[8px] text-slate-500 truncate w-full text-center mt-0.5 font-medium">{f.file.name.split('.').pop()}</span>
                          </div>
                        )}
                        <button
                          onClick={() => removePendingFile(f.id)}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity shadow-sm hover:bg-red-600"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {isUploading && (
                  <div className={`flex items-center gap-2 text-xs ${isLizz ? 'text-emerald-500' : 'text-red-500'} mb-2 font-medium`}>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Enviando arquivos...</span>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,.pdf,.csv,.xlsx,.txt"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSending}
                    className={`flex-shrink-0 p-2 text-slate-300 ${isLizz ? 'hover:text-emerald-500 hover:bg-emerald-50' : 'hover:text-red-500 hover:bg-red-50'} rounded-lg disabled:opacity-50 transition-all`}
                    title="Anexar arquivo"
                  >
                    <Paperclip className="w-5 h-5" />
                  </button>
                  <div className="flex-1 relative">
                    <textarea
                      ref={textareaRef}
                      value={input}
                      onChange={(e) => {
                        setInput(e.target.value);
                        e.target.style.height = 'auto';
                        e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
                      }}
                      onKeyDown={handleKeyDown}
                      onPaste={handlePaste}
                      placeholder={`Pergunte ${isLizz ? '\u00e0 Lizz' : 'ao Finn'}...`}
                      rows={1}
                      className={`w-full resize-none bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${isLizz ? 'focus:ring-emerald-500/20 focus:border-emerald-300' : 'focus:ring-red-500/20 focus:border-red-300'} focus:bg-white transition-all`}
                      style={{ minHeight: '42px', maxHeight: '120px' }}
                      disabled={isSending}
                    />
                  </div>
                  <button
                    onClick={sendMessage}
                    disabled={(!input.trim() && pendingFiles.length === 0) || isSending}
                    className={`flex-shrink-0 w-10 h-10 bg-gradient-to-r ${sendButtonGradient} disabled:from-slate-300 disabled:to-slate-300 text-white rounded-xl flex items-center justify-center transition-all duration-200 shadow-sm hover:shadow-md active:scale-95 disabled:shadow-none`}
                  >
                    {isSending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
