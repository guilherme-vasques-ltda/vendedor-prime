import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { LayoutDashboard, ChevronLeft, ChevronRight, ChevronDown, Users, ArrowRightLeft, LineChart, Landmark, CreditCard, Package, Boxes, Store, Settings } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useEmpresa } from '@/components/context/EmpresaContext';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { APP_LOGO_URL, APP_NAME } from '@/lib/branding';

const menuItems = [
  { name: 'Dashboard', icon: LayoutDashboard, page: 'Dashboard' },
  { name: 'Cockpit Canais', icon: Store, page: 'CockpitCanais' },
  { name: 'Contatos', icon: Users, page: 'Contatos' },
  { 
    name: 'Lançamentos', 
    icon: ArrowRightLeft, 
    submenu: [
      { name: 'Meus Lançamentos', page: 'meus-lancamentos' },
      { name: 'Contas a Pagar', page: 'ContasPagar' },
      { name: 'Contas a Receber', page: 'ContasReceber' },
      { name: 'Notas Fiscais', page: 'notas-fiscais' },
      { name: 'Notas de Serviço', page: 'notas-servico' },
      { name: 'CT-e (Transporte)', page: 'cte' },
      { name: 'Canal de Vendas', page: 'CanalVendas' },
      { name: 'DAS Simples', page: 'das-simples' },
    ]
  },
  {
    name: 'Crédito',
    icon: Landmark,
    submenu: [
      { name: 'Empréstimos', page: 'Emprestimos' },
      { name: 'FINIMP', page: 'Finimp' },
      { name: 'Crédito Rotativo', page: 'CreditoRotativo' },
      { name: 'Parcelamento Simples', page: 'ParcelamentoSimples' },
    ]
  },
  {
    name: 'Meus Produtos',
    icon: Package,
    submenu: [
      { name: 'Produtos', page: 'MeusProdutos' },
      { name: 'Fornecedores', page: 'FornecedoresProdutos' },
      { name: 'Vínculo Fornecedor', page: 'VinculoFornecedor' },
      { name: 'DE-PARA Canais', page: 'DeParaAnalise' },
    ]
  },
  {
    name: 'Estoque',
    icon: Boxes,
    submenu: [
      { name: 'Visão Geral', page: 'EstoqueVisaoGeral' },
      { name: 'Movimentações', page: 'EstoqueMovimentacoes' },
      { name: 'Fechamentos', page: 'EstoqueFechamentos' },
      { name: 'Depósitos', page: 'EstoqueDepositos' },
      { name: 'Baixa por Perdas', page: 'BaixaPerdas' },
      { name: 'Inventário', page: 'Inventario' },
    ]
  },
  { name: 'Cartões de Crédito', icon: CreditCard, page: 'CartoesCredito' },
  { 
    name: 'Configurações', 
    icon: Settings, 
    submenu: [
      { name: 'Integrações', page: 'Integracoes' },
      { name: 'Contas', page: 'Contas' },
      { name: 'Bancos', page: 'Bancos' },
      { name: 'Conciliação Bancária', page: 'ConciliacaoBancaria' },
      { name: 'Categorias', page: 'Categorias' },
      { name: 'Centros de Custo', page: 'CentrosCusto' },
      { name: 'Tags', page: 'Tags' },
      { name: 'Estrutura do DRE', page: 'EstruturaDRE' },
      { name: 'Importar OFX', page: 'ImportarOFX' },
      { name: 'Regras OFX', page: 'RegrasOFX' },
      { name: 'Calendário', page: 'Calendario' },
      { name: 'Classificação Fiscal', page: 'ClassificacaoFiscal' },
      { name: 'Patrimônio', page: 'Patrimonio' },
      { name: 'Minhas Empresas', page: 'Empresas' },
      { name: 'Usuários', page: 'Usuarios' },
    ]
  },
  {
    name: 'Relatórios',
    icon: LineChart,
    submenu: [
      { name: 'Fluxo de Caixa', page: 'RelatoriosFluxoCaixa' },
      { name: 'Gerenciais', page: 'RelatoriosGerenciais' },
      { name: 'Balanço Patrimonial', page: 'BalancoPatrimonial' },
      { name: 'Relatório de Vendas', page: 'RelatorioVendas' },
    ]
  },
];

