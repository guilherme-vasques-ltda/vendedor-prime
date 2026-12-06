---
name: especialista-contabilidade-avancada
description: Especialista em Contabilidade Avançada nível Harvard MBA para o sistema Vendedor Prime. Consulte esta skill quando precisar de orientação sobre teoria contábil avançada, normas CPC/IFRS, contabilidade gerencial vs. fiscal, consolidação de demonstrações, auditoria e controles internos, escrituração e obrigações acessórias (SPED, NF-e, DCTF), análise avançada de demonstrações contábeis, indicadores financeiros, earnings quality, red flags contábeis, ou integração de práticas contábeis corretas no Vendedor Prime.
---

# Especialista em Contabilidade Avançada

## Escopo desta Skill

Esta skill consolida conhecimento de nível Harvard MBA em contabilidade avançada aplicada ao contexto brasileiro e ao sistema Vendedor Prime. Abrange desde a teoria contábil fundamental até análises sofisticadas de demonstrações financeiras, passando por normas internacionais, auditoria, controles internos e obrigações acessórias.

---

## 1. Teoria Contábil Avançada

### 1.1 Estrutura Conceitual (CPC 00 R2 / IFRS Conceptual Framework)

O CPC 00 é o alicerce de toda a contabilidade brasileira convergida às IFRS. Define:

#### Objetivo das Demonstrações Contábeis
Fornecer informações financeiras úteis para investidores, credores e outros usuários na tomada de decisões sobre fornecer recursos à entidade.

#### Características Qualitativas Fundamentais

| Característica | Descrição | Aplicação Prática |
|---------------|-----------|-------------------|
| **Relevância** | Capaz de fazer diferença nas decisões dos usuários | Informação com valor preditivo e/ou confirmatório |
| **Representação Fidedigna** | Completa, neutra e livre de erros | Sem viés, sem omissão material |

#### Características Qualitativas de Melhoria

| Característica | Descrição |
|---------------|-----------|
| **Comparabilidade** | Permite comparar informações entre entidades e entre períodos |
| **Verificabilidade** | Observadores independentes podem chegar a consenso |
| **Tempestividade** | Informação disponível a tempo de influenciar decisões |
| **Compreensibilidade** | Clara e concisa para usuários com conhecimento razoável |

#### Premissa Subjacente
- **Continuidade (Going Concern)**: Presume-se que a entidade continuará em operação no futuro previsível

#### Restrição
- **Custo vs. Benefício**: O custo de gerar informação não deve exceder seus benefícios

### 1.2 Regime de Competência vs. Regime de Caixa

```
┌─────────────────────────────────────────────────────────────────┐
│              REGIME DE COMPETÊNCIA (ACCRUAL BASIS)              │
├─────────────────────────────────────────────────────────────────┤
│ Receitas: reconhecidas quando GANHAS (fato gerador ocorreu)    │
│ Despesas: reconhecidas quando INCORRIDAS                       │
│ Base: CPC 00, CPC 47 (receitas), CPC 25 (provisões)           │
│ Uso: Obrigatório para demonstrações contábeis oficiais         │
│ Vantagem: Melhor representação da realidade econômica          │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                  REGIME DE CAIXA (CASH BASIS)                  │
├─────────────────────────────────────────────────────────────────┤
│ Receitas: reconhecidas quando RECEBIDAS                        │
│ Despesas: reconhecidas quando PAGAS                            │
│ Base: Aceito apenas para fins gerenciais e tributários (SN)    │
│ Uso: Fluxo de caixa, controle financeiro                       │
│ Vantagem: Simplicidade e visão de liquidez                     │
└─────────────────────────────────────────────────────────────────┘
```

**Exemplo prático no Vendedor Prime:**
- Venda faturada em janeiro, recebida em março:
  - Competência: receita reconhecida em janeiro
  - Caixa: receita reconhecida em março
- O sistema registra ambas as datas: `data_competencia` e `data_pagamento`

### 1.3 Reconhecimento e Mensuração

#### Elementos das Demonstrações Contábeis (CPC 00 R2)

| Elemento | Definição | Reconhecimento |
|----------|-----------|----------------|
| **Ativo** | Recurso econômico presente controlado pela entidade como resultado de evento passado. Um recurso econômico é um direito que tem o potencial de produzir benefícios econômicos | Quando é provável que benefícios econômicos futuros fluirão para a entidade E o custo/valor puder ser mensurado com confiabilidade |
| **Passivo** | Obrigação presente da entidade de transferir um recurso econômico como resultado de eventos passados | Quando é provável que uma saída de recursos contendo benefícios econômicos será necessária E o valor puder ser mensurado com confiabilidade |
| **Receita** | Aumentos nos ativos ou diminuições nos passivos que resultam em aumento no PL (exceto contribuições de sócios) | Quando o aumento no ativo ou diminuição no passivo puder ser mensurado com confiabilidade |
| **Despesa** | Diminuições nos ativos ou aumentos nos passivos que resultam em diminuição no PL (exceto distribuições a sócios) | Quando a diminuição no ativo ou aumento no passivo puder ser mensurado com confiabilidade |

#### Bases de Mensuração

| Base | Definição | Quando Usar |
|------|-----------|-------------|
| **Custo Histórico** | Valor pago na aquisição | Padrão para maioria dos ativos |
| **Custo Corrente** | Valor que seria pago hoje | Comparações e ajustes |
| **Valor Realizável (Liquidação)** | Valor obtido na venda em condições normais | Estoques (CPC 16), teste de impairment |
| **Valor Presente** | Valor descontado dos fluxos de caixa futuros | Contas a receber/pagar LP, provisões |
| **Valor Justo** | Preço de saída em transação ordenada (CPC 46) | Instrumentos financeiros, combinação de negócios |

### 1.4 Valor Justo (CPC 46 / IFRS 13)

O CPC 46 define valor justo como o preço que seria recebido pela venda de um ativo ou pago pela transferência de um passivo em uma transação ordenada entre participantes do mercado na data de mensuração.

#### Hierarquia de Inputs para Valor Justo

```
┌──────────────────────────────────────────────────────────┐
│ NÍVEL 1 (Maior Confiabilidade)                           │
│ Preços cotados em mercados ativos para ativos/passivos   │
│ idênticos (sem ajustes)                                  │
│ Ex: Ações listadas na B3, commodities cotadas            │
├──────────────────────────────────────────────────────────┤
│ NÍVEL 2                                                  │
│ Inputs observáveis (exceto cotações Nível 1):            │
│ - Preços cotados para ativos similares                   │
│ - Preços em mercados não ativos                          │
│ - Inputs observáveis: taxas de juros, curvas de          │
│   rendimento, volatilidades implícitas                   │
│ Ex: Imóvel avaliado por comparação com similares         │
├──────────────────────────────────────────────────────────┤
│ NÍVEL 3 (Menor Confiabilidade)                           │
│ Inputs não observáveis (premissas da própria entidade)   │
│ - Projeções de fluxo de caixa descontado                 │
│ - Modelos internos de avaliação                          │
│ Ex: Goodwill, patentes, startups                         │
└──────────────────────────────────────────────────────────┘
```

#### Abordagens de Avaliação

| Abordagem | Técnica | Aplicação |
|-----------|---------|-----------|
| **Mercado** | Comparação com transações de mercado | Imóveis, ações, commodities |
| **Custo** | Custo de reposição depreciado | Máquinas especializadas, imóveis industriais |
| **Receita (Income)** | Fluxo de caixa descontado (DCF) | Intangíveis, investimentos, empresas |

### 1.5 Impairment — Redução ao Valor Recuperável (CPC 01 / IAS 36)

O CPC 01 exige que a entidade avalie, ao final de cada período, se há indicação de que um ativo possa ter sofrido desvalorização.

