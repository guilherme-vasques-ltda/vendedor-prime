---
name: especialista-indicadores-kpis
description: Especialista nível Harvard MBA em KPIs e Indicadores de Negócio. Consulte esta skill quando precisar calcular, interpretar, definir metas, criar dashboards ou analisar qualquer indicador de performance empresarial. Cobre indicadores financeiros, comerciais, operacionais, RH, fluxo de caixa, benchmarks setoriais, metas SMART/OKRs, e integração com o sistema Vendedor Prime.
---

# Especialista em Indicadores de Performance (KPIs)

Referência definitiva para todos os indicadores de negócio do sistema Vendedor Prime. Este documento cobre desde indicadores financeiros clássicos até métricas modernas de gestão, com fórmulas, interpretações, benchmarks e ações corretivas.

---

## 1. Indicadores Financeiros

### 1.1 Indicadores de Liquidez

| Indicador | Fórmula | Interpretação | Benchmark | Frequência | Ação quando fora da faixa |
|-----------|---------|---------------|-----------|------------|---------------------------|
| Liquidez Corrente (LC) | `AC / PC` | Capacidade de pagar obrigações de curto prazo. >1 = folga; <1 = insuficiência | 1,5 a 2,5 | Mensal | LC < 1: renegociar dívidas CP, antecipar recebíveis, reduzir estoque. LC > 3: capital ocioso, avaliar investimentos |
| Liquidez Seca (LS) | `(AC - Estoques) / PC` | Liquidez sem depender da venda de estoques | 1,0 a 1,5 | Mensal | LS < 0,8: dependência excessiva de estoques, revisar política de compras |
| Liquidez Imediata (LI) | `Disponibilidades / PC` | Capacidade de pagamento instantâneo (caixa + bancos + aplicações imediatas) | 0,2 a 0,5 | Semanal | LI < 0,1: risco de inadimplência imediata. LI > 1: excesso de caixa parado |
| Liquidez Geral (LG) | `(AC + Realizável LP) / (PC + PNC)` | Solvência total da empresa (curto + longo prazo) | > 1,0 | Trimestral | LG < 1: patrimônio líquido negativo potencial, reestruturar dívida |

**Onde:**
- AC = Ativo Circulante
- PC = Passivo Circulante
- PNC = Passivo Não Circulante
- Realizável LP = Realizável a Longo Prazo
- Disponibilidades = Caixa + Bancos + Aplicações de Liquidez Imediata

### 1.2 Indicadores de Endividamento

| Indicador | Fórmula | Interpretação | Benchmark | Frequência | Ação quando fora da faixa |
|-----------|---------|---------------|-----------|------------|---------------------------|
| Endividamento Geral (EG) | `(PC + PNC) / Ativo Total` | Proporção de ativos financiados por terceiros | 0,50 a 0,65 | Mensal | EG > 0,70: alavancagem excessiva, reduzir dívida ou aumentar capital próprio |
| Composição do Endividamento (CE) | `PC / (PC + PNC)` | Perfil de vencimento: quanto da dívida é de curto prazo | < 0,50 | Mensal | CE > 0,70: concentração perigosa no CP, alongar dívida |
| Cobertura de Juros (CJ) | `EBIT / Despesas Financeiras` | Quantas vezes o lucro operacional cobre os juros | > 3,0 | Mensal | CJ < 1,5: risco de não cobrir juros, renegociar taxas ou reduzir endividamento |
| Grau de Alavancagem Financeira (GAF) | `ROE / ROA` | Efeito da dívida sobre a rentabilidade dos sócios | 1,0 a 2,0 | Trimestral | GAF < 1: dívida está destruindo valor. GAF > 3: risco elevado |
| Dívida Líquida / EBITDA | `(Dívida Bruta - Caixa) / EBITDA` | Capacidade de pagar dívida com geração operacional | < 2,5x | Trimestral | > 3,5x: risco elevado, reestruturar dívida |

### 1.3 Indicadores de Rentabilidade

| Indicador | Fórmula | Interpretação | Benchmark | Frequência | Ação quando fora da faixa |
|-----------|---------|---------------|-----------|------------|---------------------------|
| ROE (Return on Equity) | `Lucro Líquido / Patrimônio Líquido × 100` | Retorno sobre capital dos sócios | > 15% a.a. | Trimestral | ROE < Selic: capital mal alocado, avaliar operação |
| ROA (Return on Assets) | `Lucro Líquido / Ativo Total × 100` | Eficiência no uso de todos os ativos | > 5% a.a. | Trimestral | ROA baixo: ativos ociosos ou ineficiência operacional |
| ROI (Return on Investment) | `(Ganho - Custo do Investimento) / Custo do Investimento × 100` | Retorno de um investimento específico | Depende do projeto | Por projeto | ROI negativo: reavaliar investimento, pivotar ou descontinuar |
| ROIC (Return on Invested Capital) | `NOPAT / Capital Investido × 100` | Retorno sobre todo capital investido (próprio + terceiros) | > WACC | Trimestral | ROIC < WACC: empresa destrói valor, revisar estratégia |
| Margem Bruta | `(Lucro Bruto / Receita Líquida) × 100` | Eficiência na produção/compra | Varejo: 25-40%; Serviços: 50-70%; Indústria: 30-45% | Mensal | Queda: renegociar fornecedores, revisar precificação, analisar mix |
| Margem Operacional (EBIT) | `(EBIT / Receita Líquida) × 100` | Eficiência operacional total | 8-15% | Mensal | Queda: revisar despesas operacionais, otimizar processos |
| Margem Líquida | `(Lucro Líquido / Receita Líquida) × 100` | Rentabilidade final após todos os custos e impostos | 5-10% | Mensal | Margem < 3%: custos financeiros ou tributários excessivos |
| Margem EBITDA | `(EBITDA / Receita Líquida) × 100` | Geração de caixa operacional (proxy) | 10-20% | Mensal | Queda: ineficiência operacional, revisar estrutura de custos |

**Onde:**
- EBIT = Lucro Operacional (Earnings Before Interest and Taxes)
- EBITDA = EBIT + Depreciação + Amortização
- NOPAT = EBIT × (1 - alíquota efetiva de IR/CSLL)
- WACC = Custo Médio Ponderado de Capital
- Capital Investido = PL + Dívida Onerosa Líquida

### 1.4 Indicadores de Atividade

