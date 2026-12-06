import { v4 as uuidv4 } from 'uuid';
import { pool, insertRecord, dbFilter, dbUpdate, dbDelete } from '../utils/db.js';
import { getUserAllowedEmpresaIds } from '../routes/entities.js';

async function manageTeam(body) {
  const { action, payload } = body;
  const currentUser = body._user || { email: 'admin@sistema.com', role: 'admin' };

  const myAccess = await dbFilter('user_empresas', { user_email: currentUser.email });
  const myManagedEmpresas = myAccess.filter(ue => ['owner', 'admin'].includes(ue.role));
  const myManagedEmpresaIds = myManagedEmpresas.map(ue => ue.empresa_id);

  if (myManagedEmpresaIds.length === 0) {
    if (action === 'list') return [];
    throw new Error('You do not manage any companies');
  }

  if (action === 'list') {
    const allUserEmpresas = [];
    for (const companyId of myManagedEmpresaIds) {
      const ues = await dbFilter('user_empresas', { empresa_id: companyId });
      allUserEmpresas.push(...ues);
    }

    const allMyCompanies = await dbFilter('empresas', {});
    const companiesMap = {};
    allMyCompanies.forEach(c => {
      if (myManagedEmpresaIds.includes(c.id)) companiesMap[c.id] = c;
    });

    const usersMap = {};
    allUserEmpresas.forEach(ue => {
      if (ue.user_email === currentUser.email) return;
      if (!usersMap[ue.user_email]) {
        usersMap[ue.user_email] = { email: ue.user_email, nome: ue.nome || '', empresas: [] };
      }
      if (ue.nome && !usersMap[ue.user_email].nome) usersMap[ue.user_email].nome = ue.nome;
      if (companiesMap[ue.empresa_id]) {
        usersMap[ue.user_email].empresas.push({
          id: ue.empresa_id, nome: companiesMap[ue.empresa_id].nome,
          role: ue.role, recordId: ue.id
        });
      }
    });

    return Object.values(usersMap);
  }

  if (action === 'save') {
    const { email, nome, permissions } = payload;
    const VALID_ROLES = ['admin', 'editor', 'viewer'];
    for (const perm of permissions) {
      if (!VALID_ROLES.includes(perm.role)) {
        throw new Error(`Role inválida: ${perm.role}. Roles permitidas: ${VALID_ROLES.join(', ')}`);
      }
    }

    const targetIds = permissions.map(p => p.empresaId);
    const unauthorized = targetIds.filter(id => !myManagedEmpresaIds.includes(id));
    if (unauthorized.length > 0) throw new Error(`Permission denied for company IDs: ${unauthorized.join(', ')}`);

    const existingAccess = [];
    for (const companyId of myManagedEmpresaIds) {
      const ues = await dbFilter('user_empresas', { empresa_id: companyId, user_email: email });
      existingAccess.push(...ues);
    }

    const processedEmpresaIds = [];
    for (const perm of permissions) {
      processedEmpresaIds.push(perm.empresaId);
      const existing = existingAccess.find(ue => ue.empresa_id === perm.empresaId);
      if (existing) {
        if (existing.role !== perm.role || existing.nome !== nome) {
          await dbUpdate('user_empresas', existing.id, { role: perm.role, nome });
        }
      } else {
        await insertRecord('user_empresas', {
          user_email: email, empresa_id: perm.empresaId, role: perm.role, nome
        });
      }
    }

    const toRemove = existingAccess.filter(ue => !processedEmpresaIds.includes(ue.empresa_id));
    for (const ue of toRemove) {
      await dbDelete('user_empresas', ue.id);
    }

    return { success: true, inviteStatus: 'sent' };
  }

  if (action === 'remove_user') {
    const { email } = payload;
    let removedCount = 0;
    for (const companyId of myManagedEmpresaIds) {
      const ues = await dbFilter('user_empresas', { empresa_id: companyId, user_email: email });
      for (const ue of ues) {
        await dbDelete('user_empresas', ue.id);
        removedCount++;
      }
    }
    return { success: true, removed: removedCount };
  }

  throw new Error('Invalid action');
}

