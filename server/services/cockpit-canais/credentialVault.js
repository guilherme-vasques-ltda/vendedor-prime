import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';

function deriveKey(secret) {
  if (!secret) throw new Error('Credential vault secret ausente');
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptCredentialPayload(payload, secret = process.env.CREDENTIAL_VAULT_SECRET || process.env.JWT_SECRET) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, deriveKey(secret), iv);
  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    algorithm: ALGORITHM,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptCredentialPayload(encryptedPayload, secret = process.env.CREDENTIAL_VAULT_SECRET || process.env.JWT_SECRET) {
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    deriveKey(secret),
    Buffer.from(encryptedPayload.iv, 'base64')
  );
  decipher.setAuthTag(Buffer.from(encryptedPayload.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedPayload.ciphertext, 'base64')),
    decipher.final(),
  ]);

  return JSON.parse(decrypted.toString('utf8'));
}

export { encryptCredentialPayload, decryptCredentialPayload };