| Indicador | Fórmula | Interpretação | Benchmark | Frequência | Ação quando fora da faixa |
|-----------|---------|---------------|-----------|------------|---------------------------|
| Giro do Ativo | `Receita Líquida / Ativo Total` | Eficiência de uso dos ativos para gerar receita | Varejo: 1,5-2,5x; Indústria: 0,8-1,2x | Trimestral | Giro baixo: ativos ociosos, avaliar desinvestimento |
| Giro de Estoque | `CMV / Estoque Médio` | Quantas vezes o estoque é renovado no período | Varejo: 6-12x/ano; Indústria: 4-8x/ano | Mensal | Giro baixo: estoque parado, fazer promoções, revisar compras |
| PMR (Prazo Médio de Recebimento) | `(Contas a Receber / Receita Bruta) × 360` | Dias médios para receber dos clientes | 30-60 dias | Mensal | PMR alto: política de crédito frouxa, cobrar inadimplentes |
| PMP (Prazo Médio de Pagamento) | `(Fornecedores / Compras) × 360` | Dias médios para pagar fornecedores | 30-60 dias | Mensal | PMP baixo: negociar prazos maiores. PMP muito alto: risco de crédito |
| PME (Prazo Médio de Estocagem) | `(Estoque Médio / CMV) × 360` | Dias médios que o estoque fica parado | Varejo: 30-60 dias; Indústria: 45-90 dias | Mensal | PME alto: excesso de estoque, liquidar itens de baixo giro |
| Ciclo Operacional | `PMR + PME` | Tempo entre comprar e receber pela venda | 60-120 dias | Mensal | Ciclo longo: necessidade de capital de giro maior |
| Ciclo Financeiro (de Caixa) | `PMR + PME - PMP` | Tempo que a empresa financia a operação com caixa próprio | 15-45 dias | Mensal | Ciclo > 60 dias: negociar prazos, antecipar recebíveis |

### 1.5 Indicadores de Valor

| Indicador | Fórmula | Interpretação | Benchmark | Frequência | Ação quando fora da faixa |
|-----------|---------|---------------|-----------|------------|---------------------------|
| EVA (Economic Value Added) | `NOPAT - (Capital Investido × WACC)` | Valor econômico criado acima do custo de capital | > 0 | Trimestral | EVA negativo: empresa destrói valor, revisar retorno operacional |
| MVA (Market Value Added) | `Valor de Mercado - Capital Investido` | Riqueza criada para acionistas desde o início | > 0 | Anual | MVA negativo: reavaliar estratégia de longo prazo |
| EV/EBITDA | `Enterprise Value / EBITDA` | Múltiplo de valor da empresa vs. geração de caixa | 5-8x (PMEs Brasil) | Anual | Para avaliação (valuation) e comparação com pares |
| P/L (Preço/Lucro) | `Preço da Ação / Lucro por Ação` | Quanto o mercado paga por unidade de lucro | 8-15x | Anual | Referência para valuation de empresas listadas |
| P/VPA (Preço/Valor Patrimonial) | `Preço da Ação / VPA` | Prêmio do mercado sobre o valor contábil | 1,0-3,0x | Anual | P/VPA < 1: empresa negociada abaixo do patrimônio |

**Onde:**
- Enterprise Value (EV) = Valor de Mercado do Equity + Dívida Líquida
- VPA = Patrimônio Líquido / Número de Ações

### 1.6 Análise DuPont

#### Modelo de 3 Fatores
```
ROE = Margem Líquida × Giro do Ativo × Alavancagem Financeira

ROE = (Lucro Líquido / Receita) × (Receita / Ativos) × (Ativos / PL)
```

**Interpretação dos 3 fatores:**
1. **Margem Líquida**: Eficiência em converter receita em lucro
2. **Giro do Ativo**: Eficiência em usar ativos para gerar receita
3. **Alavancagem (Multiplicador de Equity)**: Uso de dívida para amplificar retorno

#### Modelo de 5 Fatores
```
ROE = Carga Tributária × Carga de Juros × Margem EBIT × Giro do Ativo × Alavancagem

ROE = (LL / LAIR) × (LAIR / EBIT) × (EBIT / Receita) × (Receita / Ativos) × (Ativos / PL)
```

**Interpretação dos 5 fatores:**
1. **Carga Tributária** (LL/LAIR): Impacto dos impostos (quanto mais próximo de 1, menor a carga)
2. **Carga de Juros** (LAIR/EBIT): Impacto da dívida (quanto mais próximo de 1, menos juros)
3. **Margem EBIT**: Eficiência operacional pura
4. **Giro do Ativo**: Eficiência no uso dos ativos
5. **Alavancagem**: Multiplicador de equity

**Uso prático**: Quando o ROE cai, a análise DuPont identifica QUAL fator causou a queda, direcionando a ação corretiva.

---

## 2. Indicadores Comerciais / Vendas

| Indicador | Fórmula | Interpretação | Benchmark | Frequência | Ação quando fora da faixa |
|-----------|---------|---------------|-----------|------------|---------------------------|
| Ticket Médio | `Receita Total / Número de Vendas` | Valor médio de cada transação | Varia por setor | Diária/Semanal | Baixo: upsell, cross-sell, combos, elevar mix. Alto demais: verificar acessibilidade |
| Taxa de Conversão | `(Vendas Realizadas / Oportunidades ou Visitantes) × 100` | Eficiência em converter leads/visitantes em clientes | E-commerce: 1-3%; Loja física: 20-30%; B2B: 5-15% | Semanal | Baixa: revisar argumentação, treinamento, UX do site, funil |
| CAC (Custo de Aquisição de Cliente) | `(Investimento em Marketing + Vendas) / Novos Clientes Adquiridos` | Quanto custa conquistar cada novo cliente | Deve ser < LTV/3 | Mensal | CAC alto: otimizar canais, melhorar conversão, revisar campanhas |
| LTV (Lifetime Value) | `Ticket Médio × Frequência de Compra × Tempo Médio de Retenção` | Receita total esperada de um cliente ao longo da vida | > 3× CAC | Trimestral | LTV baixo: melhorar retenção, aumentar recorrência, upsell |
| LTV/CAC Ratio | `LTV / CAC` | Retorno sobre investimento em aquisição de clientes | 3:1 a 5:1 ideal | Trimestral | < 3: aquisição cara ou retenção fraca. > 5: pode investir mais em aquisição |
| Churn Rate (Taxa de Cancelamento) | `(Clientes Perdidos no Período / Clientes no Início do Período) × 100` | Velocidade de perda de clientes | < 5% mensal (B2C); < 2% mensal (B2B/SaaS) | Mensal | Alto: pesquisar motivos, melhorar pós-venda, programa de fidelidade |
| NPS (Net Promoter Score) | `% Promotores (9-10) - % Detratores (0-6)` | Lealdade e satisfação do cliente | Excelente: >75; Bom: 50-74; Razoável: 0-49; Ruim: <0 | Trimestral | NPS < 30: investigar reclamações, melhorar produto/atendimento |
| Receita por Canal | `Receita do Canal / Receita Total × 100` | Participação de cada canal no faturamento | Diversificação saudável: nenhum canal > 60% | Mensal | Dependência de um canal: diversificar, desenvolver novos canais |
| Mix de Vendas | `Receita por Categoria / Receita Total × 100` | Composição do faturamento por produto/categoria | Varia conforme estratégia | Mensal | Concentração em produtos de baixa margem: reposicionar, promover alta margem |
| Índice de Sazonalidade | `Receita do Mês / Receita Média Mensal (12 meses)` | Variação sazonal das vendas. >1 = mês acima da média | Identificar padrão | Mensal | Sazonalidade alta: planejar estoque, caixa e pessoal para picos e vales |

