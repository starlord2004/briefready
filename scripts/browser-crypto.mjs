import {sha256} from '@noble/hashes/sha2.js';
import {bytesToHex} from '@noble/hashes/utils.js';

// The engine uses one SHA-256 digest per stable requirement ID.
export function createHash(algorithm) {
  if (algorithm !== 'sha256') throw Error('Unsupported digest.');
  const hash = sha256.create();
  return {
    update(text) { hash.update(new TextEncoder().encode(text)); return this; },
    digest(format) {
      if (format !== 'hex') throw Error('Unsupported digest encoding.');
      return bytesToHex(hash.digest());
    }
  };
}
export const randomUUID = () => crypto.randomUUID();
