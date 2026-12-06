import React, { useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { EmpresaProvider } from '@/components/context/EmpresaContext';
import Sidebar from '@/components/layout/Sidebar';
import Header from '@/components/layout/Header';
import { Loader2 } from 'lucide-react';
import { Toaster } from 'sonner';
import ChatWidget from '@/components/ai/ChatWidget';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary]', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <h2 className="text-xl font-semibold text-slate-700">Algo deu errado</h2>
          <p className="text-slate-500">{this.state.error?.message || 'Erro inesperado'}</p>
          <button
            onClick={() => { this.setState({ hasError: false, error: null }); window.location.reload(); }}
            className="px-4 py-2 bg-brand text-white rounded-lg hover:bg-brand-hover"
          >
            Recarregar página
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function Layout({ children }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { user, isLoadingAuth: loadingUser } = useAuth();

  if (loadingUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto rounded-xl bg-gradient-to-br from-brand to-brand-light flex items-center justify-center mb-4">
            <span className="text-white font-bold text-lg">VP</span>
          </div>
          <Loader2 className="w-6 h-6 animate-spin text-brand mx-auto" />
          <p className="text-slate-500 mt-3 text-sm">Carregando...</p>
        </div>
      </div>
    );
  }

  return (
    <EmpresaProvider userEmail={user?.email}>
      <div className="h-screen bg-slate-50 flex overflow-hidden">
        <Sidebar 
          collapsed={sidebarCollapsed} 
          onToggle={() => setSidebarCollapsed(!sidebarCollapsed)} 
        />
        
        <div className="flex-1 flex flex-col min-w-0 h-full">
          <Header user={user} />
          
          <main className="flex-1 overflow-y-auto overflow-x-hidden">
            <ErrorBoundary>
              {children}
            </ErrorBoundary>
          </main>
        </div>
      </div>
      
      <Toaster 
        position="top-right" 
        richColors 
        closeButton
        toastOptions={{
          style: {
            background: 'white',
            border: '1px solid #e2e8f0',
          }
        }}
      />
      <ChatWidget />
    </EmpresaProvider>
  );
}
