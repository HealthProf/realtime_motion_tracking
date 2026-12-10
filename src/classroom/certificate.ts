// The weekly completion certificate (PDF) that the student uploads to Canvas. It records what was done
// and HOW: auto-checked by the app, self-confirmed, done with the dummy alternative, or run on the demo.
// It is an honour-system record, not proof of attendance.
import { METHOD_HELP, METHOD_LABEL, type Method } from './activity';
import { blobToDataUrl, imageSize } from './photo';
import type { ProgressStore } from './progress';
import type { ClassroomPack, Week } from './schema';

export function slug(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'x';
}

export function certificateFileName(student: string, course: string, week: number): string {
  const words = student.trim().split(/\s+/).filter(Boolean);
  return `${words.length ? slug(words[words.length - 1]) : 'student'}-${slug(course)}-week${week}.pdf`;
}

export interface CertRow { title: string; session: string; method: Method | null; at: number | null; detail?: string }

export function certificateRows(w: Week, store: ProgressStore): CertRow[] {
  const rows: CertRow[] = [];
  for (const s of w.sessions) for (const a of s.activities) {
    const r = store.p.steps[a.id];
    rows.push({ title: a.title, session: `${s.date} ${s.deck}`, method: r?.method ?? null, at: r?.at ?? null, detail: r?.detail });
  }
  if (w.challenge) {
    const r = store.p.steps[w.challenge.id];
    rows.push({ title: `Beyond class: ${w.challenge.title}`, session: 'Challenge', method: r?.method ?? null, at: r?.at ?? null, detail: r?.detail });
  }
  return rows;
}

export async function downloadCertificate(pack: ClassroomPack, w: Week, store: ProgressStore): Promise<string> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 48;
  let y = M;
  const line = (text: string, size = 11, style: 'normal' | 'bold' = 'normal', gap = 4) => {
    doc.setFont('helvetica', style); doc.setFontSize(size);
    for (const l of doc.splitTextToSize(text, W - 2 * M) as string[]) {
      if (y > H - M) { doc.addPage(); y = M; }
      doc.text(l, M, y); y += size + gap;
    }
  };
  const rows = certificateRows(w, store);
  const done = rows.filter((r) => r.method).length;
  line(`${pack.course.code}: ${pack.course.title}`, 12, 'bold');
  line(`Week ${w.number} completion record`, 22, 'bold', 8);
  line(`Student: ${store.p.student}`, 14, 'bold');
  line(`Week: ${w.title} (${w.sessions.map((s) => s.date).join(', ')})`);
  line(`Made: ${new Date().toLocaleString()}    Completed: ${done} of ${rows.length}`);
  y += 6;
  line('How each step was completed: ' + (Object.keys(METHOD_LABEL) as Method[]).map((m) => `${METHOD_LABEL[m]} = ${METHOD_HELP[m]}`).join('; ') + '.', 9);
  y += 8;
  for (const r of rows) {
    if (y > H - M - 40) { doc.addPage(); y = M; }
    doc.setDrawColor(180); doc.line(M, y - 8, W - M, y - 8);
    line(`${r.method ? '[done]' : '[not done]'}  ${r.title}`, 11, 'bold', 3);
    line(`${r.session}.  ${r.method ? `${METHOD_LABEL[r.method]}, ${new Date(r.at!).toLocaleString()}` : 'Not completed'}${r.detail ? `.  ${r.detail}` : ''}`, 9.5, 'normal', 6);
  }
  if (w.challenge) {
    const ch = w.challenge;
    const recs = ch.photos.map((p, i) => ({ p, r: store.p.photos[ch.id]?.[i] }));
    if (recs.some((x) => x.r)) {
      doc.addPage(); y = M;
      line(`Beyond class: ${ch.title}`, 16, 'bold', 6);
      line(ch.prompt, 10, 'normal', 8);
      for (const { p, r } of recs) {
        if (!r) continue;
        const blob = await store.photo(r.key);
        if (!blob) continue;
        const { w: iw, h: ih } = await imageSize(blob);
        const maxW = W - 2 * M, maxH = 300, s = Math.min(maxW / iw, maxH / ih);
        if (y + ih * s + 60 > H - M) { doc.addPage(); y = M; }
        line(p.label, 12, 'bold');
        doc.addImage(await blobToDataUrl(blob), 'JPEG', M, y, iw * s, ih * s);
        y += ih * s + 14;
        line(`Caption: ${r.caption}`, 10, 'normal', 10);
      }
    }
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(110);
    doc.text(`Honour-system record made by the Motion Lab Classroom on the student's device. Page ${i} of ${pages}.`, M, H - 24);
    doc.setTextColor(0);
  }
  const name = certificateFileName(store.p.student, pack.course.code, w.number);
  doc.save(name);
  return name;
}
