/**
 * Helper CLI to generate a SQL INSERT statement (and unique personal extension sync key)
 * for adding a new proctor to Supabase.
 *
 * Usage:
 *   node backend/scripts/add-proctor.js <proctor-id> "<Full Name>" <email> <passkey>
 */
const crypto = require('crypto');
const repo = require('../src/db/repository');

const [, , id, name, email, passkey] = process.argv;

if (!id || !name || !email || !passkey) {
  console.log('Usage: node backend/scripts/add-proctor.js <proctor-id> "<Full Name>" <email> <passkey>');
  process.exit(1);
}

const syncKey = `sync_${id.replace(/[^a-zA-Z0-9]/g, '')}_${crypto.randomBytes(12).toString('hex')}`;
const passkeyHash = repo.hashPasskey(passkey);
const syncKeyHash = repo.hashSyncKey(syncKey);

console.log('\n--- Give this unique personal sync key to the proctor ---');
console.log(`SYNC KEY: ${syncKey}`);
console.log('---------------------------------------------------------\n');
console.log('--- Run this SQL in Supabase SQL Editor ---');
console.log(`INSERT INTO proctors (id, name, email, passkey_hash, sync_key_hash, active)
VALUES (
  '${id.replace(/'/g, "''")}',
  '${name.replace(/'/g, "''")}',
  '${email.replace(/'/g, "''")}',
  '${passkeyHash}',
  '${syncKeyHash}',
  TRUE
);`);
