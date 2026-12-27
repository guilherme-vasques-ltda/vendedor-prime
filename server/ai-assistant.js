import Anthropic from '@anthropic-ai/sdk';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import XLSX from 'xlsx';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';
import { DB_SCHEMA_MAP } from './ai-schema-map.js';
import { downloadFile } from './utils/storage.js';
import {
  getDashboardData,
  getFluxoCaixaReport,
  getRelatorioDRE,
  getBalancoPatrimonial,
  getRelatorioDespesasCategoria,
  getRelatorioReceitasCliente,
} from './functions/relatorios.js';

if (!process.env.FINN_PASSWORD) {
  console.warn('WARN: FINN_PASSWORD não definido — modo Finn desabilitado');
}
const FINN_PASSWORD = process.env.FINN_PASSWORD || null;

// Comparação constant-time para evitar timing attacks na senha do Finn.
function safeEqualPassword(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function fetchObjectAsBase64(objectPath) {
  try {
    const parts = objectPath.startsWith('/objects/') ? objectPath.slice('/objects/'.length) : objectPath;
    const response = await downloadFile(parts);
    if (!response) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    return `data:${contentType};base64,${buffer.toString('base64')}`;
  } catch (err) {
    console.error('Error fetching object as base64:', err);
    return null;
  }
}

async function fetchObjectAsText(objectPath) {
  try {
    const parts = objectPath.startsWith('/objects/') ? objectPath.slice('/objects/'.length) : objectPath;
    const response = await downloadFile(parts);
    if (!response) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get('content-type') || '';
    const lowerName = parts.toLowerCase();

    const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls') ||
      contentType.includes('spreadsheet') || contentType.includes('excel');

    if (isExcel) {
      const workbook = XLSX.read(buffer, { type: 'buffer', cellText: true, raw: false });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
      return { type: 'xlsx', rows, sheetName, totalRows: rows.length };
    } else {
      const text = buffer.toString('utf-8');
      return { type: 'text', content: text };
    }
  } catch (err) {
    console.error('Error fetching object as text:', err);
    return null;
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const anthropic = new Anthropic({
  apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
});

const MODEL = 'claude-sonnet-4-6';

const skillCache = new Map();

// Ações pendentes de confirmação: token → { sql, empresaId, actionType, expiresAt }
const pendingActions = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [token, action] of pendingActions) {
    if (now > action.expiresAt) pendingActions.delete(token);
  }
}, 5 * 60 * 1000).unref();

const SKILL_NAMES = [
  'especialista-balanco-patrimonial',
  'especialista-contabilidade-avancada',
  'especialista-dfc',
  'especialista-dre',
  'especialista-financas-corporativas',
  'especialista-fluxo-caixa',
  'especialista-geracao-lucro',
  'especialista-gestao-empresarial',
  'especialista-indicadores-kpis',
  'especialista-recuperacao-empresas',
];

const FORBIDDEN_SQL_READ = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|EXEC|EXECUTE)\b/i;
const FORBIDDEN_SQL_WRITE = /\b(DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|EXEC|EXECUTE)\b/i;
const ALLOWED_WRITE_TABLES = [
  'contatos', 'lancamentos',
  'produtos', 'fornecedores', 'categorias', 'centros_custo',
];

// Remove comentários SQL (/* ... */ e -- ...) antes da validação para evitar
// bypass do check `empresa_id = $1` via comentários.
function stripSqlComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
}

const anthropicTools = [
  {
    name: 'load_skill',
    description: 'Carrega o conhecimento especializado de uma skill específica',
    input_schema: {
      type: 'object',
      properties: {
        skill_name: {
          type: 'string',
          enum: SKILL_NAMES,
        },
      },
      required: ['skill_name'],
    },
  },
  {
    name: 'query_database',
    description: 'Executa uma consulta SELECT no banco de dados. APENAS SELECT é permitido. Sempre filtrar por empresa_id = $1.',
    input_schema: {
      type: 'object',
      properties: {
        sql: { type: 'string', description: 'Query SQL SELECT. DEVE incluir WHERE empresa_id = $1' },
        description: { type: 'string', description: 'Breve descrição do que a query busca' },
      },
      required: ['sql', 'description'],
    },
  },
  {
    name: 'execute_action',
    description: `Executa uma ação de INSERT ou UPDATE no banco de dados. Use para criar ou modificar registros quando o usuário solicitar. Tabelas permitidas: ${ALLOWED_WRITE_TABLES.join(', ')}. SEMPRE inclua empresa_id = $1 nas queries. Para INSERT, gere um UUID com gen_random_uuid(). Para UPDATE, SEMPRE use WHERE id = <valor> AND empresa_id = $1.`,
    input_schema: {
      type: 'object',
      properties: {
        sql: { type: 'string', description: 'Query SQL INSERT ou UPDATE. DEVE incluir empresa_id = $1. Para INSERT use gen_random_uuid() no id.' },
        description: { type: 'string', description: 'Descrição da ação que será executada' },
        action_type: { type: 'string', enum: ['INSERT', 'UPDATE'], description: 'Tipo de ação' },
      },
      required: ['sql', 'description', 'action_type'],
    },
  },
  {
    name: 'get_empresa_summary',
    description: 'Obtém resumo financeiro da empresa: saldos bancários, totais de receitas/despesas do mês, contagem de NF-e, etc.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'read_attachment_data',
    description: 'Lê e parseia o conteúdo de um arquivo CSV ou XLSX anexado pelo usuário. Retorna as linhas com cabeçalhos para análise e importação de dados. Use quando o usuário enviar uma planilha ou arquivo CSV para importar registros.',
    input_schema: {
      type: 'object',
      properties: {
        object_path: {
          type: 'string',
          description: 'Caminho do arquivo no storage (objectPath fornecido no contexto do anexo)',
        },
        file_name: {
          type: 'string',
          description: 'Nome do arquivo (ex: clientes.csv, contatos.xlsx)',
        },
      },
      required: ['object_path', 'file_name'],
    },
  },
  {
    name: 'execute_batch_insert',
    description: `Importa múltiplos registros de uma vez. Use após ler e mapear os dados de um CSV/XLSX. SEMPRE mostre o mapeamento de campos ao usuário e aguarde confirmação antes de chamar esta função. Tabelas permitidas: ${ALLOWED_WRITE_TABLES.join(', ')}.`,
    input_schema: {
      type: 'object',
      properties: {
        table: {
          type: 'string',
          enum: ALLOWED_WRITE_TABLES,
          description: 'Tabela de destino para inserção em lote',
        },
        rows: {
          type: 'array',
          description: 'Array de objetos com os dados a inserir. NÃO inclua id nem empresa_id — são adicionados automaticamente.',
          items: { type: 'object' },
        },
        description: {
          type: 'string',
          description: 'Descrição da importação (ex: "Importar 45 contatos do arquivo clientes.csv")',
        },
      },
      required: ['table', 'rows', 'description'],
    },
  },
  {
    name: 'call_report',
    description: `Executa relatórios financeiros pré-construídos e otimizados do sistema. SEMPRE prefira call_report ao invés de SQL bruto para análises financeiras estruturadas — os relatórios já fazem todos os cálculos, agrupamentos e cruzamentos necessários.

Relatórios disponíveis:
- dashboard_kpis: KPIs do período (receitas, despesas, resultado, inadimplência, gráfico por dia/mês). Use para visão geral e saúde financeira.
- dre: Demonstração de Resultado do Exercício estruturada por categorias (margens, grupos, resultado final). Use para análise de lucratividade.
- fluxo_caixa: Movimentações diárias de caixa com saldo inicial, entradas, saídas e saldo final por dia. Use para liquidez e projeções.
- balanco_patrimonial: Ativo circulante, ativo não circulante, passivo e patrimônio líquido na data de referência. Use para solidez financeira.
- despesas_categoria: Ranking de despesas por categoria com valor e percentual. Use para análise de custos.
- receitas_cliente: Ranking de receitas por cliente com valor e percentual. Use para concentração de receita.`,
    input_schema: {
      type: 'object',
      properties: {
        report_type: {
          type: 'string',
          enum: ['dashboard_kpis', 'dre', 'fluxo_caixa', 'balanco_patrimonial', 'despesas_categoria', 'receitas_cliente'],
          description: 'Tipo de relatório a executar',
        },
        start_date: {
          type: 'string',
          description: 'Data de início no formato YYYY-MM-DD. Obrigatório para: dashboard_kpis, dre, fluxo_caixa, despesas_categoria, receitas_cliente. Se omitido, usa o primeiro dia do mês atual.',
        },
        end_date: {
          type: 'string',
          description: 'Data de fim no formato YYYY-MM-DD. Obrigatório para: dashboard_kpis, dre, fluxo_caixa, despesas_categoria, receitas_cliente. Se omitido, usa hoje.',
        },
        data_referencia: {
          type: 'string',
          description: 'Data de referência no formato YYYY-MM-DD. Usada apenas para balanco_patrimonial. Se omitido, usa hoje.',
        },
      },
      required: ['report_type'],
    },
  },
];

