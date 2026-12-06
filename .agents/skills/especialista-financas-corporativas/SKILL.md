---
name: especialista-financas-corporativas
description: Especialista em Finanças Corporativas de nível avançado (Harvard MBA). Consulte esta skill quando o usuário precisar de análise de finanças corporativas, valuation de empresas, decisões de estrutura de capital, custo de capital (WACC/CAPM), alavancagem financeira, decisões de investimento (VPL/TIR/Payback), avaliação por DCF ou múltiplos, análise DuPont, EVA, planejamento financeiro estratégico (budget/forecast/cenários), gestão de riscos financeiros, fontes de financiamento, capital de giro (NCG), tesouraria, ou qualquer análise financeira avançada integrada ao sistema Vendedor Prime.
---

# Especialista em Finanças Corporativas

## Visão Geral

Esta skill cobre finanças corporativas em nível avançado, abrangendo estrutura de capital, custo de capital, valuation, análise financeira avançada, planejamento estratégico, mercado de capitais e financiamento. Todas as análises são contextualizadas para o mercado brasileiro e integradas ao sistema Vendedor Prime.

---

## 1. Finanças Corporativas

### 1.1 Estrutura de Capital

A estrutura de capital define a proporção entre capital próprio (equity) e capital de terceiros (dívida) utilizada para financiar os ativos da empresa.

**Componentes:**

| Fonte | Tipo | Características | Custo Típico |
|-------|------|-----------------|--------------|
| Capital Social | Próprio | Sem obrigação de pagamento fixo; risco do acionista | Maior (prêmio de risco) |
| Lucros Retidos | Próprio | Autofinanciamento; custo de oportunidade | Equivalente ao Ke |
| Empréstimos Bancários | Terceiros | Prazo definido; juros dedutíveis do IR | CDI + spread |
| Debêntures | Terceiros | Captação no mercado; prazo longo | CDI + prêmio |
| BNDES | Terceiros | Taxas subsidiadas; exigências de garantia | TLP + spread |
| FINIMP | Terceiros | Financiamento de importação em USD | Libor/SOFR + spread |
| Leasing | Terceiros | Arrendamento; ativo não é da empresa | Taxa implícita |

**Teorema de Modigliani-Miller (Base):**
- Sem impostos: o valor da empresa independe da estrutura de capital
- Com impostos: a dívida gera benefício fiscal (tax shield)

```
Benefício Fiscal = Dívida × Alíquota de IR
VL = VU + (D × T)
```

Onde:
- VL = Valor da empresa alavancada
- VU = Valor da empresa sem dívida (unlevered)
- D = Valor da dívida
- T = Alíquota efetiva de IR/CSLL

**Trade-off Theory:**
```
Valor Ótimo da Empresa = VU + VP(Benefício Fiscal) - VP(Custos de Financial Distress)
```

A estrutura ótima de capital equilibra o benefício fiscal da dívida com os custos de dificuldades financeiras (falência, perda de clientes, custos de agência).

### 1.2 Custo de Capital

#### CAPM (Capital Asset Pricing Model)

```
Ke = Rf + β × (Rm - Rf)
```

| Variável | Descrição | Referência Brasil |
|----------|-----------|-------------------|
| Ke | Custo do capital próprio | Resultado do cálculo |
| Rf | Taxa livre de risco | Treasury Bond 10 anos (EUA) ou NTN-B |
| β (Beta) | Risco sistemático da empresa | Beta setorial (Damodaran) |
| Rm | Retorno esperado do mercado | Retorno histórico do Ibovespa |
| (Rm - Rf) | Prêmio de risco de mercado | Historicamente 5-7% no Brasil |

**Ajustes para o Brasil:**
```
Ke (Brasil) = Rf(USD) + β × Prêmio de Mercado(USD) + Risco País + Diferencial de Inflação
```

- Risco País: medido pelo EMBI+ Brasil (JP Morgan)
- Diferencial de Inflação: IPCA esperado - CPI(EUA) esperado

#### Custo da Dívida (Kd)

```
Kd (após impostos) = Kd (bruto) × (1 - T)
```

Onde:
- Kd (bruto) = Taxa de juros efetiva dos empréstimos
- T = Alíquota efetiva de IR + CSLL (geralmente 34% para Lucro Real)

**Cálculo do Kd médio ponderado:**
```
Kd médio = Σ (Dívidaᵢ × Taxaᵢ) / Σ Dívidaᵢ
```

#### WACC (Weighted Average Cost of Capital)

```
WACC = Ke × [E / (D + E)] + Kd × (1 - T) × [D / (D + E)]
```

| Variável | Descrição |
|----------|-----------|
| Ke | Custo do capital próprio (CAPM) |
| Kd | Custo da dívida antes de impostos |
| E | Valor de mercado do equity |
| D | Valor de mercado da dívida |
| T | Alíquota efetiva de impostos |
| E/(D+E) | Proporção de capital próprio |
| D/(D+E) | Proporção de capital de terceiros |

