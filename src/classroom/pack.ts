// Loading the encrypted classroom pack in the browser, and remembering the class code on this device.
import { openPack, WrongCodeError, type PackEnvelope } from './crypto';
import { validatePack, type ClassroomPack } from './schema';

export const PACK_URL = 'classroom/pack.json';
const CODE_KEY = 'motion-lab-class-code';

export class NoPackError extends Error {
  constructor() { super('No class pack is installed on this site yet. Ask your instructor.'); }
}

export async function fetchEnvelope(url = PACK_URL): Promise<PackEnvelope> {
  let res: Response;
  try { res = await fetch(url, { cache: 'no-cache' }); } catch { throw new Error('Could not reach the site to load the class. Check your connection and try again.'); }
  if (res.status === 404) throw new NoPackError();
  if (!res.ok) throw new Error(`Could not load the class (error ${res.status}).`);
  try { return (await res.json()) as PackEnvelope; } catch { throw new NoPackError(); }
}

export async function unlock(code: string, url = PACK_URL): Promise<ClassroomPack> {
  const env = await fetchEnvelope(url);
  const pack = await openPack<ClassroomPack>(env, code);
  const problems = validatePack(pack);
  if (problems.length) throw new Error(`The class pack is damaged or from a newer version of the app (${problems[0]}).`);
  return pack;
}

export { WrongCodeError };

export function rememberedCode(): string | null {
  try { return localStorage.getItem(CODE_KEY); } catch { return null; }
}

export function rememberCode(code: string | null): void {
  try { if (code) localStorage.setItem(CODE_KEY, code); else localStorage.removeItem(CODE_KEY); } catch { /* storage blocked: the code is asked for each visit */ }
}
