export const DB_SCHEMA_MAP = `
## CORE
empresas: id, cnpj, cpf, nome, razao_social, tipo_empresa, categoria_cmv_id
users: id, email, name, role, password_hash
user_empresas: user_email, empresa_id, role

## FINANCIAL
contas: id, empresa_id, nome, tipo, banco_id, numero_conta, saldo_inicial, saldo_atual, ativa
bancos: id, codigo, nome
lancamentos: id, empresa_id, descricao, valor, tipo, status, data_competencia, data_pagamento, conta_id, categoria_id, contato_id, centro_custo_id, tags, conciliado
categorias: id, empresa_id, nome, parent_id, tipo, cor
centros_custo: id, empresa_id, nome, ativo, is_padrao
tags: id, empresa_id, nome, cor

## CREDIT
cartoes_credito: id, empresa_id, nome, bandeira, limite_total, dia_fechamento, dia_vencimento, banco_id, ativo
faturas: id, empresa_id, cartao_id, mes_referencia, valor_total, status, data_vencimento, data_pagamento
emprestimos: id, empresa_id, numero_titulo, valor_principal, data_contratacao, conta_id, numero_parcelas, taxa_juros_mensal, status
credito_rotativo: id, empresa_id, nome, instituicao_financeira_id, valor_limite, saldo_devedor, taxa_juros_mensal, categoria_id, centro_custo_id
movimentacoes_rotativo: id, credito_rotativo_id, empresa_id, tipo, valor, data_movimentacao, saldo_devedor, lancamento_id
finimp: id, empresa_id, tipo_financiamento, valor_financiar, valor_financiar_brl, data_contratacao, data_final, status, saldo_devedor_usd
finimp_movimentacoes: id, finimp_id, empresa_id, data_movimentacao, valor_usd, valor_brl, saldo_brl, tipo_movimentacao, lancamento_id

## NF-e
notas_fiscais: id, empresa_id, chave_acesso, classificacao, nnf, serie, dh_emi, emit_cnpj, emit_x_nome, dest_cnpj, dest_x_nome, total_vnf, tag_status, canal_venda
notas_fiscais_itens: id, nota_fiscal_id, empresa_id, n_item, c_prod, x_prod, ncm, cfop, q_com, v_un_com, v_prod, sku_vinculado
notas_fiscais_pagamentos: id, nota_fiscal_id, empresa_id, t_pag, v_pag
notas_fiscais_duplicatas: id, nota_fiscal_id, empresa_id, n_dup, d_venc, v_dup

## NFS-e
notas_servico: id, empresa_id, numero, serie, chave_acesso, prest_cnpj, prest_nome, toma_cnpj, toma_nome, dh_emi, d_compet, v_servico, v_issqn, v_liquido

## CT-e
ctes: id, empresa_id, chave_acesso, numero, serie, dh_emi, emit_cnpj, emit_nome, rem_cnpj, dest_cnpj_cpf, dest_nome, v_total_prestacao, v_icms, categoria_id
cte_nfe_refs: id, cte_id, chave_nfe, nfe_id

## PRODUCTS
produtos: id, empresa_id, sku, ean1, ean2, nome, marca, ncm, origem_codigo, unidade_padrao, tipo, ativo
fornecedores: id, empresa_id, cnpj, cnpj_digits, razao_social, nome_fantasia, estado, tipo, ativo, contato_id
item_fornecedor: id, empresa_id, supplier_id, product_id, supplier_item_code, supplier_ean, fator_conversao, status
produto_sku_canal: id, empresa_id, produto_id, serie_id, codigo_canal
nf_series: id, empresa_id, serie, nome_canal, deposito_id, ativo

## INVENTORY
estoque_depositos: id, empresa_id, nome, tipo, ativo, considera_fechamento
estoque_saldos: id, empresa_id, produto_id, deposito_id, quantidade, custo_medio, valor_total
estoque_movimentacoes: id, empresa_id, produto_id, deposito_id, deposito_destino_id, tipo, quantidade, data_movimento, nota_fiscal_id, custo_unitario
estoque_perda_documentos: id, empresa_id, movimentacao_id, object_path, filename
estoque_fechamentos: id, empresa_id, periodo, status, data_fechamento, cmv, estoque_inicial, estoque_final
estoque_inventarios: id, empresa_id, deposito_id, data_referencia, status, usuario_id
estoque_inventario_itens: id, inventario_id, empresa_id, produto_id, quantidade_sistema, quantidade_contada, diferenca

## ASSETS
patrimonio_ativos: id, empresa_id, descricao, codigo, categoria, data_aquisicao, valor_aquisicao, data_baixa, vida_util_meses, status, nota_fiscal_id
patrimonio_depreciacao: id, empresa_id, ativo_id, data_referencia, valor

## REPORTING
dre_estrutura: id, empresa_id, nome, tipo, natureza, parent_id, categoria_id, ordem
canal_categoria_map: id, empresa_id, canal_venda, categoria_id

## TAX
das_simples: id, empresa_id, mes, ano, faturamento, valor_das, status, conta_id, data_pagamento
classificacao_fiscal: id, cfop, descricao, classe_emitente, classe_destinatario
parcelamento_simples: id, empresa_id, descricao, valor_total, qtd_parcelas, valor_entrada, status, categoria_id, conta_id
parcelamento_simples_debitos: id, parcelamento_id, empresa_id, periodo_apuracao, valor_atualizado
parcelamento_simples_parcelas: id, parcelamento_id, empresa_id, numero, valor, status, data_vencimento, data_pagamento

## OFX
historico_importacao_ofx: id, empresa_id, conta_id, data_importacao, arquivo_nome, total_transacoes, novos, conciliados
regras_ofx: id, empresa_id, padrao, categoria_id, contato_id, centro_custo_id, tipo, ativo, nome, conta_id

## CONTACTS
contatos: id, empresa_id, nome, tipo, cpf_cnpj, email, telefone, endereco, is_cliente, is_fornecedor, cidade, uf

## CALENDAR
feriados: id, empresa_id, nome, data, recorrente, tipo
`;