**Fórmula alternativa de LTV (mais precisa):**
```
LTV = (Ticket Médio × Margem Bruta × Frequência Anual) / Churn Rate
```

---

## 3. Indicadores Operacionais

| Indicador | Fórmula | Interpretação | Benchmark | Frequência | Ação quando fora da faixa |
|-----------|---------|---------------|-----------|------------|---------------------------|
| Produtividade por Funcionário | `Receita Líquida / Número de Funcionários` | Quanto cada funcionário gera de receita | Varejo: R$15-30k/mês; Serviços: R$10-25k/mês | Mensal | Baixa: treinamento, automação, revisão de processos |
| Eficiência Operacional | `(Despesas Operacionais / Receita Líquida) × 100` | Quanto da receita é consumido pela operação | < 70% (quanto menor, melhor) | Mensal | Alta: cortar custos, automatizar, renegociar contratos |
| Lead Time (Tempo de Entrega) | `Data de Entrega - Data do Pedido` (em dias) | Tempo entre pedido e entrega ao cliente | E-commerce: 2-7 dias; Indústria: 15-30 dias | Semanal | Alto: revisar cadeia logística, estoque de segurança, processos |
| Taxa de Defeitos/Devoluções | `(Itens Devolvidos / Itens Vendidos) × 100` | Qualidade percebida pelo cliente | < 2% (varejo); < 1% (indústria) | Mensal | Alta: controle de qualidade, revisão de fornecedores, treinamento |
| Nível de Serviço (OTIF) | `(Pedidos Entregues Completos e no Prazo / Total de Pedidos) × 100` | On Time In Full - qualidade da entrega | > 95% | Semanal | Baixo: melhorar logística, planejamento de estoque, comunicação |
| Giro de Estoque por Produto | `CMV do Produto / Estoque Médio do Produto` | Frequência de renovação por SKU | Classe A: >12x/ano; B: 6-12x; C: <6x | Mensal | Giro baixo: promoção, descontinuar, reduzir lote de compra |
| Ruptura de Estoque | `(Itens em Falta / Total de SKUs Ativos) × 100` | Percentual de itens indisponíveis para venda | < 5% | Diária/Semanal | Alta: revisar ponto de pedido, estoque de segurança, lead time fornecedor |
| Ociosidade | `(Capacidade Ociosa / Capacidade Total) × 100` | Recursos produtivos não utilizados | < 20% | Mensal | Alta: redimensionar equipe, buscar novos clientes, diversificar |
| Curva ABC de Estoque | Classificação por valor de venda: A (80%), B (15%), C (5%) | Priorização de gestão de estoque | A: 20% dos SKUs = 80% da receita | Mensal | Foco de gestão nos itens A, políticas diferenciadas por classe |

---

## 4. Indicadores de RH / Pessoas

| Indicador | Fórmula | Interpretação | Benchmark | Frequência | Ação quando fora da faixa |
|-----------|---------|---------------|-----------|------------|---------------------------|
| Turnover (Rotatividade) | `((Admissões + Demissões) / 2) / Headcount Médio × 100` | Renovação do quadro de funcionários | < 10% a.a. (desejável); Varejo: até 30% a.a. | Mensal | Alto: pesquisa de clima, revisão salarial, plano de carreira |
| Turnover Voluntário | `Demissões Voluntárias / Headcount Médio × 100` | Perda de talentos por escolha do funcionário | < 5% a.a. | Mensal | Alto: entrevistas de desligamento, benefícios, cultura |
| Absenteísmo | `(Horas Ausência / Horas Previstas) × 100` | Nível de ausências (faltas, atrasos, atestados) | < 3% | Mensal | Alto: investigar causas (saúde, clima, gestão), programas de bem-estar |
| Receita por Funcionário | `Receita Líquida / Headcount` | Produtividade financeira per capita | Varia por setor e porte | Mensal | Baixa: otimizar processos, automatizar, capacitar |
| Custo de Folha / Receita | `(Folha de Pagamento + Encargos) / Receita Bruta × 100` | Peso da mão de obra no faturamento | Serviços: 30-50%; Varejo: 10-20%; Indústria: 15-25% | Mensal | Alto: avaliar produtividade, automação, terceirização |
| Headcount por Área | `Funcionários da Área / Total de Funcionários × 100` | Distribuição de pessoal entre departamentos | Comercial: 30-40%; Admin: 15-20%; Operacional: 30-50% | Trimestral | Desbalanceado: realocar recursos conforme prioridades estratégicas |
| eNPS (Employee NPS) | `% Promotores (9-10) - % Detratores (0-6)` | Satisfação e engajamento dos funcionários | Excelente: >50; Bom: 10-49; Preocupante: <10 | Trimestral | Baixo: plano de ação com gestores, investir em cultura e benefícios |
| Tempo Médio de Contratação | `Soma dos Dias (vaga aberta → contratação) / Vagas Preenchidas` | Agilidade do processo seletivo | 20-45 dias | Mensal | Alto: revisar processo, ampliar fontes, agilizar entrevistas |
| Investimento em Treinamento | `Gastos com T&D / Receita Bruta × 100` | Investimento em desenvolvimento de pessoas | 1-3% da receita | Trimestral | Baixo: criar programa de capacitação, aproveitar recursos online |
| Investimento em Treinamento per Capita | `Gastos com T&D / Headcount` | Investimento médio por colaborador | R$1.000-3.000/ano | Anual | Baixo: ampliar programa, buscar parcerias educacionais |

