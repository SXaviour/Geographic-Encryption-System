'use strict';

const crypto = require('crypto');

function deriveKeyAsync(placeName, osmPlaceId, salt) {
  return new Promise((resolve, reject) => {
    const input = `${placeName}::${osmPlaceId}`;
    crypto.scrypt(input, salt, 32, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

async function encryptFile(plaintextBuffer, placeName, osmPlaceId) {
  const salt = crypto.randomBytes(32);
  const iv   = crypto.randomBytes(12);
  const key  = await deriveKeyAsync(placeName, osmPlaceId, salt);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintextBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return { ciphertext, iv, authTag, salt };
}

async function decryptFile(ciphertextBuffer, salt, iv, authTag, placeName, osmPlaceId) {
  const key = await deriveKeyAsync(placeName, osmPlaceId, salt);

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  // .final() throws ERR_CRYPTO_GCM_AUTH_FAILED if wrong key / tampered data
  const plaintext = Buffer.concat([decipher.update(ciphertextBuffer), decipher.final()]);
  return plaintext;
}

module.exports = { encryptFile, decryptFile };
