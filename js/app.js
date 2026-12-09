/* Segment 4 — Instructions and Debrief
   Screen controller, voice, feedback, reusable activities and the 17 storyboard screens.
   Layout and behaviour follow DESIGN.md (the Segment 6 design guide):
   - a stages screen (roadmap) → each stage starts with an opening scene (narrator on the left, picture on the right,
     her words under it; then the picture zooms to full width);
   - inside a stage: header, instruction panel on top, the visual card on the left, the answers card on the right and the
     feedback bar at the bottom. The narrator is voice only there; the part she talks about stays sharp.
   - wrong-try ladder: 1st wrong → why + hint unlocks; 2nd wrong → the answer is shown ("Here it is").
   - no Next buttons: each screen moves on by itself after the feedback or narration.
   Animation: GSAP (+ Draggable for drag-and-drop) and canvas-confetti.

   QA helpers (query string):  ?screen=12  start at a storyboard screen when Start is pressed
                               ?t=20       round timer in seconds (default 120)
                               ?fast       no speech, 10× animation speed
                               ?review     show the ☰ jump menu (review only)            */
(() => {
  'use strict';
  gsap.registerPlugin(Draggable);

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; };
  const Q = new URLSearchParams(location.search);
  const FAST = Q.has('fast'), REVIEW = Q.has('review');
  const ROUND_SECONDS = +Q.get('t') || 120;
  const I = ART.icon;

  // *word* marks an action word, _word_ marks a signal word ("then", "please")
  const fmt = t => t.replace(/\*(.+?)\*/g, '<b class="hl a">$1</b>').replace(/_(.+?)_/g, '<b class="hl m">$1</b>');
  const plain = t => t.replace(/[*_]/g, '');

  const stage = $('#stage'), view = $('#view'), panel = $('#acard'), instr = $('#instr'), fbEl = $('#fb');
  const sayEl = $('#say'), pip = $('#pip'), officeEl = $('#office'), vcard = $('#vcard');
  const dotsEl = $('#dots'), titleEl = $('#title'), timerEl = $('#timer'), hintBtn = $('#btn-hint'), modal = $('#modal'), hub = $('#hub');
  const VISUAL = [vcard, view, officeEl, sayEl, pip];

  /* ---------- stage scaling ---------- */
  const fit = () => gsap.set(stage, { xPercent: -50, yPercent: -50, scale: Math.min(innerWidth / 1920, innerHeight / 1080) });
  addEventListener('resize', fit);
  fit();
  if (FAST) gsap.globalTimeline.timeScale(10);

  /* ---------- stages ---------- */
  const STAGES = [
    { name: 'Multi-Step Instructions', first: 0, last: 8, min: 12, pic: 'assets/generated/lobby.webp',
      blurb: 'Spot an instruction, find the action words and follow the steps in order, in five everyday places.',
      stats: [['6', 'activities'], ['2 min', 'for each round']] },
    { name: 'Help Ananya Follow Instructions', first: 9, last: 16, min: 7, pic: 'assets/office-arrival.webp',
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

  /* Where a spoken line is shown. In an opening scene the narrator's words sit under the picture; inside a stage she is
     voice only. Everyone else speaks in the strip under the picture, which keeps their last line. */
  const showLine = (who, text) => {
    if (who === 'narrator') { const w = $('.intro-words', view); if (w) w.textContent = plain(text); return; }
    const sp = SPEAKERS[who];
    sayEl.dataset.who = who; sayEl.dataset.char = who;
    sayEl.innerHTML = `${PORTRAITS.has(who) ? `<span class="av">${ART.avatar(who)}</span>` : `<span class="av ini">${sp.label[0]}</span>`}
      <div><b class="who">${sp.label}</b><p class="txt">${fmt(text)}</p></div><i class="waves"><b></b><b></b><b></b></i>`;
    sayEl.hidden = false;
  };

  /* The narrator's highlight: while she speaks inside a stage the screen blurs a little and only the part she is talking
     about stays sharp (CSS: #stage.nar-talk + .nar-focus). */
  let focused = [];
  const clearFocus = () => { stage.classList.remove('nar-talk'); focused.forEach(el => el.classList.remove('nar-focus')); focused = []; };
  const setFocus = target => {
    clearFocus();
    const lay = stage.dataset.layout;
    if (lay !== 'cards' && lay !== 'wide') return;
    const t = target || (instr.textContent ? instr : VISUAL);
    focused = (Array.isArray(t) ? t : [t]).filter(Boolean);
    focused.forEach(el => el.classList.add('nar-focus'));
    stage.classList.add('nar-talk');
  };

  // One line at a time: every say() joins a queue, so voices never overlap. All waits run on the GSAP clock so Pause stops them.
  let gen = 0, chain = Promise.resolve(), pending = 0, stopCurrent = null;
  function utter(who, text, focus) {
    return new Promise(res => {
      const sp = SPEAKERS[who], clean = plain(text), words = clean.split(/\s+/).length;
      let done = false, timer = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (timer) timer.kill();
        talk(who, false);
        if (who === 'narrator') clearFocus();
        stopCurrent = null;
        gsap.delayedCall(.2, res);
      };
      const timed = () => { timer = gsap.delayedCall(FAST ? .3 : .9 + words * .34, finish); };
      stopCurrent = () => { try { synth && synth.cancel(); } catch (e) { /* ignore */ } finish(); };
      showLine(who, text);
      if (who === 'narrator') setFocus(focus);
      talk(who, true, clean);
      if (FAST || !synth || !voices.length) return timed();
      const u = new SpeechSynthesisUtterance(clean), v = pickVoice(sp.g);
      if (v) { u.voice = v; u.lang = v.lang; }
      u.pitch = sp.pitch; u.rate = sp.rate;
      u.onend = finish;
      u.onboundary = e => {
        if (done || e.name === 'sentence') return;
        if (who === 'narrator') narratorRig.sync(e.charIndex);
        else OfficeLips.sync(who, e.charIndex);
      };
      u.onerror = () => { if (!done) { if (timer) timer.kill(); timed(); } };
      timer = gsap.delayedCall(3 + words * .7, finish); // safety net if the browser never reports the end
      synth.speak(u);
    });
  }
  function say(who, text, focus) {
    const g = gen;
    pending++;
    const p = chain.then(() => (g === gen ? utter(who, text, focus) : null)).then(() => { if (g === gen) pending--; });
    chain = p;
    return p.then(() => (g === gen ? undefined : new Promise(() => {})));
  }
  function hush() { gen++; pending = 0; if (stopCurrent) stopCurrent(); chain = Promise.resolve(); clearFocus(); }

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
      else if (kind === 'zoom') {
        const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
        o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(880, t + .4);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .06); g.gain.exponentialRampToValueAtTime(.0001, t + .5);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .55);
      } else tone(520, 0, .06, 'sine', .04);
    } catch (e) { /* audio not available */ }
  }

  /* ---------- header ---------- */
  $('#btn-back').innerHTML = I.back; $('#btn-pause').innerHTML = I.pause; $('#btn-replay').innerHTML = I.speaker; $('#btn-jump').innerHTML = I.menu;
  let replayFn = null, hintText = null, ctxNow = null;
  $('#btn-replay').addEventListener('click', () => { if (replayFn && !pending) replayFn(); });
  $('#btn-back').addEventListener('click', () => { sfx('tap'); toHub(); });
  $('#btn-pause').addEventListener('click', pause);
  hintBtn.addEventListener('click', () => { if (hintText && ctxNow && !pending) { sfx('tap'); ctxNow.fb('hint', hintText); } });
  const setHint = t => { hintText = t; hintBtn.hidden = !t; };
  const setInstr = t => {
    instr.innerHTML = t ? fmt(t) : '';
    if (t) gsap.fromTo(instr, { y: -12, opacity: 0 }, { y: 0, opacity: 1, duration: .35, ease: 'power2.out' });
  };
  const setDots = i => {
    const st = STAGES[stageOf(i)];
    dotsEl.innerHTML = Array.from({ length: st.last - st.first + 1 }, (_, k) => {
      const j = st.first + k;
      return `<span class="dot${j < i ? ' done' : j === i ? ' now' : ''}"></span>`;
    }).join('');
  };

  /* ---------- feedback bar ---------- */
  const FB = { good: ["That's it!", 'check'], fix: ['Not quite', 'bulb'], show: ['Here it is', 'bulb'], hint: ['Hint', 'bulb'] };
  const setFb = (kind, text) => {
    fbEl.dataset.kind = kind;
    fbEl.innerHTML = `<span class="fb-ic">${I[FB[kind][1]]}</span><b>${FB[kind][0]}</b><span class="fb-txt">${fmt(text)}</span>`;
    fbEl.classList.add('on');
    gsap.fromTo(fbEl, { y: 14 }, { y: 0, duration: .3, ease: 'power2.out' });
  };
  const clearFb = () => fbEl.classList.remove('on');
  const spokenFb = (kind, text) => (kind === 'hint' ? plain(text) : `${FB[kind][0].replace(/[^.!?]$/, m => m + '.')} ${plain(text)}`);

  /* ---------- timer: a half ring that fills as time is used; amber in the last 30 s ---------- */
  let timerTween = null;
  const killTimer = () => { if (timerTween) timerTween.kill(); timerTween = null; timerEl.setAttribute('hidden', ''); timerEl.classList.remove('warn'); };
  function startTimer(c, secs = ROUND_SECONDS) {
    killTimer();
    const bar = $('.tp', timerEl), st = { p: 0 };
    timerEl.removeAttribute('hidden'); // an <svg> has no .hidden property
    bar.style.strokeDashoffset = 81.7;
    timerTween = gsap.to(st, {
      p: 1, duration: FAST ? secs * 10 : secs, ease: 'none',
      onUpdate: () => { bar.style.strokeDashoffset = 81.7 * (1 - st.p); timerEl.classList.toggle('warn', secs * (1 - st.p) <= 30); },
      onComplete: () => { // time is up: this screen (round) starts again
        stage.classList.add('lapsed');
        hush(); sfx('no');
        openModal({ pic: 'assets/swiftee/thinking.webp', title: 'Time is up', text: "Let's try this one again.", actions: [['Try again', () => c.restart()]] });
        c.say('narrator', "Time is up. Let's try this one again.");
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
  const shake = els => new Promise(r => gsap.to(els, { keyframes: { x: [0, -14, 14, -9, 9, 0] }, duration: .45, ease: 'power1.inOut', onComplete: r }));
  const pop = el => gsap.fromTo(el, { scale: 1.1 }, { scale: 1, duration: .3, ease: 'back.out(2.5)' });
  const onKey = (el, fn) => el.addEventListener('keydown', e => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(); } });
  const preload = ids => ids.forEach(id => { const src = ART.cardSrc(id); if (src) new Image().src = src; }); // next screen's card art only
  let loops = [];
  const loop = (target, vars) => { loops.push(gsap.to(target, { repeat: -1, ...vars })); };

  /* ---------- drag-and-drop with a tap / keyboard alternative ----------
     Drag a card onto a target, or tap (Enter) a card to select it and tap (Enter) a target to place it. */
  function placeable(cards, targets, { onPlace, onTap, onHear }) {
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
      const hear = once(() => onHear && onHear(card));
      const route = e => (e && e.target && e.target.closest && e.target.closest('.spk') ? hear : tap)();
      card._drag = Draggable.create(card, {
        type: 'x,y', zIndexBoost: false, minimumMovement: 8, dragClickables: true,
        onClick(e) { route(e); },
        onDragStart() { select(null); card.classList.add('dragging'); },
        onDragEnd() {
          card.classList.remove('dragging');
          const t = targets.find(t => this.hitTest(t, '30%'));
          if (t && !locked) place(card, t);
          else gsap.to(card, { x: 0, y: 0, duration: .35, ease: 'back.out(1.4)' }); // a missed drop always returns the card
        }
      })[0];
      card.addEventListener('click', route);
      onKey(card, tap);
    });
    targets.forEach(t => {
      const act = () => { if (locked || !sel) return; const c = sel; select(null); place(c, t); };
      t.addEventListener('click', e => { if (!e.target.closest('.card,.scard')) act(); });
      onKey(t, act);
    });
    return {
      lock(b) { locked = b; if (b) select(null); cards.forEach(c => c._drag && c._drag.enabled(!b)); },
      release(card) { if (card._drag) { card._drag.kill(); card._drag = null; } }
    };
  }

  /* ---------- answers: put the actions in order (cards on top, numbered slots under them) ---------- */
  function sequence(c, cardData, order, onCheck) {
    panel.innerHTML = `<div class="seq n${cardData.length}"><div class="tray">${cardData.map(() => '<div class="cell home"></div>').join('')}</div>
      <div class="seq-arrow">${I.arrow}</div>
      <div class="slots">${['First', 'Next'].map((n, i) => `<div class="cell slot" role="button" tabindex="0" aria-label="Step ${i + 1}, ${n}"><span class="num">${i + 1}</span><span class="cap">${n}</span></div>`).join('')}</div></div>`;
    const homes = $$('.home', panel), slots = $$('.slot', panel);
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
          pl.lock(true); // no second submission while feedback or character animation plays
          onCheck(slots.map(s => $('.card', s).dataset.id).join() === order.join(), api);
        }
      }
    });
    const api = {
      reset() { cards.forEach(c => inSlot(c) && goHome(c)); refresh(); pl.lock(false); },
      shake: () => shake(slots.map(s => $('.card', s))),
      good() { slots.forEach(s => $('.card', s).classList.add('correct')); },
      async demo() { // show the correct order
        cards.forEach(c => inSlot(c) && goHome(c)); refresh();
        await c.wait(.6);
        for (let i = 0; i < order.length; i++) {
          const card = cards.find(k => k.dataset.id === order[i]);
          slots[i].append(card); card.classList.add('correct'); pop(card); sfx('tap'); refresh();
          await c.wait(.8);
        }
      }
    };
    gsap.from(cards, { y: 40, opacity: 0, stagger: .1, duration: .45, ease: 'back.out(1.6)' });
    gsap.from(slots, { scale: .9, opacity: 0, stagger: .1, duration: .4, delay: .15, clearProps: 'transform' });
    return api;
  }

  /* ---------- answers: choose a sentence ----------
     Resolves true when the answer had to be shown (second wrong try), false when the learner found it. */
  function choice(c, { who, options, hint, why, guide }) {
    return new Promise(resolve => {
      panel.innerHTML = `<div class="opts n${options.length}">${options.map((o, i) => `<div class="opt" role="button" tabindex="0" aria-label="${'ABC'[i]}. ${plain(o.text)}">
        <button type="button" class="spk" aria-label="Listen to sentence ${'ABC'[i]}">${I.speaker}</button><span class="ltr">${'ABC'[i]}</span><span class="txt">${fmt(o.text)}</span><i class="tick">${I.check}</i></div>`).join('')}</div>`;
      const els = $$('.opt', panel), right = els[options.findIndex(o => o.correct)];
      let busy = false, misses = 0;
      gsap.from(els, { y: 30, opacity: 0, stagger: .1, duration: .4, clearProps: 'opacity' });
      if (guide != null) els[guide].classList.add('guide');
      const finish = (el, shown) => {
        els.forEach(e => { e.classList.remove('guide'); if (e !== el) e.classList.add('dim'); });
        el.classList.add('correct'); pop(el);
        resolve(shown);
      };
      els.forEach((el, i) => {
        const pick = async () => {
          if (busy) return;
          busy = true;
          if (pending) hush(); // the learner acted: the narrator stops mid-line
          if (options[i].correct) { sfx('ok'); return finish(el, false); }
          el.classList.add('wrong'); sfx('no'); misses++;
          await shake(el);
          el.classList.remove('wrong'); el.classList.add('tried');
          if (misses === 1) { setHint(hint); busy = false; c.fb('fix', hint); } // they can try again while the hint is read
          else { sfx('reveal'); right.classList.add('correct'); await c.fb('show', why); finish(right, true); }
        };
        el.addEventListener('click', e => { if (e.target.closest('.spk')) { if (!busy && !pending) c.say(who, options[i].text); } else pick(); });
        onKey(el, pick);
      });
    });
  }

  /* ---------- answers: tap the action word ---------- */
  function wordTiles(c, { words, correct, hint, why }) {
    return new Promise(resolve => {
      panel.innerHTML = `<div class="tiles">${words.map(w => `<button type="button" class="tile">${w}</button>`).join('')}</div>`;
      const els = $$('.tile', panel);
      let busy = false, misses = 0;
      gsap.from(els, { y: 30, opacity: 0, stagger: .07, duration: .4, ease: 'back.out(1.6)', clearProps: 'opacity' });
      const finish = (el, shown) => {
        els.forEach(e => e !== el && e.classList.add('dim'));
        el.classList.add('correct');
        gsap.fromTo(el, { scale: 1 }, { scale: 1.15, duration: .25, yoyo: true, repeat: 1 });
        resolve(shown);
      };
      els.forEach((el, i) => el.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        if (pending) hush();
        if (i === correct) { sfx('ok'); return finish(el, false); }
        el.classList.add('wrong'); sfx('no'); misses++;
        await shake(el);
        el.classList.remove('wrong'); el.classList.add('tried');
        if (misses === 1) { setHint(hint); busy = false; c.fb('fix', hint); } // they can try again while the hint is read
        else { sfx('reveal'); await c.fb('show', why); finish(els[correct], true); }
      }));
    });
  }

  /* ---------- Stage 2: the registration office ----------
     Nine illustrations ("shots") of the same room, one for each moment of the story. Ananya's state carries from
     screen to screen: standing → seated → holding the form → writing → form in the tray → bag collected → leaving.
     #office is the full 1920 × 1080 scene; place() scales and moves it into the visual card (or full width in the
     opening). Shots are cross-faded and moved with a GSAP camera. Each has an overlay (.fx) in picture pixels
     (1672 × 941) for the mouth sprites or, where a pose has none, a speaking badge by the officer.
     What Ananya writes appears on #pip, a readable copy of her form beside the speech strip. */
  const OB = { // where the scene sits on the stage: top-left corner and scale
    intro: { x: 760, y: 170, s: 920 / 1920 },
    wide: { x: 180, y: 140, s: 1560 / 1920 },
    card: { x: 198, y: 258, s: 804 / 1920 }
  };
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
    let ob = OB.card, cur = 'arrive', loaded = null;
    // Offset from the form copy's resting place to a point in the picture (picture px, uncropped view).
    const fromPip = (px, py) => ({
      x: ob.x + px * K * ob.s - (pip.offsetLeft + pip.offsetWidth / 2),
      y: ob.y + py * K * ob.s - (pip.offsetTop + pip.offsetHeight / 2)
    });
    const hold = s => gsap.to({}, { duration: s });
    const formOn = on => { if (on) stage.dataset.form = 'on'; else delete stage.dataset.form; pip.hidden = !on; };

    return {
      get box() { return ob; },
      load() { // fetch and decode every frame once, just before Stage 2 needs them
        loaded = loaded || Promise.all([OfficeLips.preload(), ...$$('img', root).map(img => { img.src = img.dataset.src; return img.decode ? img.decode().catch(() => {}) : null; })]);
        return loaded;
      },
      place(box, dur = 0) { // move and scale the whole scene (rounded corners stay the same size on screen)
        ob = box;
        const v = { x: box.x, y: box.y, scale: box.s, borderRadius: 21 / box.s };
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
      leave() { // Ananya waves and walks out of Room 12
        return gsap.timeline().add(this.cut('leaving', 'exit', 'full', 2)).add(hold(1.2)).to(root, { opacity: 0, duration: .6 });
      }
    };
  })();

  /* ---------- screen controller ---------- */
  let cur = -1, runId = 0;
  const resetScreen = () => {
    hush(); killTimer(); closeModal();
    loops.forEach(t => t.kill()); loops = [];
    narratorRig.unmount();
    stage.classList.remove('lapsed');
    view.innerHTML = ''; panel.innerHTML = '';
    sayEl.hidden = true; sayEl.innerHTML = '';
    instr.innerHTML = ''; clearFb(); setHint(null); replayFn = null;
  };
  function go(i) {
    const my = ++runId;
    resume();
    cur = i;
    resetScreen();
    const s = SCREENS[i], alive = () => my === runId, never = new Promise(() => {});
    stage.dataset.layout = s.layout;
    stage.dataset.screen = s.id;
    titleEl.textContent = STAGES[stageOf(i)].name;
    setDots(i);
    const officeWasUp = !officeEl.hidden;
    officeEl.hidden = !s.office;
    if (!s.office) office.form(0);
    else if (s.layout === 'intro') office.place(OB.intro);
    else if (office.box !== OB.card || !officeWasUp) office.place(OB.card, officeWasUp ? .9 : 0); // from the opening's full width into the card
    gsap.fromTo([view, panel], { opacity: 0 }, { opacity: 1, duration: .45 });
    const ctx = ctxNow = {
      say: (who, text, focus) => (alive() ? say(who, text, focus) : never),
      // feedback bar + the narrator speaks it
      fb: (kind, text) => { if (!alive()) return never; setFb(kind, text); return say('narrator', spokenFb(kind, text), fbEl); },
      // instruction panel + the narrator reads it
      ask: text => { if (!alive()) return never; setInstr(text); return say('narrator', text, instr); },
      wait: t => new Promise(r => gsap.delayedCall(t, () => alive() && r())),
      play: tl => new Promise(r => tl.eventCallback('onComplete', () => alive() && r())),
      next: () => alive() && go(Math.min(i + 1, SCREENS.length - 1)),
      restart: () => alive() && go(i),
      replay: fn => { replayFn = fn; }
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
    { id: 'kitchen', who: 'mother', listen: 'Listen to Mother.', info: 'The water is on the stove.', instr: '*Boil* the water, _then_ *add* the tea leaves.',
      cards: [['tea', 'Add tea leaves'], ['boil', 'Boil water']], order: ['boil', 'tea'], hint: 'Look for the action words: boil, add.' },
    { id: 'market', who: 'father', listen: 'Father is on the phone. Listen to him.', info: 'Tomatoes are cheap today.', instr: '*Buy* one kilo of tomatoes, _then_ *pick up* some onions.',
      cards: [['onion', 'Pick up onions'], ['tomato', 'Buy one kilo of tomatoes']], order: ['tomato', 'onion'], hint: 'Look for the action words: buy, pick up.' },
    { id: 'station', who: 'staff', listen: 'Listen to the railway staff.', info: 'Your train is on Platform 3.', instr: '*Take* the stairs, _then_ *turn* right.',
      cards: [['right', 'Turn right'], ['stairs', 'Take the stairs']], order: ['stairs', 'right'], hint: 'Look for the action words: take, turn.' },
    { id: 'chore', who: 'sister', listen: 'Listen to your elder sister.', info: 'The clothes are dry now.', instr: '_Please_ *fold* the clothes, _then_ *put* them in the cupboard.',
      cards: [['cupboard', 'Put clothes in cupboard'], ['fold', 'Fold clothes']], order: ['fold', 'cupboard'], hint: 'Look for the action words: fold, put. Notice the polite word ‘please’.' },
    { id: 'classroom', who: 'teacher', listen: 'Listen to the teacher.', info: "Today we'll practise writing.", instr: "*Open* your notebook, _then_ *write* today's date.",
      cards: [['date', "Write today's date"], ['notebook', 'Open notebook']], order: ['notebook', 'date'], hint: 'Look for the action words: open, write.' }
  ];
  const actionsOf = t => [...t.matchAll(/\*(.+?)\*/g)].map(m => m[1]);
  const whyOf = t => `It starts with the action word ‘${actionsOf(t)[0]}’, and ‘then’ tells you what comes next.`;
  const lower = s => s.charAt(0).toLowerCase() + s.slice(1);

  /* Opening scene (start of every stage): the narrator stands on the left and speaks; her words sit under the picture.
     When she finishes she slides away, the words fade and the picture zooms to full width. */
  const intro = picHtml => {
    view.innerHTML = `<div class="nar" data-char="narrator">${ART.narrator()}</div>${picHtml != null ? `<div class="intro-pic">${picHtml}</div>` : ''}<p class="intro-words"></p>`;
    gsap.from('.nar', { x: -120, opacity: 0, duration: .7, ease: 'power2.out' });
    if (picHtml != null) gsap.from('.intro-pic', { scale: .94, opacity: 0, duration: .6, delay: .15 });
    narratorRig.mount($('.nar', view));
    loop('.nar-rig', { scaleY: 1.012, duration: 2.4, yoyo: true, ease: 'sine.inOut' }); // breathing
  };
  const zoomOut = extra => {
    sfx('zoom');
    const tl = gsap.timeline()
      .to('.nar', { x: -560, opacity: 0, duration: .6, ease: 'power2.in' }, 0)
      .to('.intro-words', { opacity: 0, duration: .3 }, 0);
    if ($('.intro-pic', view)) tl.to('.intro-pic', { left: 180, top: 140, width: 1560, height: 877, duration: .9, ease: 'power2.inOut' }, .3);
    if (extra) tl.add(extra, .3);
    return tl;
  };

  /* Stage done / segment complete pop-up, then back to the stages screen */
  const done = new Set();
  async function stageDone(c, k) {
    done.add(k);
    const all = done.size === STAGES.length;
    sfx('done');
    if (!FAST && window.confetti) confetti({ particleCount: 110, spread: 90, origin: { y: .4 }, colors: ['#0E1A40', '#3557C5', '#2FAE62', '#FFE08A'], disableForReducedMotion: true });
    openModal({
      pic: `assets/swiftee/${all ? 'excited' : 'proud'}.webp`,
      title: all ? 'Segment 4 complete!' : `Stage ${k + 1} complete!`,
      text: all ? 'Ananya is registered. You can spot an instruction and follow the steps in order.' : 'Next: help Ananya follow the officer’s instructions in Room 12.'
    });
    await c.say('narrator', all ? 'Well done! You have finished Segment 4.' : `Well done! You have finished Stage ${k + 1}.`);
    await c.wait(1.2);
    if (all) window.dispatchEvent(new CustomEvent('segment4:complete'));
    picked = nextStage();
    toHub();
  }

  /* ---------- Stage 1 ---------- */
  /* Screen 01 — opening scene */
  const s01 = { id: '01', layout: 'intro', label: 'Opening: the lobby', run: async c => {
    intro(`${ART.lobby()}<span class="tag t1">${I.info}Where registration is</span><span class="tag t2">${I.act}What to do to get there</span>`);
    gsap.set('.tag', { opacity: 0, y: 16 });
    await c.wait(1);
    gsap.to('.t1', { opacity: 1, y: 0, duration: .4, delay: 1.8 });
    gsap.to('.t2', { opacity: 1, y: 0, duration: .4, delay: 3.4 });
    await c.say('narrator', 'The senior told Ananya two things: where registration is, and what to do to get there.');
    await c.say('narrator', 'Every day, people tell us things and ask us to do things.');
    await c.say('narrator', "Let's learn how to spot an instruction.");
    await c.play(zoomOut());
    await c.wait(.8);
    c.next();
  } };

  /* Screen 02 — teaching: four kinds of sentence, one at a time.
     Each kind gets a picture that shows what it means (a floor plan where Ananya walks, or the office where she sits),
     the rule, the example with labels that pop in as the narrator explains them, and the check
     "Does it tell you to do something?". At the end the four sentences sort into the same two boxes as Screen 03. */
  // A word in a teaching example, with an optional label that pops in under it (or over it, with up = true)
  const W = (k, text, note, up) => `<span class="w ${k}">${text}${note ? `<span class="note ${up ? 'up' : 'dn'}"><i>${note}</i></span>` : ''}</span>`;
  const markWords = (root, sel) => { // the words light up and their labels pop in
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
  const s02 = { id: '02', layout: 'wide', label: 'Information or instruction?', run: async c => {
    const K = [
      { k: 'info', icon: I.info, label: 'Information', rule: 'Information tells you a fact.', speak: 'Registration is in Room 12.',
        eg: `Registration is in ${W('fact', 'Room 12', 'where it is')}.`, yes: false, ans: 'It gives information.' },
      { k: 'act', icon: I.act, label: 'Instruction', rule: 'An instruction tells someone to act.', speak: 'Go straight.',
        eg: `${W('you', '(You)', '‘you’ is understood', true)} ${W('act', 'Go', 'action word')} straight.`, yes: true, ans: 'It is an instruction.' },
      { k: 'polite', icon: I.act, label: 'Polite instruction', rule: '‘Please’ makes an instruction polite.', speak: 'Please sit down.',
        eg: `${W('mk', 'Please', 'polite word', true)} ${W('act', 'sit', 'action word')} down.`, yes: true, ans: 'A polite instruction.' },
      { k: 'seq', icon: I.arrow, label: 'Steps in order', rule: '‘Then’ tells us the order.', speak: 'Go straight, then take the second left.',
        eg: `<span class="ln"><i class="sn">1</i>${W('act', 'Go')} straight, ${W('mk', 'then', 'what comes next', true)}</span><span class="ln"><i class="sn">2</i>${W('act', 'take')} the second left.</span>`,
        yes: true, ans: 'Two actions, in order.' }
    ];
    const SUM = [['info', I.info, 'Gives information', [K[0]]], ['act', I.act, 'Tells you to do something', K.slice(1)]];
    const plainEg = k => k.speak.replace(/\b(Go|go|sit|take)\b/g, '<b class="hl a">$1</b>').replace(/\b(Please|then)\b/g, '<b class="hl m">$1</b>');
    setInstr('Information or instruction? Listen to each example.');
    view.innerHTML = `<div class="wide s02">
      <div class="kinds">${K.map(k => `<button type="button" class="kt" data-k="${k.k}"><span class="ki">${k.icon}${I.check}</span>${k.label}</button>`).join('')}</div>
      <div class="lesson">
        <div class="lv">${floorPlan()}<img class="ph pa" src="assets/office-arrival.webp" alt=""><img class="ph pb" src="assets/generated/office-seated.webp" alt=""></div>
        <div class="lx"><p class="rule"></p><p class="eg"></p>
          <div class="test"><span class="q">Does it tell you to do something?</span><span class="ans"><b></b><em></em></span></div></div>
      </div>
      <div class="sum" hidden>${SUM.map(([k, ic, h, list]) => `<div class="sbox" data-cat="${k}"><h2>${ic}${h}</h2>${list.map(x => `<p class="sl">${plainEg(x)}</p>`).join('')}</div>`).join('')}</div>
    </div>`;
    const tabs = $$('.kt', view), lesson = $('.lesson', view), sum = $('.sum', view);
    const rule = $('.rule', view), eg = $('.eg', view), test = $('.test', view), ans = $('.ans', view);
    const map = $('.lmap', view), walker = $('.walker', map), pin = $('.pin', map), photoA = $('.pa', view), photoB = $('.pb', view);
    const none = []; // the narrator speaks without ringing anything: the labels show what she means
    let at = 0, summary = false;

    // one kind on screen: tab, rule, example (hidden until spoken) and the check (hidden until the end)
    const open = i => {
      at = i;
      tabs.forEach((t, j) => { t.classList.toggle('now', j === i); t.classList.toggle('done', j < i); });
      rule.textContent = K[i].rule;
      eg.innerHTML = K[i].eg; eg.dataset.k = K[i].k;
      ans.className = `ans ${K[i].yes ? 'yes' : 'no'}`; $('b', ans).textContent = K[i].yes ? 'Yes' : 'No'; $('em', ans).textContent = K[i].ans;
      gsap.set(eg, { opacity: 0 }); gsap.set(test, { opacity: 0, y: 18 });
      gsap.set($$('.note i', eg), { opacity: 0, scale: .5 });
      gsap.fromTo(rule, { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: .45, ease: 'power2.out' });
      if (i) pop(tabs[i]);
    };
    const showEg = () => gsap.fromTo(eg, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .45, ease: 'power2.out' });
    const mark = sel => markWords(eg, sel);
    const showTest = () => { sfx('reveal'); gsap.to(test, { opacity: 1, y: 0, duration: .45, ease: 'back.out(1.8)' }); };

    // the picture: floor plan or office photo
    const picture = which => {
      gsap.to(map, { autoAlpha: which === 'map' ? 1 : 0, duration: .5 });
      gsap.to(photoA, { autoAlpha: which === 'photo' ? 1 : 0, duration: .5 });
      gsap.set(photoB, { autoAlpha: 0 });
    };
    const resetMap = () => {
      gsap.set(walker, { x: 400, y: 430 });
      gsap.set($$('.trail, .lbl, .sbadge', map), { opacity: 0 });
    };
    const walk = (path, x, y, dur) => {
      const len = path.getTotalLength();
      return gsap.timeline()
        .set(path, { opacity: 1, strokeDasharray: len, strokeDashoffset: len })
        .to(path, { strokeDashoffset: 0, duration: dur, ease: 'power1.inOut' }, 0)
        .to(walker, { x, y, duration: dur, ease: 'power1.inOut' }, 0);
    };
    const popIn = el => gsap.fromTo(el, { opacity: 0, scale: .4, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: .4, ease: 'back.out(2.4)' });

    const tabSay = j => { if (!pending && (tabs[j].classList.contains('done') || summary)) { pop(tabs[j]); c.say('narrator', K[j].speak, none); } };
    tabs.forEach((t, j) => t.addEventListener('click', () => tabSay(j)));
    c.replay(async () => {
      if (summary) { await c.say('narrator', 'Information tells you something.', none); await c.say('narrator', 'An instruction tells you to do something.', none); }
      else { await c.say('narrator', K[at].rule, none); await c.say('narrator', K[at].speak, none); }
    });

    gsap.set(pin, { opacity: 0 }); resetMap();
    gsap.from([tabs, lesson], { opacity: 0, y: 24, stagger: .06, duration: .45, ease: 'power2.out' });
    await c.wait(.6);

    // 1 · Information: the map gets a pin on Room 12. Ananya does not move: there is nothing to do.
    open(0); picture('map');
    await c.say('narrator', 'Some sentences give information. They tell you a fact.', none);
    showEg();
    gsap.timeline().add(() => map.classList.add('r12-on'), .3)
      .fromTo(pin, { opacity: 0, y: -40 }, { opacity: 1, y: 0, duration: .55, ease: 'bounce.out' }, .3)
      .add(() => mark('.fact'), .9);
    await c.say('narrator', 'Registration is in Room 12.', none);
    showTest();
    await c.say('narrator', 'It tells you where registration is. It does not ask you to do anything.', none);
    await c.wait(.5);

    // 2 · Instruction: "Go straight" and Ananya walks straight up the corridor
    open(1);
    await c.say('narrator', 'An instruction tells someone to act.', none);
    showEg();
    await Promise.all([c.say('narrator', 'Go straight.', none), c.play(walk($('.t0', map), 400, 92, 1.9))]);
    mark('.act');
    gsap.delayedCall(2.1, () => mark('.you'));
    await c.say('narrator', 'It starts with the action word, ‘go’. The subject, ‘you’, is understood.', none);
    showTest();
    await c.wait(1);

    // 3 · Polite instruction: the officer asks politely and Ananya sits down
    open(2); picture('photo');
    showEg();
    gsap.delayedCall(.5, () => mark('.mk'));
    await c.say('narrator', '‘Please’ makes an instruction polite.', none);
    mark('.act');
    gsap.to(photoB, { autoAlpha: 1, duration: .8, delay: .6 });
    await c.say('narrator', 'Please sit down.', none);
    showTest();
    await c.wait(1.2);

    // 4 · Steps in order: step 1 straight past the first turning, step 2 into the second left, to Room 12
    open(3); picture('map'); resetMap();
    showEg();
    gsap.set($$('.sn', eg), { opacity: .25 });
    gsap.delayedCall(.4, () => mark('.mk'));
    await c.say('narrator', '‘Then’ tells us the order.', none);
    mark('.act');
    await c.say('narrator', 'Go straight, then take the second left.', none);
    const [sn1, sn2] = $$('.sn', eg);
    const route = gsap.timeline()
      .add(() => { popIn($('.b1', map)); gsap.to(sn1, { opacity: 1, duration: .2 }); pop(sn1); })
      .add(walk($('.t1', map), 400, 155, 1.8), .2)
      .add(() => popIn($('.l1', map)), .85)
      .add(() => popIn($('.l2', map)), 1.85)
      .add(() => { popIn($('.b2', map)); gsap.to(sn2, { opacity: 1, duration: .2 }); pop(sn2); }, 2.2)
      .add(walk($('.t2', map), 212, 155, 1.3), 2.4)
      .add(() => { sfx('ok'); popIn(pin); }, 3.7);
    await Promise.all([c.say('narrator', 'First, go straight. Next, take the second left.', none), c.play(route)]);
    showTest();
    await c.wait(1.2);

    // the four sentences sort into the two boxes the learner will use next
    summary = true;
    tabs.forEach(t => { t.classList.remove('now'); t.classList.add('done'); });
    await c.play(gsap.to(lesson, { opacity: 0, y: -20, duration: .4 }));
    lesson.hidden = true; sum.hidden = false;
    const [boxI, boxA] = $$('.sbox', sum);
    gsap.set([boxI, boxA, $$('.sl', sum)], { opacity: 0 });
    gsap.fromTo(boxI, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .45 });
    gsap.fromTo($$('.sl', boxI), { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: .45, delay: .3 });
    await c.say('narrator', 'Information tells you something.', none);
    gsap.fromTo(boxA, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .45 });
    gsap.fromTo($$('.sl', boxA), { opacity: 0, x: 40 }, { opacity: 1, x: 0, duration: .45, stagger: .35, delay: .3 });
    await c.say('narrator', 'An instruction tells you to do something.', none);
    await c.wait(1.4);
    c.next();
  } };

  /* Screen 03 — information or instruction? sentence cards on the left, two boxes on the right */
  const s03 = { id: '03', layout: 'cards', label: 'Sort six sentences', run: async c => {
    const ask = 'Does each sentence give information, or tell you to do something? Drag it into the right box.';
    const hint = 'Does it start with an action word? Then it tells you to do something.';
    view.innerHTML = `<div class="pool">${SORT.map(() => '<div class="cell home"></div>').join('')}</div>`;
    panel.innerHTML = `<div class="zones">${[['info', I.info, 'Gives information'], ['act', I.act, 'Tells you to do something']].map(z =>
      `<div class="zone" role="button" tabindex="0" data-cat="${z[0]}" aria-label="${z[2]}"><h2>${z[1]}${z[2]}</h2><div class="stack"></div></div>`).join('')}</div>`;
    const homes = $$('.home', view), zones = $$('.zone', panel);
    const cards = SORT.map(([text, cat, why], i) => {
      const el = html(`<div class="scard" role="button" tabindex="0" data-cat="${cat}" aria-label="${text}"><button type="button" class="spk" aria-label="Listen">${I.speaker}</button><span class="txt">${text}</span><i class="tick">${I.check}</i></div>`);
      el._text = text; el._why = why; el._miss = 0;
      homes[i].append(el);
      return el;
    });
    gsap.from(cards, { y: -30, opacity: 0, stagger: .08, duration: .4, ease: 'back.out(1.6)' });
    gsap.from(zones, { y: 40, opacity: 0, stagger: .12, duration: .5, delay: .2 });
    c.replay(() => c.ask(ask));
    preload(ROUNDS[0].order);
    let left = cards.length, finish;
    const lockIn = (card, zone) => {
      pl.release(card);
      card.classList.add('locked', 'correct'); card.removeAttribute('tabindex');
      gsap.set(card, { clearProps: 'all' });
      $('.stack', zone).append(card); pop(card);
      if (--left === 0) finish();
    };
    const pl = placeable(cards, zones, {
      onHear: card => { if (!pending) c.say('narrator', card._text, VISUAL); },
      onPlace: async (card, zone) => {
        if (card.dataset.cat === zone.dataset.cat) { sfx('ok'); clearFb(); return lockIn(card, zone); }
        sfx('no'); zone.classList.add('nope');
        await shake(card);
        zone.classList.remove('nope');
        if (++card._miss === 1) { setHint(hint); if (!pending) c.fb('fix', hint); }
        else { sfx('reveal'); lockIn(card, zones.find(z => z.dataset.cat === card.dataset.cat)); c.fb('show', card._why); } // second miss: it goes in for you
      }
    });
    pl.lock(true);
    await c.wait(.7);
    await c.ask(ask);
    await new Promise(r => { finish = r; pl.lock(false); startTimer(c); });
    killTimer(); sfx('done');
    await c.fb('good', 'All six sentences are in the right box.');
    await c.wait(.5);
    c.next();
  } };

  /* Screens 04–08 — five everyday rounds: the place on the left, the actions and then the sentences on the right */
  const roundScreen = n => ({ id: '0' + (n + 4), layout: 'cards', label: `Round ${n + 1}: ${ROUNDS[n].id}`, run: async c => {
    const r = ROUNDS[n];
    if (ROUNDS[n + 1]) { preload(ROUNDS[n + 1].order); new Image().src = ART.sceneSrc(ROUNDS[n + 1].id); }
    view.innerHTML = `<div class="picbox">${ART.scene(r.id)}</div>`;
    gsap.from('.picbox', { scale: .96, opacity: 0, duration: .5, ease: 'power2.out' });
    loop('.picbox .scene-img', { scale: 1.06, duration: 8, yoyo: true, ease: 'sine.inOut' }); // slow drift keeps the picture alive
    const audio = async () => { await c.say(r.who, r.info); await c.say(r.who, r.instr); };
    c.replay(audio);
    setInstr(r.listen);
    await c.wait(.8);
    await audio(); // plays once on entry

    const [a, b] = r.order.map(id => r.cards.find(k => k[0] === id)[1]);
    const orderText = `First ${lower(a)}, then ${lower(b)}.`;
    let misses = 0;
    await new Promise(done => {
      sequence(c, r.cards, r.order, async (ok, seq) => {
        if (ok) { seq.good(); sfx('ok'); await c.fb('good', orderText); return done(); }
        sfx('no'); await seq.shake();
        if (++misses === 1) { // first miss: why + hint, and one replay of the round audio
          setHint(r.hint);
          await c.fb('fix', 'Listen again for the order.');
          await audio();
          seq.reset();
        } else { // second miss: show the correct order
          sfx('reveal');
          await c.fb('show', orderText);
          await seq.demo();
          await c.wait(.8); done();
        }
      });
      startTimer(c);
      c.ask('Put the steps in order.');
    });

    clearFb(); setHint(null);
    const why = whyOf(r.instr);
    const options = [{ text: r.info }, { text: r.instr, correct: true }];
    if (n % 2) options.reverse();
    const picked = choice(c, { who: r.who, options, hint: r.hint, why });
    c.ask('Which sentence told you what to do?');
    const shown = await picked;
    killTimer();
    if (!shown) await c.fb('good', why);
    await c.wait(.6);
    c.next();
  } });

  /* Screen 09 — the pattern, then Stage 1 is done */
  /* The three steps are worked through on Mother's instruction from the kitchen: the five places flash by, the
     information sentence comes first, then the action words, 'then', and the two steps as numbered cards on the picture. */
  const s09 = { id: '09', layout: 'wide', label: 'The pattern', run: async c => {
    const r = ROUNDS[0], [a, b] = r.order.map(id => r.cards.find(k => k[0] === id));
    const STEPS = ['Find the action word', 'Listen for ‘then’', 'Do them in order'];
    setInstr('Three steps to follow an instruction.');
    view.innerHTML = `<div class="wide s09">
      <div class="steps">${STEPS.map((t, i) => `${i ? `<span class="stp-ar">${I.arrow}</span>` : ''}<div class="stp"><i>${i + 1}</i>${t}</div>`).join('')}</div>
      <div class="lesson">
        <div class="lv">${ROUNDS.map(x => ART.scene(x.id)).join('')}
          <div class="who-chip"><span class="av">${ART.avatar(r.who)}</span>Mother</div>
          <div class="order">${[a, b].map(([id, label], i) => `${i ? `<span class="o-ar">${I.arrow}</span>` : ''}<div class="mini"><b>${i + 1}</b><span class="pic">${ART.card(id)}</span>${label}</div>`).join('')}</div>
        </div>
        <div class="lx">
          <p class="inf"><span class="inf-tag">${I.info}Information</span>${r.info}</p>
          <p class="eg"><span class="ln"><i class="sn">1</i>${W('act', 'Boil', 'action word', true)} the water, ${W('mk', 'then', 'what comes next', true)}</span><span class="ln"><i class="sn">2</i>${W('act', 'add', 'action word')} the tea leaves.</span></p>
        </div>
      </div>
    </div>`;
    office.load(); // get the Stage 2 illustrations ready while the recap plays
    const steps = $$('.stp', view), scenes = $$('.lv .scene-img', view), eg = $('.eg', view), inf = $('.inf', view);
    const chip = $('.who-chip', view), order = $('.order', view), minis = $$('.mini', view), sns = $$('.sn', eg);
    const none = [];
    const step = i => { steps.forEach((s, j) => { s.classList.toggle('now', j === i); s.classList.toggle('done', j < i); }); pop(steps[i]); };
    gsap.set([scenes, chip, inf, eg, order, minis, $$('.o-ar', view)], { opacity: 0 });
    gsap.set($$('.note i', eg), { opacity: 0, scale: .5 });
    gsap.set(sns, { opacity: .25 });
    gsap.from([$('.steps', view), $('.lesson', view)], { opacity: 0, y: 24, stagger: .08, duration: .45, ease: 'power2.out' });
    c.replay(async () => {
      await c.say('narrator', r.info, none); await c.say('narrator', plain(r.instr), none);
    });
    await c.wait(.8);

    // five places flash by and the kitchen stays
    const flash = gsap.timeline();
    [1, 2, 3, 4, 0].forEach((k, n) => flash.to(scenes, { opacity: 0, duration: .25 }, n * .6).to(scenes[k], { opacity: 1, duration: .25 }, n * .6));
    flash.to(chip, { opacity: 1, duration: .3 });
    await Promise.all([c.say('narrator', 'Five places, five instructions, and the same pattern every time.', none), c.play(flash)]);
    gsap.fromTo(inf, { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: .45 });
    await c.say('narrator', 'Some sentences tell you something.', none);

    // 1 · the action words
    step(0);
    gsap.to(inf, { opacity: .45, duration: .4 });
    gsap.fromTo(eg, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .45 });
    gsap.delayedCall(.9, () => markWords(eg, '.act'));
    await c.say('narrator', 'Instructions start with an action word.', none);

    // 2 · 'then', 3 · the two steps in order on the picture
    step(1);
    markWords(eg, '.mk');
    gsap.delayedCall(1.6, () => {
      step(2);
      gsap.to(order, { opacity: 1, duration: .3 });
      gsap.timeline()
        .add(() => { gsap.to(sns[0], { opacity: 1, duration: .2 }); pop(sns[0]); })
        .fromTo(minis[0], { opacity: 0, y: 30, scale: .8 }, { opacity: 1, y: 0, scale: 1, duration: .45, ease: 'back.out(2)' })
        .to($('.o-ar', view), { opacity: 1, duration: .25 })
        .add(() => { gsap.to(sns[1], { opacity: 1, duration: .2 }); pop(sns[1]); })
        .fromTo(minis[1], { opacity: 0, y: 30, scale: .8 }, { opacity: 1, y: 0, scale: 1, duration: .45, ease: 'back.out(2)' });
    });
    await c.say('narrator', 'Listen for ‘then’, and do the actions in order.', none);
    await c.wait(1.6);
    steps.forEach(s => { s.classList.remove('now'); s.classList.add('done'); });
    await c.wait(.6);
    await stageDone(c, 0);
  } };

  /* ---------- Stage 2 ---------- */
  /* Screen 10 — opening scene: Room 12 */
  const s10 = { id: '10', layout: 'intro', office: true, label: 'Opening: Room 12', run: async c => {
    office.form(0); office.show('arrive', 'full'); office.place(OB.intro);
    intro(null); // the office scene is the picture
    await c.wait(.6);
    await c.say('narrator', 'Ananya has found Room 12. The officer will give her some instructions.');
    await c.say('narrator', 'Listen carefully and help her understand what to do.');
    await c.play(zoomOut(office.place(OB.wide, .9)));
    await c.say('ananya', "Hello! I'm here for registration.");
    await c.say('officer', "Sure! I'll guide you through the process.");
    await c.play(office.cut('stand'));
    c.next();
  } };

  /* Screen 11 — guided tutorial: identify an instruction */
  const s11 = { id: '11', layout: 'cards', office: true, label: 'Please sit down', run: async c => {
    office.form(0); office.show('stand');
    const lines = async () => { await c.say('officer', 'This is the registration desk.'); await c.say('officer', '_Please_ *sit* down.'); };
    c.replay(lines);
    setInstr('Listen to the officer.');
    await c.wait(.6);
    await lines();
    const why = '‘Please sit down’ tells Ananya what to do. ‘Sit’ is the action word.';
    const picked = choice(c, { who: 'officer', hint: 'Look for the sentence that asks Ananya to do something.', why,
      options: [{ text: 'This is the registration desk.' }, { text: '_Please_ *sit* down.', correct: true }] });
    c.ask('One sentence gives information. The other tells Ananya what to do. Select the instruction.')
      .then(() => { const b = $$('.opt', panel)[1]; if (b && !b.classList.contains('correct')) b.classList.add('guide'); }); // tutorial: point out B
    const shown = await picked;
    await Promise.all([shown ? null : c.fb('good', why), c.play(office.sit())]); // only a correct answer seats Ananya
    await c.wait(.4);
    c.next();
  } };

  /* Screen 12 — identify a command */
  const s12 = { id: '12', layout: 'cards', office: true, label: 'Take a registration form', run: async c => {
    office.form(0); office.show('seated');
    const lines = async () => { await c.say('officer', 'The forms are on the desk.'); await c.say('officer', '*Take* a registration form.'); await c.say('officer', 'The form has three sections.'); };
    c.replay(lines);
    setInstr('Listen to the officer.');
    await c.wait(.5);
    await c.play(office.cut('desk', 'full', 'full', 1)); // close on the officer while he explains
    await lines();
    await c.play(office.cut('seated', 'full', 'full', 1));
    const why = '‘Take’ is the action word. It tells Ananya what to do.';
    const picked = choice(c, { who: 'officer', hint: 'Look for the sentence that asks Ananya to do something.', why,
      options: [{ text: 'The forms are on the desk.' }, { text: '*Take* a registration form.', correct: true }, { text: 'The form has three sections.' }] });
    c.ask('Which sentence tells Ananya what to do? Select the command.');
    const shown = await picked;
    await Promise.all([shown ? null : c.fb('good', why), c.play(office.takeForm())]);
    await c.wait(.4);
    c.next();
  } };

  /* Screen 13 — find the action word */
  const s13 = { id: '13', layout: 'cards', office: true, label: 'Tap the action word', run: async c => {
    office.form(1); office.show('taking');
    const line = () => c.say('officer', 'Write your name at the top.');
    c.replay(line);
    setInstr('Listen to the officer.');
    await c.wait(.6);
    await line();
    const why = '‘Write’ is the action word. It tells Ananya what to do.';
    const picked = wordTiles(c, { words: ['Write', 'your', 'name', 'at', 'the', 'top'], correct: 0, hint: 'Which word tells Ananya what to do?', why });
    c.ask('Which word tells Ananya what to do? Tap the action word.');
    const shown = await picked;
    await Promise.all([shown ? null : c.fb('good', why), c.play(office.write('name'))]);
    await c.wait(.4);
    c.next();
  } };

  /* Screen 14 — follow a two-step instruction */
  const s14 = { id: '14', layout: 'cards', office: true, label: 'Contact number, then sign', run: async c => {
    office.form(2); office.show('writing');
    const line = () => c.say('officer', '*Write* your contact number, _then_ *sign* the form.');
    c.replay(line);
    setInstr('Listen to the officer.');
    await c.wait(.6);
    await line();
    let misses = 0;
    await new Promise(done => {
      sequence(c, [['sign', 'Sign the form'], ['contact', 'Write your contact number'], ['submit', 'Submit the form']], ['contact', 'sign'], async (ok, seq) => {
        if (ok) { seq.good(); sfx('ok'); return done(); }
        sfx('no'); await seq.shake();
        if (++misses === 1) { setHint('Which action comes before ‘then’?'); await c.fb('fix', 'Which action comes before ‘then’? Listen again.'); await line(); seq.reset(); }
        else { sfx('reveal'); await c.fb('show', 'First write the contact number, then sign the form.'); await seq.demo(); await c.wait(.6); done(); }
      });
      c.ask('What should Ananya do first, and what next? Put the actions in order.');
    });
    await Promise.all([misses > 1 ? null : c.fb('good', 'First the contact number, then the signature. ‘Then’ tells us which action comes next.'),
      c.play(office.write('contact', 'sign'))]); // both actions, in order, only after the correct sequence
    await c.wait(.4);
    c.next();
  } };

  /* Screen 15 — independent practice: identify the instruction */
  const TRAY_LINE = '_Please_ *place* the form in the tray, _then_ *collect* your bag.';
  const s15 = { id: '15', layout: 'cards', office: true, label: 'Find the instruction', run: async c => {
    office.form(3); office.show('writing');
    const lines = async () => { await c.say('officer', 'Your form is complete.'); await c.say('officer', TRAY_LINE); };
    c.replay(lines);
    setInstr('Listen to the officer.');
    await c.wait(.6);
    await lines();
    const why = 'It has two action words, ‘place’ and ‘collect’, and ‘then’ gives the order.';
    const picked = choice(c, { who: 'officer', hint: 'Find the action words and listen for ‘then’.', why, options: [{ text: 'Your form is complete.' }, { text: TRAY_LINE, correct: true }] });
    c.ask('Find the instruction.');
    const shown = await picked;
    if (!shown) await c.fb('good', why);
    await c.wait(.6);
    c.next();
  } };

  /* Screen 16 — independent practice: arrange the actions */
  const s16 = { id: '16', layout: 'cards', office: true, label: 'Tray, then bag', run: async c => {
    office.form(3); office.show('writing');
    const line = () => c.say('officer', TRAY_LINE); // the strip under the picture keeps this line in view
    c.replay(line);
    setInstr('Listen to the officer.');
    await c.wait(.6);
    await line();
    let misses = 0;
    await new Promise(done => {
      sequence(c, [['bag', 'Collect your bag'], ['tray', 'Place the form in the tray'], ['pen', 'Pick up the pen']], ['tray', 'bag'], async (ok, seq) => {
        if (ok) { seq.good(); sfx('ok'); return done(); }
        sfx('no'); await seq.shake();
        if (++misses === 1) { setHint('Find the action words and listen for ‘then’.'); await c.fb('fix', 'Find the action words and listen for ‘then’.'); seq.reset(); }
        else { sfx('reveal'); await c.fb('show', 'First place the form in the tray, then collect the bag.'); await seq.demo(); await c.wait(.6); done(); }
      });
      c.ask('Put the actions in order.');
    });
    await Promise.all([misses > 1 ? null : c.fb('good', 'You found the instruction and followed both actions in order.'),
      c.play(gsap.timeline().add(office.submit()).add(office.collectBag()))]); // first the tray, then the bag
    await c.wait(.4);
    c.next();
  } };

  /* Screen 17 — registration complete, then Stage 2 is done */
  const s17 = { id: '17', layout: 'cards', office: true, label: 'Registration complete', run: async c => {
    office.form(0); office.show('arrive'); // the officer holds the checked form; Ananya has her bag and is ready to go
    setInstr('Look at what you helped Ananya do.');
    panel.innerHTML = `<div class="done-card"><h2>Registration complete!</h2><ol>${['Identify the instruction', 'Find the action words', 'Follow the order']
      .map(t => `<li><i>${I.check}</i>${t}</li>`).join('')}</ol></div>`;
    gsap.from('.done-card li', { x: 40, opacity: 0, stagger: .2, duration: .4, delay: .3, ease: 'back.out(1.6)' });
    await c.wait(.8);
    await c.say('officer', 'Your registration is complete.');
    await c.say('ananya', 'Thank you!');
    await c.say('narrator', 'You helped Ananya identify instructions, understand action words and follow the steps in the correct order.', panel);
    await c.play(office.leave());
    await stageDone(c, 1);
  } };

  const SCREENS = [s01, s02, s03, roundScreen(0), roundScreen(1), roundScreen(2), roundScreen(3), roundScreen(4), s09, s10, s11, s12, s13, s14, s15, s16, s17];

  /* ---------- stages screen (roadmap) ---------- */
  let picked = 0, firstStart = true;
  const nextStage = () => { const k = STAGES.findIndex((_, j) => !done.has(j)); return k < 0 ? 0 : k; };
  let swTop = null;
  function renderHub() {
    const S = STAGES[picked], up = STAGES.findIndex((_, j) => !done.has(j));
    hub.innerHTML = `<div class="hub-left"><p class="kicker">Segment 4 · Instructions and Debrief</p><h1>Your ${STAGES.length} stages</h1>
      <ol class="road"><li class="road-line" aria-hidden="true"></li>${STAGES.map((s, k) => `<li><button type="button" class="stop${k === picked ? ' on' : ''}${done.has(k) ? ' done' : ''}" data-k="${k}" aria-pressed="${k === picked}">
        <span class="sdot">${done.has(k) ? I.check : ''}</span><span><small>Stage ${k + 1}</small><b>${s.name}</b><small>Listen · about ${s.min} min${done.has(k) ? ' · Done' : k === up ? ' · <em>Up next</em>' : ''}</small></span></button></li>`).join('')}</ol>
      <img class="hub-sw" src="assets/swiftee/base.webp" alt=""></div>
      <section class="hub-card"><div><p class="kicker">Stage ${picked + 1}</p><h2>${S.name}</h2><p class="blurb">${S.blurb}</p>
        <div class="stats">${S.stats.map(([x, y]) => `<div class="stat"><b>${x}</b><span>${y}</span></div>`).join('')}</div>
        <button type="button" class="btn primary" id="btn-start">${done.has(picked) ? 'Play again' : 'Start'}</button></div>
        <div class="hc-pic"><span class="ring r1"></span><span class="ring r2"></span><img src="${S.pic}" alt=""></div></section>`;
    // the green line runs from the title to the selected stage; Swiftee sits on its end and flies when the stage changes
    const road = $('.road', hub), stop = $(`.stop[data-k="${picked}"]`, hub), dot = $('.sdot', stop), sw = $('.hub-sw', hub);
    const dotY = stop.offsetTop + dot.offsetTop + dot.offsetHeight / 2; // .stop is positioned, so its offsetTop is measured from .road
    $('.road-line', hub).style.height = `${dotY + 40}px`;
    const top = road.offsetTop + dotY - 108;
    gsap.set(sw, { left: -12, top: swTop == null ? top : swTop });
    if (swTop != null && swTop !== top) { // fly along the line, wings wobbling
      gsap.to(sw, { top, duration: .7, ease: 'power2.inOut' });
      gsap.to(sw, { keyframes: { rotation: [0, -8, 8, -6, 0] }, duration: .7 });
    } else gsap.from(sw, { y: 20, opacity: 0, duration: .5, ease: 'back.out(2)' });
    swTop = top;
    $$('.stop', hub).forEach(b => b.addEventListener('click', () => {
      const k = +b.dataset.k;
      if (k === picked) return;
      sfx('tap'); picked = k; renderHub();
    }));
    $('#btn-start', hub).addEventListener('click', startStage);
    gsap.from('.hub-card', { y: 20, opacity: 0, duration: .45, ease: 'power2.out' });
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

  /* ---------- review-only jump menu (?review) ---------- */
  if (REVIEW) {
    const jb = $('#btn-jump'), nav = $('#jump');
    jb.hidden = false;
    nav.innerHTML = STAGES.map((s, k) => `<h3>Stage ${k + 1}</h3>${SCREENS.slice(s.first, s.last + 1).map((sc, j) =>
      `<button type="button" data-i="${s.first + j}">${sc.id} · ${sc.label}</button>`).join('')}`).join('');
    jb.addEventListener('click', () => { nav.hidden = !nav.hidden; });
    nav.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; nav.hidden = true; loadVoices(); firstStart = false; go(+b.dataset.i); });
  }

  toHub();
  window.Segment4 = { go: n => go(n - 1), screens: SCREENS.length, hub: toHub }; // for QA and host integration
})();