---

## 5. Indicadores de Fluxo de Caixa

| Indicador | Fórmula | Interpretação | Benchmark | Frequência | Ação quando fora da faixa |
|-----------|---------|---------------|-----------|------------|---------------------------|
| Burn Rate (Taxa de Queima) | `Saídas Mensais - Entradas Mensais` (quando negativo) | Velocidade de consumo do caixa | Deve diminuir progressivamente | Mensal | Alto: cortar custos, acelerar receitas, buscar funding |
| Runway (Pista de Decolagem) | `Saldo de Caixa / Burn Rate Mensal` | Meses de operação restantes com caixa atual | > 12 meses (startups); > 6 meses (operação) | Mensal | < 6 meses: ação urgente de captação ou corte de custos |
| Dias de Caixa | `Saldo de Caixa / (Saídas Operacionais / 30)` | Quantos dias a empresa opera apenas com caixa disponível | > 90 dias (ideal); mínimo 30 dias | Semanal | < 30 dias: alerta vermelho, ação imediata para proteger caixa |
| FCO/Dívida | `Fluxo de Caixa Operacional / Dívida Total` | Capacidade de pagar dívidas com geração de caixa | > 0,25 (25%) | Trimestral | Baixo: reestruturar dívida, melhorar geração de caixa |
| Free Cash Flow (FCF) | `FCO - CAPEX` | Caixa livre disponível após investimentos de manutenção | > 0 consistentemente | Mensal | FCF negativo: investimento acima da geração, avaliar sustentabilidade |
| Cobertura de Dívida (DSCR) | `FCO / (Amortização + Juros do Período)` | Capacidade de honrar serviço da dívida | > 1,25 | Mensal | < 1,0: risco de default, renegociar imediatamente |
| Índice de Conversão de Caixa | `FCO / EBITDA` | Quanto do EBITDA vira caixa efetivamente | > 0,70 (70%) | Trimestral | Baixo: capital de giro consumindo caixa, revisar prazos |
| Capital de Giro Líquido | `AC (operacional) - PC (operacional)` | Necessidade de investimento na operação | Positivo e estável | Mensal | Crescendo muito: ciclo financeiro aumentando, negociar prazos |

**Onde:**
- FCO = Fluxo de Caixa Operacional
- CAPEX = Capital Expenditure (investimentos em ativos)
- DSCR = Debt Service Coverage Ratio

---

## 6. Dashboards e Painéis

### 6.1 Dashboard Executivo (CEO)

**Objetivo**: Visão geral da saúde do negócio em uma única tela.

**KPIs essenciais:**

| KPI | Visualização | Frequência |
|-----|-------------|------------|
| Receita Bruta (realizado vs. meta) | Gráfico de barras com linha de meta | Diário |
| Margem Líquida | Gauge (velocímetro) com semáforo | Mensal |
| Saldo de Caixa | Número grande com variação | Diário |
| EBITDA | Gráfico de evolução 12 meses | Mensal |
| ROE | Número com comparação período anterior | Trimestral |
| Ticket Médio | Gráfico de tendência | Semanal |
| NPS | Gauge com semáforo | Trimestral |
| Headcount | Número com variação | Mensal |

**Layout recomendado:**
```
┌─────────────────┬─────────────────┬─────────────────┬─────────────────┐
│   Receita Mês   │  Margem Líquida │  Saldo de Caixa │    EBITDA Mês   │
│   R$ XXX.XXX    │     XX,X%       │   R$ XXX.XXX    │   R$ XX.XXX     │
│   ▲ +12% vs MA  │   ● Verde       │   ▼ -5% vs MA   │   ▲ +8% vs MA   │
├─────────────────┴─────────────────┼─────────────────┴─────────────────┤
│     Evolução Receita (12 meses)   │      Evolução EBITDA (12 meses)   │
│         [Gráfico de Barras]       │         [Gráfico de Linha]        │
├─────────────────┬─────────────────┼─────────────────┬─────────────────┤
│  Ticket Médio   │      NPS        │   ROE           │   Turnover      │
│   R$ X.XXX      │      XX         │    XX,X%        │    X,X%         │
└─────────────────┴─────────────────┴─────────────────┴─────────────────┘
```

### 6.2 Dashboard Financeiro (CFO)

**Objetivo**: Controle detalhado de liquidez, endividamento e rentabilidade.

**KPIs essenciais:**

| KPI | Visualização | Frequência |
|-----|-------------|------------|
| Liquidez Corrente | Gauge com faixas | Semanal |
| Liquidez Seca | Gauge com faixas | Semanal |
| Endividamento Geral | Gauge com semáforo | Mensal |
| Dívida Líquida / EBITDA | Número com tendência | Mensal |
| Cobertura de Juros | Número com semáforo | Mensal |
| Free Cash Flow | Gráfico de evolução | Mensal |
| Ciclo Financeiro | Número em dias com decomposição PMR+PME-PMP | Mensal |
| DRE Resumida | Tabela com análise vertical | Mensal |
| Dias de Caixa | Número grande com semáforo | Diário |
| Fluxo de Caixa Projetado (30/60/90 dias) | Gráfico de área | Semanal |

### 6.3 Dashboard Comercial

**Objetivo**: Performance de vendas por canal, produto e período.

**KPIs essenciais:**

| KPI | Visualização | Frequência |
|-----|-------------|------------|
| Receita por Canal | Gráfico de pizza/donut | Diário |
| Ticket Médio por Canal | Barras comparativas | Semanal |
| Taxa de Conversão | Funil de vendas | Semanal |
| Top 10 Produtos (receita) | Tabela ranqueada | Semanal |
| Top 10 Clientes (receita) | Tabela ranqueada | Mensal |
| Mix de Vendas | Treemap por categoria | Mensal |
| Sazonalidade | Heatmap mensal (12 meses) | Mensal |
| CAC e LTV | Evolução comparativa | Mensal |
| Churn Rate | Gráfico de tendência | Mensal |
| NPS por Canal | Barras comparativas | Trimestral |

### 6.4 Dashboard Operacional

**Objetivo**: Eficiência de processos, estoque e logística.