// Estrutura padrão de categorias para e-commerce (3 níveis)
// Cada folha mapeia a um item DRE pelo campo `dreMatch` (nome parcial para matching)
const STANDARD_CATEGORIES = [
  {
    nome: "Receitas", children: [
      { nome: "Venda de Produtos", children: [
        { nome: "Mercado Livre", dreMatch: "Mercado Livre" },
        { nome: "Shopee", dreMatch: "Shopee" },
        { nome: "Amazon", dreMatch: "Amazon" },
        { nome: "Magalu", dreMatch: "Magalu" },
        { nome: "Americanas", dreMatch: "Americanas" },
        { nome: "Shein", dreMatch: "Shein" },
        { nome: "Loja Própria (site)", dreMatch: "Loja Própria" },
        { nome: "Outros Canais", dreMatch: "Outros canais" },
      ]},
      { nome: "Venda de Serviços", dreMatch: "Venda de Serviços" },
    ]
  },
  {
    nome: "Deduções da Receita", children: [
      { nome: "Devoluções e Cancelamentos", dreMatch: "Devoluções" },
      { nome: "Impostos sobre Vendas", dreMatch: "Impostos sobre vendas" },
      { nome: "Comissões de Marketplace", dreMatch: "Comissões de Marketplace" },
      { nome: "Taxas de Pagamento", dreMatch: "Taxas de pagamento" },
      { nome: "Frete Subsidiado ao Cliente", dreMatch: "Frete subsidiado" },
      { nome: "Descontos e Cupons", dreMatch: "Descontos e cupons" },
    ]
  },
  {
    nome: "CMV (Custo da Mercadoria)", children: [
      { nome: "Custo de Aquisição de Produtos", dreMatch: "Custo de aquisição" },
      { nome: "Frete de Compra (Inbound)", dreMatch: "Frete de compra" },
      { nome: "Embalagens e Insumos", dreMatch: "Embalagens e insumos" },
      { nome: "Perdas e Avarias de Estoque", dreMatch: "Perdas e avarias" },
      { nome: "Bonificações Concedidas", dreMatch: "Bonificações concedidas" },
    ]
  },
  {
    nome: "Despesas Operacionais", children: [
      { nome: "Marketing e Publicidade", children: [
        { nome: "Ads Marketplace", dreMatch: "Ads Marketplace" },
        { nome: "Google Ads / Meta Ads", dreMatch: "Google Ads" },
        { nome: "Influenciadores e Parcerias", dreMatch: "Influenciadores" },
        { nome: "Ferramentas de Marketing", dreMatch: "Ferramentas de marketing" },
        { nome: "Produção de Conteúdo", dreMatch: "Produção de conteúdo" },
      ]},
      { nome: "Pessoal", children: [
        { nome: "Salários e Pró-labore", dreMatch: "Salários e pró-labore" },
        { nome: "Encargos Trabalhistas", dreMatch: "Encargos trabalhistas" },
        { nome: "Benefícios (VT/VR/VA)", dreMatch: "Vale-transporte" },
        { nome: "Freelancers e Prestadores", dreMatch: "Freelancers" },
        { nome: "Treinamentos", dreMatch: "Treinamentos" },
      ]},
      { nome: "Logística e Fulfillment", children: [
        { nome: "Frete de Envio (Outbound)", dreMatch: "Frete de envio" },
        { nome: "Fulfillment Marketplace", dreMatch: "Fulfillment marketplace" },
        { nome: "Aluguel de CD / Galpão", dreMatch: "Aluguel de CD" },
        { nome: "Equipamentos e Manutenção CD", dreMatch: "Equipamentos e manutenção" },
        { nome: "Logística Reversa", dreMatch: "Logística reversa" },
      ]},
      { nome: "Tecnologia e Ferramentas", children: [
        { nome: "Plataforma E-commerce", dreMatch: "Plataforma e-commerce" },
        { nome: "ERP / Sistema de Gestão", dreMatch: "ERP" },
        { nome: "Hub de Integração", dreMatch: "Hub de integração" },
        { nome: "Outras Ferramentas SaaS", dreMatch: "Outras ferramentas SaaS" },
      ]},
      { nome: "Administrativas e Gerais", children: [
        { nome: "Aluguel Escritório", dreMatch: "Aluguel escritório" },
        { nome: "Energia / Água / Internet / Telefone", dreMatch: "Energia" },
        { nome: "Contador / Assessoria Contábil", dreMatch: "Contador" },
        { nome: "Assessoria Jurídica", dreMatch: "Assessoria jurídica" },
        { nome: "Taxas Bancárias e Tarifas", dreMatch: "Taxas bancárias" },
        { nome: "Material de Escritório", dreMatch: "Material de escritório" },
        { nome: "Seguros", dreMatch: "Seguros" },
      ]},
    ]
  },
  {
    nome: "Depreciação e Amortização", children: [
      { nome: "Depreciação de Equipamentos", dreMatch: "Depreciação de equipamentos" },
      { nome: "Amortização de Intangíveis", dreMatch: "Amortização de intangíveis" },
    ]
  },
  {
    nome: "Resultado Financeiro", children: [
      { nome: "Receitas Financeiras", dreMatch: "Receitas financeiras" },
      { nome: "Despesas Financeiras", dreMatch: "Despesas financeiras" },
      { nome: "Antecipação de Recebíveis", dreMatch: "Antecipação de recebíveis" },
    ]
  },
  {
    nome: "Impostos sobre o Lucro", children: [
      { nome: "IRPJ", dreMatch: "IRPJ" },
      { nome: "CSLL", dreMatch: "CSLL" },
      { nome: "DAS Simples Nacional" },
    ]
  },
];