**Exemplo prático:**
```
Dados:
  Ke = 18% (CAPM calculado)
  Kd = 14% (taxa média dos empréstimos)
  E = R$ 2.000.000
  D = R$ 1.500.000
  T = 34%

WACC = 18% × [2.000.000 / 3.500.000] + 14% × (1 - 0,34) × [1.500.000 / 3.500.000]
WACC = 18% × 0,5714 + 9,24% × 0,4286
WACC = 10,29% + 3,96%
WACC = 14,25%
```

### 1.3 Alavancagem Financeira e Operacional

#### Grau de Alavancagem Operacional (GAO)

```
GAO = Variação % do EBIT / Variação % das Vendas
GAO = Margem de Contribuição / EBIT
GAO = (Receita - Custos Variáveis) / (Receita - Custos Variáveis - Custos Fixos)
```

Interpretação: se GAO = 2, um aumento de 10% nas vendas gera 20% de aumento no EBIT.

#### Grau de Alavancagem Financeira (GAF)

```
GAF = Variação % do LPA / Variação % do EBIT
GAF = EBIT / (EBIT - Juros)
```

Interpretação: se GAF = 1,5, um aumento de 10% no EBIT gera 15% de aumento no lucro por ação.

#### Grau de Alavancagem Total (GAT)

```
GAT = GAO × GAF
GAT = Variação % do LPA / Variação % das Vendas
```

| Indicador | Valor | Risco |
|-----------|-------|-------|
| GAO < 1,5 | Baixo | Custos fixos controlados |
| GAO 1,5 - 3,0 | Moderado | Estrutura típica |
| GAO > 3,0 | Alto | Muitos custos fixos |
| GAF < 1,3 | Conservador | Pouca dívida |
| GAF 1,3 - 2,0 | Moderado | Alavancagem equilibrada |
| GAF > 2,0 | Agressivo | Alta dependência de dívida |

### 1.4 Decisões de Investimento

#### VPL (Valor Presente Líquido)

```
VPL = -I₀ + Σ [FCₜ / (1 + r)ᵗ]   para t = 1 até n
```

| Variável | Descrição |
|----------|-----------|
| I₀ | Investimento inicial |
| FCₜ | Fluxo de caixa no período t |
| r | Taxa de desconto (WACC ou custo de oportunidade) |
| n | Número de períodos |

**Regra de decisão:**
- VPL > 0 → Aceitar (cria valor)
- VPL = 0 → Indiferente
- VPL < 0 → Rejeitar (destrói valor)

#### TIR (Taxa Interna de Retorno)

```
0 = -I₀ + Σ [FCₜ / (1 + TIR)ᵗ]   para t = 1 até n
```

**Regra de decisão:**
- TIR > WACC → Aceitar
- TIR < WACC → Rejeitar

**Limitações da TIR:**
- Pode haver múltiplas TIRs se o fluxo muda de sinal mais de uma vez
- Não funciona bem para projetos mutuamente excludentes de tamanhos diferentes
- Assume reinvestimento dos fluxos à própria TIR (premissa irrealista)

#### TIR Modificada (TIRM)

```
TIRM = [(VF dos fluxos positivos / VP dos fluxos negativos)]^(1/n) - 1
```

Resolve a limitação da TIR ao assumir reinvestimento ao WACC.

#### Payback Simples

```
Payback = Período anterior à recuperação + (Saldo não recuperado / FC do período de recuperação)
```

#### Payback Descontado

```
Payback Descontado = Mesmo cálculo, mas usando fluxos descontados a valor presente
```

#### Índice de Lucratividade (IL)

```
IL = VP dos Fluxos Futuros / Investimento Inicial
IL = (VPL + I₀) / I₀
```

**Regra de decisão:**
- IL > 1 → Aceitar
- IL < 1 → Rejeitar

**Comparativo de Métodos:**

| Método | Vantagem | Desvantagem | Quando usar |
|--------|----------|-------------|-------------|
| VPL | Valor absoluto criado; considera custo de capital | Não mostra retorno relativo | Sempre (método preferido) |
| TIR | Intuitivo; retorno percentual | Múltiplas TIRs; premissa de reinvestimento | Complementar ao VPL |
| Payback | Simples; foco em liquidez | Ignora fluxos após recuperação | Projetos de alto risco |
| IL | Útil para racionamento de capital | Pode conflitar com VPL em projetos excludentes | Quando há restrição de capital |

---

## 2. Valuation (Avaliação de Empresas)

### 2.1 Fluxo de Caixa Descontado (DCF)

O DCF é o método mais robusto de valuation. Projeta os fluxos de caixa futuros e os traz a valor presente usando o custo de capital.

#### FCFF (Free Cash Flow to Firm)

```
FCFF = EBIT × (1 - T) + Depreciação/Amortização - CAPEX - Δ Capital de Giro
```

| Componente | Descrição | Fonte no Vendedor Prime |
|------------|-----------|-------------------------|
| EBIT | Lucro operacional | DRE |
| T | Alíquota efetiva de impostos | Configuração fiscal da empresa |
| Depreciação | Depreciação do período | Módulo Patrimônio |
| CAPEX | Investimentos em ativos fixos | Módulo Patrimônio (aquisições) |
| Δ Capital de Giro | Variação do capital de giro operacional | Balanço Patrimonial |

