/* Segment 4 — illustrations.
   Every picture is a raster file in /assets:
   - supplied art: ten action cards (assets/cards), three office frames, and the narrator in layers (assets/narrator)
   - generated art (assets/generated): six more office poses, five everyday scenes, the lobby, speaker portraits
     and the six registration cards.
   Only the small UI icons are drawn here. */
window.ART = (() => {
  'use strict';

  /* ---------- UI icons (24 × 24) ---------- */
  const ic = body => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const S = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"';
  const icon = {
    speaker: ic(`<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" ${S} stroke-width="2"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" ${S} stroke-width="2"/>`),
    mute: ic(`<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" ${S} stroke-width="2"/><path d="M16 9.5l5 5M21 9.5l-5 5" ${S} stroke-width="2"/>`),
    replay: ic(`<path d="M4 12a8 8 0 1 0 2.4-5.7" ${S} stroke-width="2.2"/><path d="M4 4v4.5h4.5" ${S} stroke-width="2.2"/>`),
    check: ic(`<path d="M5 12.5l4.5 4.5L19 7.5" ${S} stroke-width="3.2"/>`),
    info: ic(`<circle cx="12" cy="12" r="9.5" ${S} stroke-width="2"/><path d="M12 11v6" ${S} stroke-width="2.6"/><circle cx="12" cy="7.4" r="1.5" fill="currentColor"/>`),
    act: ic(`<circle cx="12" cy="12" r="9.5" ${S} stroke-width="2"/><path d="M7.5 12h8M12.5 8.5L16 12l-3.5 3.5" ${S} stroke-width="2.4"/>`),
    arrow: ic(`<path d="M4 12h15M13 6l6 6-6 6" ${S} stroke-width="2.6"/>`),
    full: ic(`<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" ${S} stroke-width="2.2"/>`),
    fullExit: ic(`<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" ${S} stroke-width="2.2"/>`),
    back: ic(`<path d="M15 5l-7 7 7 7" ${S} stroke-width="2.4"/>`),
    fwd: ic(`<path d="M9 5l7 7-7 7" ${S} stroke-width="2.4"/>`),
    hourglass: ic(`<path d="M7 3.5h10M7 20.5h10M8 3.5c0 4.2 2 6 4 8.5-2 2.5-4 4.3-4 8.5M16 3.5c0 4.2-2 6-4 8.5 2 2.5 4 4.3 4 8.5" ${S} stroke-width="2"/><path d="M9.6 18.6c.6-1.6 1.4-2.4 2.4-3.3 1 .9 1.8 1.7 2.4 3.3z" fill="currentColor"/>`),
    pause: ic(`<rect x="6.5" y="5" width="3.6" height="14" rx="1.4" fill="currentColor"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.4" fill="currentColor"/>`),
    bulb: ic(`<path d="M9 17.5h6M10 20.5h4M12 3.5a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3.5z" ${S} stroke-width="2"/>`),
    menu: ic(`<path d="M8 6h12M8 12h12M8 18h12" ${S} stroke-width="2.2"/><circle cx="3.6" cy="6" r="1.2" fill="currentColor"/><circle cx="3.6" cy="12" r="1.2" fill="currentColor"/><circle cx="3.6" cy="18" r="1.2" fill="currentColor"/>`),
    play: ic(`<path d="M8 5.2v13.6c0 .8.9 1.3 1.6.8l10-6.8a1 1 0 0 0 0-1.6l-10-6.8C8.9 3.9 8 4.4 8 5.2z" fill="currentColor"/>`)
  };

  /* ---------- Action cards ----------
     Ten everyday actions (supplied, square lavender tiles) and six registration actions (generated, 4:3 on cream). */
  const GEN = 'assets/generated/';
  const cardImg = {
    notebook: '01-open-notebook', date: '02-write-the-date', cupboard: '03-put-clothes-in-cupboard', fold: '04-fold-shirt',
    stairs: '05-climb-stairs', right: '06-turn-right', tomato: '07-weigh-tomatoes', onion: '08-pick-up-onion',
    boil: '09-boil-water', tea: '10-add-tea-leaves'
  };
  const regCards = ['contact', 'sign', 'submit', 'tray', 'bag', 'pen'];
  const cardSrc = id => (cardImg[id] ? `assets/cards/${cardImg[id]}.webp` : regCards.includes(id) ? `${GEN}cards/${id}.webp` : null);
  const card = id => `<img${cardImg[id] ? '' : ' class="reg"'} src="${cardSrc(id)}" alt="" draggable="false">`;

  /* ---------- Speaker portraits (mother, father, staff, sister, teacher, senior) ---------- */
  const avatar = who => `<img src="${GEN}portraits/${who}.webp" alt="" draggable="false">`;

  /* ---------- Narrator: supplied illustration in layers (1254 × 1254 base; mouth shapes and eyelids cropped to fit) ---------- */
  const NAR = 'assets/narrator/';
  const narMouths = ['rest', 'shut', 'teeth', 'smile', 'open', 'wide', 'oh', 'oo', 'tongue'];
  const narEyes = ['half', 'closed'];
  const narratorSrcs = [NAR + 'base.webp', ...narMouths.map(k => `${NAR}mouth-${k}.webp`), ...narEyes.map(k => `${NAR}eyes-${k}.webp`)];
  const narrator = () => `<div class="nar-flip"><div class="nar-rig">
    <img class="nar-base" src="${NAR}base.webp" alt="" draggable="false">
    <div class="nar-eyes">${narEyes.map(k => `<img data-k="${k}" src="${NAR}eyes-${k}.webp" alt="" draggable="false">`).join('')}</div>
    <div class="nar-mouth">${narMouths.map(k => `<img data-k="${k}"${k === 'rest' ? ' class="on"' : ''} src="${NAR}mouth-${k}.webp" alt="" draggable="false">`).join('')}</div>
  </div></div>`;

  /* ---------- Scenes: the lobby (Screen 01) and the five everyday places (Screens 04–08) ---------- */
  const SCENE_ALT = {
    lobby: 'A senior student points Ananya along the corridor towards Room 12.',
    kitchen: 'A kitchen counter with a pan on the stove, two cups and a jar of tea leaves.',
    market: 'A market stall with tomatoes, onions and a weighing scale.',
    station: 'A railway platform with stairs and a sign pointing right.',
    chore: 'A bedroom with clothes laid out on a bench beside an open cupboard.',
    classroom: 'A classroom desk with a closed notebook and a pen.'
  };
  const sceneSrc = id => `${GEN}${id}.webp`;
  const scene = id => `<img class="scene-img" src="${sceneSrc(id)}" alt="${SCENE_ALT[id]}" draggable="false">`;
  const lobby = () => scene('lobby');

  return { icon, card, cardSrc, avatar, narrator, narratorSrcs, lobby, scene, sceneSrc };
})();
