// Rotas explícitas mantêm os aliases e separam as páginas no build do Vite.
import { lazy } from 'react';

const AtivoDetalhes = lazy(() => import('./pages/AtivoDetalhes'));
const BalancoPatrimonial = lazy(() => import('./pages/BalancoPatrimonial'));
const Bancos = lazy(() => import('./pages/Bancos'));
const Calendario = lazy(() => import('./pages/Calendario'));
const CartaoDetalhes = lazy(() => import('./pages/CartaoDetalhes'));
const CartoesCredito = lazy(() => import('./pages/CartoesCredito'));
const Categorias = lazy(() => import('./pages/Categorias'));
const CentrosCusto = lazy(() => import('./pages/CentrosCusto'));
const ConciliacaoBancaria = lazy(() => import('./pages/ConciliacaoBancaria'));
const Contas = lazy(() => import('./pages/Contas'));
const ContasPagar = lazy(() => import('./pages/ContasPagar'));
const ContasReceber = lazy(() => import('./pages/ContasReceber'));
const Contatos = lazy(() => import('./pages/Contatos'));
const CreditoRotativo = lazy(() => import('./pages/CreditoRotativo'));
const CreditoRotativoDetalhes = lazy(() => import('./pages/CreditoRotativoDetalhes'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Empresas = lazy(() => import('./pages/Empresas'));
const EmprestimoDetalhes = lazy(() => import('./pages/EmprestimoDetalhes'));
const Emprestimos = lazy(() => import('./pages/Emprestimos'));
const EstoqueDepositos = lazy(() => import('./pages/EstoqueDepositos'));
const EstoqueProdutoDetalhes = lazy(() => import('./pages/EstoqueProdutoDetalhes'));
const EstoqueVisaoGeral = lazy(() => import('./pages/EstoqueVisaoGeral'));
const Finimp = lazy(() => import('./pages/Finimp'));
const FinimpDetalhes = lazy(() => import('./pages/FinimpDetalhes'));
const EstruturaDRE = lazy(() => import('./pages/EstruturaDRE'));
const FluxoCaixa = lazy(() => import('./pages/FluxoCaixa'));
const Home = lazy(() => import('./pages/Home'));
const ImportarNFe = lazy(() => import('./pages/ImportarNFe'));
const ImportarNFSe = lazy(() => import('./pages/ImportarNFSe'));
const ImportarOFX = lazy(() => import('./pages/ImportarOFX'));
const Patrimonio = lazy(() => import('./pages/Patrimonio'));
const RegrasOFX = lazy(() => import('./pages/RegrasOFX'));
const RelatoriosFluxoCaixa = lazy(() => import('./pages/RelatoriosFluxoCaixa'));
const RelatoriosGerenciais = lazy(() => import('./pages/RelatoriosGerenciais'));
const Tags = lazy(() => import('./pages/Tags'));
const Usuarios = lazy(() => import('./pages/Usuarios'));
const VisaoGeral = lazy(() => import('./pages/VisaoGeral'));
const MeusProdutos = lazy(() => import('./pages/MeusProdutos'));
const FornecedoresProdutos = lazy(() => import('./pages/FornecedoresProdutos'));
const VinculoFornecedor = lazy(() => import('./pages/VinculoFornecedor'));
const BaixaPerdas = lazy(() => import('./pages/BaixaPerdas'));
const Inventario = lazy(() => import('./pages/Inventario'));
const DeParaAnalise = lazy(() => import('./pages/DeParaAnalise'));
const RelatorioVendas = lazy(() => import('./pages/RelatorioVendas'));
const CanalVendas = lazy(() => import('./pages/CanalVendas'));
const CockpitCanais = lazy(() => import('./pages/CockpitCanais'));
const Integracoes = lazy(() => import('./pages/Integracoes'));
const EstoqueMovimentacoes = lazy(() => import('./pages/EstoqueMovimentacoes'));
const EstoqueFechamentos = lazy(() => import('./pages/EstoqueFechamentos'));
const ClassificacaoFiscal = lazy(() => import('./pages/ClassificacaoFiscal'));
const ImportarCTe = lazy(() => import('./pages/ImportarCTe'));
const DasSimples = lazy(() => import('./pages/DasSimples'));
const ParcelamentoSimples = lazy(() => import('./pages/ParcelamentoSimples'));
const __Layout = lazy(() => import('./Layout.jsx'));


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