#### FCFE (Free Cash Flow to Equity)

```
FCFE = FCFF - Juros × (1 - T) + Novas Dívidas - Amortização de Dívidas
```

#### Valor da Empresa por DCF

```
Valor da Empresa = Σ [FCFFₜ / (1 + WACC)ᵗ] + Valor Terminal / (1 + WACC)ⁿ
```

#### Valor Terminal (Perpetuidade com Crescimento)

```
Valor Terminal = FCFFₙ₊₁ / (WACC - g)
```

Onde:
- FCFFₙ₊₁ = FCFF do último ano projetado × (1 + g)
- g = Taxa de crescimento na perpetuidade (geralmente 2-4% nominal, não deve exceder o crescimento do PIB de longo prazo)

**Cuidados com o Valor Terminal:**
- Representa tipicamente 60-80% do valor total da empresa
- A taxa g deve ser sustentável a longo prazo
- Usar g real + inflação esperada
- Sensibilizar g e WACC para testar robustez

#### Exemplo de DCF Simplificado

```
Projeção de FCFF (R$ mil):
  Ano 1: 500
  Ano 2: 600
  Ano 3: 720
  Ano 4: 850
  Ano 5: 950

WACC = 14%
g (perpetuidade) = 3%
FCFF Ano 6 = 950 × 1,03 = 978,5

Valor Terminal = 978,5 / (0,14 - 0,03) = 8.895,5

VP dos Fluxos:
  Ano 1: 500 / 1,14¹ = 438,6
  Ano 2: 600 / 1,14² = 461,5
  Ano 3: 720 / 1,14³ = 486,0
  Ano 4: 850 / 1,14⁴ = 503,2
  Ano 5: 950 / 1,14⁵ = 493,3
  VP Terminal: 8.895,5 / 1,14⁵ = 4.619,8

Valor da Empresa (Enterprise Value) = 7.002,4
(-) Dívida Líquida = (1.500)
(=) Valor do Equity = 5.502,4
```

### 2.2 Múltiplos de Mercado

Valuation relativo comparando a empresa com pares do mercado.

#### Principais Múltiplos

| Múltiplo | Fórmula | Uso | Referência Setorial |
|----------|---------|-----|---------------------|
| EV/EBITDA | Enterprise Value / EBITDA | Valor operacional da empresa | Varejo: 6-10x; Indústria: 5-8x; Tech: 10-20x |
| P/L (P/E) | Preço da Ação / Lucro por Ação | Retorno para o acionista | Ibovespa média: 8-12x |
| P/VPA (P/B) | Preço / Valor Patrimonial por Ação | Desconto/prêmio sobre patrimônio | Bancos: 1,0-2,0x |
| EV/Receita | Enterprise Value / Receita Líquida | Empresas pré-lucro | SaaS: 5-15x; Varejo: 0,3-1,0x |
| P/FCF | Preço / Fluxo de Caixa Livre | Geração de caixa real | Mais conservador que P/L |

**Enterprise Value (EV):**
```
EV = Valor de Mercado do Equity + Dívida Bruta - Caixa e Equivalentes
EV = Market Cap + Dívida Líquida
```

**Dívida Líquida:**
```
Dívida Líquida = Empréstimos CP + Empréstimos LP + FINIMP + Debêntures - Caixa - Aplicações Financeiras
```

#### Aplicação de Múltiplos

```
Valor da Empresa = EBITDA da empresa × Múltiplo EV/EBITDA do setor
Valor do Equity = Valor da Empresa - Dívida Líquida
```

**Ajustes necessários:**
- Desconto por falta de liquidez (empresas de capital fechado): 20-35%
- Desconto por tamanho (small cap): 10-20%
- Prêmio/desconto por governança
- Normalização de itens não recorrentes no EBITDA

### 2.3 Valuation por Ativos

```
Valor da Empresa = Σ Ativos a Valor de Mercado - Σ Passivos a Valor de Mercado
```

**Quando usar:**
- Empresas em liquidação
- Holdings com ativos tangíveis significativos
- Empresas imobiliárias
- Piso de valor (floor value)

**Etapas:**
1. Reavaliar ativos imobilizados a valor de mercado (laudo de avaliação)
2. Reavaliar estoques pelo valor realizável líquido
3. Ajustar contas a receber pelo valor recuperável
4. Considerar passivos contingentes
5. Calcular valor residual do equity

### 2.4 Goodwill e Ágio

```
Goodwill = Preço de Aquisição - Valor Justo dos Ativos Líquidos Adquiridos
```

**CPC 15 - Combinação de Negócios:**
- Goodwill não é amortizado (IFRS)
- Deve ser testado anualmente para impairment (CPC 01)
- Representa expectativa de rentabilidade futura

**Componentes do Goodwill:**
- Marca e reputação
- Carteira de clientes
- Sinergias esperadas
- Capital humano qualificado
- Localização privilegiada

