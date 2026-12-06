import React, { createContext, useContext, useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';

const EmpresaContext = createContext(null);

export function EmpresaProvider({ children, userEmail }) {
  const [empresaSelecionada, setEmpresaSelecionada] = useState(null);

  const { data: userEmpresas = [], isLoading: loadingVinculos } = useQuery({
    queryKey: ['userEmpresas', userEmail],
    queryFn: () => base44.entities.UserEmpresa.filter({ user_email: userEmail }),
    enabled: !!userEmail,
  });

  const empresaIds = userEmpresas.map(ue => ue.empresa_id);

  const { data: empresas = [], isLoading: loadingEmpresas } = useQuery({
    queryKey: ['empresas', empresaIds],
    queryFn: () => base44.entities.Empresa.list(),
    enabled: empresaIds.length > 0,
  });

  useEffect(() => {
    if (empresas.length > 0) {
      const savedId = localStorage.getItem('empresaSelecionadaId');
      if (!empresaSelecionada) {
        // First load: restore from localStorage or pick first
        const empresaSalva = empresas.find(e => e.id === savedId);
        setEmpresaSelecionada(empresaSalva || empresas[0]);
      } else {
        // Empresas reloaded (e.g. query refetch) - keep current selection by ID
        const stillExists = empresas.find(e => e.id === empresaSelecionada.id);
        if (stillExists && stillExists !== empresaSelecionada) {
          setEmpresaSelecionada(stillExists);
        } else if (!stillExists) {
          const empresaSalva = empresas.find(e => e.id === savedId);
          setEmpresaSelecionada(empresaSalva || empresas[0]);
        }
      }
    }
  }, [empresas]);

  const selecionarEmpresa = (empresa) => {
    setEmpresaSelecionada(empresa);
    localStorage.setItem('empresaSelecionadaId', empresa.id);
  };

  const isLoading = loadingVinculos || loadingEmpresas;

  return (
    <EmpresaContext.Provider value={{
      empresas,
      empresaSelecionada,
      selecionarEmpresa,
      isLoading,
      userEmpresas
    }}>
      {children}
    </EmpresaContext.Provider>
  );
}

export function useEmpresa() {
  const context = useContext(EmpresaContext);
  if (!context) {
    throw new Error('useEmpresa deve ser usado dentro de EmpresaProvider');
  }
  return context;
}