#### Conceitos-Chave

```
Valor Recuperável = MAIOR entre:
  ├── Valor Justo Líquido de Despesas de Venda
  │   (quanto obteria vendendo o ativo)
  └── Valor em Uso
      (valor presente dos fluxos de caixa futuros esperados)

Perda por Impairment = Valor Contábil − Valor Recuperável
(somente se Valor Contábil > Valor Recuperável)
```

#### Indicadores Externos de Impairment
- Declínio significativo no valor de mercado do ativo
- Mudanças adversas no ambiente tecnológico, de mercado, econômico ou legal
- Aumento nas taxas de juros de mercado
- Valor contábil do PL > capitalização de mercado

#### Indicadores Internos de Impairment
- Evidência de obsolescência ou dano físico
- Mudanças significativas no modo de utilização do ativo
- Evidência de que o desempenho econômico do ativo é/será pior que o esperado
- Fluxos de caixa reais substancialmente inferiores aos orçados

#### Teste de Impairment Obrigatório (Independente de Indicadores)
- **Goodwill**: Teste anual obrigatório
- **Ativos intangíveis de vida útil indefinida**: Teste anual obrigatório
- **Ativos intangíveis ainda não disponíveis para uso**: Teste anual obrigatório

### 1.6 Ajuste a Valor Presente — AVP (CPC 12 / IFRS — IAS 32/39)

O CPC 12 exige o ajuste a valor presente dos elementos monetários do ativo e passivo decorrentes de operações de longo prazo (e de curto prazo quando houver efeito relevante).

#### Quando Aplicar AVP

| Situação | Obrigatoriedade |
|----------|-----------------|
| Contas a receber/pagar de longo prazo | Obrigatório |
| Provisões de longo prazo (CPC 25) | Obrigatório |
| Vendas/compras a prazo com juros embutidos | Obrigatório |
| Curto prazo com efeito relevante | Obrigatório |
| Curto prazo sem efeito relevante | Dispensado |

#### Fórmula do AVP

```
VP = VF / (1 + i)^n

Onde:
VP = Valor Presente
VF = Valor Futuro (valor nominal)
i  = Taxa de desconto (taxa incremental de empréstimo ou taxa de mercado)
n  = Número de períodos até o vencimento

Ajuste = VF − VP (registrado como conta redutora)
```

#### Contabilização do AVP

```
Na venda a prazo (longo prazo):
  D: Clientes (VF) ............... Ativo Circulante/ANC
  C: Receita de Vendas (VP) ...... Receita
  C: AVP s/ Clientes (Ajuste) .... Ativo (conta redutora)

Apropriação mensal dos juros:
  D: AVP s/ Clientes ............. Ativo (reduz a conta redutora)
  C: Receita Financeira .......... Resultado (DRE)
```

---

## 2. Normas CPC/IFRS Essenciais

### 2.1 Tabela de CPCs Mais Relevantes para PMEs

| CPC | IFRS/IAS Equivalente | Tema | Relevância para PME |
|-----|---------------------|------|---------------------|
| CPC 00 (R2) | Framework | Estrutura Conceitual | Fundamental |
| CPC 01 (R1) | IAS 36 | Redução ao Valor Recuperável (Impairment) | Alta |
| CPC 02 (R2) | IAS 21 | Efeitos das Mudanças nas Taxas de Câmbio | Alta (importadores) |
| CPC 03 (R2) | IAS 7 | Demonstração dos Fluxos de Caixa | Alta |
| CPC 04 (R1) | IAS 38 | Ativo Intangível | Média |
| CPC 06 (R2) | IFRS 16 | Arrendamentos (Leasing) | Alta |
| CPC 09 | — | Demonstração do Valor Adicionado (DVA) | Baixa (S.A. abertas) |
| CPC 12 | — | Ajuste a Valor Presente | Alta |
| CPC 15 (R1) | IFRS 3 | Combinação de Negócios | Média |
| CPC 16 (R1) | IAS 2 | Estoques | Fundamental |
| CPC 18 (R2) | IAS 28 | Investimento em Coligada/Controlada | Média |
| CPC 20 (R1) | IAS 23 | Custos de Empréstimos | Média |
| CPC 23 | IAS 8 | Políticas Contábeis, Mudança de Estimativa e Retificação de Erro | Alta |
| CPC 24 | IAS 10 | Evento Subsequente ao Período de Reporte | Alta |
| CPC 25 | IAS 37 | Provisões, Passivos e Ativos Contingentes | Alta |
| CPC 26 (R1) | IAS 1 | Apresentação das Demonstrações Contábeis | Fundamental |
| CPC 27 | IAS 16 | Ativo Imobilizado | Fundamental |
| CPC 28 | IAS 40 | Propriedade para Investimento | Média |
| CPC 30/47 | IFRS 15 | Receita de Contrato com Cliente | Fundamental |
| CPC 32 | IAS 12 | Tributos sobre o Lucro | Alta |
| CPC 36 (R3) | IFRS 10 | Demonstrações Consolidadas | Média |
| CPC 38/48 | IFRS 9 | Instrumentos Financeiros | Alta |
| CPC 46 | IFRS 13 | Mensuração do Valor Justo | Alta |
| CPC PME | IFRS for SMEs | Contabilidade para PMEs | Fundamental para PMEs |

### 2.2 NBC TG 1000 — Contabilidade para PMEs

A NBC TG 1000 (R1) é a norma brasileira equivalente ao IFRS for SMEs, aplicável a empresas que não têm obrigação pública de prestação de contas (capital aberto, grandes portes).

#### Quem pode adotar
- Sociedades fechadas sem obrigação pública de prestação de contas
- Ativo total ≤ R$ 240 milhões OU receita bruta ≤ R$ 300 milhões (do exercício anterior)
- Opção irretratável: pode optar por IFRS full voluntariamente

#### Simplificações da NBC TG 1000 vs. IFRS Full

| Tema | IFRS Full | NBC TG 1000 (PME) |
|------|-----------|-------------------|
| **Instrumentos financeiros** | IFRS 9 complexo (hedge accounting, expected credit loss) | Modelo simplificado: custo amortizado ou valor justo pelo resultado |
| **Goodwill** | Teste de impairment anual (não amortiza) | Amortiza em até 10 anos + impairment quando indicado |
| **Intangíveis** | Vida útil indefinida permitida | Sempre vida útil definida (máximo 10 anos se não determinável) |
| **Propriedade para investimento** | Pode usar custo ou valor justo | Se valor justo mensurável sem custo excessivo: obrigatório valor justo pelo resultado |
| **Custos de empréstimos** | Capitalização obrigatória (IAS 23) | Despesa quando incorrido (mais simples) |
| **Demonstrações obrigatórias** | Conjunto completo + DRA separada | Conjunto simplificado (DRA pode ser combinada com DRE) |
| **Número de notas explicativas** | Extenso | Reduzido significativamente |
| **P&D** | Fase de desenvolvimento: capitaliza | Tudo como despesa |
| **Impairment** | IAS 36 completo | Modelo simplificado com indicadores |
| **Leasing** | IFRS 16 (reconhece direito de uso) | Classificação: financeiro ou operacional |

### 2.3 Conjunto Completo de Demonstrações Contábeis (CPC 26)

