/**
 * pages.config.js - Page routing configuration
 * 
 * This file is AUTO-GENERATED. Do not add imports or modify PAGES manually.
 * Pages are auto-registered when you create files in the ./pages/ folder.
 * 
 * THE ONLY EDITABLE VALUE: mainPage
 * This controls which page is the landing page (shown when users visit the app).
 * 
 * Example file structure:
 * 
 *   import HomePage from './pages/HomePage';
 *   import Dashboard from './pages/Dashboard';
 *   import Settings from './pages/Settings';
 *   
 *   export const PAGES = {
 *       "HomePage": HomePage,
 *       "Dashboard": Dashboard,
 *       "Settings": Settings,
 *   }
 *   
 *   export const pagesConfig = {
 *       mainPage: "HomePage",
 *       Pages: PAGES,
 *   };
 * 
 * Example with Layout (wraps all pages):
 *
 *   import Home from './pages/Home';
 *   import Settings from './pages/Settings';
 *   import __Layout from './Layout.jsx';
 *
 *   export const PAGES = {
 *       "Home": Home,
 *       "Settings": Settings,
 *   }
 *
 *   export const pagesConfig = {
 *       mainPage: "Home",
 *       Pages: PAGES,
 *       Layout: __Layout,
 *   };
 *
 * To change the main page from HomePage to Dashboard, use find_replace:
 *   Old: mainPage: "HomePage",
 *   New: mainPage: "Dashboard",
 *
 * The mainPage value must match a key in the PAGES object exactly.
 */
import AtivoDetalhes from './pages/AtivoDetalhes';
import BalancoPatrimonial from './pages/BalancoPatrimonial';
import Bancos from './pages/Bancos';
import Calendario from './pages/Calendario';
import CartaoDetalhes from './pages/CartaoDetalhes';
import CartoesCredito from './pages/CartoesCredito';
import Categorias from './pages/Categorias';
import CentrosCusto from './pages/CentrosCusto';
import ConciliacaoBancaria from './pages/ConciliacaoBancaria';
import Contas from './pages/Contas';
import ContasPagar from './pages/ContasPagar';
import ContasReceber from './pages/ContasReceber';
import Contatos from './pages/Contatos';
import CreditoRotativo from './pages/CreditoRotativo';
import CreditoRotativoDetalhes from './pages/CreditoRotativoDetalhes';
import Dashboard from './pages/Dashboard';
import Empresas from './pages/Empresas';
import EmprestimoDetalhes from './pages/EmprestimoDetalhes';
import Emprestimos from './pages/Emprestimos';
import EstoqueDepositos from './pages/EstoqueDepositos';
import EstoqueProdutoDetalhes from './pages/EstoqueProdutoDetalhes';
import EstoqueVisaoGeral from './pages/EstoqueVisaoGeral';
import Finimp from './pages/Finimp';
import FinimpDetalhes from './pages/FinimpDetalhes';
import EstruturaDRE from './pages/EstruturaDRE';
import FluxoCaixa from './pages/FluxoCaixa';
import Home from './pages/Home';
import ImportarNFe from './pages/ImportarNFe';
import ImportarNFSe from './pages/ImportarNFSe';
import ImportarOFX from './pages/ImportarOFX';
import Patrimonio from './pages/Patrimonio';
import RegrasOFX from './pages/RegrasOFX';
import RelatoriosFluxoCaixa from './pages/RelatoriosFluxoCaixa';
import RelatoriosGerenciais from './pages/RelatoriosGerenciais';
import Tags from './pages/Tags';
import Usuarios from './pages/Usuarios';
import VisaoGeral from './pages/VisaoGeral';
import MeusProdutos from './pages/MeusProdutos';
import FornecedoresProdutos from './pages/FornecedoresProdutos';
import VinculoFornecedor from './pages/VinculoFornecedor';
import BaixaPerdas from './pages/BaixaPerdas';
import Inventario from './pages/Inventario';
import DeParaAnalise from './pages/DeParaAnalise';
import RelatorioVendas from './pages/RelatorioVendas';
import CanalVendas from './pages/CanalVendas';
import CockpitCanais from './pages/CockpitCanais';
import Integracoes from './pages/Integracoes';
import EstoqueMovimentacoes from './pages/EstoqueMovimentacoes';
import EstoqueFechamentos from './pages/EstoqueFechamentos';
import ClassificacaoFiscal from './pages/ClassificacaoFiscal';
import ImportarCTe from './pages/ImportarCTe';
import DasSimples from './pages/DasSimples';
import ParcelamentoSimples from './pages/ParcelamentoSimples';
import __Layout from './Layout.jsx';


export const PAGES = {
    "AtivoDetalhes": AtivoDetalhes,
    "BalancoPatrimonial": BalancoPatrimonial,
    "Bancos": Bancos,
    "Calendario": Calendario,
    "CartaoDetalhes": CartaoDetalhes,
    "CartoesCredito": CartoesCredito,
    "Categorias": Categorias,
    "CentrosCusto": CentrosCusto,
    "ConciliacaoBancaria": ConciliacaoBancaria,
    "Contas": Contas,
    "ContasPagar": ContasPagar,
    "ContasReceber": ContasReceber,
    "Contatos": Contatos,
    "CreditoRotativo": CreditoRotativo,
    "CreditoRotativoDetalhes": CreditoRotativoDetalhes,
    "Dashboard": Dashboard,
    "Empresas": Empresas,
    "EmprestimoDetalhes": EmprestimoDetalhes,
    "Emprestimos": Emprestimos,
    "EstoqueDepositos": EstoqueDepositos,
    "EstoqueProdutoDetalhes": EstoqueProdutoDetalhes,
    "EstoqueVisaoGeral": EstoqueVisaoGeral,
    "Finimp": Finimp,
    "FinimpDetalhes": FinimpDetalhes,
    "EstruturaDRE": EstruturaDRE,
    "FluxoCaixa": FluxoCaixa,
    "Home": Home,
    "notas-fiscais": ImportarNFe,
    "notas-servico": ImportarNFSe,
    "ImportarOFX": ImportarOFX,
    "Patrimonio": Patrimonio,
    "RegrasOFX": RegrasOFX,
    "RelatoriosFluxoCaixa": RelatoriosFluxoCaixa,
    "RelatoriosGerenciais": RelatoriosGerenciais,
    "Tags": Tags,
    "Usuarios": Usuarios,
    "meus-lancamentos": VisaoGeral,
    "MeusProdutos": MeusProdutos,
    "FornecedoresProdutos": FornecedoresProdutos,
    "VinculoFornecedor": VinculoFornecedor,
    "BaixaPerdas": BaixaPerdas,
    "Inventario": Inventario,
    "DeParaAnalise": DeParaAnalise,
    "RelatorioVendas": RelatorioVendas,
    "EstoqueMovimentacoes": EstoqueMovimentacoes,
    "EstoqueFechamentos": EstoqueFechamentos,
    "CanalVendas": CanalVendas,
    "CockpitCanais": CockpitCanais,
    "Integracoes": Integracoes,
    "ClassificacaoFiscal": ClassificacaoFiscal,
    "cte": ImportarCTe,
    "das-simples": DasSimples,
    "ParcelamentoSimples": ParcelamentoSimples,
}

export const pagesConfig = {
    mainPage: "Dashboard",
    Pages: PAGES,
    Layout: __Layout,
};