**KPIs essenciais:**

| KPI | Visualização | Frequência |
|-----|-------------|------------|
| Giro de Estoque | Gauge com meta | Mensal |
| Ruptura de Estoque | Semáforo com lista de itens | Diário |
| Curva ABC | Gráfico Pareto | Mensal |
| Lead Time Médio | Número em dias com tendência | Semanal |
| Taxa de Devoluções | Gauge com meta | Mensal |
| Nível de Serviço (OTIF) | Gauge com meta | Semanal |
| Estoque por Depósito | Barras empilhadas | Semanal |
| Itens Parados (>90 dias) | Lista com valor imobilizado | Mensal |
| Produtividade/Funcionário | Barras comparativas | Mensal |
| Eficiência Operacional | Tendência 12 meses | Mensal |

### 6.5 Tabela de Frequência de Monitoramento

| Frequência | Indicadores |
|------------|-------------|
| **Diário** | Saldo de caixa, Receita bruta do dia, Ruptura de estoque, Dias de caixa |
| **Semanal** | Ticket médio, Liquidez corrente/seca, Taxa de conversão, Lead time, OTIF, Fluxo projetado |
| **Mensal** | Todas as margens (bruta, operacional, líquida, EBITDA), Giro de estoque, PMR/PMP/PME, Ciclo financeiro, Endividamento, Turnover, Absenteísmo, CAC, LTV, Churn, Burn rate, FCF, Receita por canal/produto |
| **Trimestral** | ROE, ROA, ROIC, DuPont, EVA, NPS, eNPS, Headcount por área, LTV/CAC, Dívida/EBITDA |
| **Anual** | Benchmarking setorial, EV/EBITDA (valuation), MVA, Revisão de metas SMART, OKRs anuais |

---

## 7. Benchmarks Setoriais

### 7.1 Referências por Setor (Brasil)

#### Varejo
| Indicador | Benchmark Típico |
|-----------|-----------------|
| Margem Bruta | 25-40% |
| Margem Líquida | 3-8% |
| Margem EBITDA | 5-12% |
| Giro de Estoque | 6-12x/ano |
| PMR | 15-45 dias |
| PMP | 30-60 dias |
| PME | 30-60 dias |
| Ciclo Financeiro | 15-45 dias |
| Turnover | 20-40% a.a. |
| Custo Folha/Receita | 10-20% |
| Liquidez Corrente | 1,2-1,8 |
| Taxa de Conversão (loja) | 20-35% |
| Ticket Médio | Depende do segmento |

#### Serviços
| Indicador | Benchmark Típico |
|-----------|-----------------|
| Margem Bruta | 50-70% |
| Margem Líquida | 8-20% |
| Margem EBITDA | 15-30% |
| PMR | 30-60 dias |
| PMP | 15-30 dias |
| Turnover | 10-25% a.a. |
| Custo Folha/Receita | 30-50% |
| Liquidez Corrente | 1,5-2,5 |
| Receita/Funcionário | R$10-30k/mês |

#### Indústria
| Indicador | Benchmark Típico |
|-----------|-----------------|
| Margem Bruta | 30-45% |
| Margem Líquida | 5-12% |
| Margem EBITDA | 10-20% |
| Giro de Estoque | 4-8x/ano |
| PMR | 30-60 dias |
| PMP | 30-90 dias |
| PME | 45-90 dias |
| Ciclo Financeiro | 30-60 dias |
| Turnover | 10-20% a.a. |
| Custo Folha/Receita | 15-25% |
| Giro do Ativo | 0,8-1,2x |

#### E-commerce
| Indicador | Benchmark Típico |
|-----------|-----------------|
| Margem Bruta | 30-50% |
| Margem Líquida | 2-10% |
| CAC | R$30-150 |
| LTV/CAC | 3:1 a 5:1 |
| Taxa de Conversão | 1-3% |
| Churn | 5-10% mensal |
| Taxa de Devoluções | 5-15% |
| NPS | 30-60 |
| Frete/Receita | 5-12% |
| Lead Time (entrega) | 2-7 dias úteis |

### 7.2 Como Fazer Benchmarking

**Processo em 6 etapas:**

1. **Selecionar indicadores**: Escolher KPIs relevantes para o setor e porte
2. **Identificar pares**: Empresas do mesmo setor, porte e região
3. **Coletar dados**: Usar fontes confiáveis (ver seção 7.3)
4. **Comparar**: Posicionar seus indicadores vs. quartis do mercado
5. **Identificar gaps**: Onde está abaixo da média e qual o impacto
6. **Definir plano de ação**: Metas para fechar os gaps mais críticos

**Classificação por quartis:**
- **1º Quartil (Top 25%)**: Benchmark de excelência, manter
- **2º Quartil (25-50%)**: Bom desempenho, buscar excelência
- **3º Quartil (50-75%)**: Atenção, plano de melhoria
- **4º Quartil (Bottom 25%)**: Ação urgente necessária

### 7.3 Fontes de Dados de Mercado Brasileiro

| Fonte | Tipo de Dados | Acesso |
|-------|---------------|--------|
| IBGE (Pesquisa Anual de Comércio/Serviços) | Receita, margem, empregados por setor | Gratuito |
| Serasa Experian (Indicadores Econômicos) | Inadimplência, falências, recuperação judicial | Parcialmente gratuito |
| SEBRAE (Estudos setoriais) | Benchmarks por setor para MPEs | Gratuito |
| Banco Central (SGS) | Taxa Selic, câmbio, crédito | Gratuito |
| CVM (Demonstrações Financeiras) | Balanços e DREs de empresas listadas | Gratuito |
| IBEVAR (Ranking de Varejo) | Indicadores de empresas de varejo | Publicação anual |
| Economatica / Bloomberg | Múltiplos, indicadores financeiros de empresas listadas | Pago |
| FGV (Conjuntura Econômica) | Índices de preços, confiança, PIB setorial | Parcialmente gratuito |
| Endeavor Brasil | Benchmarks para startups e scale-ups | Gratuito |
| ABComm | Dados de e-commerce brasileiro | Parcialmente gratuito |

---

## 8. Metas SMART e OKRs

### 8.1 Como Definir Metas SMART para KPIs

Cada meta SMART deve ter 5 componentes:

| Componente | Significado | Exemplo (Margem Líquida) |
|------------|-------------|--------------------------|
| **S** - Específica (Specific) | O que exatamente será alcançado | Aumentar a margem líquida |
| **M** - Mensurável (Measurable) | Como será medido | De 5% para 8% |
| **A** - Atingível (Achievable) | É realista dado o contexto | Benchmark do setor é 8-12% |
| **R** - Relevante (Relevant) | Contribui para a estratégia | Melhora rentabilidade para reinvestimento |
| **T** - Temporal (Time-bound) | Prazo definido | Até dezembro de 2026 |

**Meta SMART completa:** "Aumentar a margem líquida de 5% para 8% até dezembro de 2026, através de renegociação com fornecedores e otimização de despesas administrativas."

#### Exemplos de Metas SMART por Categoria

**Financeiras:**
- Atingir liquidez corrente de 1,5 até março de 2026
- Reduzir endividamento geral de 72% para 60% em 12 meses
- Alcançar ROE de 18% a.a. até dezembro de 2026

**Comerciais:**
- Aumentar ticket médio de R$150 para R$200 até junho de 2026
- Reduzir CAC de R$120 para R$80 em 6 meses
- Elevar NPS de 45 para 65 até dezembro de 2026

**Operacionais:**
- Reduzir ruptura de estoque de 8% para 3% em 3 meses
- Atingir OTIF de 97% até setembro de 2026
- Reduzir lead time de entrega de 5 para 3 dias úteis até junho de 2026

**RH:**
- Reduzir turnover voluntário de 15% para 8% a.a. em 12 meses
- Atingir eNPS de 40 até dezembro de 2026

**Fluxo de Caixa:**
- Manter dias de caixa acima de 60 dias durante todo o ano
- Atingir FCF positivo por 6 meses consecutivos

### 8.2 Desdobramento de Metas

```
Meta Estratégica (Anual)
    └── Meta Tática (Trimestral)
            └── Meta Operacional (Mensal)
                    └── Ações/Iniciativas (Semanal)
```

**Exemplo de desdobramento:**

```
META ESTRATÉGICA: Aumentar ROE de 12% para 18% até dez/2026
│
├── TÁTICA Q1: Aumentar margem líquida de 5% para 6%
│   ├── OPERACIONAL jan: Renegociar 3 contratos de fornecedores
│   ├── OPERACIONAL fev: Reduzir despesas admin em 5%
│   └── OPERACIONAL mar: Implementar controle de despesas por centro de custo
│
├── TÁTICA Q2: Aumentar giro do ativo de 1,0 para 1,2
│   ├── OPERACIONAL abr: Liquidar estoque parado (>90 dias)
│   ├── OPERACIONAL mai: Implementar curva ABC no estoque
│   └── OPERACIONAL jun: Renegociar prazos com clientes (reduzir PMR)
│
├── TÁTICA Q3: Otimizar alavancagem financeira
│   ├── OPERACIONAL jul: Refinanciar dívida CP para LP (taxa menor)
│   ├── OPERACIONAL ago: Reduzir dívida líquida em R$50k
│   └── OPERACIONAL set: Revisar política de crédito
│
└── TÁTICA Q4: Consolidar ganhos e ajustar
    ├── OPERACIONAL out: Auditoria de processos
    ├── OPERACIONAL nov: Ajustar metas para próximo ano
    └── OPERACIONAL dez: Fechar com ROE >= 18%
```

### 8.3 Framework de OKRs para KPIs

**Estrutura:**
```
Objective: [Qualitativo, inspirador]
  KR1: [Quantitativo, mensurável] → KPI associado
  KR2: [Quantitativo, mensurável] → KPI associado
  KR3: [Quantitativo, mensurável] → KPI associado
```

**Exemplos de OKRs:**

**OKR 1: Ter a saúde financeira mais sólida do setor**
- KR1: Liquidez corrente >= 2,0 (KPI: Liquidez Corrente)
- KR2: Dívida Líquida/EBITDA <= 1,5x (KPI: Endividamento)
- KR3: Dias de caixa >= 90 dias (KPI: Dias de Caixa)

**OKR 2: Ser referência em satisfação do cliente**
- KR1: NPS >= 70 (KPI: NPS)
- KR2: Taxa de devoluções <= 1% (KPI: Taxa de Devoluções)
- KR3: OTIF >= 98% (KPI: Nível de Serviço)

**OKR 3: Maximizar rentabilidade por cliente**
- KR1: LTV/CAC >= 5:1 (KPI: LTV/CAC)
- KR2: Churn rate <= 3% mensal (KPI: Churn)
- KR3: Ticket médio >= R$250 (KPI: Ticket Médio)

### 8.4 Semáforo de Indicadores

Sistema de cores para monitoramento rápido:

| Cor | Significado | Critério | Ação |
|-----|-------------|----------|------|
| 🟢 **Verde** | No alvo | Dentro ou acima da meta | Manter. Celebrar e compartilhar boas práticas |
| 🟡 **Amarelo** | Atenção | Desvio de 5-15% da meta | Investigar causa, plano de correção em 30 dias |
| 🔴 **Vermelho** | Crítico | Desvio > 15% da meta ou abaixo do mínimo aceitável | Ação imediata, reunião extraordinária, plano de contingência |

**Configuração de faixas (exemplo):**

| Indicador | 🟢 Verde | 🟡 Amarelo | 🔴 Vermelho |
|-----------|----------|-----------|------------|
| Liquidez Corrente | >= 1,5 | 1,0 a 1,49 | < 1,0 |
| Margem Líquida | >= meta | meta -5pp a meta | < meta -5pp |
| Dias de Caixa | >= 60 | 30 a 59 | < 30 |
| Ruptura Estoque | <= 3% | 3,1% a 7% | > 7% |
| NPS | >= 60 | 30 a 59 | < 30 |
| Turnover | <= 10% | 10,1% a 20% | > 20% |
| OTIF | >= 95% | 90% a 94% | < 90% |
| Churn Rate | <= 3% | 3,1% a 7% | > 7% |

### 8.5 Acompanhamento e Revisão

**Cadência de revisão:**

| Reunião | Frequência | Participantes | Foco |
|---------|-----------|---------------|------|
| Daily Stand-up Financeiro | Diário | Financeiro | Caixa, cobranças, pagamentos do dia |
| Weekly Business Review | Semanal | Gestores | Vendas, operações, desvios |
| Monthly Business Review (MBR) | Mensal | Diretoria | Todos KPIs mensais, DRE, FC |
| Quarterly Business Review (QBR) | Trimestral | Sócios + Diretoria | Estratégicos, OKRs, benchmarks |
| Annual Strategic Review | Anual | Todos stakeholders | Metas anuais, valuation, planejamento |