```
┌─────────────────────────────────────────────────────────────────┐
│           CONJUNTO COMPLETO DE DEMONSTRAÇÕES CONTÁBEIS          │
├─────────────────────────────────────────────────────────────────┤
│ 1. Balanço Patrimonial (BP)                                    │
│ 2. Demonstração do Resultado do Exercício (DRE)                │
│ 3. Demonstração do Resultado Abrangente (DRA)                  │
│ 4. Demonstração das Mutações do Patrimônio Líquido (DMPL)      │
│ 5. Demonstração dos Fluxos de Caixa (DFC)                      │
│ 6. Demonstração do Valor Adicionado (DVA) — obrigatória        │
│    apenas para S.A. de capital aberto                          │
│ 7. Notas Explicativas                                          │
├─────────────────────────────────────────────────────────────────┤
│ PMEs (NBC TG 1000):                                            │
│ - BP, DRE, DLPA ou DMPL, DFC, Notas Explicativas              │
│ - DRA pode ser combinada com DRE ou DMPL                       │
│ - DVA não obrigatória                                          │
└─────────────────────────────────────────────────────────────────┘
```

### 2.4 Notas Explicativas Obrigatórias

As notas explicativas devem incluir, no mínimo:

1. **Contexto operacional**: Declaração de conformidade com CPCs/IFRS, natureza das operações, domicílio
2. **Resumo das políticas contábeis significativas**: Base de mensuração, moeda funcional, reconhecimento de receita
3. **Informações de suporte aos itens do BP, DRE, DRA, DMPL e DFC**: Na mesma ordem das demonstrações
4. **Outras divulgações**:
   - Passivos contingentes e compromissos não reconhecidos
   - Divulgações não financeiras (risco, gestão de capital)
   - Eventos subsequentes ao período de reporte
   - Partes relacionadas
   - Estimativas e julgamentos significativos

---

## 3. Contabilidade Gerencial vs. Fiscal

### 3.1 Diferenças Fundamentais

| Aspecto | Contabilidade Fiscal | Contabilidade Gerencial |
|---------|---------------------|------------------------|
| **Objetivo** | Atender obrigações legais e tributárias | Subsidiar decisões internas |
| **Público-alvo** | Fisco, governo, órgãos reguladores | Gestores, diretores, sócios |
| **Normas** | CPC/IFRS, RIR, legislação tributária | Livre — adequada à necessidade |
| **Periodicidade** | Mensal/trimestral/anual (definida por lei) | Diária/semanal/mensal (conforme necessidade) |
| **Formato** | Padronizado (BP, DRE, DFC, etc.) | Livre (dashboards, relatórios ad hoc) |
| **Regime** | Competência (obrigatório) | Caixa ou competência (conforme necessidade) |
| **Nível de detalhe** | Conforme plano de contas oficial | Alto — por produto, canal, região, vendedor |
| **Flexibilidade** | Nenhuma (deve seguir a norma) | Total |
| **Obrigatoriedade** | Legal | Opcional (mas essencial) |

### 3.2 Contabilidade de Custos

#### Métodos de Custeio

##### Custeio por Absorção (obrigatório para fins fiscais no Brasil)
```
Custo do Produto = Materiais Diretos + MOD + CIF (rateados)

Onde:
  MOD = Mão de Obra Direta
  CIF = Custos Indiretos de Fabricação
  Rateio = CIF Total × (Base do Produto / Base Total)
  Bases comuns: horas-máquina, horas MOD, custo de material

Vantagens: Aceito fiscalmente, visão completa do custo
Desvantagens: Rateio pode distorcer custos, decisões equivocadas
```

##### Custeio Variável (Direto) — gerencial
```
Custo do Produto = Materiais Diretos + MOD + CIF Variáveis
Custos Fixos = Lançados integralmente como despesa do período

Margem de Contribuição (MC) = Receita − Custos e Despesas Variáveis
MC Unitária = Preço de Venda − (CV Unitário + DV Unitária)

Vantagens: Melhor para decisões de curto prazo, elimina distorções de rateio
Desvantagens: Não aceito fiscalmente, subestima custo total
```

##### Custeio ABC (Activity-Based Costing) — gerencial avançado
```
1. Identificar atividades relevantes
2. Atribuir custos às atividades (cost pools)
3. Definir direcionadores de custos (cost drivers)
4. Alocar custos das atividades aos produtos

Custo do Produto = Σ (Custo da Atividade × Consumo do Direcionador)

Vantagens: Alta precisão, identifica atividades que não agregam valor
Desvantagens: Complexo, custoso de implementar e manter
```

##### Custeio Padrão (Standard Costing)
```
Custo Padrão = Quantidade Padrão × Preço Padrão

Variação de Preço = (Preço Real − Preço Padrão) × Quantidade Real
Variação de Quantidade = (Quantidade Real − Quantidade Padrão) × Preço Padrão
Variação Total = Custo Real − Custo Padrão

Análise de variações permite controle e correção de desvios
```

### 3.3 Ponto de Equilíbrio

#### Ponto de Equilíbrio Contábil (PEC)
```
PEC (unidades) = Custos Fixos Totais / MC Unitária
PEC (R$) = Custos Fixos Totais / Índice de MC

Onde: Índice de MC = MC Unitária / Preço de Venda

Exemplo:
  CF = R$ 50.000/mês
  PV = R$ 100/unidade
  CV = R$ 60/unidade
  MC = R$ 40/unidade
  PEC = 50.000 / 40 = 1.250 unidades
  PEC (R$) = 1.250 × 100 = R$ 125.000
```

#### Ponto de Equilíbrio Econômico (PEE)
```
PEE = (Custos Fixos + Custo de Oportunidade) / MC Unitária

Custo de Oportunidade = Retorno mínimo desejado pelos sócios

Exemplo:
  CF = R$ 50.000
  Custo de Oportunidade = R$ 10.000/mês (sócios querem 12% a.a. sobre PL)
  MC = R$ 40
  PEE = 60.000 / 40 = 1.500 unidades
```

#### Ponto de Equilíbrio Financeiro (PEF)
```
PEF = (Custos Fixos − Depreciação − Amortização) / MC Unitária

Exclui itens que não representam saída de caixa

Exemplo:
  CF = R$ 50.000
  Depreciação = R$ 5.000/mês
  MC = R$ 40
  PEF = 45.000 / 40 = 1.125 unidades
```

### 3.4 Margem de Segurança

```
Margem de Segurança (unidades) = Vendas Reais − PEC (unidades)
Margem de Segurança (%) = (Vendas Reais − PEC) / Vendas Reais × 100

GAO (Grau de Alavancagem Operacional) = MC Total / Lucro Operacional
Ou: GAO = 1 / Margem de Segurança (%)

Exemplo:
  Vendas Reais = 2.000 unidades
  PEC = 1.250 unidades
  MS = 750 unidades ou 37,5%
  GAO = 1 / 0,375 = 2,67x
  (aumento de 10% nas vendas gera aumento de 26,7% no lucro)
```

### 3.5 Orçamento Empresarial

#### Ciclo Orçamentário Completo

```
┌──────────────────────────────────────────────────────────┐
│                    ORÇAMENTO MESTRE                      │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  ORÇAMENTO OPERACIONAL                                   │
│  ├── Orçamento de Vendas (quantidade × preço)            │
│  ├── Orçamento de Produção (vendas + EF − EI)            │
│  ├── Orçamento de Materiais Diretos                      │
│  ├── Orçamento de Mão de Obra Direta                     │
│  ├── Orçamento de CIF                                    │
│  ├── Orçamento de Despesas Comerciais                    │
│  ├── Orçamento de Despesas Administrativas               │
│  └── DRE Projetada                                       │
│                                                          │
│  ORÇAMENTO FINANCEIRO                                    │
│  ├── Orçamento de Caixa (recebimentos e pagamentos)      │
│  ├── Orçamento de Investimentos (CAPEX)                  │
│  └── Balanço Patrimonial Projetado                       │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

#### Tipos de Orçamento

| Tipo | Descrição | Quando Usar |
|------|-----------|-------------|
| **Estático** | Definido para um nível de atividade | Planejamento inicial |
| **Flexível** | Ajustado para diferentes níveis de atividade | Análise de variações |
| **Contínuo (Rolling)** | Sempre cobre 12 meses à frente | Empresas dinâmicas |
| **Base Zero (OBZ)** | Cada gasto justificado do zero | Corte de custos, reestruturação |
| **Beyond Budgeting** | Sem orçamento fixo, metas relativas | Empresas ágeis e descentralizadas |

---

## 4. Consolidação de Demonstrações

### 4.1 Quando é Obrigatória (CPC 36 / IFRS 10)

A consolidação é obrigatória quando uma entidade (controladora) controla uma ou mais entidades (controladas).

#### Conceito de Controle (CPC 36)
```
CONTROLE existe quando o investidor possui, cumulativamente:
  1. PODER sobre a investida (capacidade de dirigir atividades relevantes)
  2. EXPOSIÇÃO a retornos variáveis (pode ser positivo ou negativo)
  3. CAPACIDADE de usar o poder para afetar seus retornos
