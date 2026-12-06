import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { base44 } from '@/api/base44Client';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState(null);

  const loadUser = useCallback(async () => {
    try {
      const userData = await base44.auth.me();
      setUser(userData);
      setAuthError(null);
    } catch (e) {
      setUser(null);
      if (e.status === 401) {
        setAuthError({ type: 'auth_required' });
      }
    }
    setIsLoadingAuth(false);
  }, []);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const login = async (email, password) => {
    const userData = await base44.auth.login(email, password);
    setUser(userData);
    setAuthError(null);
    return userData;
  };

  const register = async (email, password, name) => {
    const userData = await base44.auth.register(email, password, name);
    setUser(userData);
    setAuthError(null);
    return userData;
  };

  const logout = async () => {
    try {
      await base44.auth.logout();
    } catch (e) {
      console.error('Logout error:', e);
    }
    setUser(null);
    setAuthError({ type: 'auth_required' });
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user,
      isLoadingAuth,
      isLoadingPublicSettings: false,
      authError,
      appPublicSettings: null,
      login,
      register,
      logout,
      navigateToLogin: () => { window.location.href = '/login'; },
      checkAppState: loadUser,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