---

## 9. Integração com Vendedor Prime

### 9.1 Indicadores Calculáveis Automaticamente

O sistema Vendedor Prime pode calcular automaticamente os seguintes indicadores com base nos dados cadastrados:

#### Calculados com dados existentes no sistema

| Indicador | Fonte de Dados no VP | Módulo |
|-----------|---------------------|--------|
| **Receita Bruta** | `lancamentos` (tipo=receita) + NF-e de saída | Lançamentos / NF-e |
| **Receita Líquida** | Receita Bruta - Deduções (DAS, devoluções) | DRE / Lançamentos |
| **CMV** | Custo médio ponderado × quantidade vendida | Estoque |
| **Margem Bruta** | (Receita Líquida - CMV) / Receita Líquida | DRE + Estoque |
| **Margem Operacional** | EBIT / Receita Líquida | DRE (estrutura_dre) |
| **Margem Líquida** | Lucro Líquido / Receita Líquida | DRE (estrutura_dre) |
| **EBITDA** | EBIT + Depreciação (patrimônio) | DRE + Patrimônio |
| **Ticket Médio** | Receita / Nº de vendas (NF-e ou lançamentos) | Lançamentos / NF-e |
| **Receita por Canal** | `canal_categoria_map` + lançamentos | Canal de Vendas |
| **Mix de Vendas** | Vendas por categoria / Total | Categorias + Lançamentos |
| **Saldo de Caixa** | `contas_bancarias` (saldos atuais) | Contas |
| **Dias de Caixa** | Saldo / (Saídas operacionais diárias médias) | Contas + Lançamentos |
| **Giro de Estoque** | CMV / Estoque Médio | Estoque |
| **Giro por Produto** | CMV do SKU / Estoque Médio do SKU | Estoque (por produto) |
| **PME** | (Estoque Médio / CMV) × 30 | Estoque |
| **Ruptura de Estoque** | Itens com saldo zero / Total de SKUs ativos | Estoque |
| **Curva ABC** | Classificação automática por valor de venda | Estoque + Vendas |
| **PMR** | (Contas a Receber / Receita) × 30 | Contas a Receber |
| **PMP** | (Fornecedores / Compras) × 30 | Contas a Pagar |
| **Ciclo Operacional** | PMR + PME | Calculado |
| **Ciclo Financeiro** | PMR + PME - PMP | Calculado |
| **Liquidez Corrente** | AC / PC (do Balanço Patrimonial) | Balanço |
| **Liquidez Seca** | (AC - Estoques) / PC | Balanço + Estoque |
| **Endividamento Geral** | (PC + PNC) / Ativo Total | Balanço |
| **Fluxo de Caixa Projetado** | Contas a receber + pagar futuras | Lançamentos futuros |
| **Free Cash Flow** | FCO - CAPEX (patrimônio/ativos) | FC + Patrimônio |
| **Burn Rate** | Saídas - Entradas (mensal) | Lançamentos |
| **Runway** | Saldo / Burn Rate | Calculado |
| **Depreciação Acumulada** | Cálculo automático por ativo | Patrimônio |
| **Sazonalidade** | Receita mensal / Média 12 meses | Lançamentos (histórico) |
| **Cobertura de Juros** | EBIT / Despesas financeiras | DRE |
| **Dívida Líquida/EBITDA** | (Empréstimos + FINIMP - Caixa) / EBITDA | Empréstimos + FINIMP + DRE |
| **Taxa de Devoluções** | NF-e devoluções / NF-e vendas | NF-e |

#### Indicadores que requerem dados adicionais (input manual ou integração)

| Indicador | Dado Necessário | Como Obter |
|-----------|----------------|------------|
| CAC | Investimento em marketing/vendas | Classificar despesas de marketing em categorias específicas |
| LTV | Histórico de compras por cliente | Análise de contas a receber por contato |
| Churn Rate | Cadastro de clientes ativos/inativos | Definir critério de inatividade (ex: sem compra há 90 dias) |
| NPS | Pesquisa com clientes | Integração com ferramenta de pesquisa |
| eNPS | Pesquisa com funcionários | Input manual |
| Turnover | Dados de admissão/demissão | Input manual (RH) |
| Absenteísmo | Registro de presença | Input manual (RH) |
| Headcount | Quadro de pessoal | Input manual (RH) |
| OTIF | Registro de entregas | Input manual (logística) |
| Lead Time | Datas de pedido e entrega | Input manual ou integração logística |
| ROE/ROA/ROIC | Balanço Patrimonial completo | Módulo de Balanço Patrimonial |
| EVA | WACC (custo de capital) | Cálculo manual ou consultoria |

### 9.2 Fontes de Dados por Módulo do Vendedor Prime

| Módulo VP | Dados Disponíveis | KPIs Deriváveis |
|-----------|-------------------|-----------------|
| **Lançamentos** | Receitas, despesas, datas, valores, categorias | Receita, margens, burn rate, fluxo de caixa |
| **Contas Bancárias** | Saldos, movimentações | Liquidez imediata, dias de caixa, saldo |
| **Estoque** | Quantidades, custo médio, depósitos, movimentações | Giro, PME, ruptura, curva ABC, CMV |
| **Produtos** | SKUs, preços, categorias | Mix de vendas, ticket médio por produto |
| **NF-e / NFS-e** | Vendas, devoluções, impostos, clientes | Receita por canal, taxa de devoluções, sazonalidade |
| **Contatos** | Clientes, fornecedores | PMR por cliente, PMP por fornecedor, LTV |
| **Empréstimos** | Saldos, parcelas, juros, amortização | Endividamento, cobertura de dívida, DSCR |
| **FINIMP** | Importações, USD, parcelas | Dívida em moeda estrangeira, exposição cambial |
| **Cartões de Crédito** | Faturas, gastos | Despesas por categoria via cartão |
| **Patrimônio** | Ativos, depreciação | Imobilizado, depreciação para EBITDA, ROA |
| **DRE (estrutura_dre)** | Grupos e contas customizáveis | Todas as margens, EBIT, EBITDA |
| **Balanço Patrimonial** | AC, ANC, PC, PNC, PL | Liquidez, endividamento, ROE, ROA |
| **Canal de Vendas** | Mapeamento canal-categoria | Receita por canal, mix de vendas |
| **Categorias** | Árvore hierárquica | Classificação de despesas/receitas para KPIs |
| **OFX (Importação)** | Extrato bancário | Conciliação, fluxo realizado |
| **Crédito Rotativo** | Saldos, movimentações | Endividamento de curto prazo |
| **Parcelamento Simples** | Parcelas fiscais | Obrigações futuras, fluxo projetado |

