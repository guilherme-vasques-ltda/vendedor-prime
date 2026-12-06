import jwt from 'jsonwebtoken';

// Fail-fast: JWT_SECRET deve estar definido em todo ambiente.
// Removido o fallback hardcoded 'vendedor-prime-secret-key-change-in-production'.
if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be defined in environment variables');
}
const JWT_SECRET = process.env.JWT_SECRET;

function generateToken(user) {
  return jwt.sign({ id: user.id, email: user.email, name: user.name, role: user.role }, JWT_SECRET, { expiresIn: '1h' });
}

function authMiddleware(req, res, next) {
  const token = req.cookies?.token;
  if (!token) {
    return res.status(401).json({ error: 'Não autenticado' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    console.warn(`[AUTH] Token inválido de ${req.ip}: ${err.message}`);
    return res.status(401).json({ error: 'Token inválido' });
  }
}

export { JWT_SECRET, generateToken, authMiddleware };