---

## 3. Análise Financeira Avançada

### 3.1 Análise Vertical e Horizontal

#### Análise Vertical (AV)

```
AV = (Valor da Conta / Base de Referência) × 100
```

| Demonstração | Base de Referência |
|-------------|-------------------|
| DRE | Receita Operacional Líquida |
| Balanço - Ativo | Ativo Total |
| Balanço - Passivo + PL | Passivo Total + PL |

**Exemplo DRE - Análise Vertical:**

| Conta | Valor (R$) | AV (%) |
|-------|-----------|--------|
| Receita Líquida | 1.000.000 | 100,0% |
| (-) CMV | (600.000) | 60,0% |
| Lucro Bruto | 400.000 | 40,0% |
| (-) Despesas Operacionais | (250.000) | 25,0% |
| EBIT | 150.000 | 15,0% |
| (-) Despesas Financeiras | (50.000) | 5,0% |
| LAIR | 100.000 | 10,0% |
| (-) IR/CSLL | (34.000) | 3,4% |
| Lucro Líquido | 66.000 | 6,6% |

#### Análise Horizontal (AH)

```
AH = [(Valor Atual / Valor Base) - 1] × 100
```

**AH com base fixa:** compara todos os períodos com o primeiro
**AH com base móvel (encadeada):** compara cada período com o anterior

### 3.2 Análise DuPont (Decomposição do ROE)

#### DuPont de 3 Fatores

```
ROE = Margem Líquida × Giro do Ativo × Multiplicador de Alavancagem

ROE = (Lucro Líquido / Receita) × (Receita / Ativo Total) × (Ativo Total / PL)
```

| Componente | Fórmula | O que mede |
|------------|---------|------------|
| Margem Líquida | Lucro Líquido / Receita | Eficiência operacional e de custos |
| Giro do Ativo | Receita / Ativo Total | Eficiência no uso dos ativos |
| Multiplicador de Alavancagem | Ativo Total / PL | Grau de endividamento |

#### DuPont de 5 Fatores

```
ROE = (EBIT/Receita) × (Receita/Ativo) × (Ativo/PL) × (EBT/EBIT) × (LL/EBT)
```

| Fator | Fórmula | Interpretação |
|-------|---------|---------------|
| Margem Operacional | EBIT / Receita | Eficiência operacional |
| Giro do Ativo | Receita / Ativo Total | Produtividade dos ativos |
| Alavancagem | Ativo Total / PL | Estrutura de capital |
| Efeito dos Juros | EBT / EBIT | Impacto da dívida no resultado |
| Carga Tributária | LL / EBT | Eficiência fiscal |

**Exemplo Prático:**
```
Dados:
  Receita = R$ 5.000.000
  Lucro Líquido = R$ 400.000
  Ativo Total = R$ 3.000.000
  PL = R$ 1.200.000

Margem Líquida = 400.000 / 5.000.000 = 8,0%
Giro do Ativo = 5.000.000 / 3.000.000 = 1,67x
Multiplicador = 3.000.000 / 1.200.000 = 2,50x

ROE = 8,0% × 1,67 × 2,50 = 33,3%

Verificação: 400.000 / 1.200.000 = 33,3% ✓
```

### 3.3 EVA (Economic Value Added)

```
EVA = NOPAT - (Capital Investido × WACC)
```

Onde:
```
NOPAT = EBIT × (1 - T)
Capital Investido = Ativo Total - Passivo Não Oneroso
Capital Investido = PL + Dívida Onerosa
```

| Resultado | Interpretação |
|-----------|---------------|
| EVA > 0 | A empresa cria valor acima do custo de capital |
| EVA = 0 | A empresa remunera exatamente o custo de capital |
| EVA < 0 | A empresa destrói valor (retorno inferior ao custo de capital) |

**MVA (Market Value Added):**
```
MVA = Valor de Mercado da Empresa - Capital Investido
MVA = Σ VP dos EVAs futuros
```

**Exemplo:**
```
EBIT = R$ 800.000
T = 34%
Capital Investido = R$ 3.500.000
WACC = 14%

NOPAT = 800.000 × (1 - 0,34) = 528.000
Custo do Capital = 3.500.000 × 0,14 = 490.000
EVA = 528.000 - 490.000 = R$ 38.000 (criando valor)
```

### 3.4 Ciclo Operacional e Financeiro

#### Prazos Médios

```
PME (Prazo Médio de Estocagem) = (Estoque Médio / CMV) × 360
PMR (Prazo Médio de Recebimento) = (Contas a Receber Médio / Receita Bruta) × 360
PMP (Prazo Médio de Pagamento) = (Fornecedores Médio / Compras) × 360
```

#### Ciclos

```
Ciclo Operacional (CO) = PME + PMR
Ciclo Financeiro (CF) = CO - PMP = PME + PMR - PMP
```

| Ciclo | Interpretação |
|-------|---------------|
| CF > 0 | Empresa precisa financiar o gap (NCG positiva) |
| CF = 0 | Operação se autofinancia |
| CF < 0 | Fornecedores financiam a operação (favorável) |

