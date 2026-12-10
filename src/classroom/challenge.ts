// The weekly beyond-class challenge: photos with captions, kept on this device and printed on the certificate.
import { shrinkPhoto } from './photo';
import type { ProgressStore } from './progress';
import type { Week } from './schema';
import { button, h, say } from './ui';

export function showChallenge(main: HTMLElement, w: Week, store: ProgressStore, announce: (m: string) => void): void {
  const ch = w.challenge!;
  const msg = h('div', {});
  const slots = ch.photos.map((p, i) => {
    const rec = () => store.p.photos[ch.id]?.[i];
    const img = h('img', { class: 'photo-thumb', alt: `Your photo: ${p.label}`, hidden: true });
    const file = h('input', { type: 'file', accept: 'image/*', id: `ph-${i}` });
    const caption = h('textarea', { id: `cap-${i}`, placeholder: p.caption, maxlength: 600 }, rec()?.caption ?? '');
    const remove = button('Remove photo', async () => { await store.removePhoto(ch.id, i); show(); }, '', { hidden: !rec() });
    const show = async () => {
      const r = rec();
      remove.hidden = !r;
      if (r) {
        const b = await store.photo(r.key);
        if (b) { img.src = URL.createObjectURL(b); img.hidden = false; }
      } else { img.hidden = true; img.removeAttribute('src'); }
      check();
    };
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        const small = await shrinkPhoto(f);
        await store.putPhoto(ch.id, i, small, caption.value.trim());
        announce(`Photo ${i + 1} saved.`);
        await show();
      } catch (e) { say(msg, 'fail', (e as Error).message, 'Problem'); }
    });
    caption.addEventListener('change', async () => {
      const r = rec();
      if (r) { r.caption = caption.value.trim(); await store.save(); check(); }
    });
    void show();
    return h('fieldset', {}, h('legend', {}, `Photo ${i + 1}: ${p.label}`),
      h('div', { class: 'field' }, h('label', { for: `ph-${i}` }, 'Take or choose a photo'), file),
      img, remove,
      h('div', { class: 'field' }, h('label', { for: `cap-${i}` }, 'Caption'), caption),
      h('p', { class: 'muted' }, p.caption));
  });
  const check = () => {
    const recs = ch.photos.map((_, i) => store.p.photos[ch.id]?.[i]);
    const ready = recs.every((r) => r && r.caption.length >= 10);
    if (ready && !store.p.steps[ch.id]) {
      void store.complete(ch.id, 'self', `${recs.length} photo(s) with captions`).then(() => { say(msg, 'pass', 'All photos and captions are in. They will be printed on your certificate.', 'Done'); announce('Challenge complete.'); });
    } else if (!ready) say(msg, 'info', 'Add every photo and a caption of at least a few words to complete the challenge.', 'To do');
    else say(msg, 'pass', 'All photos and captions are in. They will be printed on your certificate.', 'Done');
  };
  main.replaceChildren(h('section', { class: 'narrow-wide' },
    h('p', { class: 'crumbs' }, h('a', { href: '#/' }, 'All weeks'), ' › ', h('a', { href: `#/w/${w.id}` }, `Week ${w.number}`)),
    h('h2', {}, ch.title),
    h('p', { class: 'lede' }, ch.prompt),
    h('ol', {}, ch.steps.map((s) => h('li', {}, s))),
    h('p', { class: 'muted' }, 'Photos stay on this device until you put them in your certificate. Only photograph people who agree to it, and avoid faces if you can.'),
    slots, msg,
    h('p', {}, h('a', { href: `#/w/${w.id}`, class: 'btn' }, `Back to week ${w.number}`))));
}
