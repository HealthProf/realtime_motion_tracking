// End-to-end test of the Classroom page against the production build, using the built-in demo body
// (?sim=1) instead of a camera. Run `npm run build` first, then:
//   CLASS_CODE="the class code" npm run e2e:classroom
// The test decrypts public/classroom/pack.json with the code to know the right answers.
// Optional: SHOTS=/some/folder saves a screenshot of every activity at laptop and phone sizes.
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert');

const PORT = 4175, BASE = `http://localhost:${PORT}/classroom.html`;
const CODE = process.env.CLASS_CODE;
const SHOTS = process.env.SHOTS;
if (!CODE) { console.error('Set CLASS_CODE to the class code.'); process.exit(2); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'classroom-e2e-'));
execFileSync('node', ['scripts/unpack-classroom.mjs', '--code', CODE, '--out', path.join(tmp, 'pack.json')], { stdio: 'pipe' });
const pack = JSON.parse(fs.readFileSync(path.join(tmp, 'pack.json'), 'utf8'));
const acts = pack.weeks.flatMap((w) => w.sessions.flatMap((s) => s.activities.map((a) => ({ ...a, week: w.id }))));
const byKind = (k) => acts.find((a) => a.kind === k);
const errors = [];

(async () => {
  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 2500));
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const stepDone = async (label) => {
      try {
        await page.waitForFunction((l) => document.querySelector('.record')?.textContent?.includes(l), label, { timeout: 30000 });
      } catch (e) {
        console.error('Page state:', await page.evaluate(() => `${location.hash} | ${document.querySelector('.record')?.textContent} | ${document.querySelector('.activity-body')?.innerText.slice(0, 1500)}`));
        throw e;
      }
    };

    // 1. The gate: a wrong code is refused; the right one opens, whatever the capitals and spaces.
    await page.goto(`${BASE}?sim=1`);
    await page.fill('#gate-code', 'not the code at all');
    await page.click('#gate-open');
    await page.waitForFunction(() => document.querySelector('#gate-error')?.textContent?.includes('does not open'), null, { timeout: 30000 });
    const messy = `  ${CODE.toUpperCase().split(' ').join('   ')} `;
    await page.fill('#gate-code', messy);
    await page.keyboard.press('Enter');
    await page.waitForSelector('#student-name', { timeout: 30000 });
    assert.match(await page.textContent('h2'), new RegExp(pack.course.title));
    assert.strictEqual(await page.locator('.week-card').count(), pack.weeks.length, 'one card per week');
    await page.fill('#student-name', 'Test Student');
    await page.press('#student-name', 'Tab');

    // 2. Keyboard navigation to a week.
    await page.locator('.week-card').first().focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.hash === '#/w/w2' && /Week 2/.test(document.querySelector('h2')?.textContent ?? ''));

    // 3. An answer-checked activity: internal or external forces.
    const fsAct = byKind('forceSort');
    await page.goto(`${BASE}?sim=1#/a/${fsAct.id}`);
    await page.waitForSelector('fieldset legend');
    const kinds = Object.fromEntries(fsAct.params.items.map((i) => [i.label, i.kind]));
    await page.evaluate((k) => {
      for (const f of document.querySelectorAll('.activity-body fieldset')) {
        const want = k[f.querySelector('legend').textContent.trim()];
        f.querySelector(`input[value="${want}"]`).checked = true;
      }
    }, kinds);
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await stepDone('Auto-checked');

    // 4. Camera activities on the demo body are recorded as Demo, never as Auto-checked.
    const pl = byKind('phaseLabel');
    await page.goto(`${BASE}?sim=1#/a/${pl.id}`);
    await page.waitForSelector('#pl-q1-1');
    await page.check('#pl-q1-1'); await page.check('#pl-q2-1'); await page.check('#pl-q3-0');
    await page.getByRole('button', { name: 'Check my predictions', exact: true }).click();
    await page.getByRole('button', { name: 'Start the demo body', exact: true }).click();
    await page.getByRole('button', { name: 'Label my movement', exact: true }).click();
    await stepDone('Demo');

    const cc = byKind('chainCheck');
    await page.goto(`${BASE}?sim=1#/a/${cc.id}`);
    await page.waitForSelector('#cc-0-a-1');
    for (const [i, pair] of cc.params.pairs.entries()) {
      await page.check(`#cc-${i}-a-${pair.a.kind === 'open' ? 0 : 1}`);
      await page.check(`#cc-${i}-b-${pair.b.kind === 'open' ? 0 : 1}`);
    }
    await page.getByRole('button', { name: 'Check my predictions', exact: true }).click();
    const testable = cc.params.pairs.flatMap((p) => (p.limb ? [p.a, p.b] : []));
    await page.selectOption('#cc-pick', String(testable.findIndex((t) => t.name === 'Squat')));
    await page.getByRole('button', { name: 'Start the demo body', exact: true }).click();
    await page.getByRole('button', { name: 'Test with the camera', exact: true }).click();
    await page.waitForFunction(() => /closed chain/i.test(document.querySelector('.activity-body')?.textContent ?? ''), null, { timeout: 20000 });
    await stepDone('Demo');

    // 5. Every activity opens without errors (and screenshots if asked).
    for (const a of acts) {
      await page.goto(`${BASE}?sim=1#/a/${a.id}`);
      await page.waitForFunction(() => !document.querySelector('.activity-body')?.textContent?.startsWith('Loading'), null, { timeout: 15000 });
      const failed = await page.locator('.activity-body .error').count();
      assert.strictEqual(failed, 0, `${a.kind} failed to start`);
      if (SHOTS) {
        fs.mkdirSync(SHOTS, { recursive: true });
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(SHOTS, `${a.kind}.png`), fullPage: true });
      }
    }
    if (SHOTS) {
      const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      const pp = await phone.newPage();
      pp.on('pageerror', (e) => errors.push(e.message));
      await pp.goto(`${BASE}?sim=1`);
      await pp.fill('#gate-code', CODE); await pp.click('#gate-open');
      await pp.waitForSelector('#student-name', { timeout: 30000 });
      await pp.screenshot({ path: path.join(SHOTS, 'phone-home.png'), fullPage: true });
      for (const k of ['dummyPlanes', 'leverWorksheet', 'phaseLabel']) {
        await pp.goto(`${BASE}?sim=1#/a/${byKind(k).id}`);
        await pp.waitForTimeout(800);
        await pp.screenshot({ path: path.join(SHOTS, `phone-${k}.png`), fullPage: true });
      }
      await phone.close();
    }

    // 6. The practice test is marked, and the attempt is still there after a reload.
    await page.goto(`${BASE}?sim=1#/q/w3`);
    await page.getByRole('button', { name: 'Start a test', exact: true }).click();
    await page.waitForSelector('.quiz-item');
    const n = await page.locator('.quiz-item').count();
    assert.strictEqual(n, 15, 'fifteen questions');
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Mark my test', exact: true }).click();
    await page.waitForFunction(() => /of 15/.test(document.body.textContent));
    await page.reload();
    await page.waitForSelector('text=Your past attempts', { timeout: 30000 });
    await page.getByRole('button', { name: 'Review', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('.quiz-item .fb').length === 15);

    // 7. The certificate names the student, the week, and how each step was done.
    await page.goto(`${BASE}?sim=1#/w/w4`);
    await page.waitForSelector('#cert-w4');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#cert-w4')]);
    assert.match(dl.suggestedFilename(), /^student-test.*week-?4.*\.pdf$|student.*4.*\.pdf$/i);
    const pdf = fs.readFileSync(await dl.path(), 'latin1');
    assert.ok(pdf.startsWith('%PDF'), 'a PDF');
    for (const s of ['Test Student', 'Week 4', 'Demo']) assert.ok(pdf.includes(s), `PDF mentions ${s}`);

    assert.deepStrictEqual(errors, [], 'no page errors');
    console.log(`Classroom e2e passed (${acts.length} activities opened).`);
  } finally {
    await browser.close();
    server.kill();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); console.error('Page errors:', errors); process.exit(1); });