**Exemplo:**
```
PME = 45 dias (estoque gira a cada 45 dias)
PMR = 30 dias (recebe dos clientes em 30 dias)
PMP = 60 dias (paga fornecedores em 60 dias)

CO = 45 + 30 = 75 dias
CF = 75 - 60 = 15 dias → Precisa financiar 15 dias de operação
```

---

## 4. Planejamento Financeiro Estratégico

### 4.1 Budget e Forecast

#### Orçamento (Budget)

Plano financeiro para um período definido (geralmente 12 meses), aprovado pela direção.

**Métodos de Elaboração:**

| Método | Descrição | Quando usar |
|--------|-----------|-------------|
| Top-Down | Direção define metas globais; departamentos detalham | Empresas centralizadas; rapidez |
| Bottom-Up | Departamentos constroem seus orçamentos; consolidação | Empresas descentralizadas; maior engajamento |
| Zero-Based (OBZ) | Cada despesa é justificada do zero | Redução de custos; reestruturação |
| Rolling Budget | Orçamento contínuo (sempre 12 meses à frente) | Ambientes dinâmicos |

**Estrutura do Budget:**

```
1. Orçamento de Vendas (quantidade × preço)
2. Orçamento de Produção/Compras
3. Orçamento de Custos Diretos (matéria-prima, MOD)
4. Orçamento de Despesas Operacionais
5. Orçamento de Investimentos (CAPEX)
6. Orçamento de Caixa (fluxo de caixa projetado)
7. DRE Projetada
8. Balanço Projetado
```

#### Forecast (Reprojeção)

Atualização do budget com dados reais acumulados.

```
Forecast = Realizado (Jan-Jun) + Projetado Atualizado (Jul-Dez)
```

**Análise de Variações (Budget vs. Real):**
```
Variação = Real - Orçado
Variação % = [(Real - Orçado) / Orçado] × 100
```

| Variação | Classificação | Ação |
|----------|---------------|------|
| ≤ 5% | Aceitável | Monitorar |
| 5-10% | Atenção | Investigar causas |
| > 10% | Crítica | Plano de ação imediato |

### 4.2 Cenários

#### Metodologia de Cenários

| Cenário | Premissas | Probabilidade Típica |
|---------|-----------|---------------------|
| Otimista | Crescimento de vendas acima do mercado; margens expansivas | 20-25% |
| Realista (Base) | Crescimento alinhado ao mercado; margens estáveis | 50-60% |
| Pessimista | Retração de vendas; compressão de margens | 20-25% |
| Estresse | Pior caso razoável; crise severa | 5-10% |

**Valor Esperado:**
```
VE = Σ (Valor do Cenário × Probabilidade)
VE = V_otimista × P_otimista + V_realista × P_realista + V_pessimista × P_pessimista
```

**Variáveis-chave para cenários:**
- Crescimento de receita (volume e preço)
- Margem bruta (custo de matéria-prima, câmbio)
- Taxa de juros (CDI/Selic)
- Câmbio (para empresas com operações internacionais/FINIMP)
- Inadimplência de clientes
- Inflação (IPCA, IGP-M)

### 4.3 Projeções Financeiras de Longo Prazo

**Etapas da Projeção:**

1. **Projeção de Receita**: crescimento histórico, market share, pipeline
2. **Projeção de Custos**: % da receita ou unitário × volume
3. **Projeção de CAPEX**: plano de investimentos
4. **Projeção de Capital de Giro**: prazos médios × receita projetada
5. **Projeção de Financiamento**: necessidade de funding vs. geração de caixa
6. **Demonstrações Projetadas**: DRE, Balanço, Fluxo de Caixa

**Drivers de Projeção:**

| Item | Driver |
|------|--------|
| Receita | Crescimento % ou volume × preço |
| CMV | % da receita ou custo unitário |
| Despesas com pessoal | Headcount × salário médio + encargos |
| Despesas administrativas | % da receita ou valor fixo + inflação |
| Depreciação | Ativo imobilizado × taxa |
| CAPEX | Plano de investimento |
| Capital de giro | Prazos médios × faturamento diário |

### 4.4 Gestão de Riscos Financeiros

#### Tipos de Risco

| Risco | Descrição | Mitigação |
|-------|-----------|-----------|
| Risco de Mercado | Variação de taxas de juros, câmbio, preços | Hedge, diversificação |
| Risco de Crédito | Inadimplência de clientes | Análise de crédito, PCLD, seguro |
| Risco de Liquidez | Incapacidade de honrar compromissos | Reserva de caixa, linhas de crédito |
| Risco Operacional | Falhas em processos, pessoas, sistemas | Controles internos, auditoria |
| Risco Cambial | Flutuação do câmbio (FINIMP, importações) | NDF, opções, hedge natural |
| Risco de Taxa de Juros | Variação CDI/Selic em dívidas pós-fixadas | Swap, pré-fixação |

#### Análise de Sensibilidade