```

#### Dispensa de Consolidação
- Controladora que é ela própria controlada integralmente (ou quase integralmente)
- Seus instrumentos de dívida ou patrimoniais não são negociados em mercado
- Não está em processo de registro de suas demonstrações junto à CVM
- A controladora final publica demonstrações consolidadas em conformidade com CPCs

### 4.2 Eliminações Intercompany

Na consolidação, devem ser eliminadas integralmente:

```
ELIMINAÇÕES OBRIGATÓRIAS:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. INVESTIMENTO vs. PL DA CONTROLADA
   D: Capital Social (Controlada)
   D: Reservas (Controlada)
   C: Investimento em Controlada (Controladora)
   C: Participação de Não Controladores (se houver)

2. SALDOS INTERCOMPANY (recíprocos)
   D: Fornecedores (Controladora — deve à Controlada)
   C: Clientes (Controlada — a receber da Controladora)

3. RECEITAS E DESPESAS INTERCOMPANY
   D: Receita de Vendas Intercompany (Controlada)
   C: CMV Intercompany (Controladora)

4. LUCROS NÃO REALIZADOS EM ESTOQUES
   D: CMV (ou Receita)
   C: Estoques
   (lucro da venda intercompany que ainda está em estoque)

5. LUCROS NÃO REALIZADOS EM ATIVOS FIXOS
   D: Receita na Venda de Imobilizado
   C: Imobilizado
   C: Depreciação Acumulada (ajuste proporcional)

6. DIVIDENDOS INTERCOMPANY
   D: Receita de Dividendos (Controladora)
   C: Dividendos Pagos (Controlada)
```

### 4.3 Participação de Não Controladores (Minoritários)

```
Participação de Não Controladores (PNC):
= % de participação minoritária × PL da Controlada (na data do BP)

No resultado:
= % de participação minoritária × Lucro/Prejuízo da Controlada

Apresentação no Consolidado:
- PNC é apresentada no PL, separadamente do PL atribuível aos controladores
- No resultado, lucro/prejuízo é segregado: controladores e não controladores
```

### 4.4 Equivalência Patrimonial — MEP (CPC 18 / IAS 28)

Método obrigatório para investimentos em coligadas (influência significativa) e controladas (nas demonstrações individuais).

```
INFLUÊNCIA SIGNIFICATIVA:
Presunção refutável de influência quando detém ≥ 20% do capital votante

CÁLCULO:
Resultado de Equivalência = % participação × Variação do PL da investida

LANÇAMENTO (quando investida tem lucro):
  D: Investimentos em Coligada/Controlada (Ativo)
  C: Resultado de Equivalência Patrimonial (DRE — receita)

LANÇAMENTO (quando investida tem prejuízo):
  D: Resultado de Equivalência Patrimonial (DRE — despesa)
  C: Investimentos em Coligada/Controlada (Ativo)

AJUSTES NECESSÁRIOS:
- Eliminar lucros não realizados (downstream e upstream)
- Ajustar diferenças de políticas contábeis
- Amortizar mais-valia/goodwill implícito (se PME)
```

### 4.5 Combinação de Negócios (CPC 15 / IFRS 3)

```
MÉTODO DA AQUISIÇÃO:

1. IDENTIFICAR O ADQUIRENTE (quem obtém o controle)

2. DETERMINAR A DATA DA AQUISIÇÃO

3. MENSURAR A CONTRAPRESTAÇÃO TRANSFERIDA (a valor justo)
   - Caixa pago
   - Ações emitidas (a valor justo)
   - Contraprestação contingente (a valor justo)

4. RECONHECER E MENSURAR OS ATIVOS E PASSIVOS DA ADQUIRIDA
   (a valor justo na data da aquisição)

5. CALCULAR O GOODWILL (ou ganho por compra vantajosa)
   Goodwill = Contraprestação + PNC − Ativos Líquidos a Valor Justo

   Se negativo: Ganho por Compra Vantajosa (reconhece no resultado)

TRATAMENTO DO GOODWILL:
- IFRS Full: Não amortiza, teste anual de impairment
- NBC TG 1000 (PME): Amortiza em até 10 anos
```

---

## 5. Auditoria e Controles Internos

### 5.1 Princípios de Auditoria

#### Objetivos da Auditoria Independente
Obter segurança razoável de que as demonstrações contábeis estão livres de distorção relevante (material misstatement), emitindo parecer/relatório.

#### Normas de Auditoria (NBC TA)

| NBC TA | ISA Equiv. | Tema |
|--------|-----------|------|
| NBC TA 200 | ISA 200 | Objetivos Gerais do Auditor Independente |
| NBC TA 240 | ISA 240 | Responsabilidade do Auditor em Relação a Fraude |
| NBC TA 315 | ISA 315 | Identificação e Avaliação dos Riscos de Distorção Relevante |
| NBC TA 320 | ISA 320 | Materialidade no Planejamento e na Execução |
| NBC TA 330 | ISA 330 | Resposta do Auditor aos Riscos Avaliados |
| NBC TA 500 | ISA 500 | Evidência de Auditoria |
| NBC TA 700 | ISA 700 | Formação da Opinião e Emissão do Relatório |

#### Tipos de Opinião do Auditor

| Tipo | Quando Emitida |
|------|----------------|
| **Sem Ressalva (Limpa)** | Demonstrações apresentadas adequadamente em todos os aspectos relevantes |
| **Com Ressalva** | Distorções relevantes mas não generalizadas, ou impossibilidade de obter evidência suficiente |
| **Adversa** | Distorções relevantes E generalizadas |
| **Abstenção de Opinião** | Impossibilidade de obter evidência suficiente, efeito possivelmente generalizado |

#### Materialidade

```
Materialidade = Valor acima do qual distorções afetam decisões dos usuários

Bases comuns para cálculo:
- 5% do Lucro Antes do IR (empresas lucrativas)
- 0,5% a 1% da Receita Líquida
- 1% a 2% do Ativo Total
- 1% a 5% do Patrimônio Líquido

