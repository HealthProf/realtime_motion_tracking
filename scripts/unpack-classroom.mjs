#!/usr/bin/env node
// Decrypts the committed classroom pack back into the plaintext file, so the content is never lost.
//
//   npm run unpack -- --code "four random words here" [--in public/classroom/pack.json] [--out classroom-src/classroom.json] [--force]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { openPack, WrongCodeError } from '../src/classroom/crypto.ts';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const fail = (msg) => { console.error(`unpack-classroom: ${msg}`); process.exit(1); };

const code = opt('code', process.env.CLASS_CODE);
const input = resolve(opt('in', 'public/classroom/pack.json'));
const out = resolve(opt('out', 'classroom-src/classroom.json'));
if (!code) fail('give the class code with --code "..." or the CLASS_CODE environment variable.');
if (!existsSync(input)) fail(`${input} not found.`);
if (existsSync(out) && !args.includes('--force')) fail(`${out} already exists. Pass --force to overwrite it.`);

let pack;
try {
  pack = await openPack(JSON.parse(readFileSync(input, 'utf8')), code);
} catch (e) {
  fail(e instanceof WrongCodeError ? 'that code does not open this pack.' : e.message);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(pack, null, 2) + '\n');
console.log(`Wrote ${out}.`);