```
Impacto no Lucro = Variável × Exposição × Variação %

Exemplo FINIMP:
  Saldo FINIMP = USD 100.000
  Câmbio atual = R$ 5,00
  Cenário de alta (+10%) = R$ 5,50
  Impacto = 100.000 × (5,50 - 5,00) = R$ 50.000 de perda cambial
```

---

## 5. Mercado de Capitais e Financiamento

### 5.1 Fontes de Financiamento

#### Comparativo de Fontes

| Fonte | Custo Típico | Prazo | Garantias | Quando usar |
|-------|-------------|-------|-----------|-------------|
| Capital Próprio (sócios) | Ke (mais caro) | Indefinido | Nenhuma | Início, alto risco |
| BNDES | TLP + 1-5% a.a. | 5-20 anos | Real/fidejussória | CAPEX, inovação |
| Bancos Comerciais | CDI + 2-8% a.a. | 1-5 anos | Variadas | Capital de giro, investimento |
| Factoring/FIDC | 2-5% a.m. | Curto prazo | Recebíveis | Antecipação rápida |
| Antecipação de Recebíveis | 1-3% a.m. | Curto prazo | Duplicatas/cartão | Liquidez imediata |
| FINIMP | SOFR + 2-5% a.a. | 90-360 dias | Mercadoria importada | Importação |
| Investidor Anjo | Equity | 3-7 anos (exit) | Participação societária | Startups |
| Venture Capital | Equity | 5-10 anos (exit) | Participação + governança | Crescimento acelerado |
| Debêntures | CDI + spread | 3-10 anos | Variadas | Empresas de grande porte |

#### Análise de Viabilidade de Financiamento

```
Capacidade de Pagamento = EBITDA / Serviço da Dívida
```

| Índice | Interpretação |
|--------|---------------|
| > 3,0x | Excelente capacidade |
| 2,0-3,0x | Boa capacidade |
| 1,5-2,0x | Limite mínimo aceitável |
| < 1,5x | Risco elevado |

```
Dívida Líquida / EBITDA = Alavancagem
```

| Múltiplo | Classificação |
|----------|---------------|
| < 1,0x | Conservador |
| 1,0-2,5x | Moderado |
| 2,5-3,5x | Elevado |
| > 3,5x | Risco alto |

### 5.2 Capital de Giro e NCG

#### Capital de Giro (CDG)

```
CDG = Ativo Circulante - Passivo Circulante
```

#### Necessidade de Capital de Giro (NCG)

```
NCG = Ativo Circulante Operacional - Passivo Circulante Operacional
```

**Ativo Circulante Operacional (ACO):**
- Contas a Receber
- Estoques
- Adiantamentos a Fornecedores
- Impostos a Recuperar

**Passivo Circulante Operacional (PCO):**
- Fornecedores
- Salários e Encargos a Pagar
- Impostos Operacionais a Recolher
- Adiantamentos de Clientes

#### Saldo de Tesouraria (ST)

```
ST = CDG - NCG
ST = Ativo Circulante Financeiro - Passivo Circulante Financeiro
```

| Situação | ST | CDG vs NCG | Diagnóstico |
|----------|----|------------|-------------|
| Sólida | > 0 | CDG > NCG | Folga financeira |
| Insuficiente | < 0 | CDG < NCG | Dependência de empréstimos de curto prazo |
| Efeito Tesoura | ST cada vez mais negativo | NCG cresce mais que CDG | Risco de insolvência |

#### Efeito Tesoura

Situação perigosa quando a NCG cresce sistematicamente mais rápido que o CDG, gerando um saldo de tesouraria cada vez mais negativo.

**Sinais de alerta:**
- ST negativo crescente por 3+ períodos consecutivos
- NCG/Receita crescente
- Dependência crescente de empréstimos de curto prazo

### 5.3 Tesouraria e Gestão de Liquidez

#### Fluxo de Caixa Projetado (Método Direto)

```
(+) Recebimentos de Clientes
(+) Outras Receitas Operacionais
(-) Pagamentos a Fornecedores
(-) Pagamentos de Pessoal
(-) Pagamentos de Impostos
(-) Despesas Gerais
(=) Fluxo de Caixa Operacional

(-) Aquisição de Ativos (CAPEX)
(+) Venda de Ativos
(=) Fluxo de Caixa de Investimentos

(+) Captação de Empréstimos
(-) Amortização de Empréstimos
(-) Pagamento de Juros
(-) Distribuição de Dividendos
(=) Fluxo de Caixa de Financiamentos

(=) Variação Líquida de Caixa
(+) Saldo Inicial
(=) Saldo Final de Caixa
```

**Indicadores de Liquidez:**

| Indicador | Fórmula | Meta |
|-----------|---------|------|
| Liquidez Corrente | AC / PC | > 1,2 |
| Liquidez Seca | (AC - Estoques) / PC | > 0,8 |
| Liquidez Imediata | Disponibilidades / PC | > 0,2 |
| Cash Burn Rate | Caixa / Despesas Mensais | > 3 meses |
| Days Cash on Hand | Caixa / (Despesas Operacionais Diárias) | > 30 dias |

---

## 6. Integração com Vendedor Prime

