#!/usr/bin/env node
// Builds the encrypted classroom pack from a plaintext file that is never committed.
//
//   CLASS_CODE="four random words here" npm run pack
//   npm run pack -- --code "four random words here" [--src classroom-src/classroom.json] [--out public/classroom/pack.json]
//
// The plaintext is checked with the same validator the app uses. Commit only the output file.
// To get the plaintext back from a committed pack: npm run unpack -- --code "...".
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { normaliseCode, PBKDF2_ITERATIONS, sealPack } from '../src/classroom/crypto.ts';
import { validatePack } from '../src/classroom/schema.ts';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const fail = (msg) => { console.error(`pack-classroom: ${msg}`); process.exit(1); };

const code = opt('code', process.env.CLASS_CODE);
const src = resolve(opt('src', 'classroom-src/classroom.json'));
const out = resolve(opt('out', 'public/classroom/pack.json'));
const iterations = Number(opt('iterations', PBKDF2_ITERATIONS));
if (!code) fail('give the class code with --code "..." or the CLASS_CODE environment variable.');
if (normaliseCode(code).length < 12 && !args.includes('--allow-short')) fail('the code is shorter than 12 characters and could be guessed. Use several random words, or pass --allow-short for testing.');
if (!(iterations >= 1000)) fail('--iterations must be at least 1000.');
if (!existsSync(src)) fail(`${src} not found. Copy classroom-src.example/classroom.json to classroom-src/ and edit it, or run npm run unpack.`);

let pack;
try { pack = JSON.parse(readFileSync(src, 'utf8')); } catch (e) { fail(`${src} is not valid JSON: ${e.message}`); }
const problems = validatePack(pack);
if (problems.length) fail(`the pack has ${problems.length} problem(s):\n  - ${problems.join('\n  - ')}`);

const envelope = await sealPack(pack, code, iterations);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(envelope));
const acts = pack.weeks.reduce((n, w) => n + w.sessions.reduce((m, s) => m + s.activities.length, 0), 0);
console.log(`Wrote ${out}: ${pack.weeks.length} week(s), ${acts} activities, ${pack.questions.length} practice questions.`);
