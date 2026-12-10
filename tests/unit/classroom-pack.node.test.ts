// The instructor's pack and unpack scripts (Node). Kept apart from the browser-typed tests: see tsconfig "exclude".
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openPack, type PackEnvelope } from '../../src/classroom/crypto';
import type { ClassroomPack } from '../../src/classroom/schema';

const FAST = ['--iterations', '1000'];
const run = (script: string, args: string[]) => execFileSync('node', [script, ...args], { stdio: 'pipe' }).toString();

describe('pack scripts', () => {
  it('pack writes what the app opens, and unpack gives the same content back', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'classroom-')), out = join(dir, 'pack.json'), back = join(dir, 'back.json');
    run('scripts/pack-classroom.mjs', ['--code', 'Short Code', '--allow-short', '--src', 'classroom-src.example/classroom.json', '--out', out, ...FAST]);
    const pack = await openPack<ClassroomPack>(JSON.parse(readFileSync(out, 'utf8')) as PackEnvelope, '  short   code ');
    const example = JSON.parse(readFileSync('classroom-src.example/classroom.json', 'utf8'));
    expect(pack).toEqual(example);
    expect(readFileSync(out, 'utf8')).not.toContain('Mediolateral');
    run('scripts/unpack-classroom.mjs', ['--code', 'short code', '--in', out, '--out', back]);
    expect(JSON.parse(readFileSync(back, 'utf8'))).toEqual(example);
    expect(() => run('scripts/unpack-classroom.mjs', ['--code', 'short code', '--in', out, '--out', back])).toThrow(); // no overwrite without --force
    expect(() => run('scripts/unpack-classroom.mjs', ['--code', 'wrong code', '--in', out, '--out', join(dir, 'x.json')])).toThrow();
  });

  it('refuses a short code and an invalid pack', () => {
    expect(() => run('scripts/pack-classroom.mjs', ['--code', 'abc', '--src', 'classroom-src.example/classroom.json'])).toThrow();
    const dir = mkdtempSync(join(tmpdir(), 'classroom-')), bad = join(dir, 'bad.json');
    writeFileSync(bad, JSON.stringify({ version: 1, course: { id: 'x', code: 'X', title: 'X' }, weeks: [], questions: [] }));
    expect(() => run('scripts/pack-classroom.mjs', ['--code', 'a long enough code', '--src', bad, '--out', join(dir, 'p.json'), ...FAST])).toThrow(/weeks/);
  });
});