### Fontes de Dados para Análises Financeiras

| Análise | Fonte no Vendedor Prime | Módulo |
|---------|-------------------------|--------|
| Receita | `lancamentos` (tipo='receita') + NF-e | Lançamentos / Importar NF-e |
| CMV | Custo médio ponderado por produto | Estoque |
| Despesas | `lancamentos` (tipo='despesa') por categoria | Lançamentos / Categorias |
| Ativos Fixos | `patrimonio` com depreciação | Patrimônio |
| Empréstimos/Dívida | Saldos e parcelas de empréstimos | Empréstimos |
| FINIMP | Contratos em USD com atualização cambial | FINIMP |
| Caixa/Bancos | Saldos de contas bancárias | Contas |
| Contas a Receber | Lançamentos futuros de receita | Contas a Receber |
| Contas a Pagar | Lançamentos futuros de despesa | Contas a Pagar |
| Estoques | Posição por produto e depósito | Estoque - Visão Geral |
| Cartões de Crédito | Faturas e gastos | Cartões de Crédito |
| Crédito Rotativo | Saldos e movimentações | Crédito Rotativo |
| Parcelamento | Parcelas a vencer | Parcelamento Simples |
| DRE | Estrutura customizável por empresa | Estrutura DRE |
| Fluxo de Caixa | Projeção e realizado | Relatórios |
| Canal de Vendas | Vendas por canal | Canal de Vendas |
| OFX | Conciliação bancária automática | Importar OFX |

### Cálculos Automatizáveis com Dados do Sistema

1. **WACC**: usando dados de empréstimos (Kd) e patrimônio líquido (Ke estimado)
2. **NCG**: a partir do balanço patrimonial gerado pelo sistema
3. **Ciclo Financeiro**: PME (estoque), PMR (contas a receber), PMP (contas a pagar)
4. **DuPont**: usando DRE e Balanço do sistema
5. **EVA**: EBIT da DRE, capital investido do Balanço, WACC calculado
6. **Alavancagem**: dívida onerosa (empréstimos + FINIMP + rotativo) vs. PL
7. **Valuation por múltiplos**: EBITDA da DRE × múltiplo setorial
8. **Fluxo de caixa projetado**: baseado em contas a receber/pagar + parcelas futuras

### Relatórios Sugeridos

| Relatório | Frequência | Dados Necessários |
|-----------|------------|-------------------|
| Dashboard de Indicadores Financeiros | Diário | Saldos, lançamentos do dia |
| Análise DuPont | Mensal | DRE e Balanço |
| Posição de Tesouraria | Diário | Saldos bancários, vencimentos |
| NCG e Ciclo Financeiro | Mensal | Estoques, recebíveis, fornecedores |
| Budget vs. Realizado | Mensal | Budget cadastrado + lançamentos reais |
| Projeção de Caixa 90 dias | Semanal | Contas a receber/pagar + parcelas |
| Análise de Endividamento | Mensal | Empréstimos, FINIMP, rotativo |

---

## Tabela Resumo de Indicadores

| Categoria | Indicador | Fórmula | Benchmark |
|-----------|-----------|---------|-----------|
| Rentabilidade | ROE | LL / PL | > Ke |
| Rentabilidade | ROA | LL / Ativo Total | > Kd |
| Rentabilidade | ROIC | NOPAT / Capital Investido | > WACC |
| Rentabilidade | Margem Bruta | Lucro Bruto / Receita Líquida | Setorial |
| Rentabilidade | Margem EBITDA | EBITDA / Receita Líquida | Setorial |
| Rentabilidade | Margem Líquida | LL / Receita Líquida | Setorial |
| Valor | EVA | NOPAT - (CI × WACC) | > 0 |
| Endividamento | Dívida Líq. / EBITDA | (Dívida - Caixa) / EBITDA | < 2,5x |
| Endividamento | EBITDA / Juros | EBITDA / Despesas Financeiras | > 3,0x |
| Endividamento | D / (D + E) | Dívida / (Dívida + Equity) | 30-50% |
| Liquidez | Liquidez Corrente | AC / PC | > 1,2 |
| Liquidez | Liquidez Seca | (AC - Estoques) / PC | > 0,8 |
| Eficiência | Giro do Ativo | Receita / Ativo Total | Setorial |
| Eficiência | PMR | (Recebíveis / Receita) × 360 | < prazo concedido |
| Eficiência | PME | (Estoques / CMV) × 360 | Setorial |
| Eficiência | PMP | (Fornecedores / Compras) × 360 | > PMR |
| Ciclo | Ciclo Financeiro | PME + PMR - PMP | Menor possível |

---

## Melhores Práticas

### Análise e Decisão
1. **Sempre usar VPL como critério principal** de decisão de investimento; TIR e Payback são complementares
2. **Utilizar múltiplas metodologias de valuation** e triangular os resultados (DCF + Múltiplos + Ativos)
3. **Sensibilizar premissas-chave** com análise de cenários antes de tomar decisões estratégicas
4. **Monitorar EVA mensalmente** para verificar se a empresa está criando ou destruindo valor
5. **Decompor o ROE via DuPont** para identificar os drivers de rentabilidade