Materialidade de Execução = 50% a 75% da Materialidade Global
(usado para testes individuais)
```

### 5.2 Controles Internos (COSO — Committee of Sponsoring Organizations)

#### Framework COSO — Controle Interno

```
┌──────────────────────────────────────────────────────────┐
│                    COMPONENTES COSO                      │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  1. AMBIENTE DE CONTROLE                                 │
│     - Tom da administração (tone at the top)             │
│     - Compromisso com integridade e ética                │
│     - Filosofia e estilo de gestão                       │
│     - Estrutura organizacional                           │
│     - Políticas de RH (competência)                      │
│                                                          │
│  2. AVALIAÇÃO DE RISCOS                                  │
│     - Identificação de riscos                            │
│     - Análise de probabilidade e impacto                 │
│     - Resposta ao risco (evitar, reduzir, aceitar)       │
│     - Riscos de fraude                                   │
│                                                          │
│  3. ATIVIDADES DE CONTROLE                               │
│     - Autorizações e aprovações                          │
│     - Segregação de funções                              │
│     - Controles físicos sobre ativos                     │
│     - Reconciliações                                     │
│     - Controles de TI (acesso, processamento)            │
│                                                          │
│  4. INFORMAÇÃO E COMUNICAÇÃO                             │
│     - Sistemas de informação confiáveis                  │
│     - Comunicação interna efetiva                        │
│     - Comunicação externa adequada                       │
│     - Canais de denúncia                                 │
│                                                          │
│  5. MONITORAMENTO                                        │
│     - Monitoramento contínuo (supervisão)                │
│     - Avaliações separadas (auditoria interna)           │
│     - Comunicação de deficiências                        │
│     - Planos de ação corretiva                           │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### 5.3 Segregação de Funções

```
PRINCÍPIO: Nenhuma pessoa deve controlar todas as fases de uma transação

FUNÇÕES QUE DEVEM SER SEGREGADAS:

1. AUTORIZAÇÃO ≠ EXECUÇÃO ≠ REGISTRO ≠ CUSTÓDIA

Exemplo prático — Contas a Pagar:
┌──────────────┬───────────────────────────────────────┐
│ Função       │ Responsável                           │
├──────────────┼───────────────────────────────────────┤
│ Autorização  │ Gestor da área aprova a compra        │
│ Execução     │ Compras efetua o pedido               │
│ Registro     │ Contabilidade registra a obrigação    │
│ Custódia     │ Financeiro efetua o pagamento         │
│ Conferência  │ Auditoria/controller reconcilia       │
└──────────────┴───────────────────────────────────────┘

No Vendedor Prime:
- Perfis de acesso: Admin, Financeiro, Operacional, Consulta
- Aprovações por alçada de valor
- Log de todas as operações (trilha de auditoria)
- Segregação entre quem lança e quem aprova
```

### 5.4 Conciliação Contábil

#### Tipos de Conciliação

| Tipo | Frequência | Descrição |
|------|-----------|-----------|
| **Bancária** | Diária/Semanal | Saldo contábil vs. extrato bancário (OFX) |
| **Contas a Receber** | Mensal | Razão auxiliar vs. razão geral |
| **Contas a Pagar** | Mensal | Razão auxiliar vs. razão geral |
| **Estoques** | Mensal/Trimestral | Contábil vs. físico (inventário) |
| **Imobilizado** | Anual | Registro vs. existência física |
| **Fiscal** | Mensal | Livros fiscais vs. contabilidade |
| **Intercompany** | Mensal | Saldos entre empresas do grupo |
| **Folha de Pagamento** | Mensal | Contabilidade vs. folha (eSocial) |

#### Processo de Conciliação Bancária no Vendedor Prime
```
1. Importar extrato OFX
2. Sistema compara lançamentos contábeis vs. extrato
3. Identificar:
   a) Lançamentos apenas no extrato (não registrados)
   b) Lançamentos apenas na contabilidade (não liquidados)
   c) Divergências de valores
4. Regularizar pendências
5. Saldo final contábil = Saldo extrato ± itens pendentes
```

### 5.5 Documentação e Evidenciação

```
PRINCÍPIOS DE DOCUMENTAÇÃO CONTÁBIL:

1. TEMPESTIVIDADE: Registrar fatos no momento em que ocorrem
2. COMPLETUDE: Todas as transações devem ser registradas
3. VERACIDADE: Documentos suporte autênticos
4. RASTREABILIDADE: Do lançamento ao documento original

DOCUMENTOS SUPORTE MÍNIMOS:
- Notas fiscais (NF-e, NFS-e, CT-e)
- Contratos (locação, prestação de serviços)
- Extratos bancários
- Recibos de pagamento
- Folha de pagamento e guias
- Guias de impostos
- Termos de depreciação/amortização
- Laudos de avaliação
```

---

## 6. Escrituração e Obrigações Acessórias

### 6.1 SPED — Sistema Público de Escrituração Digital

```
┌──────────────────────────────────────────────────────────┐
│                    UNIVERSO SPED                         │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  ECD (Escrituração Contábil Digital)                     │
│  ├── Livro Diário e auxiliares                          │
│  ├── Livro Razão e auxiliares                           │
│  ├── Balancetes diários, balanços e fichas              │
│  ├── Prazo: Último dia útil de junho do ano seguinte    │
│  └── Obrigado: Lucro Real, Presumido (certos casos),   │
│      Imunes/Isentas, SCP                               │
│                                                          │
│  ECF (Escrituração Contábil Fiscal)                      │
│  ├── Substituiu a DIPJ                                  │
│  ├── LALUR / LACS                                       │
│  ├── Cálculo de IRPJ e CSLL                            │
│  ├── Prazo: Último dia útil de julho do ano seguinte    │
│  └── Obrigado: Todas PJ (exceto SN, ME/EPP inativas,   │
│      imunes/isentas)                                    │
│                                                          │
│  EFD-Contribuições                                       │
│  ├── Apuração de PIS e COFINS                           │
│  ├── Contribuição Previdenciária sobre Receita Bruta    │
│  ├── Prazo: 10º dia útil do 2º mês subsequente         │
│  └── Obrigado: Lucro Real e Presumido                  │
│                                                          │
│  EFD-ICMS/IPI                                            │
│  ├── Livros Registro de Entradas, Saídas, Apuração     │
│  ├── Inventário, Controle da Produção e Estoque        │
│  ├── Prazo: 25º dia do mês subsequente (varia UF)      │
│  └── Obrigado: Contribuintes de ICMS/IPI               │
│                                                          │
│  EFD-Reinf                                               │
│  ├── Retenções na fonte (IR, CSLL, PIS, COFINS, INSS)  │
│  ├── Serviços tomados/prestados com retenção            │
│  └── Vinculada ao eSocial e DCTFWeb                    │
│                                                          │
│  eSocial                                                 │
│  ├── Eventos trabalhistas, previdenciários e fiscais    │
│  ├── Admissão, folha, férias, rescisão                  │
│  └── Obrigado: Todos os empregadores                   │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### 6.2 Documentos Fiscais Eletrônicos

| Documento | Modelo | Descrição | Órgão |
|-----------|--------|-----------|-------|
| **NF-e** | 55 | Nota Fiscal Eletrônica (mercadorias) | SEFAZ estadual |
| **NFC-e** | 65 | Nota Fiscal de Consumidor Eletrônica | SEFAZ estadual |
| **NFS-e** | — | Nota Fiscal de Serviços Eletrônica | Prefeitura municipal |
| **CT-e** | 57 | Conhecimento de Transporte Eletrônico | SEFAZ estadual |
| **MDF-e** | 58 | Manifesto Eletrônico de Documentos Fiscais | SEFAZ estadual |
| **NF3-e** | 66 | Nota Fiscal de Energia Elétrica Eletrônica | SEFAZ estadual |

### 6.3 Obrigações Acessórias por Regime Tributário

#### Simples Nacional

| Obrigação | Prazo | Descrição |
|-----------|-------|-----------|
| **DEFIS** | 31 de março | Declaração de Informações Socioeconômicas e Fiscais |
| **PGDAS-D** | Dia 20 do mês seguinte | Programa Gerador do DAS (cálculo mensal) |
| **DIRF** | Fev/Mar | Declaração do Imposto de Renda Retido na Fonte (se houve retenção) |
| **RAIS** | Substituída pelo eSocial | Relação Anual de Informações Sociais |
| **eSocial** | Conforme cronograma | Eventos trabalhistas e previdenciários |
| **EFD-Reinf** | Conforme cronograma | Retenções e informações fiscais |
| **DCTFWeb** | Dia 15 do mês seguinte | Débitos e Créditos Tributários Federais (previdenciários) |
| **NF-e/NFS-e** | A cada operação | Emissão de notas fiscais |

#### Lucro Presumido

| Obrigação | Prazo | Descrição |
|-----------|-------|-----------|
| **ECD** | Junho (quando obrigado) | Escrituração Contábil Digital |
| **ECF** | Julho | Escrituração Contábil Fiscal |
| **DCTF** | 15º dia útil do 2º mês seguinte | Débitos e Créditos Tributários Federais |
| **EFD-Contribuições** | 10º dia útil do 2º mês seguinte | PIS e COFINS (cumulativo) |
| **DIRF** | Fev/Mar | IRRF retido sobre terceiros |
| **EFD-ICMS/IPI** | Dia 25 do mês seguinte | Se contribuinte ICMS |
| **EFD-Reinf** | Conforme cronograma | Retenções |
| **DCTFWeb** | Dia 15 do mês seguinte | Previdenciário |

#### Lucro Real

| Obrigação | Prazo | Descrição |
|-----------|-------|-----------|
| **ECD** | Junho | Escrituração Contábil Digital (obrigatória) |
| **ECF** | Julho | Escrituração Contábil Fiscal (com LALUR/LACS) |
| **DCTF** | 15º dia útil do 2º mês seguinte | Todos os tributos federais |
| **EFD-Contribuições** | 10º dia útil do 2º mês seguinte | PIS/COFINS não cumulativo |
| **EFD-ICMS/IPI** | Dia 25 do mês seguinte | Se contribuinte ICMS/IPI |
| **SPED Fiscal** | Conforme UF | Livros fiscais digitais |
| **DIRF** | Fev/Mar | IRRF |
| **EFD-Reinf** | Conforme cronograma | Retenções |
| **DCTFWeb** | Dia 15 do mês seguinte | Previdenciário |
| **LALUR/LACS** | Dentro da ECF | Livro de Apuração do Lucro Real |

---

## 7. Análise de Demonstrações Contábeis

### 7.1 Análise Vertical e Horizontal Avançada

#### Análise Vertical (AV)

```
AV (%) = (Valor da Conta / Base) × 100

