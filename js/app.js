/* Segment 4 — Instructions and Debrief
   Screen controller, voice, feedback, reusable activities and the 17 storyboard screens.
   Layout follows LAYOUT-FORMATS.md (the Segment 6 layout spec) at its 1280 × 720 design size:
   - F1 stages screen (roadmap) → F2 opening scene per stage (picture, caption that follows the voice, a button);
   - G1 two cards: the question card on the left (question, answers, picture), the board card on the right (what the
     learner hears or reads: the speaker's words, or the office scene);
   - G2 centre stack: the swipe cards of Screen 03 (instruction or information?);
   - G4 one teaching card: the learning screens (02, 09, 17), which carry no marks and end with a button;
   - feedback is a toast at the top centre over the header, with "Next question" once the answer is right or shown.
   Help on a wrong try: 1st = why it's wrong · then a hint glows · then the answer. Two tries for "pick one answer",
   for putting actions in order and per swipe card; three for "tap the word" (a wrong word greys out).
   Animation: GSAP (+ Draggable for drag-and-drop) and canvas-confetti.

   QA helpers (query string):  ?screen=12  start at a storyboard screen when Start is pressed
                               ?t=20       round timer in seconds (default 120)
                               ?fast       no speech, 10× animation speed                                        */
(() => {
  'use strict';
  gsap.registerPlugin(Draggable);

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; };
  const Q = new URLSearchParams(location.search);
  const FAST = Q.has('fast');
  const ROUND_SECONDS = +Q.get('t') || 120;
  const I = ART.icon;

  // *word* marks an action word, _word_ marks a signal word ("then", "please")
  const fmt = t => t.replace(/\*(.+?)\*/g, '<b class="hl a">$1</b>').replace(/_(.+?)_/g, '<b class="hl m">$1</b>');
  const plain = t => t.replace(/[*_]/g, '');
  const norm = t => plain(t).replace(/\s+/g, ' ').trim().toLowerCase();

  const stage = $('#stage'), view = $('#view'), qcard = $('#qcard'), bcard = $('#bcard'), tcard = $('#tcard');
  const sayEl = $('#say'), pip = $('#pip'), officeEl = $('#office'), toastEl = $('#toast');
  const dotsEl = $('#dots'), titleEl = $('#title'), stageIc = $('#stage-ic'), timerEl = $('#timer'), timerTxt = $('#timer-txt');
  const hintBtn = $('#btn-hint'), pauseBtn = $('#btn-pause'), modal = $('#modal'), hub = $('#hub');

  /* ---------- stage scaling (1280 × 720 design size) ---------- */
  const W = 1280, H = 720;
  const fit = () => gsap.set(stage, { xPercent: -50, yPercent: -50, scale: Math.min(innerWidth / W, innerHeight / H) });
  addEventListener('resize', fit);
  fit();
  if (FAST) gsap.globalTimeline.timeScale(10);
  // an element's box in stage pixels
  const boxOf = el => { const s = stage.getBoundingClientRect(), r = el.getBoundingClientRect(), k = s.width / W; return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k }; };

  /* ---------- stages ---------- */
  const STAGES = [
    { name: 'Multi-Step Instructions', icon: '📝', color: '#3557C5', first: 0, last: 8, min: 12, pic: 'assets/generated/lobby.webp',
      blurb: 'Spot an instruction, find the action words and follow the steps in order, in five everyday places.',
      stats: [['6', 'activities'], ['2 min', 'for each round']] },
    { name: 'Help Ananya Follow Instructions', icon: '🏢', color: '#1F8A5B', first: 9, last: 16, min: 7, pic: 'assets/office-arrival.webp',
      blurb: 'Help Ananya follow the officer’s instructions and finish her registration in Room 12.',
      stats: [['6', 'questions'], ['No', 'time limit']] }
  ];
  const stageOf = i => (i <= STAGES[0].last ? 0 : 1);

  /* ---------- voices ---------- */
  const SPEAKERS = {
    narrator: { label: 'Narrator', g: 'f', pitch: 1.05, rate: .92 },
    officer: { label: 'Officer', g: 'm', pitch: .75, rate: .9 },
    ananya: { label: 'Ananya', g: 'f', pitch: 1.3, rate: .95 },
    mother: { label: 'Mother', g: 'f', pitch: 1.1, rate: .9 },
    father: { label: 'Father', g: 'm', pitch: .85, rate: .9 },
    staff: { label: 'Railway staff', g: 'm', pitch: 1, rate: .92 },
    sister: { label: 'Elder sister', g: 'f', pitch: 1.35, rate: .95 },
    teacher: { label: 'Teacher', g: 'f', pitch: .95, rate: .9 }
  };
  const PORTRAITS = new Set(['mother', 'father', 'staff', 'sister', 'teacher']);
  const synth = window.speechSynthesis;
  let voices = [];
  const loadVoices = () => { voices = synth ? synth.getVoices().filter(v => /^en/i.test(v.lang)) : []; };
  if (synth) { loadVoices(); synth.addEventListener && synth.addEventListener('voiceschanged', loadVoices); }
  const MALE = /\bmale|daniel|rishi|alex|fred|david|ravi|george|aaron|arthur|oliver|thomas|gordon|james/i;
  const FEMALE = /female|samantha|veena|karen|moira|tessa|zira|heera|susan|victoria|fiona|kate|serena|lekha|isha|google us english/i;
  const pickVoice = g => {
    const rank = v => (/en[-_]IN/i.test(v.lang) ? 0 : /en[-_]GB/i.test(v.lang) ? 1 : 2);
    const pool = voices.filter(v => (g === 'm' ? MALE.test(v.name) && !/female/i.test(v.name) : FEMALE.test(v.name)));
    return (pool.length ? pool : voices).slice().sort((a, b) => rank(a) - rank(b))[0] || null;
  };

  /* Narrator: the supplied picture in layers. The mouth follows the words being spoken and the eyes blink. */
  const narratorRig = (() => {
    let root = null, cur = 'rest', text = '', pos = 0, synced = false, hold = 0, ticker = null, blinking = null;
    const mouth = k => {
      if (!root || k === cur) return;
      $(`.nar-mouth [data-k="${cur}"]`, root).classList.remove('on');
      $(`.nar-mouth [data-k="${k}"]`, root).classList.add('on');
      cur = k;
    };
    const eyes = k => { if (root) $$('.nar-eyes img', root).forEach(i => i.classList.toggle('on', i.dataset.k === k)); };
    const shape = i => {
      const c = text[i], n = text[i + 1] || '';
      if ('mbp'.includes(c)) return 'shut';
      if (c === 'l' || (c === 't' && n === 'h')) return 'tongue';
      if (c === 'a') return 'wide';
      if (c === 'e') return 'open';
      if (c === 'i' || c === 'y') return 'smile';
      if (c === 'o') return n === 'o' || n === 'u' ? 'oo' : 'oh';
      if ('uwq'.includes(c)) return 'oo';
      if ('dntkg'.includes(c)) return 'smile';
      return 'teeth';
    };
    const stopTalk = () => { clearInterval(ticker); ticker = null; mouth('rest'); };
    // One letter per tick. With word timing from the voice we wait at each gap for the next word; without it we read on at a steady pace.
    const step = () => {
      if (!root || !root.isConnected) return stopTalk();
      if (hold) { hold--; return mouth('rest'); }
      if (pos >= text.length) { if (!synced) { pos = 0; hold = 4; } return mouth('rest'); }
      const c = text[pos];
      if (/[a-z0-9]/.test(c)) { mouth(shape(pos)); pos++; return; }
      if (synced) return mouth('rest');
      pos++;
      if (/[,.:;?!]/.test(c)) { hold = c === ',' ? 2 : 4; mouth('rest'); } else step();
    };
    const blink = () => {
      if (!root || !root.isConnected) return;
      const tl = gsap.timeline({ onComplete: () => { blinking = gsap.delayedCall(gsap.utils.random(2.2, 5), blink); } });
      const once = () => tl.call(eyes, ['half'], '+=.01').call(eyes, ['closed'], '+=.045').call(eyes, ['half'], '+=.09').call(eyes, [null], '+=.045');
      once();
      if (Math.random() < .2) { tl.to({}, { duration: .14 }); once(); }
      blinking = tl;
    };
    return {
      mount(el) { this.unmount(); root = el; cur = 'rest'; blinking = gsap.delayedCall(1.6, blink); },
      unmount() { stopTalk(); if (blinking) blinking.kill(); blinking = null; root = null; },
      talk(on, line) {
        clearInterval(ticker); ticker = null;
        if (!on || !root) return mouth('rest');
        text = (line || '').toLowerCase(); pos = 0; synced = false; hold = 0;
        ticker = setInterval(step, 72); step();
      },
      sync(i) { synced = true; pos = i; hold = 0; }
    };
  })();
  ART.narratorSrcs.forEach(src => { new Image().src = src; });

  const talk = (who, on, line) => {
    $$(`[data-char="${who}"]`).forEach(el => el.classList.toggle('talking', on));
    if (who === 'narrator') narratorRig.talk(on, line);
    if (who === 'ananya' || who === 'officer') OfficeLips.talk(who, on, line);
  };

  /* ---------- read-along: the word being read aloud is marked ---------- */
  const wrapWords = el => {
    const walk = node => {
      for (const ch of [...node.childNodes]) {
        if (ch.nodeType === 3) {
          const frag = document.createDocumentFragment();
          for (const part of ch.textContent.split(/(\s+)/)) {
            if (!part) continue;
            if (/^\s+$/.test(part)) frag.append(part);
            else { const s = document.createElement('span'); s.className = 'rw'; s.textContent = part; frag.append(s); }
          }
          ch.replaceWith(frag);
        } else if (ch.nodeType === 1 && !ch.classList.contains('rw') && !ch.classList.contains('note')) walk(ch);
      }
    };
    walk(el);
    return $$('.rw', el);
  };
  const reader = (() => {
    let spans = [], starts = [], timer = null, cur = -1;
    const set = i => { if (i === cur) return; if (spans[cur]) spans[cur].classList.remove('speak'); cur = i; if (spans[i]) spans[i].classList.add('speak'); };
    return {
      start(el, text) {
        this.stop();
        if (!el) return;
        spans = $$('.rw', el);
        if (!spans.length) spans = wrapWords(el);
        const t = text.toLowerCase(); let p = 0;
        starts = spans.map(s => { const w = s.textContent.toLowerCase().replace(/^[^\w’']+|[^\w’']+$/g, ''); const k = w ? t.indexOf(w, p) : -1; if (k < 0) return p; p = k + w.length; return k; });
      },
      at(ci) { if (!spans.length) return; let i = 0; while (i + 1 < starts.length && starts[i + 1] <= ci) i++; set(i); },
      timed(secs) { // no word timing from the voice: step through the words at an even pace
        if (!spans.length) return;
        if (timer) timer.kill();
        let i = 0; const dt = secs / spans.length; set(0);
        const tick = () => { i++; if (i < spans.length) { set(i); timer = gsap.delayedCall(dt, tick); } };
        timer = gsap.delayedCall(dt, tick);
      },
      stop() { if (timer) timer.kill(); timer = null; set(-1); spans = []; starts = []; cur = -1; }
    };
  })();

  /* Where a spoken line shows. In an opening scene every line is the caption under the picture. Inside a stage the
     narrator is voice only (her words are already on screen); a character's line marks their row in the board card
     (Stage 1) or fills the speech strip under the office (Stage 2). Returns the element to read along in. */
  const showLine = (who, text, el) => {
    const cap = $('.op-cap', view);
    if (cap) {
      cap.innerHTML = `${who !== 'narrator' ? `<b>${SPEAKERS[who].label}:</b> ` : ''}<span class="cap-txt">${fmt(text)}</span>`;
      return $('.cap-txt', cap);
    }
    if (who === 'narrator') return el || null;
    const row = $$('.row', bcard).find(r => norm($('.rtxt', r).textContent) === norm(text));
    if (row) { row.classList.add('speaking'); return $('.rtxt', row); }
    if (!sayEl.dataset.on) return null;
    const sp = SPEAKERS[who];
    sayEl.dataset.char = who;
    sayEl.innerHTML = `${PORTRAITS.has(who) ? `<span class="av">${ART.avatar(who)}</span>` : `<span class="av ini" data-who="${who}">${sp.label[0]}</span>`}
      <div><b class="who">${sp.label}</b><p class="txt">${fmt(text)}</p></div><i class="waves"><b></b><b></b><b></b></i>`;
    sayEl.hidden = false;
    return $('.txt', sayEl);
  };

  // One line at a time: every say() joins a queue, so voices never overlap. All waits run on the GSAP clock so Pause stops them.
  let gen = 0, chain = Promise.resolve(), pending = 0, stopCurrent = null;
  function utter(who, text, el) {
    return new Promise(res => {
      const sp = SPEAKERS[who], clean = plain(text), words = clean.split(/\s+/).length;
      let done = false, timer = null, timed = false, boundary = false;
      const dur = FAST ? .3 : .9 + words * .34;
      const finish = () => {
        if (done) return;
        done = true;
        if (timer) timer.kill();
        talk(who, false); reader.stop();
        $$('.row.speaking').forEach(r => r.classList.remove('speaking'));
        stopCurrent = null;
        gsap.delayedCall(.2, res);
      };
      const byClock = () => { timed = true; timer = gsap.delayedCall(dur, finish); reader.timed(dur * .9); };
      stopCurrent = () => { try { synth && synth.cancel(); } catch (e) { /* ignore */ } finish(); };
      reader.start(showLine(who, text, el), clean);
      talk(who, true, clean);
      if (FAST || !synth || !voices.length) return byClock();
      const u = new SpeechSynthesisUtterance(clean), v = pickVoice(sp.g);
      if (v) { u.voice = v; u.lang = v.lang; }
      u.pitch = sp.pitch; u.rate = sp.rate;
      u.onend = finish;
      u.onboundary = e => {
        if (done || e.name === 'sentence') return;
        boundary = true; reader.at(e.charIndex);
        if (who === 'narrator') narratorRig.sync(e.charIndex);
        else OfficeLips.sync(who, e.charIndex);
      };
      u.onerror = () => { if (!done && !timed) { if (timer) timer.kill(); byClock(); } };
      gsap.delayedCall(.7, () => { if (!done && !boundary && !timed) reader.timed(Math.max(.4, dur - .7)); }); // voices without word timing
      timer = gsap.delayedCall(3 + words * .7, finish); // safety net if the browser never reports the end
      synth.speak(u);
    });
  }
  function say(who, text, el) {
    const g = gen;
    pending++;
    const p = chain.then(() => (g === gen ? utter(who, text, el) : null)).then(() => { if (g === gen) pending--; });
    chain = p;
    return p.then(() => (g === gen ? undefined : new Promise(() => {})));
  }
  function hush() { gen++; pending = 0; if (stopCurrent) stopCurrent(); chain = Promise.resolve(); reader.stop(); }

  let actx;
  function sfx(kind) {
    if (FAST) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const tone = (f, at, dur, type = 'sine', vol = .1) => {
        const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + at;
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + .05);
      };
      if (kind === 'ok') { tone(660, 0, .16); tone(880, .11, .26); }
      else if (kind === 'no') { tone(233, 0, .2, 'triangle', .09); tone(196, .13, .26, 'triangle', .08); }
      else if (kind === 'done') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .13, .5, 'sine', .09));
      else if (kind === 'reveal') { tone(523, 0, .2, 'sine', .07); tone(659, .12, .3, 'sine', .07); }
      else if (kind === 'swish') {
        const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
        o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(260, t + .25);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.04, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .3);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .35);
      } else tone(520, 0, .06, 'sine', .04);
    } catch (e) { /* audio not available */ }
  }

  /* ---------- header ---------- */
  $('#btn-back').innerHTML = I.back; pauseBtn.innerHTML = I.pause; $('#btn-replay').innerHTML = I.speaker; $('#btn-jump').innerHTML = I.menu;
  let replayFn = null, hintText = null, ctxNow = null;
  $('#btn-replay').addEventListener('click', () => { if (replayFn && !pending) { sfx('tap'); replayFn(); } });
  $('#btn-back').addEventListener('click', () => { sfx('tap'); toHub(); });
  pauseBtn.addEventListener('click', pause);
  hintBtn.addEventListener('click', () => { if (hintText && ctxNow && !pending) { sfx('tap'); ctxNow.fb('info', hintText); } });
  const setHint = t => { hintText = t; hintBtn.hidden = !t; if (!toastEl.hidden) sizeToast(); };
  const setHeader = i => {
    const S = STAGES[stageOf(i)];
    titleEl.textContent = S.name; stageIc.textContent = S.icon;
    dotsEl.innerHTML = Array.from({ length: S.last - S.first + 1 }, (_, k) => {
      const j = S.first + k;
      return `<span class="dot${j < i ? ' done' : j === i ? ' now' : ''}"></span>`;
    }).join('');
  };

  /* ---------- feedback toast (top centre, over the header) ---------- */
  const TOAST = { good: ['proud', 'check', 'That’s it!'], fix: ['thinking', 'bulb', 'Not quite.'], show: ['base', 'bulb', 'Here it is.'], info: ['listening', 'speaker', ''] };
  // centred on the screen and as wide as the gap between the progress dots and the Hint / Pause button allows (14 px clear each side)
  function sizeToast() {
    const dl = 60 + dotsEl.offsetLeft, first = !hintBtn.hidden ? hintBtn : pauseBtn, rl = 60 + first.offsetLeft; // offsets are from the header row
    const w = Math.max(280, Math.min(760, 2 * Math.min(640 - dl - 14, rl - 14 - 640)));
    toastEl.style.width = `${w}px`; toastEl.style.left = `${640 - w / 2}px`;
  }
  function showToast(kind, text, next) {
    const [sw, ic, label] = TOAST[kind];
    toastEl.dataset.kind = kind;
    toastEl.innerHTML = `<span class="t-sw"><img src="assets/swiftee/${sw}.webp" alt=""><i class="t-badge">${I[ic]}</i></span>
      <p class="t-msg">${label ? `<b>${label}</b> ` : ''}${fmt(text)}</p>${next ? `<button type="button" class="btn primary t-next">${next}</button>` : ''}`;
    toastEl.hidden = false;
    stage.classList.add('toasting');
    sizeToast();
    gsap.fromTo(toastEl, { y: -14, opacity: 0 }, { y: 0, opacity: 1, duration: .3, ease: 'power2.out' });
  }
  const hideToast = () => { toastEl.hidden = true; toastEl.innerHTML = ''; stage.classList.remove('toasting'); };
  const spoken = (kind, text) => `${TOAST[kind][2]} ${plain(text)}`.trim();

  /* ---------- timer: a half ring that empties as time passes; amber in the last 30 s ---------- */
  const ARC = 100.53; // length of the half ring (radius 32)
  let timerTween = null;
  const killTimer = () => { if (timerTween) timerTween.kill(); timerTween = null; timerEl.hidden = true; timerEl.classList.remove('warn', 'zero'); };
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function startTimer(c, secs = ROUND_SECONDS) {
    killTimer();
    const bar = $('.tp', timerEl), st = { p: 0 };
    timerEl.hidden = false; bar.style.strokeDashoffset = 0; timerTxt.textContent = clock(secs);
    if (!toastEl.hidden) sizeToast();
    timerTween = gsap.to(st, {
      p: 1, duration: FAST ? secs * 10 : secs, ease: 'none',
      onUpdate: () => { const left = secs * (1 - st.p); bar.style.strokeDashoffset = ARC * st.p; timerTxt.textContent = clock(Math.ceil(left)); timerEl.classList.toggle('warn', left <= 30); },
      onComplete: () => { // time is up: this screen starts again
        timerEl.classList.add('zero');
        stage.classList.add('lapsed');
        hush(); sfx('no');
        openModal({ pic: 'assets/swiftee/thinking.webp', title: 'Time is up', text: 'Let’s try this one again.', actions: [['Try again', () => c.restart()]] });
        c.say('narrator', 'Time is up. Let’s try this one again.');
      }
    });
  }

  /* ---------- pop-ups and pause ---------- */
  function openModal({ pic, title, text, actions = [] }) {
    modal.innerHTML = `<div class="m-card">${pic ? `<img class="m-pic" src="${pic}" alt="">` : ''}<h2>${title}</h2>${text ? `<p>${text}</p>` : ''}<div class="m-actions"></div></div>`;
    actions.forEach(([label, fn, kind = 'primary']) => {
      const b = html(`<button type="button" class="btn ${kind}">${label}</button>`);
      b.addEventListener('click', () => { sfx('tap'); closeModal(); fn(); }, { once: true });
      $('.m-actions', modal).append(b);
    });
    modal.hidden = false;
    const first = $('.m-actions button', modal);
    if (first) first.focus({ preventScroll: true });
  }
  const closeModal = () => { modal.hidden = true; modal.innerHTML = ''; };
  let paused = false;
  function pause() { // stops the timer, the voice and every animation
    if (paused || stage.dataset.layout === 'hub') return;
    paused = true; sfx('tap');
    gsap.globalTimeline.pause();
    try { synth && synth.pause(); } catch (e) { /* ignore */ }
    narratorRig.talk(false); OfficeLips.stop();
    openModal({ pic: 'assets/swiftee/listening.webp', title: 'Paused', text: 'Take a break. Your place is kept.',
      actions: [['Resume', resume], ['Back to the stages', () => { resume(); toHub(); }, 'ghost']] });
  }
  function resume() {
    if (!paused) return;
    paused = false;
    gsap.globalTimeline.resume();
    try { synth && synth.resume(); } catch (e) { /* ignore */ }
  }

  /* ---------- small helpers ---------- */
  const shake = els => new Promise(r => gsap.to(els, { keyframes: { x: [0, -7, 7, -4, 4, 0] }, duration: .42, ease: 'power1.inOut', onComplete: r }));
  const pop = el => gsap.fromTo(el, { scale: 1.08 }, { scale: 1, duration: .3, ease: 'back.out(2.5)' });
  const flash = (els, cls, secs) => { const list = (Array.isArray(els) ? els : [els]).filter(Boolean); list.forEach(e => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }); gsap.delayedCall(secs, () => list.forEach(e => e.classList.remove(cls))); };
  const pulse = els => flash(els, 'pulse', 2.7); // hint: the key word pulses (1.3 s × 2)
  const glow = els => flash(els, 'glow', 3.7);   // answer shown: the right answer glows (1.2 s × 3)
  const onKey = (el, fn) => el.addEventListener('keydown', e => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(); } });
  const preload = ids => ids.forEach(id => { const src = ART.cardSrc(id); if (src) new Image().src = src; });
  let loops = [], cleanups = [];
  const loop = (target, vars) => { loops.push(gsap.to(target, { repeat: -1, ...vars })); };

  /* ---------- drag-and-drop with a tap / keyboard alternative ----------
     Drag a card onto a target, or tap (Enter) a card to select it and tap (Enter) a target to place it. */
  function placeable(cards, targets, { onPlace, onTap }) {
    let sel = null, locked = false;
    const select = card => {
      if (sel) sel.classList.remove('selected');
      sel = card;
      if (card) card.classList.add('selected');
      targets.forEach(t => t.classList.toggle('armed', !!card));
    };
    const once = fn => { let last = 0; return () => { const n = performance.now(); if (n - last < 300) return; last = n; fn(); }; };
    const place = (card, t) => { gsap.set(card, { x: 0, y: 0 }); onPlace(card, t); };
    cards.forEach(card => {
      const tap = once(() => {
        if (locked || card.classList.contains('locked')) return;
        sfx('tap');
        if (onTap && onTap(card)) return select(null);
        select(sel === card ? null : card);
      });
      card._drag = Draggable.create(card, {
        type: 'x,y', zIndexBoost: false, minimumMovement: 8, dragClickables: true,
        onClick() { tap(); },
        onDragStart() { select(null); card.classList.add('dragging'); },
        onDragEnd() {
          card.classList.remove('dragging');
          const t = targets.find(t => this.hitTest(t, '30%'));
          if (t && !locked) place(card, t);
          else gsap.to(card, { x: 0, y: 0, duration: .35, ease: 'back.out(1.4)' }); // a missed drop always returns the card
        }
      })[0];
      card.addEventListener('click', tap);
      onKey(card, tap);
    });
    targets.forEach(t => {
      const act = () => { if (locked || !sel) return; const c = sel; select(null); place(c, t); };
      t.addEventListener('click', e => { if (!e.target.closest('.card')) act(); });
      onKey(t, act);
    });
    return {
      lock(b) { locked = b; if (b) select(null); cards.forEach(c => c._drag && c._drag.enabled(!b)); },
      release(card) { if (card._drag) { card._drag.kill(); card._drag = null; } }
    };
  }

  /* ---------- put the actions in order: cards on top, numbered boxes under them ---------- */
  function sequence(host, cardData, order, onCheck) {
    const seq = html(`<div class="seq n${cardData.length}"><div class="tray">${cardData.map(() => '<div class="cell home"></div>').join('')}</div>
      <div class="seq-arrow">${I.arrow}</div>
      <div class="slots">${['First', 'Next'].map((n, i) => `<div class="cell slot" role="button" tabindex="0" aria-label="Box ${i + 1}, ${n}"><span class="num">${i + 1}</span><span class="cap">${n}</span></div>`).join('')}</div></div>`);
    host.append(seq);
    const homes = $$('.home', seq), slots = $$('.slot', seq);
    const cards = cardData.map(([id, label], i) => {
      const el = html(`<div class="card" role="button" tabindex="0" data-id="${id}" aria-label="${label}"><div class="pic">${ART.card(id)}</div><div class="lbl">${label}</div><i class="tick">${I.check}</i></div>`);
      el._home = homes[i];
      homes[i].append(el);
      return el;
    });
    const inSlot = card => card.parentElement.classList.contains('slot');
    const refresh = () => slots.forEach(s => s.classList.toggle('filled', !!$('.card', s)));
    const goHome = card => { card._home.append(card); gsap.set(card, { x: 0, y: 0 }); pop(card); };
    const pl = placeable(cards, slots, {
      onTap: card => { if (!inSlot(card)) return false; goHome(card); refresh(); return true; },
      onPlace: (card, slot) => {
        const prev = $('.card', slot);
        if (prev && prev !== card) goHome(prev);
        slot.append(card); pop(card); sfx('tap'); refresh();
        if (slots.every(s => $('.card', s))) {
          pl.lock(true); // no second check while feedback plays
          onCheck(slots.map(s => $('.card', s).dataset.id).join() === order.join(), api);
        }
      }
    });
    const api = {
      reset() { cards.forEach(c => inSlot(c) && goHome(c)); refresh(); pl.lock(false); },
      shake: () => shake(slots.map(s => $('.card', s))),
      good() { slots.forEach(s => $('.card', s).classList.add('right')); },
      async demo(c) { // show the right order
        cards.forEach(k => inSlot(k) && goHome(k)); refresh();
        await c.wait(.5);
        for (let i = 0; i < order.length; i++) {
          const card = cards.find(k => k.dataset.id === order[i]);
          slots[i].append(card); card.classList.add('right'); pop(card); sfx('tap'); refresh();
          await c.wait(.6);
        }
        glow(slots.map(s => $('.card', s)));
      }
    };
    gsap.from(cards, { y: 20, opacity: 0, stagger: .08, duration: .4, ease: 'back.out(1.6)' });
    return api;
  }
  // the finished order, shown read-only
  const orderDone = (host, cardData, order) => {
    const seq = html(`<div class="seq n${cardData.length}"><div class="slots">${order.map((id, i) => { const [, label] = cardData.find(k => k[0] === id);
      return `<div class="cell slot filled"><span class="num">${i + 1}</span><div class="card right" style="cursor:default"><div class="pic">${ART.card(id)}</div><div class="lbl">${label}</div><i class="tick">${I.check}</i></div></div>`; }).join('')}</div></div>`);
    host.append(seq);
  };

  /* ---------- Type 2: pick one answer (2 tries, then the answer is shown) ----------
     Resolves true when the answer had to be shown, false when the learner found it. */
  function choice(c, host, { options, hint, whyWrong, onHint }) {
    return new Promise(resolve => {
      const box = html(`<div class="opts">${options.map((o, i) => `<button type="button" class="opt"><span class="ltr">${'ABC'[i]}</span><span class="otxt">${fmt(o.text)}</span></button>`).join('')}</div>`);
      host.append(box);
      const els = $$('.opt', box), right = els[options.findIndex(o => o.correct)];
      let busy = false, misses = 0;
      // the options rise in one by one, then a blue sweep runs over them once
      gsap.from(els, { y: 8, opacity: 0, stagger: .08, duration: .3, clearProps: 'all', onComplete: () => els.forEach((e, i) => gsap.delayedCall(i * .12, () => { e.classList.add('sweep'); gsap.delayedCall(.32, () => e.classList.remove('sweep')); })) });
      const finish = shown => {
        els.forEach(e => { if (e !== right) e.classList.add('off'); });
        right.classList.add('right'); pop(right);
        if (shown) glow(right);
        resolve(shown);
      };
      els.forEach((el, i) => el.addEventListener('click', async () => {
        if (busy || el.classList.contains('wrong')) return;
        busy = true;
        if (pending) hush(); // the learner acted: the narrator stops mid-line
        hideToast();
        if (options[i].correct) { sfx('ok'); return finish(false); }
        el.classList.add('wrong'); sfx('no'); misses++;
        await shake(el);
        if (misses === 1) { setHint(hint); if (onHint) onHint(); busy = false; c.fb('fix', `${whyWrong(options[i])} ${hint}`); } // they can try again while it is read
        else { sfx('reveal'); finish(true); }
      }));
    });
  }

  /* ---------- tap the action word (3 tries; a wrong word greys out) ---------- */
  function wordTiles(c, host, { words, correct, hint, onHint }) {
    return new Promise(resolve => {
      const box = html(`<div class="tiles">${words.map(w => `<button type="button" class="tile">${w}</button>`).join('')}</div>`);
      host.append(box);
      const els = $$('.tile', box);
      let busy = false, misses = 0;
      gsap.from(els, { y: 10, opacity: 0, stagger: .06, duration: .3, ease: 'back.out(1.6)', clearProps: 'all' });
      const finish = shown => { els[correct].classList.add('right'); pop(els[correct]); if (shown) glow(els[correct]); els.forEach((e, i) => i !== correct && e.classList.add('out')); resolve(shown); };
      els.forEach((el, i) => el.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        if (pending) hush();
        hideToast();
        if (i === correct) { sfx('ok'); return finish(false); }
        el.classList.add('wrong'); sfx('no'); misses++;
        await shake(el);
        el.classList.remove('wrong'); el.classList.add('out');
        if (misses === 1) { busy = false; c.fb('fix', `‘${words[i]}’ does not tell Ananya what to do.`); }
        else if (misses === 2) { setHint(hint); if (onHint) onHint(); busy = false; c.fb('fix', hint); }
        else { sfx('reveal'); finish(true); }
      }));
    });
  }

  /* ---------- Stage 2: the registration office ----------
     Nine illustrations ("shots") of the same room, one for each moment of the story. Ananya's state carries from
     screen to screen: standing → seated → holding the form → writing → form in the tray → bag collected → leaving.
     #office is the full 1920 × 1080 scene; place() scales, moves and crops it into a box on the stage (the opening
     picture, or the office slot in the board card). Shots are cross-faded and moved with a GSAP camera. Each has an
     overlay (.fx) in picture pixels (1672 × 941) for the mouth sprites or, where a pose has none, a speaking badge.
     What Ananya writes appears on #pip, her copy of the form. */
  const office = (() => {
    const root = officeEl, K = 1920 / 1672, G = 'assets/generated/office-';
    const SHOTS = {
      arrive: { src: 'assets/office-arrival.webp', alt: 'Ananya walks into the registration office. The officer greets her from his desk.' },
      stand: { src: 'assets/office-standing.webp', alt: 'Ananya stands by the visitor chair. A registration form, a pen and a tray are on the desk.' },
      desk: { src: 'assets/office-officer-closeup.webp', alt: 'Close-up of the officer at his desk with the registration form, a pen and the tray.' },
      seated: { src: G + 'seated.webp', alt: 'Ananya sits in the visitor chair opposite the officer.', officer: [1098, 104] },
      taking: { src: G + 'take-form-corrected.webp', alt: 'Ananya takes a registration form from the officer.', officer: [1092, 108] },
      writing: { src: G + 'writing.webp', alt: 'Ananya leans over the desk and writes on her registration form.', officer: [1086, 112] },
      submitting: { src: G + 'submit.webp', alt: 'Ananya places her completed form in the tray.' },
      collecting: { src: G + 'collect-bag.webp', alt: 'Ananya picks up her bag from the visitor chair.' },
      leaving: { src: G + 'leaving.webp', alt: 'Ananya walks out of the office and waves goodbye to the officer.' }
    };
    root.innerHTML = Object.entries(SHOTS).map(([id, s]) => `<div class="shot" data-shot="${id}"><img data-src="${s.src}" alt="${s.alt}" draggable="false"><div class="fx">
      ${OfficeLips.markup(id)}${s.officer ? `<span class="talk-badge" data-char="officer" style="left:${s.officer[0]}px;top:${s.officer[1]}px"><b></b><b></b><b></b></span>` : ''}
    </div></div>`).join('');

    const shots = $$('.shot', root), shot = id => shots.find(s => s.dataset.shot === id);
    const INK = { name: $('#pip-name'), contact: $('#pip-contact'), sign: $('#pip-sign') };
    INK.sign.style.strokeDasharray = 100; // the path declares pathLength="100"
    gsap.set(shots, { transformOrigin: '0 0', autoAlpha: 0 });

    // Camera: centre the scene on (cx, cy) at zoom k, never showing past the edges of the picture.
    const VIEW = {
      full: [960, 540, 1], door: [420, 470, 1.3],
      chair: [640, 600, 1.16],  // seated: Ananya settling into the chair
      hands: [1010, 520, 1.22], // taking: the form passing from the officer to Ananya
      form: [800, 600, 1.42],   // writing: Ananya's pen on the form
      tray: [1230, 640, 1.2],   // submitting: the form going into the tray
      bag: [640, 620, 1.14],    // collecting: Ananya lifting her bag
      exit: [560, 540, 1.1]     // leaving: Ananya at the door
    };
    const camVars = name => {
      const [cx, cy, k] = VIEW[name];
      return { scale: k, x: Math.min(0, Math.max(1920 - 1920 * k, 960 - cx * k)), y: Math.min(0, Math.max(1080 - 1080 * k, 540 - cy * k)) };
    };
    const inked = (key, on) => (key === 'sign' ? { strokeDashoffset: on ? 0 : 100 } : { clipPath: `inset(0% ${on ? 0 : 100}% 0% 0%)` });
    let ob = null, cur = 'arrive', loaded = null;
    // Offset from the form copy's resting place to a point in the picture (picture px, uncropped view).
    const fromPip = (px, py) => ({
      x: ob.x + px * K * ob.s - (pip.offsetLeft + pip.offsetWidth / 2),
      y: ob.y + py * K * ob.s - (pip.offsetTop + pip.offsetHeight / 2)
    });
    const hold = s => gsap.to({}, { duration: s });
    const formOn = on => { if (on) stage.dataset.form = 'on'; else delete stage.dataset.form; pip.hidden = !on; };

    return {
      get placed() { return !!ob; },
      load() { // fetch and decode every frame once, just before Stage 2 needs them
        loaded = loaded || Promise.all([OfficeLips.preload(), ...$$('img', root).map(img => { img.src = img.dataset.src; return img.decode ? img.decode().catch(() => {}) : null; })]);
        return loaded;
      },
      // Fit the scene to a box: scaled to the box's width, cropped top and bottom (fy = where the crop sits), rounded corners.
      place(box, dur = 0) {
        const s = box.w / 1920, cut = Math.max(0, 1080 - box.h / s), top = cut * (box.fy == null ? .5 : box.fy), bot = cut - top;
        ob = { x: box.x, y: box.y - top * s, s };
        const v = { x: box.x, y: box.y - top * s, scale: s, clipPath: `inset(${top.toFixed(1)}px 0px ${bot.toFixed(1)}px 0px round ${((box.r || 0) / s).toFixed(1)}px)` };
        return dur ? gsap.to(root, { ...v, duration: dur, ease: 'power2.inOut' }) : gsap.set(root, v);
      },
      show(id, view = 'full') { // jump straight to a frame
        gsap.killTweensOf([pip, ...shots, ...Object.values(INK)]);
        gsap.killTweensOf(root, 'opacity');
        shots.forEach(s => gsap.set(s, { autoAlpha: s.dataset.shot === id ? 1 : 0, zIndex: 0 }));
        gsap.set(shot(id), camVars(view));
        gsap.set(root, { opacity: 1 });
        cur = id;
      },
      form(n) { // Ananya's copy of the form: 0 not taken yet · 1 blank · 2 name written · 3 contact number and signature added
        formOn(n > 0);
        gsap.set(pip, { clearProps: 'transform,opacity' });
        Object.entries(INK).forEach(([key, el]) => gsap.set(el, inked(key, key === 'name' ? n >= 2 : n >= 3)));
      },
      cam: (view, dur = 1.2, ease = 'power2.inOut') => gsap.to(shot(cur), { ...camVars(view), duration: dur, ease }),
      cut(id, from = 'full', to = 'full', dur = 1.4) { // cross-fade to another frame while its camera settles
        const a = shot(cur), b = shot(id);
        cur = id;
        return gsap.timeline()
          .set(a, { zIndex: 1 }).set(b, { zIndex: 2, ...camVars(from) })
          .to(b, { autoAlpha: 1, duration: dur * .5, ease: 'power1.inOut' }, 0)
          .to(b, { ...camVars(to), duration: dur, ease: 'power2.out' }, 0)
          .set(a, { autoAlpha: 0 }, dur * .5);
      },
      sit() { // "Please sit down": Ananya takes the visitor chair
        return gsap.timeline().add(this.cut('seated', 'chair', 'full', 2)).add(hold(.4));
      },
      takeForm() { // Ananya takes the form; her own readable copy lifts out of it and settles beside the speech strip
        return gsap.timeline().add(this.cut('taking', 'hands', 'full', 2))
          .add(() => { formOn(true); gsap.from(pip, { ...fromPip(779, 470), scale: .2, rotation: 14, opacity: 0, duration: .8, ease: 'power2.out' }); }, '-=.5')
          .add(hold(1.1));
      },
      write(...keys) { // Ananya writes: push in on her pen while the ink appears on her copy of the form
        const tl = gsap.timeline();
        if (cur === 'writing') tl.add(this.cam('form', 1));
        else tl.add(this.cut('writing', 'full', 'form', 1.6));
        keys.forEach(key => tl.to(INK[key], { ...inked(key, true), duration: key === 'contact' ? 1.6 : 1.3, ease: 'none' }, '+=.25'));
        return tl.add(this.cam('full', .9), '+=.7');
      },
      submit() { // the completed form goes into the tray: Ananya's copy shrinks into it as she places the form
        return gsap.timeline().add(this.cut('submitting', 'full', 'tray', 1.8))
          .to(pip, { ...fromPip(1110, 590), scale: .1, rotation: 10, duration: .9, ease: 'power2.in' }, .15)
          .to(pip, { opacity: 0, duration: .2 }, .85)
          .add(() => formOn(false), 1.1)
          .add(hold(.9)).add(this.cam('full', .8));
      },
      collectBag() { // Ananya picks up her bag, then stands ready to go with it on her shoulder
        return gsap.timeline().add(this.cut('collecting', 'bag', 'full', 1.8)).add(hold(.9)).add(this.cut('arrive', 'full', 'full', 1));
      },
      leave() { // Ananya waves and walks out of Room 12 (the last frame stays on screen)
        return gsap.timeline().add(this.cut('leaving', 'exit', 'full', 2)).add(hold(1.2));
      }
    };
  })();

  /* ---------- screen controller ---------- */
  let cur = -1, runId = 0;
  const resetScreen = () => {
    hush(); killTimer(); closeModal(); hideToast();
    loops.forEach(t => t.kill()); loops = [];
    cleanups.forEach(f => f()); cleanups = [];
    narratorRig.unmount();
    stage.classList.remove('lapsed');
    view.innerHTML = ''; qcard.innerHTML = ''; bcard.innerHTML = ''; tcard.innerHTML = '';
    sayEl.hidden = true; sayEl.innerHTML = ''; delete sayEl.dataset.on;
    setHint(null); replayFn = null;
  };
  function go(i) {
    const my = ++runId;
    resume();
    const prev = SCREENS[cur], officeWasUp = !officeEl.hidden;
    cur = i;
    resetScreen();
    const s = SCREENS[i], alive = () => my === runId, never = new Promise(() => {});
    stage.dataset.layout = s.layout;
    stage.dataset.screen = s.id;
    setHeader(i);
    officeEl.hidden = !s.office;
    if (!s.office) office.form(0);
    gsap.fromTo([view, qcard, bcard, tcard], { opacity: 0 }, { opacity: 1, duration: .4 });
    const ctx = ctxNow = {
      say: (who, text, el) => (alive() ? say(who, text, el) : never),
      ask: el => (alive() ? say('narrator', el.textContent, el) : never), // the narrator reads the question; the words light up as she reads
      fb: (kind, text) => { if (!alive()) return never; showToast(kind, text); return say('narrator', spoken(kind, text)); },
      // a toast with "Next question": resolves when the learner taps it
      done: (kind, text, label = 'Next question') => {
        if (!alive()) return never;
        showToast(kind, text, label);
        say('narrator', spoken(kind, text));
        const b = $('.t-next', toastEl);
        b.focus({ preventScroll: true });
        return new Promise(r => b.addEventListener('click', () => { sfx('tap'); hush(); hideToast(); if (alive()) r(); }, { once: true }));
      },
      button: btn => new Promise(r => btn.addEventListener('click', () => { sfx('tap'); hush(); if (alive()) r(); }, { once: true })),
      wait: t => new Promise(r => gsap.delayedCall(t, () => alive() && r())),
      play: tl => new Promise(r => tl.eventCallback('onComplete', () => alive() && r())),
      next: () => alive() && go(Math.min(i + 1, SCREENS.length - 1)),
      restart: () => alive() && go(i),
      replay: fn => { replayFn = fn; },
      officeFrom: officeWasUp && prev && prev.office ? prev.layout : null,
      alive
    };
    if (s.office) office.load().then(() => alive() && s.run(ctx)); // office frames are fetched on first use
    else s.run(ctx);
  }

  /* ---------- content ---------- */
  const SORT = [
    ['Registration is in Room 12.', 'info', 'It tells you where registration is. There is no action word.'],
    ['Go straight.', 'act', 'It starts with the action word ‘go’.'],
    ['The canteen opens at 9.', 'info', 'It tells you a fact about the canteen.'],
    ['Please close the door.', 'act', '‘Close’ is the action word. ‘Please’ makes it polite.'],
    ['Take the second left.', 'act', 'It starts with the action word ‘take’.'],
    ['My name is Ananya.', 'info', 'It tells you a fact: her name.']
  ];
  const ROUNDS = [
    { id: 'kitchen', who: 'mother', info: 'The water is on the stove.', instr: '*Boil* the water, _then_ *add* the tea leaves.',
      cards: [['tea', 'Add tea leaves'], ['boil', 'Boil water']], order: ['boil', 'tea'], hint: 'Look for the action words: boil, add.' },
    { id: 'market', who: 'father', info: 'Tomatoes are cheap today.', instr: '*Buy* one kilo of tomatoes, _then_ *pick up* some onions.',
      cards: [['onion', 'Pick up onions'], ['tomato', 'Buy one kilo of tomatoes']], order: ['tomato', 'onion'], hint: 'Look for the action words: buy, pick up.' },
    { id: 'station', who: 'staff', info: 'Your train is on Platform 3.', instr: '*Take* the stairs, _then_ *turn* right.',
      cards: [['right', 'Turn right'], ['stairs', 'Take the stairs']], order: ['stairs', 'right'], hint: 'Look for the action words: take, turn.' },
    { id: 'chore', who: 'sister', info: 'The clothes are dry now.', instr: '_Please_ *fold* the clothes, _then_ *put* them in the cupboard.',
      cards: [['cupboard', 'Put clothes in cupboard'], ['fold', 'Fold clothes']], order: ['fold', 'cupboard'], hint: 'Look for the action words: fold, put. ‘Please’ makes it polite.' },
    { id: 'classroom', who: 'teacher', info: 'Today we’ll practise writing.', instr: '*Open* your notebook, _then_ *write* today’s date.',
      cards: [['date', 'Write today’s date'], ['notebook', 'Open notebook']], order: ['notebook', 'date'], hint: 'Look for the action words: open, write.' }
  ];
  const actionsOf = t => [...t.matchAll(/\*(.+?)\*/g)].map(m => m[1]);
  const whyOf = t => `It starts with the action word ‘${actionsOf(t)[0]}’, and ‘then’ tells you what comes next.`;
  const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
  const infoWrong = () => 'That sentence gives information. It does not tell anyone to act.';

  /* F2 opening scene: the picture across the top (the narrator stands on it), her words under it as a caption that
     follows the voice, and a button to go on. */
  const opening = (c, picHtml, btnLabel) => {
    view.innerHTML = `<div class="op-pic${picHtml ? '' : ' empty'}">${picHtml || ''}<div class="nar" data-char="narrator">${ART.narrator()}</div></div>
      <p class="op-cap"></p><button type="button" class="btn primary op-btn">${btnLabel}</button>`;
    gsap.from('.op-pic .nar', { x: -80, opacity: 0, duration: .7, ease: 'power2.out', delay: .2 });
    narratorRig.mount($('.nar', view));
    loop('.nar-rig', { scaleY: 1.012, duration: 2.4, yoyo: true, ease: 'sine.inOut' }); // breathing
    return $('.op-btn', view);
  };

  /* Stage done / segment complete pop-up, then back to the stages screen */
  const done = new Set();
  function stageDone(c, k) {
    done.add(k);
    const all = done.size === STAGES.length;
    hideToast(); killTimer();
    sfx('done');
    if (!FAST && window.confetti) confetti({ particleCount: 110, spread: 90, origin: { y: .4 }, colors: ['#0E1A40', '#3557C5', '#16A34A', '#FFE08A'], disableForReducedMotion: true });
    openModal({
      pic: `assets/swiftee/${all ? 'excited' : 'proud'}.webp`,
      title: all ? 'Segment 4 complete!' : `Stage ${k + 1} complete!`,
      text: all ? 'Ananya is registered. You can spot an instruction and follow the steps in order.' : 'Next: help Ananya follow the officer’s instructions in Room 12.',
      actions: [['Back to the stages', () => { picked = nextStage(); toHub(); }]]
    });
    c.say('narrator', all ? 'Well done! You have finished Segment 4.' : `Well done! You have finished Stage ${k + 1}.`);
    if (all) window.dispatchEvent(new CustomEvent('segment4:complete'));
  }

  /* ---------- Stage 1 ---------- */
  /* Screen 01 — opening scene (F2) */
  const s01 = { id: '01', layout: 'open', label: 'Opening: the lobby', run: async c => {
    const btn = opening(c, `${ART.lobby()}<span class="tag t1">${I.info}Where registration is</span><span class="tag t2">${I.act}What to do to get there</span>`, 'See the examples');
    gsap.set('.tag', { opacity: 0, y: 12 });
    c.button(btn).then(() => c.next());
    const lines = async () => {
      gsap.to('.t1', { opacity: 1, y: 0, duration: .4, delay: 1.8 });
      gsap.to('.t2', { opacity: 1, y: 0, duration: .4, delay: 3.4 });
      await c.say('narrator', 'The senior told Ananya two things: where registration is, and what to do to get there.');
      await c.say('narrator', 'Every day, people tell us things and ask us to do things.');
      await c.say('narrator', 'Let’s learn how to spot an instruction.');
    };
    c.replay(lines);
    await c.wait(.8);
    await lines();
    pop(btn);
  } };

  /* Screen 02 — learning screen (G4): four kinds of sentence, one at a time, in a steps row. The demo card shows a
     picture of what each one means (a floor plan where Ananya walks, or the office where she sits), the rule, the
     example with labels that pop in as the narrator explains them, and the check "Does it tell you to do something?".
     At the end the four sentences sort into the same two boxes as Screen 03. */
  const Wd = (k, text, note, up) => `<span class="w ${k}">${text}${note ? `<span class="note ${up ? 'up' : 'dn'}"><i>${note}</i></span>` : ''}</span>`;
  const markWords = (root, sel) => {
    $$(sel, root).forEach(w => {
      w.classList.add('on');
      const n = $('.note i', w);
      if (n) gsap.to(n, { opacity: 1, scale: 1, duration: .4, ease: 'back.out(2.2)' });
    });
    sfx('tap');
  };
  // Floor plan, viewBox 640 × 508: corridor up the middle, two turnings on the left, Room 12 at the end of the second.
  // Ananya's face (cropped from the lobby picture) is the walker.
  const floorPlan = () => `<svg class="lmap" viewBox="0 0 640 508" aria-hidden="true">
    <defs><clipPath id="s02-face"><circle r="25"/></clipPath></defs>
    <rect class="floor" width="640" height="508"/>
    <g class="lane"><rect x="360" y="20" width="80" height="510" rx="16"/><rect x="176" y="300" width="264" height="70" rx="16"/><rect x="176" y="120" width="264" height="70" rx="16"/></g>
    <g class="room r12"><rect x="22" y="92" width="154" height="126" rx="18"/><path class="door" d="M176 132v46"/><text x="99" y="196">Room 12</text></g>
    <g class="room"><rect x="22" y="272" width="154" height="126" rx="18"/><text x="99" y="342">Canteen</text></g>
    <g class="room"><rect x="470" y="20" width="148" height="176" rx="18"/><text x="544" y="115">Library</text></g>
    <g class="room"><rect x="470" y="222" width="148" height="176" rx="18"/><text x="544" y="317">Staff room</text></g>
    <text class="ent" x="400" y="500">Entrance</text>
    <path class="trail t0" d="M400 430V92"/><path class="trail t1" d="M400 430V155"/><path class="trail t2" d="M400 155H212"/>
    <g class="lbl l1" transform="translate(272 395)"><rect x="-58" y="-21" width="116" height="42" rx="21"/><text y="8">1st left</text></g>
    <g class="lbl l2" transform="translate(272 215)"><rect x="-58" y="-21" width="116" height="42" rx="21"/><text y="8">2nd left</text></g>
    <g class="sbadge b1" transform="translate(400 252)"><circle r="24"/><text y="9">1</text></g>
    <g class="sbadge b2" transform="translate(300 155)"><circle r="24"/><text y="9">2</text></g>
    <g transform="translate(99 30)"><g class="pin"><g class="pin-tag"><rect x="-84" y="-22" width="168" height="44" rx="22"/><text y="8">Registration</text></g>
      <path class="pin-drop" d="M0 104c-14-18-24-30-24-42a24 24 0 0 1 48 0c0 12-10 24-24 42z"/><circle class="pin-dot" cy="62" r="9"/></g></g>
    <g class="walker"><circle class="wk-ring" r="31"/><image href="assets/generated/lobby.webp" x="-281" y="-68" width="800" height="450" clip-path="url(#s02-face)"/></g>
  </svg>`;
  const steps = (list, l) => `<div class="steps" style="--l:${l}px">${list.map(([emo, label], i) => `<div class="step"><span class="tile2">${emo}<i class="n">${i + 1}</i></span><b>${label}</b></div>`).join('')}</div>`;
  const s02 = { id: '02', layout: 'teach', label: 'Information or instruction?', run: async c => {
    const K = [
      { emo: 'ℹ️', label: 'Information', rule: 'Information tells you a fact.', speak: 'Registration is in Room 12.',
        eg: `Registration is in ${Wd('fact', 'Room 12', 'where it is')}.`, yes: false, ans: 'It gives information.' },
      { emo: '👉', label: 'Instruction', rule: 'An instruction tells someone to act.', speak: 'Go straight.',
        eg: `${Wd('you', '(You)', '‘you’ is understood', true)} ${Wd('act', 'Go', 'action word')} straight.`, yes: true, ans: 'It is an instruction.' },
      { emo: '🙏', label: 'Polite instruction', rule: '‘Please’ makes an instruction polite.', speak: 'Please sit down.',
        eg: `${Wd('mk', 'Please', 'polite word', true)} ${Wd('act', 'sit', 'action word')} down.`, yes: true, ans: 'A polite instruction.' },
      { emo: '🔢', label: 'Steps in order', rule: '‘Then’ tells us the order.', speak: 'Go straight, then take the second left.',
        eg: `<span class="ln"><i class="sn">1</i>${Wd('act', 'Go')} straight, ${Wd('mk', 'then', 'what comes next', true)}</span><span class="ln"><i class="sn">2</i>${Wd('act', 'take')} the second left.</span>`,
        yes: true, ans: 'Two actions, in order.' }
    ];
    const plainEg = k => k.speak.replace(/\b(Go|sit|take)\b/g, '<b class="hl a">$1</b>').replace(/\b(Please|then)\b/g, '<b class="hl m">$1</b>');
    tcard.innerHTML = `<h2 class="t-head">Information or instruction? Listen to each example.</h2>
      ${steps(K.map(k => [k.emo, k.label]), 130)}
      <div class="demo"><div class="d-pic">${floorPlan()}<img class="ph pa" src="assets/office-arrival.webp" alt=""><img class="ph pb" src="assets/generated/office-seated.webp" alt=""></div>
        <div class="d-txt"><p class="rule"></p><p class="eg"></p>
          <div class="check"><span class="q2">Does it tell you to do something?</span><span class="ans"><b></b><em></em></span></div></div></div>
      <div class="t-foot"><button type="button" class="btn primary gotit" hidden>Got it</button></div>`;
    const head = $('.t-head', tcard), tabs = $$('.step', tcard), demo = $('.demo', tcard);
    const rule = $('.rule', tcard), eg = $('.eg', tcard), test = $('.check', tcard), ans = $('.ans', tcard), gotit = $('.gotit', tcard);
    const map = $('.lmap', tcard), walker = $('.walker', map), pin = $('.pin', map), photoA = $('.pa', tcard), photoB = $('.pb', tcard);
    let at = 0, summary = false;
    const open = i => {
      at = i;
      tabs.forEach((t, j) => { t.classList.toggle('now', j === i); t.classList.toggle('done', j < i); });
      rule.textContent = K[i].rule;
      eg.innerHTML = K[i].eg;
      ans.className = `ans ${K[i].yes ? 'yes' : 'no'}`; $('b', ans).textContent = K[i].yes ? 'Yes' : 'No'; $('em', ans).textContent = K[i].ans;
      gsap.set(eg, { opacity: 0 }); gsap.set(test, { opacity: 0, y: 12 });
      gsap.set($$('.note i', eg), { opacity: 0, scale: .5 });
      gsap.fromTo(rule, { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: .4, ease: 'power2.out' });
      pop($('.tile2', tabs[i]));
    };
    const showEg = () => gsap.fromTo(eg, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: .4, ease: 'power2.out' });
    const mark = sel => markWords(eg, sel);
    const showTest = () => { sfx('reveal'); gsap.to(test, { opacity: 1, y: 0, duration: .4, ease: 'back.out(1.8)' }); };
    const picture = which => {
      gsap.to(map, { autoAlpha: which === 'map' ? 1 : 0, duration: .5 });
      gsap.to(photoA, { autoAlpha: which === 'photo' ? 1 : 0, duration: .5 });
      gsap.set(photoB, { autoAlpha: 0 });
    };
    const resetMap = () => { gsap.set(walker, { x: 400, y: 430 }); gsap.set($$('.trail, .lbl, .sbadge', map), { opacity: 0 }); };
    const walk = (path, x, y, dur) => {
      const len = path.getTotalLength();
      return gsap.timeline()
        .set(path, { opacity: 1, strokeDasharray: len, strokeDashoffset: len })
        .to(path, { strokeDashoffset: 0, duration: dur, ease: 'power1.inOut' }, 0)
        .to(walker, { x, y, duration: dur, ease: 'power1.inOut' }, 0);
    };
    const popIn = el => gsap.fromTo(el, { opacity: 0, scale: .4, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: .4, ease: 'back.out(2.4)' });
    tabs.forEach((t, j) => t.addEventListener('click', () => { if (!pending && (t.classList.contains('done') || summary)) { pop($('.tile2', t)); c.say('narrator', K[j].speak); } }));
    c.replay(async () => {
      if (summary) { await c.say('narrator', 'Information tells you something.'); await c.say('narrator', 'An instruction tells you to do something.'); }
      else { await c.say('narrator', K[at].rule); await c.say('narrator', K[at].speak); }
    });

    gsap.set(pin, { opacity: 0 }); resetMap();
    gsap.from([head, tabs, demo], { opacity: 0, y: 18, stagger: .05, duration: .4, ease: 'power2.out' });
    await c.wait(.5);
    await c.say('narrator', head.textContent, head);

    // 1 · Information: a pin drops on Room 12. Ananya does not move: there is nothing to do.
    open(0); picture('map');
    await c.say('narrator', 'Some sentences give information. They tell you a fact.');
    showEg();
    gsap.timeline().add(() => map.classList.add('r12-on'), .3)
      .fromTo(pin, { opacity: 0, y: -40 }, { opacity: 1, y: 0, duration: .55, ease: 'bounce.out' }, .3)
      .add(() => mark('.fact'), .9);
    await c.say('narrator', 'Registration is in Room 12.');
    showTest();
    await c.say('narrator', 'It tells you where registration is. It does not ask you to do anything.');
    await c.wait(.4);

    // 2 · Instruction: "Go straight" and Ananya walks straight up the corridor
    open(1);
    await c.say('narrator', 'An instruction tells someone to act.');
    showEg();
    await Promise.all([c.say('narrator', 'Go straight.'), c.play(walk($('.t0', map), 400, 92, 1.9))]);
    mark('.act');
    gsap.delayedCall(2.1, () => mark('.you'));
    await c.say('narrator', 'It starts with the action word, ‘go’. The subject, ‘you’, is understood.');
    showTest();
    await c.wait(.8);

    // 3 · Polite instruction: the officer asks politely and Ananya sits down
    open(2); picture('photo');
    showEg();
    gsap.delayedCall(.5, () => mark('.mk'));
    await c.say('narrator', '‘Please’ makes an instruction polite.');
    mark('.act');
    gsap.to(photoB, { autoAlpha: 1, duration: .8, delay: .6 });
    await c.say('narrator', 'Please sit down.');
    showTest();
    await c.wait(1);

    // 4 · Steps in order: step 1 straight past the first turning, step 2 into the second left, to Room 12
    open(3); picture('map'); resetMap();
    showEg();
    gsap.set($$('.sn', eg), { opacity: .25 });
    gsap.delayedCall(.4, () => mark('.mk'));
    await c.say('narrator', '‘Then’ tells us the order.');
    mark('.act');
    await c.say('narrator', 'Go straight, then take the second left.');
    const [sn1, sn2] = $$('.sn', eg);
    const route = gsap.timeline()
      .add(() => { popIn($('.b1', map)); gsap.to(sn1, { opacity: 1, duration: .2 }); pop(sn1); })
      .add(walk($('.t1', map), 400, 155, 1.8), .2)
      .add(() => popIn($('.l1', map)), .85)
      .add(() => popIn($('.l2', map)), 1.85)
      .add(() => { popIn($('.b2', map)); gsap.to(sn2, { opacity: 1, duration: .2 }); pop(sn2); }, 2.2)
      .add(walk($('.t2', map), 212, 155, 1.3), 2.4)
      .add(() => { sfx('ok'); popIn(pin); }, 3.7);
    await Promise.all([c.say('narrator', 'First, go straight. Next, take the second left.'), c.play(route)]);
    showTest();
    await c.wait(1);

    // the four sentences sort into the two boxes the learner will use next
    summary = true;
    tabs.forEach(t => { t.classList.remove('now'); t.classList.add('done'); });
    await c.play(gsap.to([$('.d-pic', demo), $('.d-txt', demo)], { opacity: 0, duration: .35 }));
    demo.classList.add('wide');
    demo.innerHTML = `<div class="sorts">${[['info', I.info, 'Gives information', [K[0]]], ['act', I.act, 'Tells you to do something', K.slice(1)]]
      .map(([k, ic, h, list]) => `<div class="sbox" data-cat="${k}"><h3>${ic}${h}</h3>${list.map(x => `<p class="sl">${plainEg(x)}</p>`).join('')}</div>`).join('')}</div>`;
    const [boxI, boxA] = $$('.sbox', demo);
    gsap.set([boxI, boxA, $$('.sl', demo)], { opacity: 0 });
    gsap.fromTo(boxI, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .4 });
    gsap.fromTo($$('.sl', boxI), { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: .4, delay: .25 });
    await c.say('narrator', 'Information tells you something.');
    gsap.fromTo(boxA, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .4 });
    gsap.fromTo($$('.sl', boxA), { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: .4, stagger: .3, delay: .25 });
    await c.say('narrator', 'An instruction tells you to do something.');
    gotit.hidden = false; pop(gotit); gotit.focus({ preventScroll: true });
    await c.button(gotit);
    c.next();
  } };

  /* Screen 03 — G2 centre stack: swipe each sentence card. Right = it tells you to do something; left = it gives
     information. Two tries per card. */
  const s03 = { id: '03', layout: 'stack', label: 'Sort six sentences', run: async c => {
    view.innerHTML = `<div class="orig"><span class="kicker">Instruction or information?</span><p>An instruction tells you to do something. Information tells you a fact.</p></div>
      <p class="q sw-q">Does this sentence tell you to do something?</p>
      <div class="stack"></div>
      <div class="sw-btns"><button type="button" class="sw-btn info" data-cat="info"><i>${I.info}</i>Gives information</button><button type="button" class="sw-btn act" data-cat="act"><i>${I.act}</i>Tells you to do something</button></div>
      <p class="sw-tip">Tip: swipe the card left or right, or press ← / →</p>`;
    const stackEl = $('.stack', view), q = $('.sw-q', view), btns = $$('.sw-btn', view);
    gsap.from([$('.orig', view), q, stackEl, $('.sw-btns', view)], { opacity: 0, y: 14, stagger: .06, duration: .4 });
    let k = 0, misses = 0, busy = true, top = null, drag = null, finished;
    const build = () => {
      stackEl.innerHTML = `${k < SORT.length - 1 ? '<div class="scard under"><p class="txt">.</p></div>' : ''}
        <div class="scard top" tabindex="0"><span class="kicker">Sentence ${k + 1} of ${SORT.length}</span><button type="button" class="spk" aria-label="Listen">${I.speaker}</button>
        <p class="txt">${SORT[k][0]}</p><span class="stamp info">INFORMATION</span><span class="stamp act">INSTRUCTION</span></div>`;
      top = $('.scard.top', stackEl); misses = 0;
      const [sInfo, sAct] = [$('.stamp.info', top), $('.stamp.act', top)];
      $('.spk', top).addEventListener('click', e => { e.stopPropagation(); if (!pending) c.say('narrator', SORT[k][0], $('.txt', top)); });
      gsap.from(top, { y: 24, opacity: 0, duration: .35, ease: 'power2.out' });
      drag = Draggable.create(top, {
        type: 'x', minimumMovement: 6,
        onDrag() { gsap.set(top, { rotation: this.x / 22 }); sAct.style.opacity = Math.max(0, Math.min(1, this.x / 120)); sInfo.style.opacity = Math.max(0, Math.min(1, -this.x / 120)); },
        onDragEnd() { sAct.style.opacity = sInfo.style.opacity = 0; if (Math.abs(this.x) > 130 && !busy) decide(this.x > 0 ? 'act' : 'info'); else gsap.to(top, { x: 0, rotation: 0, duration: .3, ease: 'back.out(1.6)' }); }
      })[0];
      busy = false;
    };
    const fly = (cat, cls) => new Promise(r => { top.classList.add(cls); gsap.to(top, { xPercent: cat === 'act' ? 140 : -140, x: 0, rotation: cat === 'act' ? 18 : -18, opacity: 0, duration: .45, ease: 'power2.in', delay: .25, onComplete: r }); });
    const decide = async cat => {
      if (busy) return;
      busy = true;
      if (pending) hush();
      hideToast();
      const [text, right, why] = SORT[k];
      if (cat === right) {
        sfx('ok'); sfx('swish');
        await fly(cat, cat === 'act' ? 'ring-act' : 'ring-info');
        return nextCard();
      }
      sfx('no'); misses++;
      top.classList.add('ring-fix');
      gsap.to(top, { x: 0, rotation: 0, duration: .25 });
      await shake(top);
      top.classList.remove('ring-fix');
      const first = $('.txt', top);
      if (misses === 1) { // why it's wrong, and the first word glows
        setHint('Does it start with an action word? Then it tells you to do something.');
        first.innerHTML = first.textContent.replace(/^(\S+)/, '<span class="kw">$1</span>');
        pulse($('.kw', first));
        busy = false;
        c.fb('fix', right === 'info' ? 'This sentence has no action word. Look at the first word.' : 'Look at the first word. Is it an action word?');
        return;
      }
      sfx('reveal'); glow(top);
      await c.wait(.4);
      await fly(right, right === 'act' ? 'ring-act' : 'ring-info');
      await c.done('show', `${text} ${why}`, 'Next card');
      nextCard();
    };
    const nextCard = () => {
      if (drag) drag.kill();
      k++;
      if (k >= SORT.length) return finished();
      build();
      c.say('narrator', SORT[k][0], $('.txt', top)); // each sentence is read aloud as its card comes up
    };
    btns.forEach(b => b.addEventListener('click', () => decide(b.dataset.cat)));
    const key = e => { if (stage.dataset.screen !== '03' || !modal.hidden) return; if (e.key === 'ArrowLeft') decide('info'); if (e.key === 'ArrowRight') decide('act'); };
    addEventListener('keydown', key); cleanups.push(() => removeEventListener('keydown', key));
    c.replay(() => c.ask(q));
    await c.wait(.5);
    build(); busy = true;
    await c.say('narrator', 'Some sentences give information. Some tell you to do something.');
    await c.ask(q);
    c.say('narrator', SORT[0][0], $('.txt', top));
    busy = false;
    startTimer(c);
    await new Promise(r => { finished = r; });
    killTimer(); sfx('done');
    stackEl.innerHTML = '';
    await c.done('good', 'All six sentences are sorted.');
    c.next();
  } };

  /* Screens 04–08 — five everyday rounds (G1). Left: the question card with the place. Right: the board card with
     who is speaking and their two sentences. Step 1: put the actions in order. Step 2 (Type 2): pick the sentence
     that told you what to do. */
  const roundScreen = n => ({ id: '0' + (n + 4), layout: 'cards', label: `Round ${n + 1}: ${ROUNDS[n].id}`, run: async c => {
    const r = ROUNDS[n], sp = SPEAKERS[r.who];
    if (ROUNDS[n + 1]) { preload(ROUNDS[n + 1].order); new Image().src = ART.sceneSrc(ROUNDS[n + 1].id); }
    const left = (q, help) => {
      qcard.innerHTML = `<p class="q">${q}</p><p class="help">${help}</p><div class="ans-host"></div><div class="qpic">${ART.scene(r.id)}</div>`;
      gsap.from($$('.q, .help, .qpic', qcard), { opacity: 0, y: 10, stagger: .06, duration: .35 });
      return [$('.q', qcard), $('.ans-host', qcard)];
    };
    bcard.innerHTML = `<div class="btitle"><span class="av">${ART.avatar(r.who)}</span>${sp.label} says<button type="button" class="round spk2" aria-label="Listen again">${I.speaker}</button></div>
      <div class="rows">${[['info', r.info], ['instr', r.instr]].map(([k, t]) => `<div class="row" data-k="${k}"><button type="button" class="spk" aria-label="Listen">${I.speaker}</button><span class="rtxt">${fmt(t)}</span></div>`).join('')}</div>
      <div class="seq-host" style="flex:1;display:flex;min-height:0"></div>`;
    const rows = $$('.row', bcard), instrRow = rows[1], seqHost = $('.seq-host', bcard);
    const audio = async () => { await c.say(r.who, r.info); await c.say(r.who, r.instr); };
    rows.forEach((row, i) => $('.spk', row).addEventListener('click', () => { if (!pending) c.say(r.who, i ? r.instr : r.info); }));
    $('.spk2', bcard).addEventListener('click', () => { if (!pending) audio(); });
    c.replay(audio);
    const hintGlow = () => pulse($$('.hl.a', instrRow));

    // step 1 · put the actions in order
    let [q] = left('Put the steps in order.', 'Drag each card to a box, or tap a card and then a box.');
    await c.wait(.6);
    await audio(); // plays once on entry
    const [a, b] = r.order.map(id => r.cards.find(k => k[0] === id)[1]);
    const orderText = `First ${lower(a)}, then ${lower(b)}.`;
    let misses = 0, shown = false;
    startTimer(c);
    await new Promise(done => {
      sequence(seqHost, r.cards, r.order, async (ok, seq) => {
        hideToast();
        if (ok) { seq.good(); sfx('ok'); return done(); }
        sfx('no'); await seq.shake();
        if (++misses === 1) { // why it's wrong, then the action words glow
          setHint(r.hint); hintGlow();
          await c.fb('fix', `The action after ‘then’ comes second. ${r.hint}`);
          seq.reset();
        } else { // second wrong try: the right order is shown
          sfx('reveal'); shown = true;
          await seq.demo(c);
          done();
        }
      });
      c.ask(q);
    });
    await c.done(shown ? 'show' : 'good', orderText);

    // step 2 · which sentence told you what to do?
    setHint(null);
    seqHost.innerHTML = ''; orderDone(seqHost, r.cards, r.order);
    let host;
    [q, host] = left('Which sentence told you what to do?', 'Tap one answer.');
    const options = [{ text: r.info }, { text: r.instr, correct: true }];
    if (n % 2) options.reverse();
    const picked = choice(c, host, { options, hint: r.hint, whyWrong: infoWrong, onHint: hintGlow });
    c.ask(q);
    shown = await picked;
    killTimer();
    instrRow.classList.add('found');
    await c.done(shown ? 'show' : 'good', whyOf(r.instr));
    c.next();
  } });

  /* Screen 09 — learning screen (G4): the three steps, worked through on Mother's instruction from the kitchen. */
  const s09 = { id: '09', layout: 'teach', label: 'The pattern', run: async c => {
    const r = ROUNDS[0], [a, b] = r.order.map(id => r.cards.find(k => k[0] === id));
    tcard.innerHTML = `<h2 class="t-head">Three steps to follow an instruction</h2>
      ${steps([['🔎', 'Find the action word'], ['👂', 'Listen for ‘then’'], ['✅', 'Do them in order']], 260)}
      <div class="demo"><div class="d-pic">${ROUNDS.map(x => ART.scene(x.id)).join('')}
          <div class="who-chip"><span class="av">${ART.avatar(r.who)}</span>Mother</div>
          <div class="order">${[a, b].map(([id, label], i) => `${i ? `<span class="o-ar">${I.arrow}</span>` : ''}<div class="mini"><b>${i + 1}</b><span class="pic">${ART.card(id)}</span>${label}</div>`).join('')}</div></div>
        <div class="d-txt"><p class="inf"><span class="inf-tag">${I.info}Information</span>${r.info}</p>
          <p class="eg"><span class="ln"><i class="sn">1</i>${Wd('act', 'Boil', 'action word', true)} the water, ${Wd('mk', 'then', 'what comes next', true)}</span><span class="ln"><i class="sn">2</i>${Wd('act', 'add', 'action word')} the tea leaves.</span></p></div></div>
      <div class="t-foot"><button type="button" class="btn primary gotit" hidden>Got it</button></div>`;
    office.load(); // get the Stage 2 illustrations ready while the recap plays
    const head = $('.t-head', tcard), tabs = $$('.step', tcard), scenes = $$('.d-pic .scene-img', tcard), eg = $('.eg', tcard), inf = $('.inf', tcard);
    const chip = $('.who-chip', tcard), order = $('.order', tcard), minis = $$('.mini', tcard), sns = $$('.sn', eg), gotit = $('.gotit', tcard);
    const step = i => { tabs.forEach((s, j) => { s.classList.toggle('now', j === i); s.classList.toggle('done', j < i); }); pop($('.tile2', tabs[i])); };
    gsap.set([scenes, chip, inf, eg, order, minis, $$('.o-ar', tcard)], { opacity: 0 });
    gsap.set($$('.note i', eg), { opacity: 0, scale: .5 });
    gsap.set(sns, { opacity: .25 });
    gsap.from([head, $('.steps', tcard), $('.demo', tcard)], { opacity: 0, y: 18, stagger: .06, duration: .4, ease: 'power2.out' });
    c.replay(async () => { await c.say('narrator', r.info); await c.say('narrator', plain(r.instr)); });
    await c.wait(.6);
    // five places flash by and the kitchen stays
    const flashTl = gsap.timeline();
    [1, 2, 3, 4, 0].forEach((k, n) => flashTl.to(scenes, { opacity: 0, duration: .25 }, n * .6).to(scenes[k], { opacity: 1, duration: .25 }, n * .6));
    flashTl.to(chip, { opacity: 1, duration: .3 });
    await Promise.all([c.say('narrator', 'Five places, five instructions, and the same pattern every time.'), c.play(flashTl)]);
    gsap.fromTo(inf, { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: .4 });
    await c.say('narrator', 'Some sentences tell you something.');
    // 1 · the action words
    step(0);
    gsap.to(inf, { opacity: .45, duration: .4 });
    gsap.fromTo(eg, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: .4 });
    gsap.delayedCall(.9, () => markWords(eg, '.act'));
    await c.say('narrator', 'Instructions start with an action word.');
    // 2 · 'then', 3 · the two steps in order on the picture
    step(1);
    markWords(eg, '.mk');
    gsap.delayedCall(1.6, () => {
      step(2);
      gsap.to(order, { opacity: 1, duration: .3 });
      gsap.timeline()
        .add(() => { gsap.to(sns[0], { opacity: 1, duration: .2 }); pop(sns[0]); })
        .fromTo(minis[0], { opacity: 0, y: 20, scale: .8 }, { opacity: 1, y: 0, scale: 1, duration: .4, ease: 'back.out(2)' })
        .to($('.o-ar', tcard), { opacity: 1, duration: .25 })
        .add(() => { gsap.to(sns[1], { opacity: 1, duration: .2 }); pop(sns[1]); })
        .fromTo(minis[1], { opacity: 0, y: 20, scale: .8 }, { opacity: 1, y: 0, scale: 1, duration: .4, ease: 'back.out(2)' });
    });
    await c.say('narrator', 'Listen for ‘then’, and do the actions in order.');
    await c.wait(1.6);
    tabs.forEach(s => { s.classList.remove('now'); s.classList.add('done'); });
    gotit.hidden = false; pop(gotit); gotit.focus({ preventScroll: true });
    await c.button(gotit);
    stageDone(c, 0);
  } };

  /* ---------- Stage 2 ---------- */
  /* Screen 10 — opening scene (F2): Room 12. The office picture sits in the opening frame; the narrator stands on it. */
  const s10 = { id: '10', layout: 'open', office: true, label: 'Opening: Room 12', run: async c => {
    office.form(0); office.show('arrive', 'full'); office.place({ x: 60, y: 96, w: 1160, h: 430, r: 28, fy: .3 });
    const btn = opening(c, null, 'Help Ananya');
    c.button(btn).then(() => c.next());
    const lines = async () => {
      await c.say('narrator', 'Ananya has found Room 12. The officer will give her some instructions.');
      await c.say('narrator', 'Listen carefully and help her understand what to do.');
      await c.say('ananya', 'Hello! I’m here for registration.');
      await c.say('officer', 'Sure! I’ll guide you through the process.');
    };
    c.replay(lines);
    await c.wait(.6);
    await lines();
    pop(btn);
  } };

  /* Screens 11–16 (G1). Left: the question card (question, answers, and a picture: the officer's desk or Ananya's form).
     Right: the board card with the office scene and the officer's line under it. */
  const officeScreen = (c, { shot, form, q, help, pic }) => {
    office.form(form); office.show(shot);
    qcard.innerHTML = `<p class="q">${q}</p><p class="help">${help}</p><div class="ans-host"></div>${pic === 'desk' ? '<div class="qpic"><img src="assets/office-officer-closeup.webp" alt="The officer at his desk with the forms, a pen and the tray."></div>' : pic === 'form' ? '<div class="qpic pipslot" style="background:none"></div>' : ''}`;
    bcard.innerHTML = `<div class="btitle"><span class="av ini" data-who="officer" style="width:30px;height:30px;font-size:15px">O</span>Room 12 · Registration desk</div>
      <div class="oslot" style="flex:none;height:346px;margin-top:10px"></div><div class="sayslot" style="flex:1;margin-top:12px"></div>`;
    const slot = boxOf($('.oslot', bcard)), ss = boxOf($('.sayslot', bcard));
    office.place({ ...slot, r: 14, fy: .4 }, c.officeFrom ? .9 : 0);
    Object.assign(sayEl.style, { left: `${ss.x}px`, top: `${ss.y}px`, width: `${ss.w}px`, height: `${ss.h}px` });
    sayEl.dataset.on = '1';
    // Ananya's form: the picture in the question card, or (when the answers fill that card) a small copy beside the speech
    const ps = $('.pipslot', qcard);
    pip.classList.toggle('compact', !ps);
    const fitPip = () => { if (ps) { const b = boxOf(ps); Object.assign(pip.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px` }); } }; // call again once the answers are in
    fitPip();
    if (!ps && form) { Object.assign(pip.style, { left: `${ss.x + ss.w - 200}px`, top: `${ss.y}px`, width: '200px' }); sayEl.style.width = `${ss.w - 212}px`; }
    gsap.from($$('.q, .help, .qpic', qcard), { opacity: 0, y: 10, stagger: .06, duration: .35 });
    return [$('.q', qcard), $('.ans-host', qcard), fitPip];
  };

  const s11 = { id: '11', layout: 'cards', office: true, label: 'Please sit down', run: async c => {
    const [q, host] = officeScreen(c, { shot: 'stand', form: 0, q: 'Select the instruction.', help: 'One sentence gives information. The other tells Ananya what to do.', pic: 'desk' });
    const lines = async () => { await c.say('officer', 'This is the registration desk.'); await c.say('officer', '_Please_ *sit* down.'); };
    c.replay(lines);
    await c.wait(.6);
    await lines();
    const why = '‘Please sit down’ tells Ananya what to do. ‘Sit’ is the action word.';
    const picked = choice(c, host, { hint: 'Look for the sentence that asks Ananya to do something.', whyWrong: infoWrong, onHint: () => pulse($$('.hl.a', sayEl)),
      options: [{ text: 'This is the registration desk.' }, { text: '_Please_ *sit* down.', correct: true }] });
    c.ask(q);
    const shown = await picked;
    c.play(office.sit()); // only a right answer seats Ananya
    await c.done(shown ? 'show' : 'good', why);
    c.next();
  } };

  const s12 = { id: '12', layout: 'cards', office: true, label: 'Take a registration form', run: async c => {
    const [q, host] = officeScreen(c, { shot: 'seated', form: 0, q: 'Which sentence tells Ananya what to do?', help: 'Select the command.', pic: 'desk' });
    const lines = async () => { await c.say('officer', 'The forms are on the desk.'); await c.say('officer', '*Take* a registration form.'); await c.say('officer', 'The form has three sections.'); };
    c.replay(lines);
    await c.wait(.5);
    await c.play(office.cut('desk', 'full', 'full', 1)); // close on the officer while he explains
    await lines();
    await c.play(office.cut('seated', 'full', 'full', 1));
    const why = '‘Take’ is the action word. It tells Ananya what to do.';
    const picked = choice(c, host, { hint: 'Look for the sentence that asks Ananya to do something.', whyWrong: infoWrong,
      options: [{ text: 'The forms are on the desk.' }, { text: '*Take* a registration form.', correct: true }, { text: 'The form has three sections.' }] });
    c.ask(q);
    const shown = await picked;
    c.play(office.takeForm());
    await c.done(shown ? 'show' : 'good', why);
    c.next();
  } };

  const s13 = { id: '13', layout: 'cards', office: true, label: 'Tap the action word', run: async c => {
    const [q, host, fitPip] = officeScreen(c, { shot: 'taking', form: 1, q: 'Which word tells Ananya what to do?', help: 'Tap the action word.', pic: 'form' });
    const line = () => c.say('officer', 'Write your name at the top.');
    c.replay(line);
    await c.wait(.6);
    await line();
    const why = '‘Write’ is the action word. It tells Ananya what to do.';
    const picked = wordTiles(c, host, { words: ['Write', 'your', 'name', 'at', 'the', 'top'], correct: 0, hint: 'Which word tells Ananya what to do? It is the first word.',
      onHint: () => { const t = $('.txt', sayEl); if (t) { t.innerHTML = t.textContent.replace(/^(\S+)/, '<span class="kw">$1</span>'); pulse($('.kw', t)); } } });
    fitPip();
    c.ask(q);
    const shown = await picked;
    c.play(office.write('name'));
    await c.done(shown ? 'show' : 'good', why);
    c.next();
  } };

  const s14 = { id: '14', layout: 'cards', office: true, label: 'Contact number, then sign', run: async c => {
    const [q, host] = officeScreen(c, { shot: 'writing', form: 2, q: 'What should Ananya do first, and what next?', help: 'Put the actions in order.' });
    const line = () => c.say('officer', '*Write* your contact number, _then_ *sign* the form.');
    c.replay(line);
    await c.wait(.6);
    await line();
    let misses = 0, shown = false;
    await new Promise(done => {
      sequence(host, [['sign', 'Sign the form'], ['contact', 'Write your contact number'], ['submit', 'Submit the form']], ['contact', 'sign'], async (ok, seq) => {
        hideToast();
        if (ok) { seq.good(); sfx('ok'); return done(); }
        sfx('no'); await seq.shake();
        if (++misses === 1) { setHint('Which action comes before ‘then’?'); pulse($$('.hl', sayEl)); await c.fb('fix', 'The action before ‘then’ comes first. Which action comes before ‘then’?'); seq.reset(); }
        else { sfx('reveal'); shown = true; await seq.demo(c); done(); }
      });
      c.ask(q);
    });
    c.play(office.write('contact', 'sign')); // both actions, in order, only after the right sequence
    await c.done(shown ? 'show' : 'good', shown ? 'First write the contact number, then sign the form.' : 'First the contact number, then the signature. ‘Then’ tells us which action comes next.');
    c.next();
  } };

  const TRAY_LINE = '_Please_ *place* the form in the tray, _then_ *collect* your bag.';
  const s15 = { id: '15', layout: 'cards', office: true, label: 'Find the instruction', run: async c => {
    const [q, host, fitPip] = officeScreen(c, { shot: 'writing', form: 3, q: 'Find the instruction.', help: 'Tap one answer.', pic: 'form' });
    const lines = async () => { await c.say('officer', 'Your form is complete.'); await c.say('officer', TRAY_LINE); };
    c.replay(lines);
    await c.wait(.6);
    await lines();
    const why = 'It has two action words, ‘place’ and ‘collect’, and ‘then’ gives the order.';
    const picked = choice(c, host, { hint: 'Find the action words and listen for ‘then’.', whyWrong: infoWrong, onHint: () => pulse($$('.hl', sayEl)),
      options: [{ text: 'Your form is complete.' }, { text: TRAY_LINE, correct: true }] });
    fitPip();
    c.ask(q);
    const shown = await picked;
    await c.done(shown ? 'show' : 'good', why);
    c.next();
  } };

  const s16 = { id: '16', layout: 'cards', office: true, label: 'Tray, then bag', run: async c => {
    const [q, host] = officeScreen(c, { shot: 'writing', form: 3, q: 'Put the actions in order.', help: 'Drag each card to a box.' });
    const line = () => c.say('officer', TRAY_LINE);
    c.replay(line);
    await c.wait(.6);
    await line();
    let misses = 0, shown = false;
    await new Promise(done => {
      sequence(host, [['bag', 'Collect your bag'], ['tray', 'Place the form in the tray'], ['pen', 'Pick up the pen']], ['tray', 'bag'], async (ok, seq) => {
        hideToast();
        if (ok) { seq.good(); sfx('ok'); return done(); }
        sfx('no'); await seq.shake();
        if (++misses === 1) { setHint('Find the action words and listen for ‘then’.'); pulse($$('.hl', sayEl)); await c.fb('fix', 'Picking up the pen is not in the instruction. Find the action words and listen for ‘then’.'); seq.reset(); }
        else { sfx('reveal'); shown = true; await seq.demo(c); done(); }
      });
      c.ask(q);
    });
    c.play(gsap.timeline().add(office.submit()).add(office.collectBag())); // first the tray, then the bag
    await c.done(shown ? 'show' : 'good', shown ? 'First place the form in the tray, then collect the bag.' : 'You found the instruction and followed both actions in order.');
    c.next();
  } };

  /* Screen 17 — learning screen (G4): what Ananya did, then Stage 2 is done */
  const s17 = { id: '17', layout: 'teach', office: true, label: 'Registration complete', run: async c => {
    office.form(0); office.show('arrive'); // the officer holds the checked form; Ananya has her bag and is ready to go
    tcard.innerHTML = `<h2 class="t-head">Look at what you helped Ananya do.</h2>
      <div class="done-wrap"><div><div class="done-pic"></div><div class="sayslot" style="height:96px;margin-top:12px"></div></div>
        <div class="done-card"><h2>Registration complete!</h2><ol>${['Identify the instruction', 'Find the action words', 'Follow the order'].map(t => `<li><i>${I.check}</i>${t}</li>`).join('')}</ol></div></div>
      <div class="t-foot"><button type="button" class="btn primary gotit" hidden>Finish Stage 2</button></div>`;
    const pic = boxOf($('.done-pic', tcard)), ss = boxOf($('.sayslot', tcard));
    office.place({ ...pic, r: 16, fy: .45 });
    Object.assign(sayEl.style, { left: `${ss.x}px`, top: `${ss.y}px`, width: `${ss.w}px`, height: `${ss.h}px` });
    sayEl.dataset.on = '1';
    const gotit = $('.gotit', tcard), head = $('.t-head', tcard);
    gsap.from('.done-card li', { x: 30, opacity: 0, stagger: .2, duration: .4, delay: .3, ease: 'back.out(1.6)' });
    await c.wait(.8);
    await c.say('narrator', head.textContent, head);
    await c.say('officer', 'Your registration is complete.');
    await c.say('ananya', 'Thank you!');
    await c.say('narrator', 'You helped Ananya identify instructions, understand action words and follow the steps in the correct order.');
    await c.play(office.leave());
    gotit.hidden = false; pop(gotit); gotit.focus({ preventScroll: true });
    await c.button(gotit);
    stageDone(c, 1);
  } };

  const SCREENS = [s01, s02, s03, roundScreen(0), roundScreen(1), roundScreen(2), roundScreen(3), roundScreen(4), s09, s10, s11, s12, s13, s14, s15, s16, s17];

  /* ---------- F1: stages screen (roadmap) ---------- */
  let picked = 0, firstStart = true;
  const nextStage = () => { const k = STAGES.findIndex((_, j) => !done.has(j)); return k < 0 ? 0 : k; };
  let swTop = null;
  function renderHub() {
    const S = STAGES[picked], up = STAGES.findIndex((_, j) => !done.has(j));
    hub.innerHTML = `<div class="hub-left"><p class="crumb">Segment 4</p><h1>Instructions and Debrief</h1>
      <ol class="road">${STAGES.map((s, k) => `<li><button type="button" class="stop${k === picked ? ' on' : ''}${done.has(k) ? ' done' : ''}" data-k="${k}" aria-pressed="${k === picked}">
        <span class="num">${k + 1}</span><span class="sdot">${done.has(k) ? I.check : ''}</span><span class="nm"><b>${s.name}</b><small>Listen · about ${s.min} min${done.has(k) ? ' · Done' : k === up ? ' · <em>Up next</em>' : ''}</small></span></button></li>`).join('')}</ol>
      <img class="hub-sw" src="assets/swiftee/base.webp" alt=""></div>
      <section class="hub-card" style="--sc:${S.color}"><div><p class="kick">Stage ${picked + 1}</p><h2>${S.name}</h2><p class="blurb">${S.blurb}</p>
        <div class="stats">${S.stats.map(([x, y]) => `<div class="stat"><b>${x}</b><span>${y}</span></div>`).join('')}</div>
        <button type="button" class="btn-start" id="btn-start"><i>${I.play}</i>${done.has(picked) ? 'Play again' : 'Start'}</button></div>
        <div class="art"><span class="r1"></span><span class="r2"></span><span class="itile"><img src="${S.pic}" alt=""></span></div></section>`;
    // Swiftee sits on the selected stage's dot and flies when the stage changes
    const road = $('.road', hub), stop = $(`.stop[data-k="${picked}"]`, hub), dot = $('.sdot', stop), sw = $('.hub-sw', hub);
    const left = dot.offsetLeft + dot.offsetWidth / 2 - 26, top = road.offsetTop + stop.parentElement.offsetTop + dot.offsetTop + dot.offsetHeight / 2 - 48;
    gsap.set(sw, { left, top: swTop == null ? top : swTop });
    if (swTop != null && swTop !== top) {
      gsap.to(sw, { top, duration: .6, ease: 'power2.inOut' });
      gsap.to(sw, { keyframes: { rotation: [0, -8, 8, -6, 0] }, duration: .6 });
    } else gsap.from(sw, { y: 14, opacity: 0, duration: .45, ease: 'back.out(2)' });
    swTop = top;
    $$('.stop', hub).forEach(b => b.addEventListener('click', () => {
      const k = +b.dataset.k;
      if (k === picked) return;
      sfx('tap'); picked = k; renderHub();
    }));
    $('#btn-start', hub).addEventListener('click', startStage);
    gsap.from('.hub-card', { y: 16, opacity: 0, duration: .4, ease: 'power2.out' });
  }
  function startStage() { // the first tap also unlocks speech and sound in the browser
    loadVoices();
    sfx('tap');
    const q = +Q.get('screen');
    const first = firstStart && q ? Math.min(Math.max(q - 1, 0), SCREENS.length - 1) : STAGES[picked].first;
    firstStart = false;
    go(first);
  }
  function toHub() {
    runId++;
    resume();
    resetScreen();
    officeEl.hidden = true; office.form(0);
    stage.dataset.layout = 'hub';
    delete stage.dataset.screen;
    renderHub();
    const b = $('#btn-start', hub);
    if (b) b.focus({ preventScroll: true });
  }

  /* ---------- jump to any screen (☰, bottom-left of the panel) ---------- */
  {
    const jb = $('#btn-jump'), nav = $('#jump');
    nav.innerHTML = STAGES.map((s, k) => `<h3>Stage ${k + 1}</h3>${SCREENS.slice(s.first, s.last + 1).map((sc, j) =>
      `<button type="button" data-i="${s.first + j}">${sc.id} · ${sc.label}</button>`).join('')}`).join('');
    jb.addEventListener('click', () => { nav.hidden = !nav.hidden; });
    nav.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; nav.hidden = true; loadVoices(); firstStart = false; go(+b.dataset.i); });
  }

  toHub();
  window.Segment4 = { go: n => go(n - 1), screens: SCREENS.length, hub: toHub }; // for QA and host integration
})();
