// The student's record on this device: name, finished steps and challenge photos.
import { betterMethod, type Method, type StepRecord } from './activity';
import type { KV } from './store';

export interface PhotoRecord { key: string; caption: string; at: number }
export interface Progress {
  version: 1;
  student: string;
  steps: Record<string, StepRecord>;
  /** challenge id -> photo index -> photo */
  photos: Record<string, Record<number, PhotoRecord>>;
}

export const emptyProgress = (): Progress => ({ version: 1, student: '', steps: {}, photos: {} });

export class ProgressStore {
  private constructor(private kv: KV, private key: string, public p: Progress) {}

  static async open(kv: KV, courseId: string): Promise<ProgressStore> {
    const key = `progress:${courseId}`;
    const p = (await kv.get<Progress>(key)) ?? emptyProgress();
    p.steps ??= {}; p.photos ??= {};
    return new ProgressStore(kv, key, p);
  }

  save(): Promise<void> { return this.kv.set(this.key, this.p); }

  /** Records a step; keeps an earlier record made with a better method. Returns true if it changed. */
  async complete(stepId: string, method: Method, detail?: string): Promise<boolean> {
    const old = this.p.steps[stepId];
    if (old && !betterMethod(old.method, method)) return false;
    this.p.steps[stepId] = { method, at: Date.now(), detail };
    await this.save();
    return true;
  }

  async setStudent(name: string): Promise<void> { this.p.student = name.trim().slice(0, 80); await this.save(); }

  async putPhoto(challengeId: string, index: number, blob: Blob, caption: string): Promise<void> {
    const key = `photo:${challengeId}:${index}`;
    await this.kv.set(key, blob);
    (this.p.photos[challengeId] ??= {})[index] = { key, caption, at: Date.now() };
    await this.save();
  }

  photo(key: string): Promise<Blob | undefined> { return this.kv.get<Blob>(key); }

  async removePhoto(challengeId: string, index: number): Promise<void> {
    const rec = this.p.photos[challengeId]?.[index];
    if (rec) await this.kv.del(rec.key);
    delete this.p.photos[challengeId]?.[index];
    await this.save();
  }

  async reset(): Promise<void> {
    for (const c of Object.values(this.p.photos)) for (const r of Object.values(c)) await this.kv.del(r.key);
    this.p = { ...emptyProgress(), student: this.p.student };
    await this.save();
  }
}