Bases:
  BP: Ativo Total (para contas do ativo) / Passivo + PL Total (para passivo e PL)
  DRE: Receita Operacional Líquida
  DFC: Total de Recebimentos ou Total de Pagamentos

Exemplo DRE:
  Receita Líquida: R$ 1.000.000 (100%)
  CMV: R$ 600.000 (60%)
  Lucro Bruto: R$ 400.000 (40%)
  Despesas Operacionais: R$ 250.000 (25%)
  Lucro Operacional: R$ 150.000 (15%)
  Lucro Líquido: R$ 100.000 (10%)
```

#### Análise Horizontal (AH)

```
AH (%) = [(Valor Atual / Valor Base) − 1] × 100

Variação Nominal: AH simples
Variação Real: AH ajustada pela inflação (IPCA/IGP-M)

AH Real (%) = [(1 + AH Nominal) / (1 + Inflação)] − 1 × 100

Análise Encadeada (Base Fixa):
  Ano 1 = 100 (base)
  Ano 2 = (Valor Ano 2 / Valor Ano 1) × 100
  Ano 3 = (Valor Ano 3 / Valor Ano 1) × 100

Análise Móvel (Base Anterior):
  Ano 2 vs. Ano 1 = variação %
  Ano 3 vs. Ano 2 = variação %
```

### 7.2 Indicadores Financeiros Completos

#### Indicadores de Liquidez

| Indicador | Fórmula | Interpretação | Benchmark |
|-----------|---------|---------------|-----------|
| **Liquidez Corrente (LC)** | AC / PC | Capacidade de pagar obrigações de curto prazo | > 1,0 (ideal: 1,5–2,0) |
| **Liquidez Seca (LS)** | (AC − Estoques) / PC | Capacidade sem depender de estoque | > 1,0 |
| **Liquidez Imediata (LI)** | Disponível / PC | Cobertura imediata de dívidas | > 0,2 |
| **Liquidez Geral (LG)** | (AC + RLP) / (PC + PNC) | Solvência total | > 1,0 |
| **Capital de Giro (CG)** | AC − PC | Folga financeira | > 0 (positivo) |
| **NCG** | ACO − PCO | Necessidade de capital de giro operacional | Quanto menor, melhor |

```
Onde:
  ACO = Ativo Circulante Operacional (Contas a Receber + Estoques + Outros Operacionais)
  PCO = Passivo Circulante Operacional (Fornecedores + Obrigações Operacionais)
  NCG = Necessidade de Capital de Giro
```

#### Indicadores de Endividamento (Estrutura de Capital)

| Indicador | Fórmula | Interpretação |
|-----------|---------|---------------|
| **Endividamento Geral** | (PC + PNC) / Ativo Total | % do ativo financiado por terceiros |
| **Composição do Endividamento** | PC / (PC + PNC) | % da dívida que vence no curto prazo |
| **Grau de Alavancagem Financeira** | (PC + PNC) / PL | Proporção capital de terceiros vs. próprio |
| **Imobilização do PL** | Ativo Imobilizado / PL | Quanto do PL está em ativos fixos |
| **Imobilização de Recursos NC** | ANC / (PL + PNC) | Uso de recursos de longo prazo em ativos fixos |
| **Cobertura de Juros** | EBIT / Despesas Financeiras | Capacidade de pagar juros |
| **Dívida Líquida / EBITDA** | (Empréstimos − Caixa) / EBITDA | Capacidade de pagar dívida onerosa |

#### Indicadores de Rentabilidade

| Indicador | Fórmula | Interpretação |
|-----------|---------|---------------|
| **Margem Bruta** | Lucro Bruto / ROL × 100 | Eficiência na produção/compra |
| **Margem Operacional** | EBIT / ROL × 100 | Eficiência operacional |
| **Margem Líquida** | Lucro Líquido / ROL × 100 | Rentabilidade final |
| **Margem EBITDA** | EBITDA / ROL × 100 | Geração operacional de caixa |
| **ROA (Return on Assets)** | Lucro Líquido / Ativo Total × 100 | Retorno sobre ativos |
| **ROE (Return on Equity)** | Lucro Líquido / PL × 100 | Retorno sobre capital próprio |
| **ROIC** | NOPAT / Capital Investido × 100 | Retorno sobre capital investido |
| **Giro do Ativo** | ROL / Ativo Total | Eficiência do uso de ativos |

```
Fórmula DuPont:
ROE = Margem Líquida × Giro do Ativo × Multiplicador de Alavancagem
ROE = (LL/ROL) × (ROL/AT) × (AT/PL)

NOPAT = EBIT × (1 − Alíquota IR/CSLL)
Capital Investido = PL + Dívida Onerosa − Caixa
```

#### Indicadores de Atividade (Ciclos)

| Indicador | Fórmula | Interpretação |
|-----------|---------|---------------|
| **PMR (Prazo Médio de Recebimento)** | (Contas a Receber / ROL) × 360 | Dias para receber vendas |
| **PMP (Prazo Médio de Pagamento)** | (Fornecedores / Compras) × 360 | Dias para pagar fornecedores |
| **PME (Prazo Médio de Estocagem)** | (Estoques / CMV) × 360 | Dias de estoque |
| **Ciclo Operacional** | PMR + PME | Duração do ciclo operacional |
| **Ciclo Financeiro** | PMR + PME − PMP | Dias de financiamento necessário |
| **Giro de Estoques** | CMV / Estoque Médio | Vezes que estoque gira por ano |
| **Giro de Contas a Receber** | ROL / CR Médio | Vezes que CR gira por ano |

```
CICLOS OPERACIONAL E FINANCEIRO:

Compra ─────── PME ──────── Venda ────── PMR ──────── Recebimento
│                                                         │
│←──────────── Ciclo Operacional ────────────────────────→│
│                           │
└──── PMP ────→ Pagamento   │
                │←───────── Ciclo Financeiro ─────────────→│

Ciclo Financeiro = Ciclo Operacional − PMP
(quanto menor, menos capital de giro é necessário)
```

### 7.3 Análise de Tendências Multi-Período

```
TÉCNICAS AVANÇADAS DE ANÁLISE DE TENDÊNCIAS:

1. NÚMEROS-ÍNDICE (Base 100)
   Índice = (Valor do Período / Valor do Período Base) × 100
   Útil para comparar evolução de diferentes rubricas

2. CAGR (Taxa de Crescimento Anual Composta)
   CAGR = (VF/VI)^(1/n) − 1
   Onde: VF = Valor Final, VI = Valor Inicial, n = número de anos

3. MÉDIA MÓVEL
   MM(n) = Σ Valores dos últimos n períodos / n
   Suaviza sazonalidade e volatilidade

4. REGRESSÃO LINEAR
   y = a + bx
   Projeta tendência futura com base em dados históricos
   Coeficiente de determinação (R²) mede a qualidade do ajuste

5. ANÁLISE DE VARIÂNCIA (ORÇADO vs. REALIZADO)
   Variação = Realizado − Orçado
   Variação (%) = (Realizado − Orçado) / Orçado × 100
   Favorável (F) ou Desfavorável (D)
```

### 7.4 Qualidade dos Lucros (Earnings Quality)

```
INDICADORES DE QUALIDADE DOS LUCROS:

1. ACCRUALS RATIO
   Accruals = Lucro Líquido − Fluxo de Caixa Operacional
   Accruals Ratio = Accruals / Ativo Total Médio

   Interpretação:
   - Ratio baixo (próximo de zero): Alta qualidade
   - Ratio alto positivo: Lucro inflado por accruals (red flag)
   - Ratio negativo: Caixa supera lucro (qualidade muito boa)

2. QUALIDADE DO CAIXA (Cash Quality)
   FCO / Lucro Líquido
   - > 1,0: Excelente (caixa excede lucro contábil)
   - 0,8 a 1,0: Bom
   - < 0,8: Atenção (lucro pode não se converter em caixa)
   - Negativo: Red flag sério

3. PERSISTÊNCIA DOS LUCROS
   - Lucros recorrentes vs. não recorrentes
   - Receitas core (operacionais) vs. outras receitas
   - Estabilidade dos lucros ao longo de 3-5 anos
   - Proporção de itens extraordinários ou não recorrentes

4. SUSTENTABILIDADE
   - Crescimento de receita acompanha crescimento do lucro?
   - Margens são estáveis ou crescentes?
   - ROIC > WACC (Custo Médio Ponderado de Capital)?

5. CONSERVADORISMO
   - Empresa reconhece perdas prontamente?
   - Provisões adequadas ou insuficientes?
   - Políticas contábeis mais conservadoras ou agressivas?
```

### 7.5 Red Flags Contábeis

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      RED FLAGS — SINAIS DE ALERTA CONTÁBIL
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

MANIPULAÇÃO DE RECEITAS:
□ Receita cresce muito mais rápido que o fluxo de caixa operacional
□ Grande volume de vendas concentrado no final do trimestre/ano
□ Crescimento abrupto e inexplicável de receitas
□ Contas a receber crescem muito mais rápido que receitas
□ Mudança nos critérios de reconhecimento de receita

MANIPULAÇÃO DE CUSTOS E DESPESAS:
□ Capitalização agressiva de despesas (R&D, marketing, manutenção)
□ Redução de provisões sem justificativa operacional
□ Extensão anormal de vida útil de ativos (reduz depreciação)
□ Mudança frequente de políticas contábeis
□ Despesas com depreciação/amortização muito abaixo do setor

QUALIDADE DOS ATIVOS:
□ Crescimento desproporcional de ativos intangíveis
□ Goodwill elevado sem evidência de valor
□ Estoques crescem mais que vendas (obsolescência?)
□ Reclassificação de ativos sem justificativa clara
□ Despesas antecipadas crescentes sem justificativa

FLUXO DE CAIXA:
□ Lucro persistentemente positivo com FCO negativo
□ Divergência crescente entre lucro e caixa
□ FCO sustentado por variações de capital de giro (não recorrente)
□ Investimento insuficiente (CAPEX < Depreciação por períodos longos)

GOVERNANÇA E OUTROS:
□ Troca frequente de auditor independente
□ Ressalvas reiteradas no parecer de auditoria
□ Transações significativas com partes relacionadas
□ Atraso na publicação de demonstrações
□ Reapresentação (restatement) de demonstrações anteriores
□ Executivos vendendo ações da própria empresa
□ Alta rotatividade de CFO/Controller
```

---

## 8. Integração com Vendedor Prime

### 8.1 Como o Sistema Implementa Práticas Contábeis Corretas

#### Mapeamento de Módulos para Demonstrações Contábeis

| Módulo Vendedor Prime | Demonstração | Impacto Contábil |
|-----------------------|-------------|------------------|
| **Contas Bancárias** | BP (Ativo Circulante) | Caixa e Equivalentes de Caixa |
| **Lançamentos** | DRE, DFC | Receitas e Despesas por competência e caixa |
| **Contas a Receber** | BP, DRE | Clientes, Receitas |
| **Contas a Pagar** | BP, DRE | Fornecedores, Despesas |
| **Estoque** | BP, DRE | Estoques (custo médio), CMV |
| **Patrimônio (Imobilizado)** | BP, DRE | Ativo Imobilizado, Depreciação |
| **Empréstimos** | BP, DFC | Passivo (CP e LP), Despesas Financeiras |
| **FINIMP** | BP, DFC | Passivo em Moeda Estrangeira, Variação Cambial |
| **Cartões de Crédito** | BP | Passivo Circulante |
| **Crédito Rotativo** | BP, DFC | Passivo Circulante (Empréstimos CP) |
| **NF-e/NFS-e/CT-e** | DRE, Fiscal | Receitas, Impostos, Documentação Fiscal |
| **OFX (Conciliação)** | BP | Conciliação Bancária |
| **DAS Simples** | DRE, Fiscal | Impostos sobre Vendas (Simples Nacional) |
| **Categorias** | DRE | Classificação de receitas e despesas |
| **Estrutura DRE** | DRE | Personalização da DRE gerencial |
| **Canais de Venda** | DRE | Receita por canal (e-commerce, loja física) |
| **Centros de Custo** | Gerencial | Alocação de custos e despesas |
| **Tags** | Gerencial | Classificação auxiliar multidimensional |

#### Princípios Contábeis Aplicados no Vendedor Prime

```
1. REGIME DE COMPETÊNCIA
   - Cada lançamento possui data_competencia (quando a receita/despesa ocorreu)
   - E data_pagamento (quando efetivamente recebeu/pagou)
   - DRE usa data_competencia; Fluxo de Caixa usa data_pagamento

2. CUSTO MÉDIO PONDERADO (CPC 16)
   - Estoque avaliado pelo custo médio ponderado por depósito
   - CMV calculado automaticamente pelo custo médio na data da saída
   - Atualizado a cada entrada de mercadoria

3. DEPRECIAÇÃO (CPC 27)
   - Módulo Patrimônio calcula depreciação linear automática
   - Taxas conforme tabela da Receita Federal ou vida útil estimada
   - Baixa patrimonial com apuração de ganho/perda

4. VARIAÇÃO CAMBIAL (CPC 02)
   - FINIMP em USD atualizado pela taxa de câmbio
   - Variação cambial reconhecida no resultado
   - Conciliação de saldo em moeda estrangeira

5. PROVISÕES (CPC 25)
   - Provisão para Devedores Duvidosos (PCLD) baseada em aging
   - Provisão para perdas em estoque (valor realizável líquido)

6. SEGREGAÇÃO FISCAL
   - Suporte a Simples Nacional, Lucro Presumido
   - DAS calculado conforme faixa de faturamento
   - Classificação fiscal (NCM, CFOP) nas notas fiscais
```

