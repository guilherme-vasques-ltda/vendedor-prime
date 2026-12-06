import fs from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import { Readable } from 'stream';

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.xml': 'application/xml',
  '.csv': 'text/csv',
  '.txt': 'text/plain',
  '.zip': 'application/zip',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
};

function getStorageDriver(env = process.env) {
  if (env.STORAGE_DRIVER === 'local' || env.STORAGE_DRIVER === 'bunny') {
    return env.STORAGE_DRIVER;
  }
  if (env.BUNNY_STORAGE_ZONE && env.BUNNY_API_KEY) {
    return 'bunny';
  }
  return 'local';
}

function getLocalBaseDir(env = process.env) {
  return path.resolve(env.LOCAL_STORAGE_DIR || path.join(process.cwd(), 'data', 'uploads'));
}

function resolveLocalPath(filePath, env = process.env) {
  const baseDir = getLocalBaseDir(env);
  const normalized = String(filePath || '').replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, normalized);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return resolved;
}

function inferContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

async function uploadFile(filePath, buffer, contentType, env = process.env) {
  const driver = getStorageDriver(env);
  if (driver === 'local') {
    const targetPath = resolveLocalPath(filePath, env);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, buffer);
    return filePath;
  }

  const zone = env.BUNNY_STORAGE_ZONE;
  const apiKey = env.BUNNY_API_KEY;
  const endpoint = env.BUNNY_STORAGE_ENDPOINT || 'https://br.storage.bunnycdn.com';
  const url = `${endpoint}/${zone}/${filePath}`;
  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      AccessKey: apiKey,
      'Content-Type': contentType || 'application/octet-stream',
    },
    body: buffer,
  });
  if (!response.ok) throw new Error(`Bunny upload failed: ${response.status}`);
  return filePath;
}

async function downloadFile(filePath, env = process.env) {
  const driver = getStorageDriver(env);
  if (driver === 'local') {
    const targetPath = resolveLocalPath(filePath, env);
    let stat;
    try {
      stat = await fs.stat(targetPath);
    } catch (err) {
      if (err.code === 'ENOENT') return null;
      throw err;
    }
    if (!stat.isFile()) return null;
    const nodeStream = createReadStream(targetPath);
    const webStream = Readable.toWeb(nodeStream);
    return new Response(webStream, {
      status: 200,
      headers: {
        'content-type': inferContentType(targetPath),
        'content-length': String(stat.size),
      },
    });
  }

  const zone = env.BUNNY_STORAGE_ZONE;
  const apiKey = env.BUNNY_API_KEY;
  const endpoint = env.BUNNY_STORAGE_ENDPOINT || 'https://br.storage.bunnycdn.com';
  const url = `${endpoint}/${zone}/${filePath}`;
  const response = await fetch(url, {
    headers: { AccessKey: apiKey },
  });
  if (!response.ok) {
    if (response.status === 404) return null;
    throw new Error(`Bunny download failed: ${response.status}`);
  }
  return response;
}

async function deleteFile(filePath, env = process.env) {
  const driver = getStorageDriver(env);
  if (driver === 'local') {
    const targetPath = resolveLocalPath(filePath, env);
    try {
      await fs.unlink(targetPath);
      return true;
    } catch (err) {
      if (err.code === 'ENOENT') return false;
      throw err;
    }
  }

  const zone = env.BUNNY_STORAGE_ZONE;
  const apiKey = env.BUNNY_API_KEY;
  const endpoint = env.BUNNY_STORAGE_ENDPOINT || 'https://br.storage.bunnycdn.com';
  const url = `${endpoint}/${zone}/${filePath}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: { AccessKey: apiKey },
  });
  return response.ok;
}

function getPublicUrl(filePath, env = process.env) {
  if (getStorageDriver(env) === 'bunny' && env.BUNNY_CDN_URL) {
    return `${env.BUNNY_CDN_URL}/${filePath}`;
  }
  return null;
}

export {
  getStorageDriver,
  resolveLocalPath,
  uploadFile,
  downloadFile,
  deleteFile,
  getPublicUrl,
};
