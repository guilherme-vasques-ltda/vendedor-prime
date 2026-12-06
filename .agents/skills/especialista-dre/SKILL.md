---
name: especialista-dre
description: Especialista em DRE (Demonstração do Resultado do Exercício) brasileiro. Consulte esta skill quando precisar criar, estruturar, calcular, validar ou exibir uma DRE. Cobre legislação brasileira, melhores práticas contábeis, estrutura de contas, e integração com o sistema Vendedor Prime.
---

# Especialista em DRE - Demonstração do Resultado do Exercício

## O que é a DRE

A DRE é um relatório contábil obrigatório que apresenta de forma resumida as operações realizadas pela empresa durante um período, evidenciando a formação do lucro ou prejuízo líquido. É regulamentada pela Lei 6.404/76 (Lei das S.A.) e suas alterações, e pelas normas do CPC (Comitê de Pronunciamentos Contábeis).

## Base Legal

- **Lei 6.404/76** - Art. 187: Define a estrutura mínima da DRE
- **CPC 26 (R1)** - Apresentação das Demonstrações Contábeis
- **CPC 30 (R1)** - Receitas (substituído pelo CPC 47)
- **CPC 47** - Receita de Contrato com Cliente
- **NBC TG 26** - Norma Brasileira de Contabilidade equivalente ao CPC 26
- **Resolução CFC 1.185/09** e atualizações

## Estrutura Oficial da DRE (Art. 187 Lei 6.404/76)

```
DEMONSTRAÇÃO DO RESULTADO DO EXERCÍCIO
Período: DD/MM/AAAA a DD/MM/AAAA

(+) RECEITA OPERACIONAL BRUTA
    (+) Receita de Venda de Produtos
    (+) Receita de Venda de Mercadorias
    (+) Receita de Prestação de Serviços

(-) DEDUÇÕES DA RECEITA BRUTA
    (-) Devoluções de Vendas
    (-) Abatimentos
    (-) Impostos sobre Vendas (ICMS, ISS, PIS, COFINS, IPI)
    (-) Descontos Incondicionais Concedidos

(=) RECEITA OPERACIONAL LÍQUIDA

(-) CUSTO DAS VENDAS (CPV / CMV / CSP)
    (-) Custo dos Produtos Vendidos (CPV)
    (-) Custo das Mercadorias Vendidas (CMV)
    (-) Custo dos Serviços Prestados (CSP)

(=) RESULTADO OPERACIONAL BRUTO (Lucro Bruto)

(-) DESPESAS OPERACIONAIS
    (-) Despesas com Vendas
    (-) Despesas Gerais e Administrativas
    (-) Despesas Financeiras Líquidas
        (-) Despesas Financeiras
        (+) Receitas Financeiras
    (-) Outras Despesas Operacionais
    (+) Outras Receitas Operacionais

(=) RESULTADO OPERACIONAL LÍQUIDO (EBIT)

(+/-) RESULTADO NÃO OPERACIONAL
    (+) Receitas Não Operacionais
    (-) Despesas Não Operacionais

(=) RESULTADO ANTES DO IR E CSLL (LAIR)

(-) Provisão para IR e CSLL
    (-) IR Corrente
    (-) CSLL Corrente
    (-) IR Diferido
    (-) CSLL Diferida

(=) RESULTADO APÓS IR E CSLL

(-) Participações e Contribuições
    (-) Debêntures
    (-) Empregados
    (-) Administradores
    (-) Partes Beneficiárias
    (-) Fundo de Assistência / Previdência de Empregados

(=) LUCRO OU PREJUÍZO LÍQUIDO DO EXERCÍCIO

Lucro por Ação (quando aplicável)
```

## Variações por Regime Tributário

### Simples Nacional
- Não destaca impostos individualmente na DRE
- DAS é o imposto unificado
- Estrutura simplificada é aceitável
- Receita Bruta = faturamento total
- Dedução = valor do DAS
- Não tem IR/CSLL separado (já está no DAS)