#### Fluxo de Dados para Demonstrações Contábeis

```
┌─────────────────────────────────────────────────────────────────┐
│                      VENDEDOR PRIME                             │
│                                                                 │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐       │
│  │ NF-e     │  │ OFX      │  │ Estoque  │  │Patrimônio│       │
│  │ NFS-e    │  │ Extrato  │  │          │  │          │       │
│  │ CT-e     │  │ Bancário │  │          │  │          │       │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘       │
│       │              │             │              │             │
│       ▼              ▼             ▼              ▼             │
│  ┌──────────────────────────────────────────────────────┐       │
│  │              LANÇAMENTOS CONTÁBEIS                   │       │
│  │  (categorizados, conciliados, por competência)       │       │
│  └──────────────────────┬───────────────────────────────┘       │
│                         │                                       │
│         ┌───────────────┼───────────────┐                       │
│         ▼               ▼               ▼                       │
│    ┌─────────┐    ┌──────────┐    ┌──────────┐                  │
│    │   BP    │    │   DRE    │    │   DFC    │                  │
│    │ Balanço │    │ Resultado│    │ Fluxo   │                  │
│    └─────────┘    └──────────┘    └──────────┘                  │
│                                                                 │
│    ┌───────────────────────────────────────────┐                │
│    │          ANÁLISE E INDICADORES            │                │
│    │  Liquidez, Rentabilidade, Atividade,      │                │
│    │  Endividamento, Tendências, DuPont        │                │
│    └───────────────────────────────────────────┘                │
└─────────────────────────────────────────────────────────────────┘
```

---

## 9. Melhores Práticas e Erros Comuns

### 9.1 Melhores Práticas

1. **Manter plano de contas atualizado e padronizado** conforme CPCs
2. **Reconciliar bancos semanalmente** usando importação OFX
3. **Provisionar despesas** mensalmente (férias, 13º, PCLD, perdas estoque)
4. **Depreciar ativos mensalmente**, não apenas no fechamento anual
5. **Separar pessoa física de jurídica** em todas as transações
6. **Documentar todas as políticas contábeis** adotadas
7. **Comparar resultados** com orçamento e períodos anteriores
8. **Analisar indicadores mensalmente** para identificar tendências
9. **Fazer backup regular** dos dados contábeis
10. **Manter trilha de auditoria** de todas as alterações

### 9.2 Erros Comuns a Evitar

| Erro | Consequência | Correção |
|------|-------------|----------|
| Misturar regime de competência com caixa | DRE incorreta, decisões equivocadas | Usar data_competencia para DRE, data_pagamento para DFC |
| Não reconciliar saldos bancários | Divergência entre contabilidade e realidade | Conciliação OFX semanal |
| Esquecer de depreciar ativos | Ativo superavaliado, lucro superestimado | Cálculo automático mensal de depreciação |
| Classificar CAPEX como OPEX (ou vice-versa) | Distorção de resultado e balanço | Usar módulo de Patrimônio para CAPEX |
| Não provisionar obrigações trabalhistas | Passivo subestimado, surpresas no fechamento | Provisão mensal proporcional |
| Não atualizar FINIMP pelo câmbio | Passivo incorreto | Atualização pela taxa de fechamento do mês |
| Ignorar teste de impairment | Ativo superavaliado | Avaliar indicadores anualmente |
| Não segregar intercompany | Receitas/despesas infladas no consolidado | Eliminar transações intercompany |
| Usar mesma categoria para naturezas distintas | DRE confusa, análise imprecisa | Plano de contas granular |
| Não manter documentos suporte | Impossibilidade de auditoria | Digitalizar e armazenar todos os documentos |

---

## 10. Perguntas Frequentes (FAQ)

**P: Qual a diferença entre CPC full e CPC PME? Quando usar cada um?**
R: O CPC full (conjunto completo de pronunciamentos) é obrigatório para empresas de grande porte e S.A. abertas. O CPC PME (NBC TG 1000) é uma versão simplificada para pequenas e médias empresas sem obrigação pública de prestação de contas. A maioria dos clientes do Vendedor Prime se enquadra como PME.

**P: Como calcular o EBITDA corretamente?**
R: EBITDA = Lucro Operacional (EBIT) + Depreciação + Amortização. Não é um indicador normatizado por CPCs/IFRS, mas amplamente usado. A CVM emitiu a Instrução 527/2012 padronizando seu cálculo para companhias abertas. Cuidado com ajustes arbitrários ("EBITDA ajustado").

**P: Qual método de custeio devo usar para fins fiscais?**
R: Para fins fiscais no Brasil, o método de custeio por absorção é obrigatório (RIR/2018). Para fins gerenciais, pode-se usar custeio variável, ABC ou qualquer outro método que auxilie nas decisões.

**P: Como o Vendedor Prime trata a conciliação bancária?**
R: Através da importação de arquivos OFX (extratos bancários eletrônicos). O sistema compara lançamentos contábeis com movimentações do extrato, sugerindo conciliações automáticas via regras configuráveis (RegrasOFX). Divergências são apresentadas para tratamento manual.

**P: É obrigatório fazer DFC para empresa do Simples Nacional?**
R: Não é obrigatório legalmente para ME/EPP, mas é altamente recomendado como ferramenta de gestão. O Vendedor Prime gera o fluxo de caixa automaticamente a partir dos lançamentos.

**P: Como tratar importações (FINIMP) no balanço?**
R: FINIMP é registrado no Passivo como financiamento de importação, segregado entre circulante e não circulante conforme vencimento. Como é denominado em moeda estrangeira (USD), deve ser atualizado pela taxa de câmbio de fechamento do período (CPC 02). A variação cambial é reconhecida no resultado do período (DRE).

**P: Qual a periodicidade ideal para análise de indicadores?**
R: Indicadores de liquidez e atividade: mensal. Indicadores de rentabilidade: mensal (gerencial) e anual (fiscal). Indicadores de endividamento: trimestral. Análise de tendências: mínimo 3 períodos comparativos, ideal 12 meses ou mais.

**P: Como identificar se uma empresa está manipulando resultados?**
R: Verifique os red flags listados nesta skill: divergência entre lucro e caixa operacional, accruals ratio elevado, crescimento desproporcional de contas a receber vs. receitas, mudanças frequentes de políticas contábeis, capitalização agressiva de despesas e troca frequente de auditor.

**P: Qual a relação entre regime tributário e obrigações acessórias?**
R: Cada regime (Simples Nacional, Lucro Presumido, Lucro Real) possui um conjunto específico de obrigações acessórias. Simples Nacional tem menor carga acessória (DEFIS, PGDAS-D). Lucro Real tem a maior carga (ECD, ECF com LALUR, EFD-Contribuições, DCTF, EFD-ICMS/IPI). Consulte a tabela detalhada nesta skill.

**P: O Vendedor Prime calcula DAS do Simples Nacional?**
R: O sistema possui módulo de DAS Simples que calcula o imposto com base no faturamento acumulado dos últimos 12 meses, aplicando as faixas e alíquotas da tabela do Simples Nacional conforme o anexo correspondente à atividade da empresa.