### Planejamento
6. **Manter budget atualizado** com forecast trimestral incorporando dados reais
7. **Projetar fluxo de caixa no mínimo 90 dias à frente** para antecipar necessidades de funding
8. **Revisar estrutura de capital anualmente** buscando a combinação ótima de dívida e equity
9. **Acompanhar NCG e Saldo de Tesouraria** mensalmente para evitar o efeito tesoura
10. **Documentar premissas** de todas as projeções para rastreabilidade e revisão futura

### Risco
11. **Implementar hedge cambial** para exposições significativas em moeda estrangeira (FINIMP)
12. **Manter reserva de liquidez** equivalente a pelo menos 3 meses de despesas operacionais
13. **Diversificar fontes de financiamento** para não depender de um único credor

---

## Erros Comuns a Evitar

1. **Usar taxa nominal como taxa real** (ou vice-versa) em projeções e valuation
2. **Ignorar o custo de capital próprio** por considerar que "o dinheiro do sócio é gratuito"
3. **Projetar crescimento na perpetuidade acima do PIB** no valor terminal do DCF
4. **Não ajustar EBITDA por itens não recorrentes** ao calcular múltiplos de valuation
5. **Comparar múltiplos de empresas de setores ou portes incompatíveis**
6. **Confundir EBIT com EBITDA** — depreciação e amortização fazem diferença significativa
7. **Não considerar necessidade de capital de giro adicional** em projeções de crescimento
8. **Usar Payback como único critério** de decisão de investimento (ignora fluxos pós-recuperação e valor do dinheiro no tempo)
9. **Não atualizar FINIMP pelo câmbio atual** ao calcular endividamento total
10. **Ignorar o efeito tesoura** quando NCG cresce mais rápido que CDG
11. **Calcular WACC usando valores contábeis** em vez de valores de mercado para D e E
12. **Não separar atividades operacionais de financeiras** na análise de desempenho
13. **Misturar fluxo de caixa com lucro contábil** em análises de viabilidade

---

## Perguntas Frequentes

**P: Qual a diferença entre EBIT e EBITDA?**
R: EBIT (Earnings Before Interest and Taxes) é o lucro operacional antes de juros e impostos. EBITDA adiciona de volta a depreciação e amortização, sendo uma proxy da geração operacional de caixa. EBITDA = EBIT + Depreciação + Amortização.

**P: Como calcular o WACC para uma empresa de capital fechado?**
R: Para o Ke, use CAPM com beta desalavancado de empresas comparáveis do setor (Damodaran), realavancando com a estrutura D/E da empresa. Adicione prêmio de risco-país e ajuste para inflação local. Para o Kd, use a taxa efetiva dos empréstimos existentes.

**P: Quando usar DCF vs. Múltiplos para valuation?**
R: Use DCF quando tiver visibilidade dos fluxos de caixa futuros e para empresas com crescimento diferenciado. Use Múltiplos para referência rápida, validação do DCF, e quando há empresas comparáveis listadas no setor. O ideal é usar ambos e triangular.

**P: Como tratar o FINIMP no cálculo de endividamento?**
R: FINIMP deve ser incluído na dívida bruta, convertido pelo câmbio da data de referência. É dívida onerosa em moeda estrangeira. No cálculo do WACC, o custo do FINIMP (taxa em USD + variação cambial esperada) entra na composição do Kd médio ponderado.

**P: O que é um bom EVA?**
R: EVA positivo significa que a empresa gera retorno acima do custo de capital total (WACC). Não existe um valor absoluto "bom" — o importante é a tendência (EVA crescente indica geração de valor crescente) e o spread entre ROIC e WACC.

**P: Como o Vendedor Prime pode ajudar no planejamento financeiro?**
R: O sistema fornece dados reais de receitas, custos, despesas, estoques, contas a receber/pagar, empréstimos e patrimônio. Esses dados alimentam automaticamente o cálculo de indicadores (NCG, ciclo financeiro, margens), projeções de fluxo de caixa e análise de desempenho (DuPont, EVA). A estrutura de DRE customizável e os relatórios gerenciais facilitam o acompanhamento budget vs. realizado.

**P: Qual a relação entre NCG e crescimento de vendas?**
R: Quando as vendas crescem, a NCG tende a crescer proporcionalmente (mais estoques, mais recebíveis). Se o crescimento é financiado apenas por fornecedores e geração interna de caixa, não há problema. Porém, se a NCG crescer mais que a capacidade de financiamento, a empresa pode entrar no efeito tesoura e enfrentar crise de liquidez.

**P: Como fazer análise de cenários para FINIMP com risco cambial?**
R: Projete o saldo de FINIMP em USD e aplique 3 cenários de câmbio (otimista = apreciação do Real; realista = câmbio estável; pessimista = depreciação). Calcule o impacto no resultado financeiro e no endividamento total para cada cenário. O módulo FINIMP do Vendedor Prime permite acompanhar os contratos e simular o impacto cambial.