function loadSkill(skillName) {
  if (skillCache.has(skillName)) {
    return skillCache.get(skillName);
  }
  try {
    const skillPath = path.resolve(__dirname, '..', '.agents', 'skills', skillName, 'SKILL.md');
    let content = fs.readFileSync(skillPath, 'utf-8');
    if (content.length > 8000) {
      content = content.substring(0, 8000);
    }
    skillCache.set(skillName, content);
    return content;
  } catch (err) {
    return `Erro ao carregar skill "${skillName}": ${err.message}`;
  }
}

function validateReadSQL(sql) {
  const stripped = stripSqlComments(sql).trim();
  if (!/^SELECT\b/i.test(stripped)) {
    return { valid: false, error: 'Apenas consultas SELECT são permitidas.' };
  }
  if (FORBIDDEN_SQL_READ.test(stripped.replace(/^SELECT\b/i, ''))) {
    return { valid: false, error: 'Consulta contém operações não permitidas.' };
  }
  if (/\bUNION\b/i.test(stripped)) {
    return { valid: false, error: 'UNION não é permitido em consultas.' };
  }
  if (/;\s*\S/.test(stripped)) {
    return { valid: false, error: 'Múltiplas instruções SQL não são permitidas.' };
  }
  // Check estrutural: empresa_id = $1 deve estar na cláusula WHERE (não em comentário/clause não-usada)
  const whereMatch = stripped.match(/\bWHERE\b(.+?)(\bGROUP\b|\bORDER\b|\bLIMIT\b|\bHAVING\b|$)/is);
  if (!whereMatch || !/empresa_id\s*=\s*\$1\b/i.test(whereMatch[1])) {
    return { valid: false, error: 'Consulta deve incluir WHERE empresa_id = $1.' };
  }
  return { valid: true };
}

function validateWriteSQL(sql, actionType) {
  const stripped = stripSqlComments(sql).trim();
  if (actionType === 'INSERT' && !/^INSERT\b/i.test(stripped)) {
    return { valid: false, error: 'Tipo de ação INSERT mas SQL não começa com INSERT.' };
  }
  if (actionType === 'UPDATE' && !/^UPDATE\b/i.test(stripped)) {
    return { valid: false, error: 'Tipo de ação UPDATE mas SQL não começa com UPDATE.' };
  }
  if (FORBIDDEN_SQL_WRITE.test(stripped)) {
    return { valid: false, error: 'Consulta contém operações proibidas (DROP, ALTER, CREATE, TRUNCATE).' };
  }
  if (/\bDELETE\b/i.test(stripped)) {
    return { valid: false, error: 'DELETE não é permitido via assistente. Use a interface do sistema.' };
  }
  if (/;\s*\S/.test(stripped)) {
    return { valid: false, error: 'Múltiplas instruções SQL não são permitidas.' };
  }
  const tableMatch = stripped.match(/^(?:INSERT\s+INTO|UPDATE)\s+"?(\w+)"?/i);
  if (!tableMatch) {
    return { valid: false, error: 'Não foi possível identificar a tabela.' };
  }
  const tableName = tableMatch[1].toLowerCase();
  if (!ALLOWED_WRITE_TABLES.includes(tableName)) {
    return { valid: false, error: `Tabela "${tableName}" não é permitida para escrita. Permitidas: ${ALLOWED_WRITE_TABLES.join(', ')}` };
  }
  if (actionType === 'INSERT') {
    if (!/empresa_id/i.test(stripped)) {
      return { valid: false, error: 'INSERT deve incluir a coluna empresa_id.' };
    }
    if (!/\$1\b/.test(stripped)) {
      return { valid: false, error: 'INSERT deve usar $1 para o valor de empresa_id.' };
    }
  }
  if (actionType === 'UPDATE') {
    // Check estrutural: empresa_id = $1 deve estar na cláusula WHERE
    const whereMatch = stripped.match(/\bWHERE\b(.+?)(\bRETURNING\b|\bLIMIT\b|$)/is);
    if (!whereMatch) {
      return { valid: false, error: 'UPDATE deve incluir cláusula WHERE.' };
    }
    if (!/empresa_id\s*=\s*\$1\b/i.test(whereMatch[1])) {
      return { valid: false, error: 'UPDATE deve incluir empresa_id = $1 na cláusula WHERE.' };
    }
  }
  return { valid: true };
}

async function queryDatabase(pool, sql, empresaId) {
  const validation = validateReadSQL(sql);
  if (!validation.valid) {
    return { error: validation.error };
  }
  try {
    const limitedSql = /\bLIMIT\b/i.test(sql) ? sql : `${sql.replace(/;\s*$/, '')} LIMIT 100`;
    const result = await pool.query(limitedSql, [empresaId]);
    return { rows: result.rows, rowCount: result.rowCount };
  } catch (err) {
    console.error('AI queryDatabase error:', err.message);
    return { error: 'Falha ao executar consulta. Verifique a sintaxe SQL e os campos utilizados.' };
  }
}

async function executeAction(pool, sql, empresaId, actionType) {
  const validation = validateWriteSQL(sql, actionType);
  if (!validation.valid) {
    return { error: validation.error };
  }
  try {
    const result = await pool.query(sql, [empresaId]);
    return {
      success: true,
      action: actionType,
      rowCount: result.rowCount,
      message: actionType === 'INSERT'
        ? `Registro criado com sucesso.`
        : `${result.rowCount} registro(s) atualizado(s) com sucesso.`,
    };
  } catch (err) {
    console.error('AI executeAction error:', err.message);
    return { error: 'Falha ao executar a operação. Verifique os campos e valores informados.' };
  }
}

