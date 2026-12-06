import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../utils/db.js';
import { JWT_SECRET, generateToken } from '../utils/auth.js';

const router = express.Router();

const isReplit = !!process.env.REPLIT_DOMAINS;
const cookieOptions = {
  httpOnly: true,
  secure: isReplit || process.env.NODE_ENV === 'production',
  sameSite: isReplit ? 'none' : 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

router.post('/register', async (req, res) => {
  try {
    const { email, name, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email e senha são obrigatórios' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'A senha deve ter no mínimo 8 caracteres' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Formato de email inválido' });
    }
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      // Mensagem genérica para não permitir enumeração de emails
      return res.status(200).json({ success: true, message: 'Se o email não estiver cadastrado, a conta foi criada. Faça login.' });
    }
    const password_hash = await bcrypt.hash(password, 10);
    const id = uuidv4();
    await pool.query(
      'INSERT INTO users (id, email, name, password_hash, role) VALUES ($1, $2, $3, $4, $5)',
      [id, email, name || '', password_hash, 'user']
    );
    // Não emitir JWT no registro — usuário deve fazer login separado
    res.json({ success: true, message: 'Conta criada. Faça login.' });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Erro ao cadastrar usuário' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email e senha são obrigatórios' });
    }
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Email ou senha incorretos' });
    }
    const user = result.rows[0];
    if (!user.password_hash) {
      return res.status(401).json({ error: 'Esta conta não possui senha configurada. Faça um novo cadastro.' });
    }
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Email ou senha incorretos' });
    }
    const token = generateToken({ id: user.id, email: user.email, name: user.name, role: user.role });
    res.cookie('token', token, cookieOptions);
    res.json({ id: user.id, email: user.email, name: user.name, role: user.role });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Erro ao fazer login' });
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie('token', { httpOnly: cookieOptions.httpOnly, secure: cookieOptions.secure, sameSite: cookieOptions.sameSite });
  res.json({ success: true });
});

router.get('/me', (req, res) => {
  const token = req.cookies?.token;
  if (!token) {
    return res.status(401).json({ error: 'Não autenticado' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    res.json({ id: decoded.id, email: decoded.email, name: decoded.name, role: decoded.role });
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido' });
  }
});

export default router;
