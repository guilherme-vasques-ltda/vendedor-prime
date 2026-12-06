import React, { useEffect } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { createPageUrl } from "@/utils";

export default function HomePage() {
  const { isAuthenticated, isLoadingAuth } = useAuth();

  useEffect(() => {
    if (!isLoadingAuth) {
      if (isAuthenticated) {
        window.location.href = createPageUrl('Dashboard');
      } else {
        window.location.href = '/login';
      }
    }
  }, [isAuthenticated, isLoadingAuth]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
    </div>
  );
}