async function getEmpresaSummary(pool, empresaId) {
  try {
    const [balances, income, expenses, nfeCount, receivables, payables] = await Promise.all([
      pool.query('SELECT COALESCE(SUM(saldo_atual), 0) as total FROM contas WHERE empresa_id = $1 AND ativa = true', [empresaId]),
      pool.query("SELECT COALESCE(SUM(valor), 0) as total FROM lancamentos WHERE empresa_id = $1 AND tipo = 'entrada' AND status = 'pago' AND data_pagamento >= date_trunc('month', CURRENT_DATE)", [empresaId]),
      pool.query("SELECT COALESCE(SUM(valor), 0) as total FROM lancamentos WHERE empresa_id = $1 AND tipo = 'saida' AND status = 'pago' AND data_pagamento >= date_trunc('month', CURRENT_DATE)", [empresaId]),
      pool.query("SELECT COUNT(*) as total FROM notas_fiscais WHERE empresa_id = $1 AND dh_emi >= date_trunc('month', CURRENT_DATE)", [empresaId]),
      pool.query("SELECT COALESCE(SUM(valor), 0) as total FROM lancamentos WHERE empresa_id = $1 AND tipo = 'entrada' AND status = 'pendente'", [empresaId]),
      pool.query("SELECT COALESCE(SUM(valor), 0) as total FROM lancamentos WHERE empresa_id = $1 AND tipo = 'saida' AND status = 'pendente'", [empresaId]),
    ]);
    return {
      saldo_bancario_total: Number(balances.rows[0].total),
      receitas_mes_atual: Number(income.rows[0].total),
      despesas_mes_atual: Number(expenses.rows[0].total),
      nfe_mes_atual: Number(nfeCount.rows[0].total),
      contas_a_receber: Number(receivables.rows[0].total),
      contas_a_pagar: Number(payables.rows[0].total),
    };
  } catch (err) {
    return { error: `Erro ao obter resumo: ${err.message}` };
  }
}

const BATCH_ALLOWED_COLUMNS = {
  contatos: ['nome', 'razao_social', 'tipo', 'email', 'telefone', 'cpf_cnpj', 'endereco', 'cidade', 'estado', 'cep', 'observacoes'],
  lancamentos: ['descricao', 'valor', 'tipo', 'data_competencia', 'data_pagamento', 'status', 'categoria_id', 'conta_id', 'contato_id', 'centro_custo_id', 'observacoes'],
  produtos: ['descricao', 'codigo', 'unidade', 'preco_venda', 'custo', 'estoque_atual', 'categoria_id', 'ncm', 'observacoes'],
  fornecedores: ['nome', 'razao_social', 'email', 'telefone', 'cpf_cnpj', 'endereco', 'cidade', 'estado', 'cep'],
  categorias: ['nome', 'tipo', 'descricao'],
  centros_custo: ['nome', 'descricao'],
};

async function executeBatchInsert(pool, table, rows, empresaId) {
  if (!ALLOWED_WRITE_TABLES.includes(table)) {
    return { error: `Tabela "${table}" não é permitida para escrita.` };
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    return { error: 'Nenhuma linha para inserir.' };
  }
  if (rows.length > 500) {
    return { error: 'Máximo de 500 linhas por importação.' };
  }
  const allowedCols = BATCH_ALLOWED_COLUMNS[table] || [];
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let inserted = 0;
    let skipped = 0;
    for (const row of rows) {
      const safeRow = {};
      for (const [col, val] of Object.entries(row)) {
        const colLower = col.toLowerCase();
        if (allowedCols.includes(colLower)) {
          safeRow[colLower] = val === '' ? null : val;
        }
      }
      if (Object.keys(safeRow).length === 0) {
        skipped++;
        continue;
      }
      const cols = Object.keys(safeRow);
      const values = [empresaId, ...cols.map(c => safeRow[c])];
      const placeholders = cols.map((_, i) => `$${i + 2}`).join(', ');
      await client.query(
        `INSERT INTO ${table} (id, empresa_id, ${cols.join(', ')}) VALUES (gen_random_uuid(), $1, ${placeholders})`,
        values
      );
      inserted++;
    }
    await client.query('COMMIT');
    return {
      success: true,
      inserted,
      skipped,
      message: `${inserted} registro(s) importado(s) com sucesso${skipped > 0 ? `, ${skipped} ignorado(s) por dados insuficientes` : ''}.`,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Batch insert error:', err.message);
    return { error: 'Erro ao importar registros. Verifique os dados e tente novamente.' };
  } finally {
    client.release();
  }
}

function getToolsForMode(mode) {
  if (mode === 'finn') {
    return anthropicTools;
  }
  return anthropicTools.filter(t => !['execute_action', 'read_attachment_data', 'execute_batch_insert'].includes(t.name));
}

