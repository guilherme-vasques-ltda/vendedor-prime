import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  getStorageDriver,
  resolveLocalPath,
  uploadFile,
  downloadFile,
  deleteFile,
} from './storage.js';

test('getStorageDriver defaults to local when Bunny credentials are missing', () => {
  assert.equal(getStorageDriver({}), 'local');
  assert.equal(getStorageDriver({ BUNNY_STORAGE_ZONE: 'zone' }), 'local');
});

test('getStorageDriver selects bunny when zone and api key are present', () => {
  assert.equal(
    getStorageDriver({ BUNNY_STORAGE_ZONE: 'zone', BUNNY_API_KEY: 'key' }),
    'bunny'
  );
});

test('getStorageDriver respects explicit STORAGE_DRIVER override', () => {
  assert.equal(
    getStorageDriver({ STORAGE_DRIVER: 'local', BUNNY_STORAGE_ZONE: 'zone', BUNNY_API_KEY: 'key' }),
    'local'
  );
});

test('resolveLocalPath rejects directory traversal', () => {
  assert.throws(
    () => resolveLocalPath('../../etc/passwd', { LOCAL_STORAGE_DIR: '/tmp/vp-test' }),
    /Invalid storage path/
  );
});

test('local storage supports upload, download, and delete roundtrip', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vp-storage-'));
  const env = { STORAGE_DRIVER: 'local', LOCAL_STORAGE_DIR: tmpDir };

  try {
    const payload = Buffer.from('hello open source');
    await uploadFile('uploads/sample.txt', payload, 'text/plain', env);

    const response = await downloadFile('uploads/sample.txt', env);
    assert.ok(response);
    assert.equal(response.headers.get('content-type'), 'text/plain');
    assert.equal(await response.text(), 'hello open source');

    const deleted = await deleteFile('uploads/sample.txt', env);
    assert.equal(deleted, true);

    const missing = await downloadFile('uploads/sample.txt', env);
    assert.equal(missing, null);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
