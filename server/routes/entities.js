import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { pool, insertRecord, sanitizeKeys, toDbValue, syncContatoToFornecedor, syncFornecedorToContato, ALLOWED_COLUMNS } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { ENTITY_MAP, getTableName } from '../utils/constants.js';

const router = express.Router();

// ─── Tenant Scoping Helpers ──────────────────────────────────────────────────

const GLOBAL_TABLES = new Set(['bancos', 'origem_codigo', 'classificacao_fiscal']);
const IS_PROD = process.env.NODE_ENV === 'production';
const safeErr = (err) => IS_PROD ? 'Erro interno do servidor' : err.message;

async function getUserAllowedEmpresaIds(userEmail) {
  const { rows } = await pool.query(
    'SELECT empresa_id FROM user_empresas WHERE user_email = $1',
    [userEmail]
  );
  return rows.map(r => r.empresa_id);
}

function isGlobalEntity(entityName) {
  const table = ENTITY_MAP[entityName];
  return GLOBAL_TABLES.has(table);
}

function buildAllowedIdsPlaceholders(allowedIds, startIdx) {
  return allowedIds.map((_, i) => `$${startIdx + i}`);
}

// ─── Apply authMiddleware to all routes ──────────────────────────────────────

router.use(authMiddleware);

// ─── Entity CRUD ─────────────────────────────────────────────────────────────