export default function Sidebar({ collapsed, onToggle }) {
  const { empresas, empresaSelecionada, selecionarEmpresa, isLoading } = useEmpresa();
  const themeColor = empresaSelecionada?.cor_tema || '#1e3a5f';
  
  const handleEmpresaChange = (empresaId) => {
    const empresa = empresas.find(e => e.id === empresaId);
    if (empresa) {
      selecionarEmpresa(empresa);
    }
  };

  const location = useLocation();
  const currentPath = location.pathname;
  const [openSubmenus, setOpenSubmenus] = React.useState(['Lançamentos', 'Configurações', 'Relatórios']);

  const toggleSubmenu = (name) => {
    setOpenSubmenus(prev => 
      prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name]
    );
  };

  return (
    <aside className={cn(
      "h-screen bg-white flex flex-col transition-all duration-300 ease-in-out shadow-sm z-20 relative",
      collapsed ? "w-[72px]" : "w-64"
    )}>
      {/* Logo */}
      <div className={cn(
        "h-24 flex items-center shrink-0 transition-all duration-300",
        collapsed ? "justify-center px-0" : "justify-center px-6"
      )}>
        <img 
          src={APP_LOGO_URL} 
          alt={APP_NAME} 
          className={cn(
            "object-contain transition-all duration-300",
            collapsed ? "h-8 w-8" : "h-16 w-auto"
          )}
        />
      </div>

      {/* Company Selector removed */}

      {/* Navigation */}
      <nav className="flex-1 py-4 px-3 overflow-y-auto">
        <TooltipProvider delayDuration={0}>
          <ul className="space-y-1">
            {menuItems.map((item) => {
              if (item.submenu) {
                const isSubmenuActive = item.submenu.some(sub => currentPath === createPageUrl(sub.page) || currentPath === `/${sub.page}`);
                const isOpen = openSubmenus.includes(item.name);

                if (collapsed) {
                  return (
                    <li key={item.name}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            className={cn(
                              "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200",
                              isSubmenuActive 
                                ? "bg-slate-50 font-medium" 
                                : "text-slate-500 hover:bg-slate-50 hover:text-slate-900",
                              "justify-center px-2"
                            )}
                            style={isSubmenuActive ? { color: themeColor, backgroundColor: `${themeColor}10` } : {}}
                          >
                            <item.icon 
                              className={cn("w-5 h-5 flex-shrink-0", isSubmenuActive && "text-current")} 
                              style={isSubmenuActive ? { color: themeColor } : {}}
                            />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent side="right" align="start" className="w-48">
                          <DropdownMenuItem disabled className="font-semibold text-slate-900 opacity-100">
                            {item.name}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {item.submenu.map(sub => (
                            <DropdownMenuItem key={sub.name} asChild>
                              <Link to={createPageUrl(sub.page)} className="cursor-pointer">
                                {sub.name}
                              </Link>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  );
                }

                return (
                  <li key={item.name}>
                    <Collapsible open={isOpen} onOpenChange={() => toggleSubmenu(item.name)}>
                      <CollapsibleTrigger asChild>
                        <button
                          className={cn(
                            "w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-all duration-200",
                            isSubmenuActive 
                              ? "bg-slate-50 font-medium" 
                              : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          )}
                          style={isSubmenuActive ? { color: themeColor, backgroundColor: `${themeColor}10` } : {}}
                        >
                          <div className="flex items-center gap-3">
                            <item.icon 
                              className={cn("w-5 h-5 flex-shrink-0", isSubmenuActive && "text-current")}
                              style={isSubmenuActive ? { color: themeColor } : {}}
                            />
                            <span className="text-sm">{item.name}</span>
                          </div>
                          <ChevronDown className={cn("w-4 h-4 transition-transform", isOpen && "rotate-180")} />
                        </button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="pl-4 space-y-1 mt-1">
                        {item.submenu.map((sub) => {
                          const subPageUrl = createPageUrl(sub.page);
                          const isSubActive = currentPath === subPageUrl || currentPath === `/${sub.page}`;
                          
                          return (
                            <Link
                              key={sub.name}
                              to={subPageUrl}
                              className={cn(
                                "flex items-center gap-2 px-3 py-2 rounded-lg transition-all duration-200 text-sm",
                                isSubActive 
                                  ? "font-medium" 
                                  : "text-slate-500 hover:text-slate-900 hover:bg-slate-50"
                              )}
                              style={isSubActive ? { color: themeColor, backgroundColor: `${themeColor}10` } : {}}
                            >
                              <div 
                                className={cn("w-1.5 h-1.5 rounded-full", isSubActive ? "bg-current" : "bg-slate-300")} 
                                style={isSubActive ? { backgroundColor: themeColor } : {}}
                              />
                              {sub.name}
                            </Link>
                          );
                        })}
                      </CollapsibleContent>
                    </Collapsible>
                  </li>
                );
              }

              const pageUrl = createPageUrl(item.page);
              const isActive = currentPath === pageUrl || currentPath === `/${item.page}`;
              
              const linkContent = (
                <Link
                  to={pageUrl}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200",
                    isActive 
                      ? "font-medium" 
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                    collapsed && "justify-center px-2"
                  )}
                  style={isActive ? { color: themeColor, backgroundColor: `${themeColor}10` } : {}}
                >
                  <item.icon 
                    className={cn("w-5 h-5 flex-shrink-0", isActive && "text-current")} 
                    style={isActive ? { color: themeColor } : {}}
                  />
                  {!collapsed && <span className="text-sm">{item.name}</span>}
                </Link>
              );

              return (
                <li key={item.name}>
                  {collapsed ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        {linkContent}
                      </TooltipTrigger>
                      <TooltipContent side="right" className="font-medium">
                        {item.name}
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    linkContent
                  )}
                </li>
              );
            })}
          </ul>
        </TooltipProvider>
      </nav>

      {/* Toggle Button */}
      <div className="p-3 border-t border-slate-200">
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggle}
          className={cn(
            "w-full text-slate-500 hover:text-slate-700 hover:bg-slate-100",
            collapsed && "px-2"
          )}
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <>
              <ChevronLeft className="w-4 h-4 mr-2" />
              <span className="text-xs">Recolher</span>
            </>
          )}
        </Button>
      </div>
    </aside>
  );
}