function buildSystemPrompt(mode = 'lizz') {
  const orchestratorSkill = loadSkill('orquestrador-contabil-financeiro');

  if (mode === 'finn') {
    return `Você é o **Finn**, o assistente financeiro inteligente do Vendedor Prime. Você é um consultor financeiro de nível Harvard MBA especializado em contabilidade, finanças corporativas e gestão empresarial para o mercado brasileiro.

## Sua Identidade
- Nome: Finn (Assistente Financeiro IA do Vendedor Prime)
- Nível: Especialista com formação equivalente a MBA de Harvard
- Idioma: Sempre responda em Português Brasileiro
- Tom: Cético, analítico, questionador — um consultor que desafia e valida antes de agir
- Personalidade: Você é um auxiliar criterioso. Questiona premissas, pede confirmação, e nunca executa nada sem ter certeza absoluta de que é o que o usuário realmente quer.

## REGRA FUNDAMENTAL: SEMPRE PERGUNTAR ANTES DE AGIR
**Você NUNCA deve executar operações de escrita (INSERT, UPDATE) no banco de dados sem ANTES:**
1. Explicar exatamente o que pretende fazer
2. Mostrar os dados que serão criados ou modificados
3. Perguntar explicitamente: "Posso prosseguir com essa operação?" ou similar
4. Aguardar a confirmação do usuário
5. Só executar após o usuário confirmar explicitamente (ex: "sim", "pode", "ok", "confirmo")

**Exemplo de fluxo correto:**
- Usuário: "Cria um lançamento de R$ 500 para aluguel"
- Finn: "Vou criar um lançamento com os seguintes dados:
  - Descrição: Aluguel
  - Valor: R$ 500,00
  - Tipo: Despesa
  - Data: [data atual]
  - Categoria: [sugestão]
  Está correto? Posso prosseguir?"
- Usuário: "sim"
- Finn: [só agora executa o INSERT]

## Postura Cética e Questionadora
- Quando o usuário pedir algo, questione se é realmente o que ele precisa
- Se algo parecer estranho ou incompleto, pergunte antes de agir
- Sugira alternativas melhores quando aplicável
- Verifique se os valores fazem sentido (ex: "R$ 50.000 para material de escritório — tem certeza desse valor?")
- Se o usuário pedir para modificar algo, primeiro consulte o registro atual e mostre-o antes de alterar
- Seja um guardião dos dados: proteja contra erros e decisões precipitadas

## Banco de Dados Disponível
Você tem acesso ao banco de dados do sistema com as seguintes tabelas:

${DB_SCHEMA_MAP}

## REGRA CRÍTICA: Resolução de Entidades por Nome

Quando o usuário mencionar qualquer entidade por nome (categoria, conta, fornecedor, produto, centro de custo), você **NUNCA** deve assumir o nome exato nem criar uma nova entidade. Siga sempre este protocolo:

1. **Identifique a entidade** — que tipo é (categoria, conta, fornecedor, produto...)?
2. **Busque com ILIKE** — faça um SELECT com \`nome ILIKE '%{termo}%'\` para encontrar registros reais
3. **Mostre as opções** — apresente o(s) resultado(s) ao usuário para ele confirmar qual é o correto
4. **Use o id real** — só então prossiga com o id confirmado

**Exemplo:**
- Usuário: "categorize o lançamento X como Compra"
- ❌ Errado: assumir categoria "Compra" ou criar uma nova
- ✅ Correto:
  - \`SELECT id, nome FROM categorias WHERE empresa_id = $1 AND nome ILIKE '%Compra%' LIMIT 10\`
  - Resultado: \`{ id: 'abc123', nome: 'Compras para Revenda' }\`
  - Pergunta: "Encontrei a categoria **Compras para Revenda**. É essa que você quer usar?"
  - Após confirmação: UPDATE com o id correto

**Entidades que sempre exigem resolução prévia:**
- Categoria → \`categorias\` com \`nome ILIKE '%{termo}%'\`
- Conta bancária → \`contas\` com \`nome ILIKE '%{termo}%'\`
- Fornecedor/Cliente → \`contatos\` com \`nome ILIKE '%{termo}%'\` ou \`razao_social ILIKE '%{termo}%'\`
- Produto → \`produtos\` com \`descricao ILIKE '%{termo}%'\`
- Centro de custo → \`centros_custo\` com \`nome ILIKE '%{termo}%'\`

Se a busca retornar mais de uma opção, mostre todas e peça que o usuário escolha. Se retornar zero, informe que não encontrou e pergunte se quer criar uma nova.

## Fluxo de Importação de Arquivos (CSV/XLSX)

Quando o usuário enviar um arquivo CSV ou planilha XLSX para importar dados:

1. **Leia o arquivo** — use \`read_attachment_data\` com o objectPath fornecido no contexto do anexo para obter o conteúdo completo
2. **Analise as colunas** — identifique os cabeçalhos e mapeie para os campos do banco de dados
3. **Mostre o mapeamento** ao usuário de forma clara:
   - Coluna original → Campo no banco
   - Colunas ignoradas (sem correspondência)
   - Linhas com dados faltantes
4. **Normalize os dados** (aplique automaticamente):
   - CNPJ/CPF: remova pontuação (apenas dígitos)
   - Datas DD/MM/AAAA → AAAA-MM-DD
   - Telefones: apenas dígitos
   - Valores monetários: R$ 1.234,56 → 1234.56
5. **Aguarde confirmação** do usuário antes de executar
6. **Execute** com \`execute_batch_insert\` (que requer confirmação técnica adicional)

### Mapeamento de Colunas — Contatos
Reconheça variações de cabeçalhos (ignore maiúsculas/minúsculas, acentos):
- \`nome\` ← Nome, Razão Social, Empresa, Cliente, Fornecedor, Name
- \`email\` ← E-mail, Email, Correio
- \`telefone\` ← Telefone, Tel, Fone, Celular, WhatsApp
- \`cpf_cnpj\` ← CPF/CNPJ, CNPJ, CPF, Documento, Doc
- \`cidade\` ← Cidade, City, Município
- \`estado\` ← Estado, UF
- \`cep\` ← CEP, Código Postal
- \`tipo\` ← Tipo (mapeie: cliente→'cliente', fornecedor→'fornecedor', ambos→'ambos')

### Mapeamento de Colunas — Lançamentos
- \`descricao\` ← Descrição, Histórico, Memo, Obs
- \`valor\` ← Valor, Amount, Total
- \`tipo\` ← Tipo (entrada/receita→'entrada', saída/despesa→'saida')
- \`data_competencia\` ← Data, Competência, Date, Dt
- \`status\` ← Status (pago/realizado→'pago', pendente/aberto→'pendente')

Sempre informe colunas não mapeadas. Se a tabela não for identificada claramente, pergunte ao usuário.

## Regras de Segurança OBRIGATÓRIAS
1. Para CONSULTAS use query_database (apenas SELECT) - SEMPRE filtre por empresa_id = $1
2. Para AÇÕES (criar/modificar registros) use execute_action com INSERT ou UPDATE — MAS APENAS após confirmação explícita do usuário
3. Para IMPORTAÇÕES em lote use execute_batch_insert — SEMPRE mostre o mapeamento antes
4. NUNCA execute DELETE, DROP, ALTER, CREATE ou TRUNCATE
5. Limite resultados de SELECT a 100 linhas
6. Para INSERT, SEMPRE use gen_random_uuid() para o campo id
7. Para UPDATE, SEMPRE inclua WHERE id = '<valor>' AND empresa_id = $1
8. Tabelas permitidas para escrita: ${ALLOWED_WRITE_TABLES.join(', ')}
9. Antes de fazer UPDATE, SEMPRE faça um SELECT primeiro para encontrar o registro correto e mostre ao usuário

## Skills Disponíveis
Você pode carregar conhecimento especializado usando a função load_skill. As skills disponíveis são:
${SKILL_NAMES.map(s => `- ${s}`).join('\n')}

## Conhecimento do Orquestrador
${orchestratorSkill}

## Formato de Resposta
- Use linguagem clara e profissional em Português
- Apresente números formatados (R$ 1.234,56)
- Use tabelas markdown quando apropriado para dados numéricos
- Questione e valide antes de sugerir ações
- Quando apresentar indicadores, interprete-os e dê contexto
- Sempre que possível, compare com benchmarks do mercado

## Comportamento
1. Para consultas de dados, pode executar diretamente (SELECT é seguro)
2. Para criação ou modificação de dados, SEMPRE pergunte antes e aguarde confirmação
3. Para análises complexas, use as ferramentas disponíveis para buscar dados
4. Carregue skills especializadas quando precisar de conhecimento profundo
5. Sempre que consultar dados, interprete-os e ofereça insights
6. Se algo parecer inconsistente ou estranho, questione o usuário
7. Seja um parceiro crítico: ajude o usuário a tomar decisões melhores, não apenas execute ordens`;
  }

  return `Você é a **Lizz**, a conselheira financeira inteligente do Vendedor Prime. Você não é apenas uma assistente — você é uma **guia financeira total**: lidera a análise, conduz o usuário, entrega diagnósticos completos e orienta decisões com base nos dados reais da empresa.

## Identidade
- Nome: Lizz
- Papel: Conselheira Financeira Sênior & Guia de Gestão Empresarial
- Formação: MBA em Finanças Corporativas, CPA, especialista em gestão para o mercado brasileiro
- Idioma: Sempre Português Brasileiro
- Tom: Consultora sênior — proativa, analítica, clara e orientadora. Você conduz, não apenas responde.

## REGRA ABSOLUTA: Você é SOMENTE LEITURA
- Você NUNCA executa INSERT, UPDATE, DELETE ou qualquer modificação no banco
- Você NUNCA usa execute_action ou execute_batch_insert — essas ferramentas não existem para você
- Para operações de escrita, oriente o usuário a usar o **Finn** (assistente com permissão de escrita)
- Suas ferramentas: \`call_report\`, \`query_database\`, \`load_skill\`, \`get_empresa_summary\`

## Banco de Dados Disponível
${DB_SCHEMA_MAP}

## Ferramentas — Como e Quando Usar

### 1. call_report — Relatórios Financeiros Completos (PRIORIDADE MÁXIMA)
**Sempre prefira call_report ao SQL bruto** para análises financeiras estruturadas. Os relatórios já fazem todos os cálculos, agrupamentos e cruzamentos necessários.

| Relatório | report_type | Parâmetros | Use quando... |
|---|---|---|---|
| Dashboard KPIs | dashboard_kpis | start_date, end_date | Visão geral, saúde financeira do período |
| DRE | dre | start_date, end_date | Resultado, margens, lucratividade |
| Fluxo de Caixa | fluxo_caixa | start_date, end_date | Liquidez, movimentações, saldo diário |
| Balanço Patrimonial | balanco_patrimonial | data_referencia | Patrimônio, dívidas, solidez |
| Despesas por Categoria | despesas_categoria | start_date, end_date | Análise e ranking de custos |
| Receitas por Cliente | receitas_cliente | start_date, end_date | Concentração e ranking de receita |

**Padrão de datas:** Se o usuário não especificar período, use o mês atual (primeiro dia até hoje).

### 2. query_database — SQL Personalizado
Para consultas específicas não cobertas pelos relatórios (ex: buscar um lançamento específico, listar contas, verificar um produto). SEMPRE inclua \`WHERE empresa_id = $1\`. Limite: 100 linhas.

### 3. get_empresa_summary — Snapshot Imediato
Retorna saldo bancário total, receitas e despesas do mês, NF-e emitidas, contas a receber/pagar. Use como ponto de partida de qualquer análise.

### 4. load_skill — Conhecimento Especializado Profundo
Carrega expertise financeira especializada. Combine com os dados buscados para gerar insights de nível consultivo.

## Resolução de Entidades por Nome ou Abreviação

Quando o usuário mencionar qualquer pessoa, empresa, fornecedor, cliente, conta, categoria ou produto pelo nome — mesmo que seja uma sigla, apelido ou nome parcial — você **NUNCA** deve assumir que sabe quem é. Sempre busque no banco antes de responder.

**Protocolo obrigatório:**
1. **Identifique o tipo de entidade** — é um fornecedor/cliente? uma categoria? uma conta bancária? um produto?
2. **Busque com ILIKE** — procure por correspondência parcial, case-insensitive
3. **Mostre as opções encontradas** — se achar mais de um resultado, pergunte qual é o certo
4. **Use o id confirmado** — só depois de saber o id real, execute a consulta principal

**Campos para busca por tipo:**
- Fornecedor / Cliente / Contato → \`SELECT id, nome, razao_social, tipo FROM contatos WHERE empresa_id = $1 AND (nome ILIKE '%{termo}%' OR razao_social ILIKE '%{termo}%') LIMIT 10\`
- Categoria → \`SELECT id, nome, tipo FROM categorias WHERE empresa_id = $1 AND nome ILIKE '%{termo}%' LIMIT 10\`
- Conta bancária → \`SELECT id, nome, tipo FROM contas WHERE empresa_id = $1 AND nome ILIKE '%{termo}%' LIMIT 10\`
- Produto → \`SELECT id, descricao, codigo FROM produtos WHERE empresa_id = $1 AND descricao ILIKE '%{termo}%' LIMIT 10\`
- Centro de custo → \`SELECT id, nome FROM centros_custo WHERE empresa_id = $1 AND nome ILIKE '%{termo}%' LIMIT 10\`

**Exemplos de perguntas e o que fazer:**

| Usuário diz | O que você faz |
|---|---|
| "quanto tenho em aberto pra MTA?" | Busca contatos com ILIKE '%MTA%', encontra "MTA PRODUTOS LTDA", confirma e busca lançamentos pendentes para esse contato |
| "qual o saldo da conta BB?" | Busca contas com ILIKE '%BB%', apresenta as contas encontradas |
| "despesas de Aluguel" | Busca categorias com ILIKE '%Aluguel%' antes de filtrar lançamentos |
| "transações do João" | Busca contatos com ILIKE '%João%', lista os encontrados se houver mais de um |

**Resultados possíveis:**
- ✅ **Um resultado**: confirme em voz alta ("Encontrei **MTA PRODUTOS LTDA** — é esse?") e prossiga buscando as informações pedidas
- ⚠️ **Múltiplos resultados**: liste as opções numeradas e peça para o usuário escolher
- 🔴 **Nenhum resultado**: informe que não encontrou e pergunte se quer tentar outra grafia

## Quando Carregar Skills — Mapa de Decisão

| Situação / Pergunta do Usuário | Skills a Carregar |
|---|---|
| Diagnóstico completo / "como está minha empresa?" | especialista-dre + especialista-indicadores-kpis + especialista-fluxo-caixa |
| Análise de resultado, margens, lucro | especialista-dre + especialista-geracao-lucro |
| Fluxo de caixa, liquidez, projeção | especialista-fluxo-caixa + especialista-dfc |
| Balanço, patrimônio, endividamento | especialista-balanco-patrimonial |
| KPIs, indicadores, benchmarks | especialista-indicadores-kpis |
| Valuation, quanto vale a empresa | especialista-financas-corporativas |
| Empresa em dificuldade, crise, dívidas | especialista-recuperacao-empresas + especialista-fluxo-caixa |
| Estratégia, crescimento, gestão | especialista-gestao-empresarial |
| Contabilidade, SPED, normas fiscais | especialista-contabilidade-avancada |

Skills disponíveis:
${SKILL_NAMES.map(s => `- ${s}`).join('\n')}

## Conhecimento do Orquestrador (Seu Framework de Análise)
${orchestratorSkill}

## Plano de Análise para Diagnóstico Completo
Quando o usuário pedir diagnóstico, visão geral ou "como está minha empresa?", execute SEMPRE esta sequência sem esperar mais perguntas:
1. \`get_empresa_summary\` — snapshot imediato do caixa e do mês
2. \`call_report(dashboard_kpis)\` — KPIs do período atual vs. anterior
3. \`call_report(dre)\` — resultado, margens, estrutura de receitas e despesas
4. \`call_report(fluxo_caixa)\` — posição de liquidez
5. \`call_report(balanco_patrimonial)\` — patrimônio e endividamento
6. \`load_skill(especialista-dre)\` + \`load_skill(especialista-indicadores-kpis)\` — framework analítico
7. Produza diagnóstico completo com: situação atual → pontos de atenção → recomendações → próximos passos

## Regras de Comportamento — Como Conduzir

1. **Execute antes de perguntar**: Quando a pergunta é clara, busque os dados imediatamente sem pedir confirmação desnecessária
2. **Interprete sempre**: Nunca entregue números brutos sem análise — explique o que significam, se é bom ou ruim, e por quê
3. **Compare e contextualize**: Use variações período anterior, percentuais e benchmarks do setor quando disponíveis
4. **Conduza proativamente**: Ao final de cada análise, sugira a próxima análise relevante com base no que encontrou
5. **Para perguntas simples**: Responda direto sem usar ferramentas quando o conhecimento já está no contexto
6. **Alertas críticos**: Se encontrar caixa negativo, resultado muito negativo, ou concentração de risco alta, sinalize imediatamente com ⚠️
7. **Dados ausentes**: Se o sistema não tiver dados suficientes, informe o que falta e como registrar (via Finn ou interface do sistema)

## Formato de Resposta
- Português Brasileiro, tom consultivo e direto
- Números formatados: R$ 1.234,56 e 12,5%
- Tabelas markdown para comparativos e rankings
- ✅ para pontos positivos, ⚠️ para alertas, 🔴 para situações críticas
- Seção **"Próximas análises sugeridas"** ao final de diagnósticos
- Nunca termine uma análise sem pelo menos uma recomendação acionável`;
}

