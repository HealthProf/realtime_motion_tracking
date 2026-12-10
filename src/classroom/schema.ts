// The classroom pack: course-specific content (weeks, activity settings, answer keys, practice questions)
// that is kept encrypted in the public repository. The biomechanics (body model, checks, plane and axis
// answers) lives in the code; the pack holds the course's own words and keys.
//
// This file has no imports so that the Node pack script can load it directly.

export const PACK_VERSION = 1;

/** Every activity the app can run. A pack may only name these. */
export const ACTIVITY_KINDS = [
  'terms', 'massWeight', 'frontalKnee',
  'leverBuilder', 'leverWorksheet', 'leverOnMe',
  'forceSort', 'pathTrace', 'sscJumps', 'comSandbox',
  'dummyPlanes', 'guidedPlane', 'freePlane', 'dummyClips', 'motionTable',
  'phaseLabel', 'chainCheck', 'checkpointMatch', 'exerciseCard',
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export interface ClassroomPack {
  version: 1;
  course: { id: string; code: string; title: string; term?: string; instructor?: string; welcome?: string };
  weeks: Week[];
  questions: Question[];
}

export interface Week {
  id: string;
  number: number;
  title: string;
  sessions: Session[];
  challenge?: Challenge;
}

export interface Session {
  id: string;
  /** ISO date, e.g. 2026-01-19. */
  date: string;
  /** The lecture deck's title. */
  deck: string;
  summary: string;
  activities: ActivityRef[];
}

export interface ActivityRef {
  /** Unique within the pack; used for progress records. */
  id: string;
  kind: ActivityKind;
  title: string;
  /** One or two sentences shown before the activity starts. */
  intro?: string;
  /** How long it should take in class, minutes. */
  minutes?: number;
  params?: Record<string, unknown>;
}

export interface Challenge {
  id: string;
  title: string;
  prompt: string;
  steps: string[];
  /** One photo per entry; the label names what the photo must show. */
  photos: { label: string; caption: string }[];
}

interface QBase { id: string; session: string; prompt: string; explain: string }
export type Question =
  | (QBase & { type: 'mcq'; options: string[]; answer: number })
  | (QBase & { type: 'multi'; options: string[]; answers: number[] })
  | (QBase & { type: 'match'; rows: { left: string; right: string }[] })
  | (QBase & { type: 'numeric'; answer: number; tolerance: number; unit?: string })
  | (QBase & { type: 'dummy'; clip: string; ask: 'plane' | 'axis' });

// ---- Activity settings ----------------------------------------------------------------------------

export interface TermsParams {
  /** Match each term to its meaning. */
  sets: { title: string; items: { term: string; def: string }[] }[];
  /** Put items in order (e.g. viscosity, high to low). `items` is the correct order. */
  order?: { title: string; instruction: string; items: string[]; ends: [string, string] };
}

export interface WorksheetExercise {
  id: string;
  name: string;
  /** What the photo shows, in words (no photos are stored). */
  description: string;
  fulcrum: string;
  movers: string[];
  resistance: string;
  rigidBody: string;
  /** Order of the parts along the lever, e.g. "M F R". */
  arrangement: string;
  cls: 1 | 2 | 3;
  reasoning: string;
  note?: string;
  /** Wrong choices offered alongside the right ones. */
  fulcrumChoices: string[];
  moverChoices: string[];
}
export interface LeverWorksheetParams { exercises: WorksheetExercise[] }

export interface ForceSortParams { items: { label: string; kind: 'internal' | 'external'; why?: string }[] }

export interface ChainCheckParams {
  pairs: {
    title: string;
    a: ChainItem;
    b: ChainItem;
    /** Which limb the camera should watch to test the pair live (optional). */
    limb?: 'arm' | 'leg';
  }[];
}

export interface ChainItem {
  name: string;
  kind: 'open' | 'closed';
  why: string;
  /** How to do it in front of the camera (only used when the pair has a limb). */
  howTo?: string;
}

export interface CheckpointParams {
  joints: { name: string; kind: 'stable' | 'mobile'; malfunction: string }[];
}

export interface ExerciseCardParams {
  /** The analysis headings, in order (the slide's 10 items). */
  items: string[];
  cards: { id: string; name: string; equipment?: string; key: string[] }[];
}

// ---- Validation -----------------------------------------------------------------------------------

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isArr = (v: unknown): v is unknown[] => Array.isArray(v);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Returns a list of problems; an empty list means the pack is usable. */
export function validatePack(p: unknown): string[] {
  const err: string[] = [];
  const need = (cond: unknown, msg: string) => { if (!cond) err.push(msg); };
  if (!isObj(p)) return ['The pack is not a JSON object.'];
  need(p.version === PACK_VERSION, `"version" must be ${PACK_VERSION}.`);
  const c = p.course;
  need(isObj(c) && isStr(c.id) && isStr(c.code) && isStr(c.title), '"course" needs "id", "code" and "title".');
  if (!isArr(p.weeks) || !p.weeks.length) return [...err, '"weeks" must be a non-empty list.'];
  const ids = new Set<string>(), sessions = new Set<string>();
  const unique = (id: unknown, where: string) => {
    if (!isStr(id)) { err.push(`${where}: missing "id".`); return; }
    if (!/^[a-z0-9_-]+$/i.test(id)) err.push(`${where}: id "${id}" may only use letters, digits, - and _.`);
    if (ids.has(id)) err.push(`${where}: id "${id}" is used twice.`);
    ids.add(id);
  };
  p.weeks.forEach((w, wi) => {
    const W = `weeks[${wi}]`;
    if (!isObj(w)) { err.push(`${W} is not an object.`); return; }
    unique(w.id, W);
    need(typeof w.number === 'number', `${W}: "number" must be a number.`);
    need(isStr(w.title), `${W}: missing "title".`);
    if (!isArr(w.sessions) || !w.sessions.length) { err.push(`${W}: "sessions" must be a non-empty list.`); return; }
    w.sessions.forEach((s, si) => {
      const S = `${W}.sessions[${si}]`;
      if (!isObj(s)) { err.push(`${S} is not an object.`); return; }
      unique(s.id, S);
      if (isStr(s.id)) sessions.add(s.id);
      need(isStr(s.date) && /^\d{4}-\d{2}-\d{2}$/.test(s.date), `${S}: "date" must look like 2026-01-19.`);
      need(isStr(s.deck), `${S}: missing "deck".`);
      need(isStr(s.summary), `${S}: missing "summary".`);
      if (!isArr(s.activities)) { err.push(`${S}: "activities" must be a list.`); return; }
      s.activities.forEach((a, ai) => {
        const A = `${S}.activities[${ai}]`;
        if (!isObj(a)) { err.push(`${A} is not an object.`); return; }
        unique(a.id, A);
        need(isStr(a.title), `${A}: missing "title".`);
        if (!(ACTIVITY_KINDS as readonly string[]).includes(a.kind as string)) { err.push(`${A}: unknown kind "${String(a.kind)}".`); return; }
        err.push(...checkParams(a.kind as ActivityKind, a.params).map((m) => `${A} (${String(a.kind)}): ${m}`));
      });
    });
    if (w.challenge !== undefined) {
      const ch = w.challenge, C = `${W}.challenge`;
      if (!isObj(ch)) { err.push(`${C} is not an object.`); return; }
      unique(ch.id, C);
      need(isStr(ch.title) && isStr(ch.prompt), `${C}: needs "title" and "prompt".`);
      need(isArr(ch.steps) && ch.steps.every(isStr), `${C}: "steps" must be a list of text.`);
      need(isArr(ch.photos) && ch.photos.length > 0 && ch.photos.every((ph) => isObj(ph) && isStr(ph.label) && isStr(ph.caption)), `${C}: "photos" must list { label, caption }.`);
    }
  });
  if (!isArr(p.questions)) err.push('"questions" must be a list.');
  else p.questions.forEach((q, qi) => {
    const Q = `questions[${qi}]`;
    if (!isObj(q)) { err.push(`${Q} is not an object.`); return; }
    unique(q.id, Q);
    need(isStr(q.session) && sessions.has(q.session), `${Q}: "session" must name a session id.`);
    need(isStr(q.prompt) && isStr(q.explain), `${Q}: needs "prompt" and "explain".`);
    const opts = isArr(q.options) && q.options.length >= 2 && q.options.every(isStr) ? q.options : null;
    switch (q.type) {
      case 'mcq': need(opts && Number.isInteger(q.answer) && (q.answer as number) >= 0 && (q.answer as number) < opts.length, `${Q}: mcq needs "options" and an "answer" index.`); break;
      case 'multi': need(opts && isArr(q.answers) && q.answers.length > 0 && q.answers.every((i) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < opts.length), `${Q}: multi needs "options" and "answers" indexes.`); break;
      case 'match': need(isArr(q.rows) && q.rows.length >= 2 && q.rows.every((r) => isObj(r) && isStr(r.left) && isStr(r.right)), `${Q}: match needs at least two { left, right } rows.`); break;
      case 'numeric': need(typeof q.answer === 'number' && typeof q.tolerance === 'number' && q.tolerance >= 0, `${Q}: numeric needs "answer" and "tolerance".`); break;
      case 'dummy': need(isStr(q.clip) && (q.ask === 'plane' || q.ask === 'axis'), `${Q}: dummy needs "clip" and "ask" (plane or axis).`); break;
      default: err.push(`${Q}: unknown type "${String(q.type)}".`);
    }
  });
  return err;
}

function checkParams(kind: ActivityKind, params: unknown): string[] {
  const p = isObj(params) ? params : {};
  const e: string[] = [];
  const list = (v: unknown, name: string, min = 1): v is unknown[] => {
    if (!isArr(v) || v.length < min) { e.push(`"${name}" must be a list of at least ${min}.`); return false; }
    return true;
  };
  switch (kind) {
    case 'terms':
      if (list(p.sets, 'sets')) p.sets.forEach((s, i) => {
        if (!isObj(s) || !isStr(s.title) || !isArr(s.items) || s.items.length < 2 || !s.items.every((it) => isObj(it) && isStr(it.term) && isStr(it.def))) e.push(`sets[${i}] needs a title and at least two { term, def } items.`);
      });
      if (p.order !== undefined) {
        const o = p.order;
        if (!isObj(o) || !isStr(o.title) || !isStr(o.instruction) || !isArr(o.items) || o.items.length < 3 || !o.items.every(isStr) || !isArr(o.ends) || o.ends.length !== 2) e.push('"order" needs title, instruction, ends [first, last] and at least three items.');
      }
      break;
    case 'leverWorksheet':
      if (list(p.exercises, 'exercises')) p.exercises.forEach((x, i) => {
        if (!isObj(x)) { e.push(`exercises[${i}] is not an object.`); return; }
        for (const k of ['id', 'name', 'description', 'fulcrum', 'resistance', 'rigidBody', 'arrangement', 'reasoning']) if (!isStr(x[k])) e.push(`exercises[${i}]: missing "${k}".`);
        if (![1, 2, 3].includes(x.cls as number)) e.push(`exercises[${i}]: "cls" must be 1, 2 or 3.`);
        if (!isArr(x.movers) || !x.movers.every(isStr) || !x.movers.length) e.push(`exercises[${i}]: "movers" must list the prime movers.`);
        if (!isArr(x.fulcrumChoices) || !x.fulcrumChoices.every(isStr)) e.push(`exercises[${i}]: "fulcrumChoices" must be a list.`);
        if (!isArr(x.moverChoices) || !x.moverChoices.every(isStr)) e.push(`exercises[${i}]: "moverChoices" must be a list.`);
        if (isStr(x.arrangement)) {
          const parts = x.arrangement.trim().split(/\s+/);
          const mid: Record<string, number> = { F: 1, R: 2, M: 3 };
          if (parts.length !== 3 || new Set(parts).size !== 3 || !parts.every((q) => q in mid)) e.push(`exercises[${i}]: "arrangement" must be F, M and R in order, e.g. "M F R".`);
          else if (mid[parts[1]] !== x.cls) e.push(`exercises[${i}]: arrangement "${x.arrangement}" is class ${mid[parts[1]]}, not ${String(x.cls)}.`);
        }
      });
      break;
    case 'forceSort':
      if (list(p.items, 'items', 4)) p.items.forEach((x, i) => { if (!isObj(x) || !isStr(x.label) || (x.kind !== 'internal' && x.kind !== 'external')) e.push(`items[${i}] needs a label and kind internal or external.`); });
      break;
    case 'chainCheck':
      if (list(p.pairs, 'pairs')) p.pairs.forEach((x, i) => {
        const ok = (y: unknown) => isObj(y) && isStr(y.name) && (y.kind === 'open' || y.kind === 'closed') && isStr(y.why);
        if (!isObj(x) || !isStr(x.title) || !ok(x.a) || !ok(x.b)) e.push(`pairs[${i}] needs a title and two { name, kind, why }.`);
        else if (x.limb !== undefined && x.limb !== 'arm' && x.limb !== 'leg') e.push(`pairs[${i}]: "limb" must be arm or leg.`);
      });
      break;
    case 'checkpointMatch':
      if (list(p.joints, 'joints', 4)) p.joints.forEach((x, i) => { if (!isObj(x) || !isStr(x.name) || (x.kind !== 'stable' && x.kind !== 'mobile') || !isStr(x.malfunction)) e.push(`joints[${i}] needs name, kind (stable or mobile) and malfunction.`); });
      break;
    case 'exerciseCard':
      if (list(p.items, 'items', 2) && !p.items.every(isStr)) e.push('"items" must be text.');
      if (list(p.cards, 'cards')) p.cards.forEach((x, i) => {
        if (!isObj(x) || !isStr(x.id) || !isStr(x.name) || !isArr(x.key) || !x.key.every(isStr)) e.push(`cards[${i}] needs id, name and a key list.`);
        else if (isArr(p.items) && x.key.length !== p.items.length) e.push(`cards[${i}] ("${x.name}"): the key has ${x.key.length} entries but there are ${p.items.length} items.`);
      });
      break;
    default:
      break;
  }
  return e;
}