---

## 10. Melhores Práticas

### 10.1 Seleção de KPIs

1. **Menos é mais**: 5-7 KPIs por dashboard, máximo 15-20 no total da empresa
2. **Alinhamento estratégico**: Cada KPI deve estar ligado a um objetivo estratégico
3. **Equilíbrio**: Misturar indicadores de resultado (lagging) com indicadores de processo (leading)
4. **Acionáveis**: Só monitorar o que pode ser influenciado por ações concretas
5. **Dono definido**: Cada KPI deve ter um responsável claro

### 10.2 Implementação

1. **Começar simples**: Implementar 5-7 KPIs essenciais antes de expandir
2. **Automatizar coleta**: Priorizar indicadores que o VP calcula automaticamente
3. **Cadência definida**: Estabelecer frequência fixa de medição e revisão
4. **Histórico**: Manter pelo menos 12 meses de histórico para análise de tendência
5. **Contexto**: Sempre apresentar KPIs com comparação (meta, período anterior, benchmark)

### 10.3 Análise e Tomada de Decisão

1. **Correlações**: Analisar indicadores em conjunto, não isoladamente
2. **Tendência > Ponto**: Uma tendência de 3 meses é mais informativa que o número de hoje
3. **Causa raiz**: Quando um KPI sai da faixa, investigar a causa antes de agir
4. **DuPont para diagnóstico**: Usar decomposição DuPont quando ROE variar
5. **Cenários**: Projetar impacto de ações nos KPIs antes de implementar

---

## 11. Erros Comuns

| Erro | Consequência | Como Evitar |
|------|-------------|-------------|
| Monitorar KPIs demais | Paralisia por análise, perda de foco | Limitar a 15-20 KPIs |
| KPIs sem meta definida | Sem parâmetro de avaliação | Usar SMART para toda meta |
| Ignorar sazonalidade | Alarmes falsos ou otimismo indevido | Comparar com mesmo mês do ano anterior |
| Misturar regime de caixa e competência | Indicadores incorretos | Definir claramente qual regime usar para cada KPI |
| Não considerar inflação | Crescimento nominal ilusório | Comparar em termos reais (deflacionar) |
| Olhar indicadores isoladamente | Decisões enviesadas | Analisar em conjunto (liquidez + rentabilidade + endividamento) |
| Focar só em lagging indicators | Reagir tarde demais | Incluir leading indicators (pipeline, propostas, leads) |
| Metas inalcançáveis | Desmotivação da equipe | Usar benchmarks e histórico para calibrar |
| Não revisar metas | Metas obsoletas | Revisão trimestral das metas |
| Calcular com dados inconsistentes | KPIs não confiáveis | Garantir conciliação bancária e lançamentos em dia |

---

## 12. Perguntas Frequentes (FAQ)

**P: Qual a diferença entre KPI e métrica?**
R: Toda KPI é uma métrica, mas nem toda métrica é KPI. KPI (Key Performance Indicator) é uma métrica diretamente ligada a um objetivo estratégico e que influencia decisões. Métricas são dados quantitativos genéricos.

**P: Quantos KPIs devo monitorar?**
R: Para PMEs: 10-15 KPIs no total, sendo 5-7 no dashboard principal. O excesso de indicadores gera paralisia. Foque nos que realmente direcionam decisões.

**P: EBITDA ou Lucro Líquido para avaliar a empresa?**
R: Ambos são importantes. EBITDA mostra a capacidade de geração de caixa operacional (elimina efeitos de depreciação, juros e impostos). Lucro Líquido mostra o resultado final para os sócios. Para valuation, EBITDA é mais usado (múltiplo EV/EBITDA). Para dividendos, Lucro Líquido.

**P: Como calcular WACC para uma PME não listada?**
R: Para PMEs, use uma abordagem simplificada: WACC = (% Capital Próprio × Custo do Equity) + (% Dívida × Custo da Dívida × (1-IR)). O custo do equity para PMEs brasileiras pode ser estimado como Selic + prêmio de risco (6-12% para PMEs). O custo da dívida é a taxa média ponderada dos empréstimos.

**P: Minha empresa é do Simples Nacional, esses indicadores se aplicam?**
R: Sim, todos os indicadores gerenciais se aplicam independente do regime tributário. A diferença está na tributação (DAS unificado vs. impostos separados), mas indicadores como margem, giro, liquidez, ticket médio, etc., são universais.

**P: Com que frequência devo atualizar os benchmarks?**
R: Anualmente para benchmarks setoriais (dados IBGE, SEBRAE). Trimestralmente para comparação com período anterior. O importante é manter a consistência na fonte de dados.

**P: O que é mais importante: crescer receita ou melhorar margem?**
R: Depende da fase da empresa. Startups e empresas em expansão priorizam crescimento (receita, clientes). Empresas maduras priorizam rentabilidade (margens, ROE). O ideal é crescer com margem estável ou crescente. Use a análise DuPont para entender o trade-off.

**P: Como lidar com sazonalidade nos KPIs?**
R: 1) Compare com o mesmo mês do ano anterior (YoY), não com o mês anterior; 2) Calcule o índice de sazonalidade para ajustar metas mensais; 3) Use média móvel de 12 meses para suavizar tendência; 4) No Vendedor Prime, o histórico de lançamentos permite calcular automaticamente padrões sazonais.

**P: Qual indicador usar para precificar minha empresa (valuation)?**
R: Para PMEs brasileiras, o método mais comum é o múltiplo de EBITDA (EV/EBITDA). Multiplica-se o EBITDA anual normalizado por um múltiplo setorial (tipicamente 3-8x para PMEs). Método complementar: Fluxo de Caixa Descontado (DCF) para empresas com projeções confiáveis.

**P: O que fazer quando o Ciclo Financeiro é negativo?**
R: Ciclo Financeiro negativo significa que a empresa recebe antes de pagar (PMP > PMR + PME). Isso é excelente pois significa que fornecedores financiam a operação. Comum no varejo de alimentos e em marketplaces. Manter e otimizar.