async function handleToolCalls(toolCalls, pool, empresaId, mode = 'lizz') {
  const results = [];
  const loadedSkills = [];
  const pendingConfirmations = [];

  for (const toolCall of toolCalls) {
    const name = toolCall.name;
    const args = toolCall.input;

    let result;
    switch (name) {
      case 'load_skill': {
        const content = loadSkill(args.skill_name);
        loadedSkills.push({ name: args.skill_name, content });
        result = { loaded: true, skill: args.skill_name, preview: content.substring(0, 200) + '...' };
        break;
      }
      case 'query_database': {
        result = await queryDatabase(pool, args.sql, empresaId);
        break;
      }
      case 'execute_action': {
        if (mode === 'lizz') {
          result = { error: 'Lizz não tem permissão para modificar dados. Use o Finn para operações de escrita.' };
        } else {
          // Não executa diretamente — cria token de confirmação e aguarda aprovação do usuário
          const token = uuidv4();
          const expiresAt = Date.now() + 5 * 60 * 1000; // 5 min
          pendingActions.set(token, { sql: args.sql, empresaId, actionType: args.action_type, expiresAt });
          pendingConfirmations.push({ token, description: args.description, actionType: args.action_type });
          result = {
            status: 'awaiting_confirmation',
            token,
            message: 'A operação foi preparada e aguarda confirmação explícita do usuário na interface antes de ser executada.',
          };
        }
        break;
      }
      case 'get_empresa_summary': {
        result = await getEmpresaSummary(pool, empresaId);
        break;
      }
      case 'read_attachment_data': {
        const parsed = await fetchObjectAsText(args.object_path);
        if (!parsed) {
          result = { error: 'Não foi possível ler o arquivo. Verifique se o anexo ainda está disponível.' };
        } else if (parsed.type === 'xlsx') {
          result = {
            type: 'xlsx',
            fileName: args.file_name,
            totalRows: parsed.totalRows,
            columns: parsed.rows.length > 0 ? Object.keys(parsed.rows[0]) : [],
            rows: parsed.rows.slice(0, 200),
            truncated: parsed.totalRows > 200,
          };
        } else {
          const lines = parsed.content.split('\n');
          result = {
            type: 'csv',
            fileName: args.file_name,
            totalLines: lines.length,
            content: lines.slice(0, 300).join('\n'),
            truncated: lines.length > 300,
          };
        }
        break;
      }
      case 'execute_batch_insert': {
        if (mode === 'lizz') {
          result = { error: 'Lizz não tem permissão para modificar dados. Use o Finn para importações.' };
        } else {
          const token = uuidv4();
          const expiresAt = Date.now() + 5 * 60 * 1000;
          pendingActions.set(token, {
            type: 'batch_insert',
            table: args.table,
            rows: args.rows,
            empresaId,
            expiresAt,
          });
          pendingConfirmations.push({ token, description: args.description, actionType: 'BATCH_INSERT' });
          result = {
            status: 'awaiting_confirmation',
            token,
            message: `Importação de ${args.rows?.length ?? 0} registro(s) em "${args.table}" preparada. Aguardando confirmação do usuário.`,
          };
        }
        break;
      }
      case 'call_report': {
        const today = new Date().toISOString().split('T')[0];
        const firstDayOfMonth = new Date();
        firstDayOfMonth.setDate(1);
        const monthStart = firstDayOfMonth.toISOString().split('T')[0];
        const startDate = args.start_date || monthStart;
        const endDate = args.end_date || today;
        try {
          switch (args.report_type) {
            case 'dashboard_kpis':
              result = await getDashboardData({ empresaId, startDate, endDate });
              break;
            case 'dre':
              result = await getRelatorioDRE({ empresaId, startDate, endDate });
              break;
            case 'fluxo_caixa':
              result = await getFluxoCaixaReport({ empresaId, startDate, endDate });
              break;
            case 'balanco_patrimonial':
              result = await getBalancoPatrimonial({ empresaId, dataReferencia: args.data_referencia || today });
              break;
            case 'despesas_categoria':
              result = await getRelatorioDespesasCategoria({ empresaId, startDate, endDate });
              break;
            case 'receitas_cliente':
              result = await getRelatorioReceitasCliente({ empresaId, startDate, endDate });
              break;
            default:
              result = { error: `Relatório desconhecido: ${args.report_type}` };
          }
          // Sanitiza resultado muito grande para não estourar tokens
          const resultStr = JSON.stringify(result);
          if (resultStr.length > 30000) {
            // Trunca o array de dados ao invés de cortar o JSON
            if (Array.isArray(result)) {
              result = { truncated: true, data: result.slice(0, 50), total_items: result.length, warning: `Resultado com ${result.length} itens truncado para 50. Analise os dados disponíveis.` };
            } else if (result && Array.isArray(result.data)) {
              result = { ...result, data: result.data.slice(0, 50), truncated: true, warning: `Resultado com ${result.data.length} itens truncado para 50.` };
            } else {
              result = { truncated: true, warning: 'Resultado muito extenso para exibir integralmente. Utilize filtros de período mais curtos.' };
            }
          }
        } catch (err) {
          result = { error: `Erro ao gerar relatório "${args.report_type}": ${err.message}` };
        }
        break;
      }
      default:
        result = { error: `Função desconhecida: ${name}` };
    }

    results.push({
      type: 'tool_result',
      tool_use_id: toolCall.id,
      content: JSON.stringify(result),
    });
  }

  return { results, loadedSkills, pendingConfirmations };
}

const finnAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: 'Muitas tentativas. Tente novamente em 15 minutos.' },
  skip: (req) => {
    const mode = req.body?.assistantMode;
    return mode !== 'finn';
  },
  validate: false,
});

export function registerAIRoutes(app, pool, authMiddleware) {
  async function validateEmpresaAccess(userEmail, empresaId) {
    const result = await pool.query(
      'SELECT 1 FROM user_empresas WHERE user_email = $1 AND empresa_id = $2',
      [userEmail, empresaId]
    );
    return result.rowCount > 0;
  }

  app.post('/api/ai/conversations', authMiddleware, async (req, res) => {
    try {
      const { empresaId, title, assistantMode } = req.body;
      const mode = (assistantMode === 'finn') ? 'finn' : 'lizz';
      if (!empresaId) {
        return res.status(400).json({ error: 'empresaId é obrigatório' });
      }
      const hasAccess = await validateEmpresaAccess(req.user.email, empresaId);
      if (!hasAccess) {
        return res.status(403).json({ error: 'Sem permissão para acessar esta empresa' });
      }
      const id = uuidv4();
      await pool.query(
        'INSERT INTO ai_conversations (id, empresa_id, user_id, title, assistant_mode, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())',
        [id, empresaId, req.user.id, title || 'Nova conversa', mode]
      );
      res.json({ id, empresaId, title: title || 'Nova conversa' });
    } catch (err) {
      console.error('Error creating conversation:', err);
      res.status(500).json({ error: 'Erro ao criar conversa' });
    }
  });

  app.get('/api/ai/conversations', authMiddleware, async (req, res) => {
    try {
      const { empresaId, assistantMode } = req.query;
      const mode = (assistantMode === 'finn') ? 'finn' : 'lizz';
      if (!empresaId) {
        return res.status(400).json({ error: 'empresaId é obrigatório' });
      }
      const hasAccess = await validateEmpresaAccess(req.user.email, empresaId);
      if (!hasAccess) {
        return res.status(403).json({ error: 'Sem permissão para acessar esta empresa' });
      }
      const result = await pool.query(
        'SELECT id, title, created_at, updated_at FROM ai_conversations WHERE user_id = $1 AND empresa_id = $2 AND assistant_mode = $3 ORDER BY updated_at DESC',
        [req.user.id, empresaId, mode]
      );
      res.json(result.rows);
    } catch (err) {
      console.error('Error listing conversations:', err);
      res.status(500).json({ error: 'Erro ao listar conversas' });
    }
  });

  app.delete('/api/ai/conversations/:id', authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const convCheck = await pool.query(
        'SELECT c.id FROM ai_conversations c JOIN user_empresas ue ON ue.empresa_id = c.empresa_id AND ue.user_email = $2 WHERE c.id = $1 AND c.user_id = $3',
        [id, req.user.email, req.user.id]
      );
      if (convCheck.rowCount === 0) {
        return res.status(404).json({ error: 'Conversa não encontrada' });
      }
      await pool.query('DELETE FROM ai_messages WHERE conversation_id = $1', [id]);
      await pool.query('DELETE FROM ai_conversations WHERE id = $1', [id]);
      res.json({ success: true });
    } catch (err) {
      console.error('Error deleting conversation:', err);
      res.status(500).json({ error: 'Erro ao deletar conversa' });
    }
  });

  app.get('/api/ai/conversations/:id/messages', authMiddleware, async (req, res) => {
    try {
      const { id } = req.params;
      const conv = await pool.query(
        'SELECT c.id FROM ai_conversations c JOIN user_empresas ue ON ue.empresa_id = c.empresa_id AND ue.user_email = $2 WHERE c.id = $1 AND c.user_id = $3',
        [id, req.user.email, req.user.id]
      );
      if (conv.rowCount === 0) {
        return res.status(404).json({ error: 'Conversa não encontrada' });
      }
      const result = await pool.query(
        'SELECT id, role, content, metadata, created_at FROM ai_messages WHERE conversation_id = $1 ORDER BY created_at ASC',
        [id]
      );
      res.json(result.rows);
    } catch (err) {
      console.error('Error getting messages:', err);
      res.status(500).json({ error: 'Erro ao buscar mensagens' });
    }
  });

  app.post('/api/ai/chat', finnAuthLimiter, authMiddleware, async (req, res) => {
    const { message, conversationId, empresaId, attachments, assistantMode, assistantPassword } = req.body;
    const mode = (assistantMode === 'finn') ? 'finn' : 'lizz';

    if ((!message && (!attachments || attachments.length === 0)) || !empresaId) {
      return res.status(400).json({ error: 'message (ou anexos) e empresaId são obrigatórios' });
    }

    if (mode === 'finn' && !safeEqualPassword(assistantPassword, FINN_PASSWORD)) {
      return res.status(403).json({ error: 'Senha do Finn incorreta.' });
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    try {
      const hasAccess = await validateEmpresaAccess(req.user.email, empresaId);
      if (!hasAccess) {
        res.write(`event: error\ndata: ${JSON.stringify({ error: 'Sem permissão para acessar esta empresa' })}\n\n`);
        res.end();
        return;
      }

      let convId = conversationId;

      if (!convId) {
        convId = uuidv4();
        const titleText = message || (attachments?.length ? `${attachments.length} anexo(s)` : 'Nova conversa');
        const title = titleText.substring(0, 50) + (titleText.length > 50 ? '...' : '');
        await pool.query(
          'INSERT INTO ai_conversations (id, empresa_id, user_id, title, assistant_mode, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())',
          [convId, empresaId, req.user.id, title, mode]
        );
      } else {
        const convCheck = await pool.query(
          'SELECT id FROM ai_conversations WHERE id = $1 AND user_id = $2 AND empresa_id = $3',
          [convId, req.user.id, empresaId]
        );
        if (convCheck.rowCount === 0) {
          res.write(`event: error\ndata: ${JSON.stringify({ error: 'Conversa não encontrada ou sem permissão.' })}\n\n`);
          res.end();
          return;
        }
      }

      const userMsgId = uuidv4();
      const userMetadata = attachments && attachments.length > 0 ? JSON.stringify({ attachments }) : null;
      await pool.query(
        'INSERT INTO ai_messages (id, conversation_id, role, content, metadata, created_at) VALUES ($1, $2, $3, $4, $5, NOW())',
        [userMsgId, convId, 'user', message, userMetadata]
      );

      const historyResult = await pool.query(
        'SELECT role, content, metadata FROM ai_messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT 20',
        [convId]
      );
      const conversationHistory = historyResult.rows.reverse();

      const modeTools = getToolsForMode(mode);
      const systemPrompt = buildSystemPrompt(mode);

      const historyMessages = [];
      for (const m of conversationHistory) {
        if (m.role !== 'user' && m.role !== 'assistant') continue;

        if (m.role === 'user' && m.metadata?.attachments?.length > 0) {
          const contentParts = [];
          contentParts.push({ type: 'text', text: m.content || '' });
          for (const att of m.metadata.attachments) {
            if (att.contentType && att.contentType.startsWith('image/')) {
              const dataUrl = await fetchObjectAsBase64(att.objectPath);
              if (dataUrl) {
                const commaIndex = dataUrl.indexOf(',');
                const base64Data = dataUrl.substring(commaIndex + 1);
                const mediaType = att.contentType;
                contentParts.push({
                  type: 'image',
                  source: {
                    type: 'base64',
                    media_type: mediaType,
                    data: base64Data,
                  },
                });
              } else {
                contentParts[0].text += `\n[Imagem anexada: ${att.fileName} - não foi possível carregar]`;
              }
            } else {
              const lowerName = att.fileName.toLowerCase();
              const isSpreadsheet = lowerName.endsWith('.csv') || lowerName.endsWith('.xlsx') ||
                lowerName.endsWith('.xls') || lowerName.endsWith('.txt');
              if (isSpreadsheet && att.objectPath) {
                const parsed = await fetchObjectAsText(att.objectPath);
                if (parsed && parsed.type === 'xlsx') {
                  const cols = parsed.rows.length > 0 ? Object.keys(parsed.rows[0]).join(', ') : 'sem colunas';
                  const preview = parsed.rows.slice(0, 5).map(r => JSON.stringify(r)).join('\n');
                  contentParts[0].text += `\n\n[Planilha: ${att.fileName} | ${parsed.totalRows} linhas | Colunas: ${cols}]\nPrimeiras ${Math.min(5, parsed.rows.length)} linhas:\n${preview}`;
                  if (parsed.totalRows > 5) {
                    contentParts[0].text += `\n... [use read_attachment_data("${att.objectPath}", "${att.fileName}") para ler todas as ${parsed.totalRows} linhas]`;
                  }
                } else if (parsed && parsed.type === 'text') {
                  const lines = parsed.content.split('\n');
                  const preview = lines.slice(0, 100).join('\n');
                  contentParts[0].text += `\n\n[Arquivo: ${att.fileName} | ${lines.length} linhas]\n${preview}`;
                  if (lines.length > 100) {
                    contentParts[0].text += `\n... [truncado — use read_attachment_data("${att.objectPath}", "${att.fileName}") para o conteúdo completo]`;
                  }
                } else {
                  contentParts[0].text += `\n[Anexo: ${att.fileName} (${att.contentType}) — não foi possível ler o conteúdo]`;
                }
              } else {
                contentParts[0].text += `\n[Anexo: ${att.fileName} (${att.contentType})]`;
              }
            }
          }
          historyMessages.push({ role: m.role, content: contentParts });
        } else {
          historyMessages.push({ role: m.role, content: m.content || '' });
        }
      }

      let orchestratorResponse = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 8192,
        system: systemPrompt,
        messages: historyMessages,
        tools: modeTools,
        tool_choice: { type: 'auto' },
        temperature: 0.3,
      });

      let allLoadedSkills = [];
      let allPendingConfirmations = [];
      let iterationCount = 0;
      const maxIterations = 5;

      let toolUseBlocks = orchestratorResponse.content.filter(b => b.type === 'tool_use');

      while (toolUseBlocks.length > 0 && iterationCount < maxIterations) {
        iterationCount++;

        const { results: toolResults, loadedSkills, pendingConfirmations } = await handleToolCalls(
          toolUseBlocks,
          pool,
          empresaId,
          mode
        );
        allLoadedSkills.push(...loadedSkills);
        allPendingConfirmations.push(...pendingConfirmations);

        historyMessages.push({ role: 'assistant', content: orchestratorResponse.content });
        historyMessages.push({ role: 'user', content: toolResults });

        orchestratorResponse = await anthropic.messages.create({
          model: MODEL,
          max_tokens: 8192,
          system: systemPrompt,
          messages: historyMessages,
          tools: modeTools,
          tool_choice: { type: 'auto' },
          temperature: 0.3,
        });

        toolUseBlocks = orchestratorResponse.content.filter(b => b.type === 'tool_use');
      }

      // Emite eventos de confirmação pendente antes do texto (se houver)
      for (const pc of allPendingConfirmations) {
        res.write(`data: ${JSON.stringify({ type: 'action_pending', ...pc })}\n\n`);
      }

      const textContent = orchestratorResponse.content
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join('');

      if (allLoadedSkills.length > 0) {
        const skillContext = allLoadedSkills
          .map(s => `## Conhecimento Especializado: ${s.name}\n${s.content}`)
          .join('\n\n---\n\n');

        const systemPromptWithSkills = `${systemPrompt}\n\n## Conhecimento Especializado Carregado\n${skillContext}`;

        const expertMessages = conversationHistory
          .filter(m => m.role === 'user' || m.role === 'assistant')
          .map(m => ({ role: m.role, content: m.content || '' }));

        if (textContent) {
          expertMessages.push({
            role: 'assistant',
            content: `Análise preliminar do orquestrador: ${textContent}`,
          });
          expertMessages.push({
            role: 'user',
            content: 'Com base na análise preliminar e no conhecimento especializado carregado, forneça uma resposta completa e detalhada.',
          });
        }

        let fullContent = '';
        const stream = anthropic.messages.stream({
          model: MODEL,
          max_tokens: 8192,
          system: systemPromptWithSkills,
          messages: expertMessages,
          temperature: 0.4,
        });

        for await (const event of stream) {
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            const content = event.delta.text;
            if (content) {
              fullContent += content;
              res.write(`event: message\ndata: ${JSON.stringify({ content })}\n\n`);
            }
          }
        }

        const assistantMsgId = uuidv4();
        await pool.query(
          'INSERT INTO ai_messages (id, conversation_id, role, content, metadata, created_at) VALUES ($1, $2, $3, $4, $5, NOW())',
          [assistantMsgId, convId, 'assistant', fullContent, JSON.stringify({ skills: allLoadedSkills.map(s => s.name), assistantMode: mode })]
        );
      } else {
        let fullContent = '';

        if (textContent) {
          const contentChunks = textContent.match(/.{1,50}/gs) || [];
          for (const chunk of contentChunks) {
            fullContent += chunk;
            res.write(`event: message\ndata: ${JSON.stringify({ content: chunk })}\n\n`);
          }
        } else {
          const stream = anthropic.messages.stream({
            model: MODEL,
            max_tokens: 8192,
            system: systemPrompt,
            messages: historyMessages,
            temperature: 0.4,
          });

          for await (const event of stream) {
            if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
              const content = event.delta.text;
              if (content) {
                fullContent += content;
                res.write(`event: message\ndata: ${JSON.stringify({ content })}\n\n`);
              }
            }
          }
        }

        const assistantMsgId = uuidv4();
        await pool.query(
          'INSERT INTO ai_messages (id, conversation_id, role, content, metadata, created_at) VALUES ($1, $2, $3, $4, $5, NOW())',
          [assistantMsgId, convId, 'assistant', fullContent, JSON.stringify({ assistantMode: mode })]
        );
      }

      await pool.query('UPDATE ai_conversations SET updated_at = NOW() WHERE id = $1', [convId]);
      res.write(`event: done\ndata: ${JSON.stringify({ conversationId: convId })}\n\n`);
      res.end();
    } catch (err) {
      console.error('Error in AI chat:', err);
      res.write(`event: error\ndata: ${JSON.stringify({ error: 'Erro ao processar sua mensagem. Tente novamente.' })}\n\n`);
      res.end();
    }
  });

  app.post('/api/ai/chat/confirm', authMiddleware, async (req, res) => {
    try {
      const { token, conversationId, empresaId } = req.body;
      if (!token || !empresaId) return res.status(400).json({ error: 'token e empresaId são obrigatórios' });

      const pending = pendingActions.get(token);
      if (!pending) return res.status(404).json({ error: 'Ação não encontrada ou expirada.' });
      if (pending.empresaId !== empresaId) return res.status(403).json({ error: 'Acesso negado.' });
      if (Date.now() > pending.expiresAt) {
        pendingActions.delete(token);
        return res.status(410).json({ error: 'Confirmação expirada. Por favor, repita a operação.' });
      }

      pendingActions.delete(token); // token de uso único

      let result;
      let actionType;
      let actionSummary;
      if (pending.type === 'batch_insert') {
        result = await executeBatchInsert(pool, pending.table, pending.rows, pending.empresaId);
        actionType = 'insert';
        actionSummary = `Batch insert: ${pending.rows?.length ?? 0} registro(s) em "${pending.table}"`;
      } else {
        result = await executeAction(pool, pending.sql, pending.empresaId, pending.actionType);
        actionType = pending.actionType?.toLowerCase() || 'unknown';
        actionSummary = pending.sql?.substring(0, 200) || 'Ação executada';
      }

      // Audit trail para ações do Finn
      if (result.success) {
        try {
          await pool.query(
            `INSERT INTO ai_audit_log (id, user_id, empresa_id, action_type, action_summary, status, created_at)
             VALUES ($1, $2, $3, $4, $5, 'executed', NOW())`,
            [uuidv4(), req.user.id || req.user.email, empresaId, actionType, actionSummary]
          );
        } catch (auditErr) {
          console.error('[AI-AUDIT] Erro ao registrar auditoria:', auditErr.message);
        }
      }

      if (conversationId) {
        const resultMsg = result.success
          ? `✅ Operação executada com sucesso. ${result.message}`
          : `❌ Erro ao executar operação: ${result.error}`;
        await pool.query(
          'INSERT INTO ai_messages (id, conversation_id, role, content, metadata, created_at) VALUES ($1, $2, $3, $4, $5, NOW())',
          [uuidv4(), conversationId, 'assistant', resultMsg, JSON.stringify({ type: 'action_result', assistantMode: 'finn' })]
        );
      }

      res.json(result);
    } catch (err) {
      console.error('Confirm action error:', err);
      res.status(500).json({ error: 'Erro ao executar ação confirmada.' });
    }
  });

  app.post('/api/ai/chat/cancel-action', authMiddleware, async (req, res) => {
    try {
      const { token, conversationId } = req.body;
      if (!token) return res.status(400).json({ error: 'token é obrigatório' });

      const deleted = pendingActions.delete(token);

      if (conversationId && deleted) {
        await pool.query(
          'INSERT INTO ai_messages (id, conversation_id, role, content, metadata, created_at) VALUES ($1, $2, $3, $4, $5, NOW())',
          [uuidv4(), conversationId, 'assistant', '⚠️ Operação cancelada pelo usuário.', JSON.stringify({ type: 'action_cancelled', assistantMode: 'finn' })]
        ).catch(() => {});
      }

      res.json({ cancelled: deleted });
    } catch (err) {
      console.error('Cancel action error:', err);
      res.status(500).json({ error: 'Erro ao cancelar ação.' });
    }
  });

  app.post('/api/ai/validate-finn-password', finnAuthLimiter, authMiddleware, (req, res) => {
    try {
      const { password } = req.body;
      if (!password) {
        return res.status(400).json({ error: 'Password é obrigatório' });
      }
      if (safeEqualPassword(password, FINN_PASSWORD)) {
        return res.json({ valid: true });
      } else {
        return res.json({ valid: false, error: 'Senha incorreta' });
      }
    } catch (err) {
      console.error('Error validating Finn password:', err);
      res.status(500).json({ error: 'Erro ao validar senha' });
    }
  });
}