const STANDARD_DRE_STRUCTURE = [
  {
    nome: "1. RECEITA BRUTA DE VENDAS", tipo: "GRUPO", natureza: "ENTRADA", children: [
      { nome: "1.1 Venda de Produtos", tipo: "GRUPO", natureza: "ENTRADA", children: [
         { nome: "1.1.1 Mercado Livre", tipo: "ITEM", natureza: "ENTRADA" },
         { nome: "1.1.2 Shopee", tipo: "ITEM", natureza: "ENTRADA" },
         { nome: "1.1.3 Amazon", tipo: "ITEM", natureza: "ENTRADA" },
         { nome: "Magalu / Magazine Luiza", tipo: "ITEM", natureza: "ENTRADA" },
         { nome: "Americanas / B2W", tipo: "ITEM", natureza: "ENTRADA" },
         { nome: "Shein", tipo: "ITEM", natureza: "ENTRADA" },
         { nome: "Loja Própria (site)", tipo: "ITEM", natureza: "ENTRADA" },
         { nome: "Outros canais", tipo: "ITEM", natureza: "ENTRADA" },
      ]},
      { nome: "1.2 Venda de Serviços", tipo: "ITEM", natureza: "ENTRADA" }
    ]
  },
  {
    nome: "2. DEDUÇÕES DA RECEITA BRUTA", tipo: "GRUPO", natureza: "SAIDA", children: [
      { nome: "(-) Devoluções e Cancelamentos", tipo: "ITEM", natureza: "SAIDA" },
      { nome: "(-) Impostos sobre vendas (ICMS/ISS/PIS/COFINS/Simples)", tipo: "ITEM", natureza: "SAIDA" },
      { nome: "(-) Comissões de Marketplace", tipo: "ITEM", natureza: "SAIDA" },
      { nome: "(-) Taxas de pagamento (gateway/antecipação)", tipo: "ITEM", natureza: "SAIDA" },
      { nome: "(-) Frete subsidiado ao cliente", tipo: "ITEM", natureza: "SAIDA" },
      { nome: "(-) Descontos e cupons concedidos", tipo: "ITEM", natureza: "SAIDA" },
    ]
  },
  {
    nome: "3. CUSTO DA MERCADORIA VENDIDA (CMV)", tipo: "GRUPO", natureza: "SAIDA", children: [
       { nome: "(-) Custo de aquisição dos produtos", tipo: "ITEM", natureza: "SAIDA" },
       { nome: "(-) Frete de compra (inbound)", tipo: "ITEM", natureza: "SAIDA" },
       { nome: "(-) Embalagens e insumos de envio", tipo: "ITEM", natureza: "SAIDA" },
       { nome: "(-) Perdas e avarias de estoque", tipo: "ITEM", natureza: "SAIDA" },
       { nome: "(-) Bonificações concedidas", tipo: "ITEM", natureza: "SAIDA" },
    ]
  },
  {
    nome: "4. DESPESAS OPERACIONAIS", tipo: "GRUPO", natureza: "SAIDA", children: [
       { nome: "4.1 Marketing e Publicidade", tipo: "GRUPO", natureza: "SAIDA", children: [
          { nome: "(-) Ads Marketplace (ML Ads, Shopee Ads, etc.)", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Google Ads / Meta Ads", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Influenciadores e parcerias", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Ferramentas de marketing (e-mail, CRM, etc.)", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Produção de conteúdo e design", tipo: "ITEM", natureza: "SAIDA" },
       ]},
       { nome: "4.2 Despesas com Pessoal", tipo: "GRUPO", natureza: "SAIDA", children: [
          { nome: "(-) Salários e pró-labore", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Encargos trabalhistas (INSS, FGTS, férias, 13º)", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Vale-transporte / Vale-refeição / Benefícios", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Freelancers e prestadores de serviço", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Treinamentos e capacitação", tipo: "ITEM", natureza: "SAIDA" },
       ]},
       { nome: "4.3 Logística e Fulfillment", tipo: "GRUPO", natureza: "SAIDA", children: [
          { nome: "(-) Frete de envio (outbound)", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Fulfillment marketplace (Full ML, etc.)", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Aluguel de CD / Galpão", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Equipamentos e manutenção CD", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Logística reversa (devoluções)", tipo: "ITEM", natureza: "SAIDA" },
       ]},
       { nome: "4.4 Tecnologia e Ferramentas", tipo: "GRUPO", natureza: "SAIDA", children: [
          { nome: "(-) Plataforma e-commerce (Nuvemshop, Tray, etc.)", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) ERP / Sistema de gestão (Bling, Tiny, etc.)", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Hub de integração (Anymarket, Plugg.To, etc.)", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Outras ferramentas SaaS", tipo: "ITEM", natureza: "SAIDA" },
       ]},
       { nome: "4.5 Despesas Administrativas e Gerais", tipo: "GRUPO", natureza: "SAIDA", children: [
          { nome: "(-) Aluguel escritório", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Energia, água, internet, telefone", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Contador / Assessoria contábil", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Assessoria jurídica", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Taxas bancárias e tarifas", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Material de escritório e diversos", tipo: "ITEM", natureza: "SAIDA" },
          { nome: "(-) Seguros", tipo: "ITEM", natureza: "SAIDA" },
       ]},
    ]
  },
  {
    nome: "5. DEPRECIAÇÃO E AMORTIZAÇÃO", tipo: "GRUPO", natureza: "SAIDA", children: [
       { nome: "(-) Depreciação de equipamentos", tipo: "ITEM", natureza: "SAIDA" },
       { nome: "(-) Amortização de intangíveis", tipo: "ITEM", natureza: "SAIDA" },
    ]
  },
  {
    nome: "6. RESULTADO FINANCEIRO", tipo: "GRUPO", natureza: "SAIDA", children: [
       { nome: "(+) Receitas financeiras (rendimentos, juros)", tipo: "ITEM", natureza: "ENTRADA" },
       { nome: "(-) Despesas financeiras (juros, multas)", tipo: "ITEM", natureza: "SAIDA" },
       { nome: "(-) Antecipação de recebíveis (desconto)", tipo: "ITEM", natureza: "SAIDA" },
    ]
  },
  {
    nome: "7. IMPOSTOS SOBRE O LUCRO", tipo: "GRUPO", natureza: "SAIDA", children: [
       { nome: "(-) IRPJ", tipo: "ITEM", natureza: "SAIDA" },
       { nome: "(-) CSLL", tipo: "ITEM", natureza: "SAIDA" },
    ]
  }
];

async function createNodeRecursive(empresaId, node, parentId, order) {
  const created = await insertRecord('dre_estrutura', {
    empresa_id: empresaId,
    nome: node.nome,
    tipo: node.tipo,
    natureza: node.natureza,
    parent_id: parentId || null,
    ordem: order
  });

  if (node.children && node.children.length > 0) {
    for (let i = 0; i < node.children.length; i++) {
      await createNodeRecursive(empresaId, node.children[i], created.id, i);
    }
  }
}

async function resetCompanyStructure(empresaId) {
  let hasMore = true;
  let safetyCounter = 0;
  while (hasMore && safetyCounter < 100) {
    safetyCounter++;
    const items = await dbFilter('dre_estrutura', { empresa_id: empresaId }, undefined, 100);
    if (items.length === 0) {
      hasMore = false;
    } else {
      await Promise.all(items.map(item => dbDelete('dre_estrutura', item.id)));
    }
  }
  for (let i = 0; i < STANDARD_DRE_STRUCTURE.length; i++) {
    await createNodeRecursive(empresaId, STANDARD_DRE_STRUCTURE[i], null, i);
  }
}

async function manageDreStructure(body) {
  const { action, payload } = body;
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);

  if (action === 'initialize') {
    const { empresaId } = payload;
    if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');
    const existing = await dbFilter('dre_estrutura', { empresa_id: empresaId });
    if (existing.length === 0) {
      return { message: 'Structure is empty, skipping auto-initialize to allow manual control' };
    }
    return { message: 'Structure already exists' };
  }

  if (action === 'resetToStandard') {
    const { empresaId } = payload;
    if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');
    await resetCompanyStructure(empresaId);
    return { success: true, message: 'Structure reset to standard' };
  }

  if (action === 'resetAll') {
    // Ação removida por segurança: iterava todas as empresas sem check de ownership.
    // Use resetToStandard por empresa.
    throw new Error('Ação resetAll desativada. Use resetToStandard por empresa.');
  }

  if (action === 'updateOrder') {
    const { updates, empresaId } = payload;
    if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');
    // Verificar ownership de cada node antes de atualizar
    for (const u of updates) {
      const nodes = await dbFilter('dre_estrutura', { id: u.id });
      if (!nodes.length) continue;
      if (!allowedIds.includes(nodes[0].empresa_id)) {
        throw new Error('Acesso negado: empresa_id não permitido');
      }
    }
    await Promise.all(updates.map(u =>
      dbUpdate('dre_estrutura', u.id, { parent_id: u.parent_id || null, ordem: u.ordem })
    ));
    return { success: true };
  }

  if (action === 'importStructure') {
    const { empresaId, structure } = payload;
    if (!empresaId || !structure || !Array.isArray(structure) || structure.length === 0) {
      throw new Error('empresaId e structure são obrigatórios');
    }
    if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');
    let hasMore = true;
    let safetyCounter = 0;
    while (hasMore && safetyCounter < 100) {
      safetyCounter++;
      const items = await dbFilter('dre_estrutura', { empresa_id: empresaId }, undefined, 100);
      if (items.length === 0) {
        hasMore = false;
      } else {
        await Promise.all(items.map(item => dbDelete('dre_estrutura', item.id)));
      }
    }
    for (let i = 0; i < structure.length; i++) {
      await createNodeRecursive(empresaId, structure[i], null, i);
    }
    return { success: true, message: 'Structure imported successfully' };
  }

  if (action === 'deleteAll') {
    const { empresaId } = payload;
    if (!empresaId) throw new Error('empresaId é obrigatório');
    if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');
    let hasMore = true;
    let safetyCounter = 0;
    while (hasMore && safetyCounter < 100) {
      safetyCounter++;
      const items = await dbFilter('dre_estrutura', { empresa_id: empresaId }, undefined, 100);
      if (items.length === 0) {
        hasMore = false;
      } else {
        await Promise.all(items.map(item => dbDelete('dre_estrutura', item.id)));
      }
    }
    return { success: true, message: 'Toda estrutura excluída' };
  }

  if (action === 'deleteNode') {
    const { id, empresaId } = payload;
    if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');
    // Verificar ownership do node antes de deletar recursivamente
    const nodes = await dbFilter('dre_estrutura', { id });
    if (!nodes.length) throw new Error('Node não encontrado');
    if (!allowedIds.includes(nodes[0].empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    const deleteRecursive = async (nodeId) => {
      const children = await dbFilter('dre_estrutura', { parent_id: nodeId });
      for (const child of children) {
        await deleteRecursive(child.id);
      }
      await dbDelete('dre_estrutura', nodeId);
    };
    await deleteRecursive(id);
    return { success: true };
  }

  throw new Error('Invalid action');
}

// Cria categorias recursivamente e retorna mapa { dreMatch: categoriaId }
async function createCategoryRecursive(empresaId, node, parentId, dreMatchMap) {
  const created = await insertRecord('categorias', {
    empresa_id: empresaId,
    nome: node.nome,
    parent_id: parentId || null,
    tipo: null
  });

  if (node.dreMatch) {
    dreMatchMap[node.dreMatch.toLowerCase()] = created.id;
  }

  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      await createCategoryRecursive(empresaId, child, created.id, dreMatchMap);
    }
  }

  return created;
}