router.get('/:entityName', async (req, res) => {
  try {
    const entityName = req.params.entityName;
    const table = getTableName(entityName);
    const { _sort, _limit, _offset, _search, _search_fields, ...filters } = req.query;

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);

    if (!isGlobalEntity(entityName) && allowedIds.length === 0) {
      return res.json([]);
    }

    if (table === 'origem_codigo') {
      const result = await pool.query('SELECT * FROM origem_codigo ORDER BY code');
      return res.json(result.rows);
    }

    if (table === 'bancos') {
      const empresaId = req.query.empresa_id;
      let query = 'SELECT * FROM bancos WHERE empresa_id IS NULL';
      const params = [];
      if (empresaId && allowedIds.includes(empresaId)) {
        query += ' OR empresa_id = $1';
        params.push(empresaId);
      }
      query += ' ORDER BY codigo';
      const result = await pool.query(query, params);
      return res.json(result.rows);
    }

    const conditions = [];
    const values = [];
    let idx = 1;

    if (!isGlobalEntity(entityName)) {
      if (entityName === 'Empresa') {
        const ph = buildAllowedIdsPlaceholders(allowedIds, idx);
        conditions.push(`"id" IN (${ph.join(', ')})`);
        values.push(...allowedIds);
        idx += allowedIds.length;
      } else if (entityName === 'UserEmpresa') {
        const ph = buildAllowedIdsPlaceholders(allowedIds, idx);
        conditions.push(`"empresa_id" IN (${ph.join(', ')})`);
        values.push(...allowedIds);
        idx += allowedIds.length;
      } else {
        const ph = buildAllowedIdsPlaceholders(allowedIds, idx);
        conditions.push(`"empresa_id" IN (${ph.join(', ')})`);
        values.push(...allowedIds);
        idx += allowedIds.length;
      }
    }

    for (const [key, val] of Object.entries(filters)) {
      const allowedCols = ALLOWED_COLUMNS[table];
      if (allowedCols && !allowedCols.includes(key)) continue;
      conditions.push(`"${key}" = $${idx}`);
      values.push(val);
      idx++;
    }

    if (_search && _search_fields) {
      const allowedCols = ALLOWED_COLUMNS[table] || [];
      const fields = _search_fields.split(',').map(f => f.trim()).filter(f => allowedCols.includes(f));
      if (fields.length > 0) {
        const searchConditions = fields.map(col => {
          const cond = `"${col}" ILIKE $${idx}`;
          values.push(`%${_search}%`);
          idx++;
          return cond;
        });
        conditions.push(`(${searchConditions.join(' OR ')})`);
      }
    }

    let whereClause = '';
    if (conditions.length) whereClause = ` WHERE ${conditions.join(' AND ')}`;

    let sql = `SELECT * FROM "${table}"${whereClause}`;

    if (_sort) {
      const desc = _sort.startsWith('-');
      const col = desc ? _sort.slice(1) : _sort;
      const sortAllowed = ALLOWED_COLUMNS[table] || [];
      if (sortAllowed.includes(col)) {
        sql += ` ORDER BY "${col}" ${desc ? 'DESC' : 'ASC'}`;
      } else {
        sql += ` ORDER BY created_at DESC`;
      }
    } else {
      sql += ` ORDER BY created_at DESC`;
    }

    if (_limit) sql += ` LIMIT ${Math.min(Math.max(1, parseInt(_limit, 10) || 1), 1000)}`;
    if (_offset) sql += ` OFFSET ${Math.max(0, parseInt(_offset, 10) || 0)}`;

    const { rows } = await pool.query(sql, values);

    if (_limit || _offset) {
      const countSql = `SELECT COUNT(*) FROM "${table}"${whereClause}`;
      const countRes = await pool.query(countSql, values);
      res.json({ data: rows, total: parseInt(countRes.rows[0].count, 10) });
    } else {
      res.json(rows);
    }
  } catch (err) {
    console.error('GET entities error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/:entityName/bulk', async (req, res) => {
  try {
    const entityName = req.params.entityName;
    const table = getTableName(entityName);
    const items = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Body must be a non-empty array' });
    }

    if (!isGlobalEntity(entityName) && entityName !== 'Empresa') {
      const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
      const allowedSet = new Set(allowedIds);
      for (const item of items) {
        const eid = item.empresa_id;
        if (eid && !allowedSet.has(eid)) {
          return res.status(403).json({ error: 'Acesso negado: empresa_id não permitido' });
        }
      }
    }

    const created = [];
    for (const item of items) {
      const record = await insertRecord(table, item);
      created.push(record);
    }
    res.json(created);
  } catch (err) {
    console.error('Bulk create error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.put('/:entityName/bulk-update', async (req, res) => {
  try {
    const entityName = req.params.entityName;
    const table = getTableName(entityName);
    const { ids, updates } = req.body;
    
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids must be a non-empty array' });
    }
    if (!updates || typeof updates !== 'object' || Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'updates must be a non-empty object' });
    }
    
    if (!isGlobalEntity(entityName) && entityName !== 'Empresa') {
      const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
      const { rows: targetRows } = await pool.query(
        `SELECT DISTINCT empresa_id FROM "${table}" WHERE id = ANY($1)`,
        [ids]
      );
      for (const row of targetRows) {
        if (row.empresa_id && !allowedIds.includes(row.empresa_id)) {
          return res.status(403).json({ error: 'Acesso negado: registro não pertence a uma empresa permitida' });
        }
      }
    }
    
    const allowedColumns = ALLOWED_COLUMNS[table];
    const setClauses = [];
    const values = [];
    let idx = 1;
    
    for (const [key, value] of Object.entries(updates)) {
      if (allowedColumns && !allowedColumns.includes(key)) continue;
      setClauses.push(`"${key}" = $${idx}`);
      values.push(value);
      idx++;
    }
    
    if (setClauses.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }
    
    setClauses.push(`"updated_at" = $${idx}`);
    values.push(new Date().toISOString());
    idx++;
    
    const placeholders = ids.map((_, i) => `$${idx + i}`).join(', ');
    values.push(...ids);
    
    const sql = `UPDATE "${table}" SET ${setClauses.join(', ')} WHERE id IN (${placeholders})`;
    const result = await pool.query(sql, values);
    
    res.json({ success: true, updated: result.rowCount });
  } catch (err) {
    console.error('Bulk update error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/:entityName/bulk-delete', async (req, res) => {
  try {
    const entityName = req.params.entityName;
    const table = getTableName(entityName);
    const { ids } = req.body;
    
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'ids must be a non-empty array' });
    }
    
    if (!isGlobalEntity(entityName) && entityName !== 'Empresa') {
      const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
      const { rows: targetRows } = await pool.query(
        `SELECT DISTINCT empresa_id FROM "${table}" WHERE id = ANY($1)`,
        [ids]
      );
      for (const row of targetRows) {
        if (row.empresa_id && !allowedIds.includes(row.empresa_id)) {
          return res.status(403).json({ error: 'Acesso negado: registro não pertence a uma empresa permitida' });
        }
      }
    }
    
    const placeholders = ids.map((_, i) => `$${i + 1}`).join(', ');
    const result = await pool.query(`DELETE FROM "${table}" WHERE id IN (${placeholders})`, ids);
    
    res.json({ success: true, deleted: result.rowCount });
  } catch (err) {
    console.error('Bulk delete error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/:entityName', async (req, res) => {
  try {
    const entityName = req.params.entityName;
    const table = getTableName(entityName);

    if (!isGlobalEntity(entityName) && entityName !== 'Empresa') {
      const isSelfLink = entityName === 'UserEmpresa' && req.body.user_email === req.user.email;
      if (!isSelfLink) {
        const eid = req.body.empresa_id;
        if (eid) {
          const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
          if (!allowedIds.includes(eid)) {
            return res.status(403).json({ error: 'Acesso negado: empresa_id não permitido' });
          }
        }
      }
    }

    if (table === 'fornecedores' && req.body.cnpj) {
      req.body.cnpj_digits = (req.body.cnpj || '').replace(/\D/g, '');
    }

    if (table === 'contatos' && req.body.cpf_cnpj && req.body.empresa_id) {
      const cpfCnpjDigits = (req.body.cpf_cnpj || '').replace(/\D/g, '');
      if (cpfCnpjDigits.length > 0) {
        const { rows: existing } = await pool.query(
          `SELECT id FROM contatos WHERE empresa_id = $1 AND REGEXP_REPLACE(cpf_cnpj, '[^0-9]', '', 'g') = $2 LIMIT 1`,
          [req.body.empresa_id, cpfCnpjDigits]
        );
        if (existing.length > 0) {
          return res.status(409).json({ error: 'Já existe um contato com este CPF/CNPJ nesta empresa.' });
        }
      }
    }

    if (entityName === 'EstoqueDeposito' && req.body.empresa_id && (req.body.is_principal === true || req.body.is_padrao_devolucao === true)) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        if (req.body.is_principal === true) {
          await client.query(`UPDATE estoque_depositos SET is_principal = false WHERE empresa_id = $1 AND is_principal = true`, [req.body.empresa_id]);
        }
        if (req.body.is_padrao_devolucao === true) {
          await client.query(`UPDATE estoque_depositos SET is_padrao_devolucao = false WHERE empresa_id = $1 AND is_padrao_devolucao = true`, [req.body.empresa_id]);
        }
        const id = req.body.id || uuidv4();
        const recData = { ...req.body, id };
        const keys = sanitizeKeys(table, Object.keys(recData));
        const placeholders = keys.map((_, i) => `$${i + 1}`);
        const vals = keys.map(k => toDbValue(recData[k]));
        const sql = `INSERT INTO "${table}" (${keys.map(k => `"${k}"`).join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`;
        const { rows } = await client.query(sql, vals);
        await client.query('COMMIT');
        return res.json(rows[0]);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    const record = await insertRecord(table, req.body);

    if (entityName === 'contatos' && record.is_fornecedor && record.cpf_cnpj) {
      syncContatoToFornecedor(record.id, record.empresa_id).catch(() => {});
    }
    if (entityName === 'fornecedores' && record.cnpj) {
      syncFornecedorToContato(record.id, record.empresa_id).catch(() => {});
    }

    res.json(record);
  } catch (err) {
    console.error('POST entity error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.put('/:entityName/:id', async (req, res) => {
  try {
    const entityName = req.params.entityName;
    const table = getTableName(entityName);
    const { id } = req.params;
    const data = req.body;

    if (!isGlobalEntity(entityName)) {
      const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
      const allowedSet = new Set(allowedIds);

      if (entityName === 'Empresa') {
        if (!allowedSet.has(id)) {
          return res.status(403).json({ error: 'Acesso negado: empresa não permitida' });
        }
      } else {
        const existing = await pool.query(`SELECT empresa_id FROM "${table}" WHERE id = $1`, [id]);
        if (existing.rows.length > 0 && existing.rows[0].empresa_id) {
          if (!allowedSet.has(existing.rows[0].empresa_id)) {
            return res.status(403).json({ error: 'Acesso negado: registro não pertence a uma empresa permitida' });
          }
        }
        if (data.empresa_id && !allowedSet.has(data.empresa_id)) {
          return res.status(403).json({ error: 'Acesso negado: não é possível mover registro para empresa não permitida' });
        }
      }
    }

    if (table === 'fornecedores' && data.cnpj) {
      data.cnpj_digits = (data.cnpj || '').replace(/\D/g, '');
    }

    if (entityName === 'EstoqueDeposito') {
      const existingRow = await pool.query(`SELECT empresa_id FROM estoque_depositos WHERE id = $1`, [id]);
      const empresaId = data.empresa_id || existingRow.rows[0]?.empresa_id;
      if (empresaId && (data.is_principal === true || data.is_padrao_devolucao === true)) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          if (data.is_principal === true) {
            await client.query(`UPDATE estoque_depositos SET is_principal = false WHERE empresa_id = $1 AND is_principal = true AND id != $2`, [empresaId, id]);
          }
          if (data.is_padrao_devolucao === true) {
            await client.query(`UPDATE estoque_depositos SET is_padrao_devolucao = false WHERE empresa_id = $1 AND is_padrao_devolucao = true AND id != $2`, [empresaId, id]);
          }
          const updKeys = sanitizeKeys(table, Object.keys(data).filter(k => k !== 'id' && k !== 'updated_at' && k !== 'created_at'));
          if (updKeys.length === 0) {
            await client.query('COMMIT');
            client.release();
            return res.json({ id });
          }
          const updSets = updKeys.map((k, i) => `"${k}" = $${i + 1}`);
          const updVals = updKeys.map(k => toDbValue(data[k]));
          updVals.push(id);
          const updSql = `UPDATE "${table}" SET ${updSets.join(', ')}, updated_at = NOW() WHERE id = $${updVals.length} RETURNING *`;
          const { rows: updRows } = await client.query(updSql, updVals);
          await client.query('COMMIT');
          client.release();
          return res.json(updRows[0] || { id });
        } catch (err) {
          await client.query('ROLLBACK');
          client.release();
          throw err;
        }
      }
    }

    const keys = sanitizeKeys(table, Object.keys(data).filter(k => k !== 'id' && k !== 'updated_at' && k !== 'created_at'));
    if (keys.length === 0) return res.json({ id });

    const sets = keys.map((k, i) => `"${k}" = $${i + 1}`);
    const vals = keys.map(k => toDbValue(data[k]));
    vals.push(id);

    const sql = `UPDATE "${table}" SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${vals.length} RETURNING *`;
    const { rows } = await pool.query(sql, vals);

    if (entityName === 'contatos') {
      const { rows: [updated] } = await pool.query('SELECT * FROM contatos WHERE id = $1', [id]);
      if (updated && updated.is_fornecedor && updated.cpf_cnpj) {
        syncContatoToFornecedor(id, updated.empresa_id).catch(err => console.error('Sync error:', err));
      }
    }
    if (entityName === 'fornecedores') {
      const { rows: [updated] } = await pool.query('SELECT * FROM fornecedores WHERE id = $1', [id]);
      if (updated && updated.cnpj) {
        syncFornecedorToContato(id, updated.empresa_id).catch(err => console.error('Sync error:', err));
      }
    }

    res.json(rows[0] || { id });
  } catch (err) {
    console.error('PUT entity error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/:entityName/:id', async (req, res) => {
  try {
    const entityName = req.params.entityName;
    const table = getTableName(entityName);
    const { id } = req.params;

    if (!isGlobalEntity(entityName)) {
      const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
      const allowedSet = new Set(allowedIds);

      if (entityName === 'Empresa') {
        if (!allowedSet.has(id)) {
          return res.status(403).json({ error: 'Acesso negado: empresa não permitida' });
        }
      } else {
        const existing = await pool.query(`SELECT empresa_id FROM "${table}" WHERE id = $1`, [id]);
        if (existing.rows.length > 0 && existing.rows[0].empresa_id) {
          if (!allowedSet.has(existing.rows[0].empresa_id)) {
            return res.status(403).json({ error: 'Acesso negado: registro não pertence a uma empresa permitida' });
          }
        }
      }
    }

    await pool.query(`DELETE FROM "${table}" WHERE id = $1`, [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE entity error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
export { getUserAllowedEmpresaIds, isGlobalEntity, buildAllowedIdsPlaceholders, GLOBAL_TABLES };
