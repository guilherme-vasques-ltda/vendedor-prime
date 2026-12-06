# Vendedor Prime — Finanças para Marketplaces

Sistema **open source** (licença MIT) de gestão financeira, conciliação bancária, controle fiscal e cockpit de marketplaces para operações de e-commerce e PMEs brasileiras.

## Funcionalidades Principais

- **Cockpit de Canais & Marketplaces**: Integração Amazon SP-API (pedidos, eventos financeiros, backfill histórico automático, cálculo de lucro líquido por pedido/SKU) e mapeamento **DE-PARA SKU** multi-canal.
- **Conciliação Bancária**:
  - Importação de extratos **OFX** com motor de regras automáticas de categorização.
  - Integração **Open Finance** (sincronização de contas, saldos e transações com detecção de transferências internas e conciliação automática/manual).
- **Gestão Financeira Completa (Multi-empresa)**:
  - Contas a pagar/receber, lançamentos bancários e contábeis, cartões de crédito e faturas, empréstimos, crédito rotativo e **FINIMP** (financiamento de importação em USD).
  - Relatórios gerenciais: **DRE** (estrutura configurável), **Fluxo de Caixa**, **Balanço Patrimonial** e Dashboard de KPIs.
  - Controle de **Patrimônio** com cálculo automático de depreciação.
- **Gestão Fiscal Brasileira**:
  - Importação em lote de **NF-e** (XML/ZIP com progresso em tempo real via SSE), **NFS-e** e **CT-e**.
  - Classificação fiscal por CFOP, devoluções, bonificações, **DAS Simples Nacional** e parcelamentos.
- **Estoque Multi-Depósito**:
  - Controle por custo médio ponderado, fechamento de períodos, transferências, perdas, inventário e cálculo automático de **CMV**.
- **Assistente Financeiro com IA (opcional)**:
  - Modo consultor somente leitura (**Lizz**) e modo operacional protegido por senha (**Finn**), com skills especializadas em contabilidade e finanças brasileiras (`.agents/skills/`).

## Stack Tecnológica

- **Frontend**: React 18, Vite, Tailwind CSS, shadcn/ui (Radix UI), React Router, React Query, Recharts.
- **Backend**: Node.js (ESM), Express 5, PostgreSQL (`pg`), JWT + cookies `httpOnly`, Helmet, Rate Limiting.
- **Storage**: Armazenamento local em disco por padrão (plug-and-play) com suporte opcional a Bunny Storage.

---

## Início Rápido com Docker

```bash
git clone https://github.com/guilherme-vasques-ltda/vendedor-prime.git
cd vendedor-prime
cp .env.example .env
# Edite o .env e defina um JWT_SECRET seguro
docker compose up -d --build
```

Acesse `http://localhost:3001` e crie sua primeira conta e empresa. As migrations do PostgreSQL rodam automaticamente na inicialização do servidor.

---

## Desenvolvimento Local

### Pré-requisitos

- Node.js 20+
- PostgreSQL 15+

### Passos

```bash
# 1. Instale as dependências
npm ci

# 2. Configure o ambiente
cp .env.example .env
# Ajuste DATABASE_URL e JWT_SECRET no .env

# 3. Suba o backend (porta 3001)
npm run server

# 4. Em outro terminal, suba o frontend Vite (porta 5000, com proxy para /api)
npm run dev
```

### Scripts Disponíveis

| Comando | Descrição |
|---|---|
| `npm run dev` | Inicia o servidor de desenvolvimento Vite (porta 5000) |
| `npm run server` | Inicia a API Express carregando `.env` (porta 3001) |
| `npm run build` | Gera o build de produção do frontend em `dist/` |
| `npm run lint` | Executa o ESLint |
| `npm run lint:fix` | Corrige automaticamente problemas de lint |
| `npm test` | Executa a suíte de testes unitários do backend (`node --test`) |

---

## Personalização (White-Label)

Você pode personalizar nome e logo da instância usando variáveis de ambiente (sem alterar o código-fonte):

```env
VITE_APP_NAME="Minha Empresa Finanças"
VITE_APP_SHORT_NAME="ME"
VITE_APP_LOGO_URL="/logo.png"
```

---

## Arquitetura do Projeto

```text
├── src/                  # Frontend React + Vite
│   ├── api/              # Cliente HTTP
│   ├── components/       # Componentes de UI e domínio
│   ├── lib/              # AuthContext, branding, formatters
│   └── pages/            # Páginas da aplicação
├── server/               # Backend Express + PostgreSQL
│   ├── functions/        # Regras de negócio (estoque, financeiro, DRE, NF-e, etc.)
│   ├── routes/           # Rotas REST por domínio
│   ├── services/         # Integrações (cockpit-canais, openfinance)
│   ├── utils/            # DB pool, auth JWT, storage (local/Bunny), datas
│   └── migrations.js     # Migrations automáticas no boot
├── .agents/skills/       # Skills contábeis/financeiras usadas pelo Assistente IA
├── Dockerfile            # Build multi-stage de produção
└── docker-compose.yml    # Setup completo (app + PostgreSQL)
```

## Contribuição

Contribuições são muito bem-vindas! Veja [CONTRIBUTING.md](CONTRIBUTING.md) para detalhes sobre como abrir issues e pull requests.

## Segurança

Para reportar vulnerabilidades de segurança, consulte [SECURITY.md](SECURITY.md).

## Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](LICENSE) para mais informações.