### Lucro Presumido
- IR e CSLL calculados sobre base presumida
- PIS (0,65%) e COFINS (3%) cumulativos
- Estrutura intermediária

### Lucro Real
- Estrutura completa obrigatória
- PIS (1,65%) e COFINS (7,6%) não cumulativos
- IR (15% + 10% adicional) e CSLL (9%) sobre lucro real
- Requer LALUR (Livro de Apuração do Lucro Real)

## Indicadores Derivados da DRE

| Indicador | Fórmula | Objetivo |
|-----------|---------|----------|
| Margem Bruta | (Lucro Bruto / Receita Líquida) × 100 | Eficiência na produção/compra |
| Margem Operacional (EBIT) | (Resultado Operacional / Receita Líquida) × 100 | Eficiência operacional |
| Margem Líquida | (Lucro Líquido / Receita Líquida) × 100 | Rentabilidade final |
| EBITDA | EBIT + Depreciação + Amortização | Geração operacional de caixa |
| Margem EBITDA | (EBITDA / Receita Líquida) × 100 | Performance operacional |

## Melhores Práticas

### Estruturação
1. **Consistência**: Manter a mesma estrutura entre períodos para comparabilidade
2. **Detalhamento adequado**: Ni muito resumido nem excessivamente detalhado
3. **Segregação clara**: Separar receitas/custos por natureza (produtos, mercadorias, serviços)
4. **Resultado financeiro**: Pode ser apresentado como item separado ou dentro de despesas operacionais

### Análise
1. **Análise Vertical**: Expressar cada linha como percentual da Receita Líquida
2. **Análise Horizontal**: Comparar evolução período a período
3. **Sazonalidade**: Considerar efeitos sazonais na análise mensal
4. **Tendências**: Identificar tendências de margens ao longo do tempo

### Erros Comuns a Evitar
1. Misturar regime de competência com regime de caixa
2. Não separar receitas financeiras de receitas operacionais
3. Classificar investimentos (CAPEX) como despesa na DRE
4. Não considerar provisões e ajustes
5. Confundir desconto condicional (despesa financeira) com incondicional (dedução)
6. Incluir distribuição de lucros como despesa

## Integração com Vendedor Prime

### Fontes de Dados para DRE
- **Receitas**: Tabela `lancamentos` (tipo='receita') + NF-e de saída (vendas por canal)
- **CMV**: Calculado pelo módulo de Estoque (custo médio ponderado)
- **Despesas**: Tabela `lancamentos` (tipo='despesa') classificados por categoria
- **Impostos**: DAS do Simples Nacional, impostos sobre vendas
- **Canal de Vendas**: `canal_categoria_map` para DRE por canal

### Estrutura Customizável
- Tabela `estrutura_dre` permite personalizar grupos e contas
- Mapeamento entre categorias de lançamentos e linhas da DRE
- Suporte a múltiplas estruturas por empresa

### Período de Apuração
- Mensal (gerencial)
- Trimestral
- Anual (fiscal obrigatório)
- Comparativo entre períodos

## Perguntas Frequentes

**P: DRE é por competência ou caixa?**
R: A DRE SEMPRE segue o regime de competência. Receitas e despesas são reconhecidas quando incorridas, não quando pagas/recebidas.

**P: Depreciação entra na DRE?**
R: Sim. A depreciação é alocada conforme a natureza do ativo: depreciação de máquinas de produção vai para CPV; de equipamentos administrativos vai para Despesas Administrativas.

**P: Como tratar receitas de vendas por diferentes canais?**
R: Usar a tabela `canal_categoria_map` para mapear cada canal de vendas a uma categoria específica na DRE, permitindo análise de receita por canal sem duplicação.

**P: O que é a DRE gerencial vs. fiscal?**
R: A DRE fiscal segue rigorosamente as normas contábeis para fins legais. A DRE gerencial pode ter agrupamentos e detalhamentos diferentes para auxiliar na tomada de decisão, mas deve partir dos mesmos dados base.