// Vincula categorias aos itens DRE correspondentes por matching de nome
async function linkCategoriesToDre(empresaId, dreMatchMap) {
  const dreNodes = await dbFilter('dre_estrutura', { empresa_id: empresaId });

  for (const node of dreNodes) {
    if (node.tipo !== 'ITEM') continue;

    const nomeLower = node.nome.toLowerCase();
    let matchedCatId = null;

    for (const [matchKey, catId] of Object.entries(dreMatchMap)) {
      if (nomeLower.includes(matchKey)) {
        matchedCatId = catId;
        break;
      }
    }

    if (matchedCatId) {
      await dbUpdate('dre_estrutura', node.id, {
        categoria_id: matchedCatId,
        categoria_ids: JSON.stringify([matchedCatId])
      });
    }
  }
}

async function resetCategoriasToStandard(body) {
  const { empresaId, resetDre = true } = body.payload || body;
  if (!empresaId) throw new Error('empresaId é obrigatório');

  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  // 1. Deletar todas as categorias existentes
  let hasMore = true;
  let safetyCounter = 0;
  while (hasMore && safetyCounter < 100) {
    safetyCounter++;
    const items = await dbFilter('categorias', { empresa_id: empresaId }, undefined, 100);
    if (items.length === 0) {
      hasMore = false;
    } else {
      // Deletar filhos primeiro (para evitar problemas de referência)
      const children = items.filter(c => c.parent_id);
      const parents = items.filter(c => !c.parent_id);
      await Promise.all(children.map(item => dbDelete('categorias', item.id)));
      await Promise.all(parents.map(item => dbDelete('categorias', item.id)));
    }
  }

  // 2. Criar categorias padrão e coletar mapeamento DRE
  const dreMatchMap = {};
  for (const rootCat of STANDARD_CATEGORIES) {
    await createCategoryRecursive(empresaId, rootCat, null, dreMatchMap);
  }

  // 3. Resetar DRE e auto-vincular categorias
  if (resetDre) {
    await resetCompanyStructure(empresaId);
    await linkCategoriesToDre(empresaId, dreMatchMap);
  }

  return {
    success: true,
    categoriasCount: Object.keys(dreMatchMap).length,
    message: 'Categorias e DRE redefinidos com sucesso'
  };
}

export { manageTeam, manageDreStructure, resetCategoriasToStandard };
