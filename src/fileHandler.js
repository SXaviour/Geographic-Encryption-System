'use strict';

const fs = require('fs');


const MAGIC = Buffer.from('GEOLOCK\0', 'ascii');
const HEADER_SIZE = 69; // 8 + 1 + 32 + 12 + 16
const SALT_LEN = 32;

function readFileRaw(filePath) {
  return fs.readFileSync(filePath);
}

function writeFileRaw(filePath, buffer) {
  fs.writeFileSync(filePath, buffer);
}

function hasGeoLockHeader(input) {
  try {
    const buf = Buffer.isBuffer(input) ? input : fs.readFileSync(input);
    if (buf.length < MAGIC.length) return false;
    return buf.slice(0, MAGIC.length).equals(MAGIC);
  } catch {
    return false;
  }
}

function buildHeader(salt, iv, authTag) {
  const header = Buffer.alloc(HEADER_SIZE);
  MAGIC.copy(header, 0);
  header.writeUInt8(SALT_LEN, 8);
  salt.copy(header, 9);
  iv.copy(header, 41);
  authTag.copy(header, 53);
  return header;
}

function parseHeader(fileBuffer) {
  if (fileBuffer.length < HEADER_SIZE) {
    throw new Error('File too small to be a GeoLock file');
  }
  if (!fileBuffer.slice(0, 8).equals(MAGIC)) {
    throw new Error('Not a GeoLock encrypted file');
  }

  const saltLength = fileBuffer.readUInt8(8);
  const salt       = fileBuffer.slice(9, 9 + saltLength);
  const iv         = fileBuffer.slice(41, 53);
  const authTag    = fileBuffer.slice(53, 69);
  const ciphertext = fileBuffer.slice(69);

  return { salt, iv, authTag, ciphertext };
}

module.exports = { readFileRaw, writeFileRaw, hasGeoLockHeader, buildHeader, parseHeader };
