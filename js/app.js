/* Segment 4 — Instructions and Debrief
   Screen controller, audio/captions, reusable activities and the 17 storyboard screens.
   Animation: GSAP (+ Draggable for drag-and-drop) and canvas-confetti for the finale.
   Art: supplied illustrations plus reference-matched generated scenes, portraits, and registration cards.

   QA helpers (query string):  ?screen=12  jump to a storyboard screen
                               ?t=20       round timer in seconds (default 120)
                               ?fast       no speech, 10× animation speed            */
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

  const stage = $('#stage'), view = $('#view'), panel = $('#panel'), banner = $('#banner');
  const caption = $('#caption'), promptEl = $('#prompt'), dotsEl = $('#dots'), timerEl = $('#timer');

  /* ---------- stage scaling ---------- */
  const fit = () => gsap.set(stage, { xPercent: -50, yPercent: -50, scale: Math.min(innerWidth / 1920, innerHeight / 1080) });
  addEventListener('resize', fit);
  fit();
  if (FAST) gsap.globalTimeline.timeScale(10);

  /* ---------- voices, captions, sound effects ---------- */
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
  const synth = window.speechSynthesis;
  let voices = [], muted = false;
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
  const showCaption = (who, text) => {
    caption.dataset.who = who;
    $('.who', caption).textContent = SPEAKERS[who].label;
    $('.say', caption).textContent = plain(text);
    caption.classList.add('on');
  };

  // One line at a time: every say() joins a queue, so voices never overlap.
  let gen = 0, chain = Promise.resolve(), pending = 0, stopCurrent = null;
  function utter(who, text) {
    return new Promise(res => {
      const sp = SPEAKERS[who], clean = plain(text), words = clean.split(/\s+/).length;
      let done = false, timer;
      const finish = () => { if (done) return; done = true; clearTimeout(timer); talk(who, false); stopCurrent = null; setTimeout(res, FAST ? 0 : 200); };
      const timed = () => { timer = setTimeout(finish, FAST ? 30 : 900 + words * 340); };
      stopCurrent = () => { try { synth && synth.cancel(); } catch (e) { /* ignore */ } finish(); };
      showCaption(who, text);
      talk(who, true, clean);
      if (FAST || muted || !synth || !voices.length) return timed();
      const u = new SpeechSynthesisUtterance(clean), v = pickVoice(sp.g);
      if (v) { u.voice = v; u.lang = v.lang; }
      u.pitch = sp.pitch; u.rate = sp.rate;
      u.onend = finish;
      u.onboundary = e => {
        if (done || e.name === 'sentence') return;
        if (who === 'narrator') narratorRig.sync(e.charIndex);
        else OfficeLips.sync(who, e.charIndex);
      };
      u.onerror = () => { if (!done) { clearTimeout(timer); timed(); } };
      timer = setTimeout(finish, 3000 + words * 700); // safety net if the browser never reports the end
      synth.speak(u);
    });
  }
  function say(who, text) {
    const g = gen;
    pending++;
    const p = chain.then(() => (g === gen ? utter(who, text) : null)).then(() => { if (g === gen) pending--; });
    chain = p;
    return p.then(() => (g === gen ? undefined : new Promise(() => {})));
  }
  function hush() { gen++; pending = 0; if (stopCurrent) stopCurrent(); chain = Promise.resolve(); caption.classList.remove('on'); }

  let actx;
  function sfx(kind) {
    if (muted || FAST) return;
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
      else tone(520, 0, .06, 'sine', .04);
    } catch (e) { /* audio not available */ }
  }

  /* ---------- top bar ---------- */
  const setPrompt = t => { promptEl.textContent = t; if (t) gsap.fromTo(promptEl, { y: -16, opacity: 0 }, { y: 0, opacity: 1, duration: .35 }); };
  const setDots = n => { dotsEl.innerHTML = n < 0 ? '' : [0, 1, 2, 3, 4].map(i => `<span class="dot ${i < n ? 'done' : i === n ? 'now' : ''}"></span>`).join(''); };
  let replayFn = null;
  const btnReplay = $('#btn-replay'), btnSound = $('#btn-sound'), btnFull = $('#btn-full');
  btnReplay.innerHTML = I.replay; btnSound.innerHTML = I.speaker; btnFull.innerHTML = I.full;
  btnReplay.addEventListener('click', () => { if (replayFn && !pending) replayFn(); });
  btnSound.addEventListener('click', () => {
    muted = !muted;
    btnSound.innerHTML = muted ? I.mute : I.speaker;
    btnSound.setAttribute('aria-pressed', muted);
    if (muted && synth) synth.cancel();
  });
  btnFull.addEventListener('click', () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); });

  let timerTween = null;
  const killTimer = () => { if (timerTween) timerTween.kill(); timerTween = null; timerEl.setAttribute('hidden', ''); };
  function startTimer(c, secs = ROUND_SECONDS) {
    killTimer();
    const bar = $('.tp', timerEl), st = { p: 0 };
    timerEl.removeAttribute('hidden'); // an <svg> has no .hidden property
    bar.setAttribute('stroke-dashoffset', 0);
    timerTween = gsap.to(st, {
      p: 1, duration: FAST ? secs * 10 : secs, ease: 'none',
      onUpdate: () => bar.setAttribute('stroke-dashoffset', 113.1 * st.p),
      onComplete: async () => { // time lapsed: retry only this screen
        stage.classList.add('lapsed');
        hush(); sfx('no');
        await c.wait(.3);
        await c.say('narrator', "Time is up. Let's try this one again.");
        c.restart();
      }
    });
  }

  /* ---------- small helpers ---------- */
  const shake = els => new Promise(r => gsap.to(els, { keyframes: { x: [0, -14, 14, -9, 9, 0] }, duration: .45, ease: 'power1.inOut', onComplete: r }));
  const pop = el => gsap.fromTo(el, { scale: 1.1 }, { scale: 1, duration: .3, ease: 'back.out(2.5)' });
  const onKey = (el, fn) => el.addEventListener('keydown', e => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(); } });
  const preload = ids => ids.forEach(id => { const src = ART.cardSrc(id); if (src) new Image().src = src; }); // next screen's card art only
  let loops = [];
  const loop = (target, vars) => { loops.push(gsap.to(target, { repeat: -1, ...vars })); };
  const cta = (label, parent, fn) => {
    const b = html(`<button type="button" class="cta">${label}</button>`);
    b.addEventListener('click', () => { b.disabled = true; sfx('tap'); fn(); }, { once: true });
    parent.append(b);
    gsap.from(b, { scale: .6, opacity: 0, duration: .4, ease: 'back.out(2)' });
    b.focus({ preventScroll: true });
    return b;
  };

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
          else gsap.to(card, { x: 0, y: 0, duration: .35, ease: 'back.out(1.4)' });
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

  /* ---------- activity: put two actions in order ---------- */
  function sequence(c, cardData, order, onCheck) {
    panel.hidden = false;
    panel.innerHTML = `<div class="seq"><div class="tray">${cardData.map(() => '<div class="cell home"></div>').join('')}</div>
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

  /* ---------- activity: choose a sentence ---------- */
  function choice(c, { who, options, hint, guide }) {
    return new Promise(resolve => {
      panel.hidden = false;
      panel.innerHTML = `<div class="opts">${options.map((o, i) => `<div class="opt" role="button" tabindex="0" aria-label="${'ABC'[i]}. ${plain(o.text)}">
        <button type="button" class="spk" aria-label="Listen to sentence ${'ABC'[i]}">${I.speaker}</button><span class="ltr">${'ABC'[i]}</span><span class="txt">${fmt(o.text)}</span><i class="tick">${I.check}</i></div>`).join('')}</div>`;
      const els = $$('.opt', panel);
      let busy = false;
      gsap.from(els, { y: 30, opacity: 0, stagger: .1, duration: .4, clearProps: 'opacity' });
      if (guide != null) els[guide].classList.add('guide');
      els.forEach((el, i) => {
        const pick = async () => {
          if (busy) return;
          busy = true;
          if (options[i].correct) {
            els.forEach(e => { e.classList.remove('guide'); if (e !== el) e.classList.add('dim'); });
            el.classList.add('correct', 'lit'); sfx('ok'); pop(el);
            resolve();
          } else { // no character action on a wrong answer: hint, then retry
            el.classList.add('wrong'); sfx('no');
            await shake(el);
            await c.say('narrator', hint);
            el.classList.remove('wrong');
            busy = false;
          }
        };
        el.addEventListener('click', e => { if (e.target.closest('.spk')) { if (!busy && !pending) c.say(who, options[i].text); } else pick(); });
        onKey(el, pick);
      });
    });
  }

  /* ---------- activity: tap the action word ---------- */
  function wordTiles(c, { words, correct, hint }) {
    return new Promise(resolve => {
      panel.hidden = false;
      panel.innerHTML = `<div class="tiles">${words.map(w => `<button type="button" class="tile">${w}</button>`).join('')}</div>`;
      const els = $$('.tile', panel);
      let busy = false;
      gsap.from(els, { y: 30, opacity: 0, stagger: .07, duration: .4, ease: 'back.out(1.6)', clearProps: 'opacity' });
      els.forEach((el, i) => el.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        if (i === correct) {
          els.forEach(e => e !== el && e.classList.add('dim'));
          el.classList.add('correct'); sfx('ok');
          gsap.fromTo(el, { scale: 1 }, { scale: 1.15, duration: .25, yoyo: true, repeat: 1 });
          resolve();
        } else {
          el.classList.add('wrong'); sfx('no');
          await shake(el);
          await c.say('narrator', hint);
          el.classList.remove('wrong');
          busy = false;
        }
      }));
    });
  }

  /* ---------- Stage 2: the registration office ----------
     Nine illustrations ("shots") of the same room, one for each moment of the story. Ananya's state carries from
     screen to screen: standing → seated → holding the form → writing → form in the tray → bag collected → leaving.
     Shots are cross-faded and moved with a GSAP camera (pan / push-in). Each has an overlay (.fx) in the picture's
     own pixel space (1672 × 941) for the mouth sprites or, where a pose has none, a speaking badge by the officer.
     What Ananya writes appears on #pip, a readable copy of her form pinned to the corner of the screen. */
  const office = (() => {
    const root = $('#office'), K = 1920 / 1672, G = 'assets/generated/office-';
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
      ${OfficeLips.markup(id)}${s.officer ? `<span class="talk-badge officer" data-char="officer" style="left:${s.officer[0]}px;top:${s.officer[1]}px"><b></b><b></b><b></b></span>` : ''}
    </div></div>`).join('');

    const shots = $$('.shot', root), shot = id => shots.find(s => s.dataset.shot === id);
    const pip = $('#pip');
    const INK = { name: $('#pip-name'), contact: $('#pip-contact'), sign: $('#pip-sign') };
    INK.sign.style.strokeDasharray = 100; // the path declares pathLength="100"
    gsap.set(shots, { transformOrigin: '0 0', autoAlpha: 0 });

    // Camera: centre the stage on (cx, cy) at zoom k, never showing past the edges of the picture.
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
    const frame = id => { stage.dataset.frame = id === 'desk' ? 'desk' : 'wide'; }; // lets the CSS keep the prompt off the faces
    // Offset from the form copy's resting place to a point in the picture (picture px, uncropped full view).
    const fromPip = (px, py) => ({ x: px * K - (pip.offsetLeft + pip.offsetWidth / 2), y: py * K - (pip.offsetTop + pip.offsetHeight / 2) });
    const hold = s => gsap.to({}, { duration: s });
    let cur = 'arrive', loaded = null;

    return {
      load() { // fetch and decode every frame once, just before Stage 2 needs them
        loaded = loaded || Promise.all([OfficeLips.preload(), ...$$('img', root).map(img => { img.src = img.dataset.src; return img.decode ? img.decode().catch(() => {}) : null; })]);
        return loaded;
      },
      show(id, view = 'full') { // jump straight to a frame
        gsap.killTweensOf([root, pip, ...shots, ...Object.values(INK)]);
        shots.forEach(s => gsap.set(s, { autoAlpha: s.dataset.shot === id ? 1 : 0, zIndex: 0 }));
        gsap.set(shot(id), camVars(view));
        gsap.set(root, { opacity: 1 });
        cur = id; frame(id);
      },
      form(n) { // Ananya's copy of the form: 0 not taken yet · 1 blank · 2 name written · 3 contact number and signature added
        pip.hidden = n === 0;
        gsap.set(pip, { clearProps: 'all' });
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
          .add(() => frame(id), dur * .25)
          .set(a, { autoAlpha: 0 }, dur * .5);
      },
      sit() { // "Please sit down": Ananya takes the visitor chair
        return gsap.timeline().add(this.cut('seated', 'chair', 'full', 2)).add(hold(.4));
      },
      takeForm() { // Ananya takes the form; her own readable copy lifts out of it and settles in the corner
        return gsap.timeline().add(this.cut('taking', 'hands', 'full', 2))
          .add(() => { pip.hidden = false; gsap.from(pip, { ...fromPip(779, 470), scale: .2, rotation: 14, opacity: 0, duration: .8, ease: 'power2.out' }); }, '-=.5')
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
          .add(() => { pip.hidden = true; }, 1.1)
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
  function go(i) {
    const my = ++runId;
    cur = i;
    hush(); killTimer();
    loops.forEach(t => t.kill()); loops = [];
    narratorRig.unmount();
    stage.classList.remove('lapsed');
    view.innerHTML = ''; banner.innerHTML = ''; panel.innerHTML = ''; panel.hidden = true;
    setPrompt(''); setDots(-1); replayFn = null;
    delete stage.dataset.round;
    const s = SCREENS[i], alive = () => my === runId, never = new Promise(() => {});
    $('#office').hidden = !s.office;
    if (!s.office) { $('#pip').hidden = true; delete stage.dataset.frame; }
    stage.dataset.screen = s.id;
    gsap.set([panel, banner], { clearProps: 'transform,opacity' });
    gsap.fromTo([view, panel], { opacity: 0 }, { opacity: 1, duration: .45 });
    const ctx = {
      say: (who, text) => (alive() ? say(who, text) : never),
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
    ['Registration is in Room 12.', 'info'], ['Go straight.', 'act'], ['The canteen opens at 9.', 'info'],
    ['Please close the door.', 'act'], ['Take the second left.', 'act'], ['My name is Ananya.', 'info']
  ];
  const ROUNDS = [
    { id: 'kitchen', who: 'mother', info: 'The water is on the stove.', instr: '*Boil* the water, _then_ *add* the tea leaves.',
      cards: [['tea', 'Add tea leaves'], ['boil', 'Boil water']], order: ['boil', 'tea'], hint: 'Look for the action words: boil, add.' },
    { id: 'market', who: 'father', note: 'on the phone', info: 'Tomatoes are cheap today.', instr: '*Buy* one kilo of tomatoes, _then_ *pick up* some onions.',
      cards: [['onion', 'Pick up onions'], ['tomato', 'Buy one kilo of tomatoes']], order: ['tomato', 'onion'], hint: 'Look for the action words: buy, pick up.' },
    { id: 'station', who: 'staff', info: 'Your train is on Platform 3.', instr: '*Take* the stairs, _then_ *turn* right.',
      cards: [['right', 'Turn right'], ['stairs', 'Take the stairs']], order: ['stairs', 'right'], hint: 'Look for the action words: take, turn.' },
    { id: 'chore', who: 'sister', info: 'The clothes are dry now.', instr: '_Please_ *fold* the clothes, _then_ *put* them in the cupboard.',
      cards: [['cupboard', 'Put clothes in cupboard'], ['fold', 'Fold clothes']], order: ['fold', 'cupboard'], hint: 'Look for the action words: fold, put. Notice the polite word ‘please’.' },
    { id: 'classroom', who: 'teacher', info: "Today we'll practise writing.", instr: "*Open* your notebook, _then_ *write* today's date.",
      cards: [['date', "Write today's date"], ['notebook', 'Open notebook']], order: ['notebook', 'date'], hint: 'Look for the action words: open, write.' }
  ];

  const narratorView = right => {
    view.innerHTML = `<div class="nar" data-char="narrator">${ART.narrator()}</div><div class="nar-right">${right}</div>`;
    gsap.from('.nar', { x: -80, opacity: 0, duration: .6, ease: 'power2.out' });
    narratorRig.mount($('.nar'));
    loop('.nar-rig', { scaleY: 1.012, duration: 2.4, yoyo: true, ease: 'sine.inOut' }); // breathing
  };

  /* Screen 01 — narrator introduction */
  const s01 = { id: '01', run: async c => {
    narratorView(`<div class="inset">${ART.lobby()}<span class="tag t1">${I.info}Where registration is</span><span class="tag t2">${I.act}What to do to get there</span></div><h2 class="bigcap">Information or instruction?</h2>`);
    gsap.from('.inset', { scale: .92, opacity: 0, duration: .6, delay: .2 });
    gsap.from('.bigcap', { y: 30, opacity: 0, duration: .5, delay: .5 });
    gsap.set('.tag', { opacity: 0, y: 16 });
    await c.wait(1);
    gsap.to('.t1', { opacity: 1, y: 0, duration: .4, delay: 1.8 });
    gsap.to('.t2', { opacity: 1, y: 0, duration: .4, delay: 3.4 });
    await c.say('narrator', 'The senior told Ananya two things: where registration is, and what to do to get there.');
    await c.say('narrator', 'Every day, people tell us things and ask us to do things.');
    gsap.fromTo('.bigcap', { scale: 1 }, { scale: 1.08, duration: .35, yoyo: true, repeat: 1 });
    await c.say('narrator', "Let's learn how to spot an instruction.");
    await c.wait(.8);
    c.next();
  } };

  /* Screen 02 — learn the difference */
  const s02 = { id: '02', run: async c => {
    const P = [
      { k: 'info', icon: I.info, label: 'Information', ex: 'Registration is in Room 12.', speak: 'Registration is in Room 12.',
        say: ['Some sentences give information. They tell you a fact.', 'Registration is in Room 12.'] },
      { k: 'act', icon: I.act, label: 'Instruction', ex: '<span class="you">(You)</span> *Go* straight.', speak: 'Go straight.',
        say: ['An instruction tells someone to act.', 'Go straight.', 'It starts with the action word, ‘go’. The subject, ‘you’, is understood.'] },
      { k: 'polite', icon: I.act, label: 'Polite instruction', ex: '_Please_ *sit* down.', speak: 'Please sit down.',
        say: ['‘Please’ makes an instruction polite.', 'Please sit down.'] },
      { k: 'seq', icon: I.arrow, label: 'Sequence', ex: '<span class="st"><i>1</i>*Go* straight,</span> _then_ <span class="st"><i>2</i>*take* the second left.</span>', speak: 'Go straight, then take the second left.',
        say: ['‘Then’ tells us the order.', 'Go straight, then take the second left.', 'First, go straight. Next, take the second left.'] }
    ];
    setPrompt('Information or instruction?');
    narratorView(`<div class="board">${P.map(p => `<button type="button" class="bp" data-k="${p.k}"><span class="chip">${p.icon}${p.label}</span><span class="ex">${fmt(p.ex)}</span></button>`).join('')}</div>`);
    const els = $$('.bp', view);
    gsap.set(els, { opacity: 0, y: 30 });
    gsap.from('.board', { scale: .95, opacity: 0, duration: .5 });
    await c.wait(.8);
    for (let i = 0; i < P.length; i++) { // reveal each panel in step with the narration
      gsap.to(els[i], { opacity: 1, y: 0, duration: .5, ease: 'back.out(1.5)' });
      await c.say('narrator', P[i].say[0]);
      await c.say('narrator', P[i].say[1]);
      els[i].classList.add('lit'); pop(els[i]);
      if (P[i].say[2]) await c.say('narrator', P[i].say[2]);
      await c.wait(.4);
    }
    $('.board', view).classList.add('ready');
    els.forEach((el, i) => { el.addEventListener('click', () => { if (!pending) { pop(el); c.say('narrator', P[i].speak); } }); });
    await c.say('narrator', 'Tap an example to hear it again.');
    cta('Next', $('.nar-right', view), c.next);
  } };

  /* Screen 03 — information or instruction? (drag to sort) */
  const s03 = { id: '03', run: async c => {
    const intro = 'Listen to each sentence. Does it give information, or tell you to do something? Drag it into the right box.';
    setPrompt('Information or instruction?');
    view.innerHTML = `<div class="pool">${SORT.map(() => '<div class="cell home"></div>').join('')}</div><div class="zones">
      ${[['info', I.info, 'Gives information'], ['act', I.act, 'Tells you to do something']].map(z => `<div class="zone" role="button" tabindex="0" data-cat="${z[0]}" aria-label="${z[2]}"><h2>${z[1]}${z[2]}</h2><div class="stack"></div></div>`).join('')}</div>`;
    const homes = $$('.home', view), zones = $$('.zone', view);
    const cards = SORT.map(([text, cat], i) => {
      const el = html(`<div class="scard" role="button" tabindex="0" data-cat="${cat}" aria-label="${text}"><button type="button" class="spk" aria-label="Listen">${I.speaker}</button><span class="txt">${text}</span><i class="tick">${I.check}</i></div>`);
      el._text = text;
      homes[i].append(el);
      return el;
    });
    gsap.from(cards, { y: -30, opacity: 0, stagger: .08, duration: .4, ease: 'back.out(1.6)' });
    gsap.from(zones, { y: 40, opacity: 0, stagger: .12, duration: .5, delay: .2 });
    c.replay(() => c.say('narrator', intro));
    preload(ROUNDS[0].order);
    let left = cards.length, finish;
    const pl = placeable(cards, zones, {
      onHear: card => { if (!pending) c.say('narrator', card._text); },
      onPlace: async (card, zone) => {
        if (card.dataset.cat === zone.dataset.cat) { // correct: lock in place with a tick
          pl.release(card);
          card.classList.add('locked', 'correct'); card.removeAttribute('tabindex');
          gsap.set(card, { clearProps: 'all' });
          $('.stack', zone).append(card); pop(card); sfx('ok');
          if (--left === 0) finish();
        } else { // incorrect: card returns with a hint
          sfx('no'); zone.classList.add('nope');
          await shake(card);
          zone.classList.remove('nope');
          if (!pending) c.say('narrator', 'Does it start with an action word?');
        }
      }
    });
    pl.lock(true);
    await c.wait(.7);
    await c.say('narrator', intro);
    await new Promise(r => { finish = r; pl.lock(false); startTimer(c); });
    killTimer(); sfx('done');
    await c.say('narrator', 'Well done!');
    await c.wait(.5);
    c.next();
  } };

  /* Screens 04–08 — five everyday rounds with the same layout */
  const roundScreen = n => ({ id: '0' + (n + 4), run: async c => {
    const r = ROUNDS[n], who = SPEAKERS[r.who].label + (r.note ? ' · ' + r.note : '');
    setDots(n);
    stage.dataset.round = 'order'; // big action cards while ordering; the scene grows back for the sentence question
    if (ROUNDS[n + 1]) { preload(ROUNDS[n + 1].order); new Image().src = ART.sceneSrc(ROUNDS[n + 1].id); }
    view.innerHTML = `<div class="frame">${ART.scene(r.id)}
      <div class="badge" data-char="${r.who}"><span class="av">${ART.avatar(r.who)}</span><span>${who}</span><i class="waves"><b></b><b></b><b></b></i></div></div>`;
    gsap.from('.frame', { scale: .94, opacity: 0, duration: .5, ease: 'power2.out' });
    gsap.from('.badge', { x: -40, opacity: 0, duration: .4, delay: .4 });
    loop('.frame .scene-img', { scale: 1.06, duration: 8, yoyo: true, ease: 'sine.inOut' }); // slow drift keeps the picture alive
    const audio = async () => { await c.say(r.who, r.info); await c.say(r.who, r.instr); };
    c.replay(audio);
    await c.wait(.8);
    await audio(); // plays once on entry

    setPrompt('Put the steps in order.');
    let tries = 0;
    await new Promise(done => {
      sequence(c, r.cards, r.order, async (ok, seq) => {
        if (ok) { seq.good(); sfx('ok'); await c.wait(1.1); done(); }
        else if (++tries === 1) { // first miss: one replay of the round audio
          sfx('no'); await seq.shake();
          await c.say('narrator', 'Not quite. Listen again.');
          await audio();
          seq.reset();
        } else { // second miss: demonstrate the correct order
          sfx('no'); await seq.shake();
          await c.say('narrator', 'Watch the correct order.');
          await seq.demo();
          await c.wait(.8); done();
        }
      });
      startTimer(c);
      c.say('narrator', 'Put the steps in order.');
    });

    setPrompt('Which sentence told you what to do?');
    stage.dataset.round = 'ask';
    const options = [{ text: r.info }, { text: r.instr, correct: true }];
    if (n % 2) options.reverse();
    const picked = choice(c, { who: r.who, options, hint: r.hint });
    c.say('narrator', 'Which sentence told you what to do?');
    await picked;
    killTimer();
    await c.wait(1.8);
    c.next();
  } });

  /* Screen 09 — learning recap */
  const s09 = { id: '09', run: async c => {
    narratorView(`<div class="recap"><div class="rc"><div class="ic">Go</div>Find the action word</div><div class="rc-arrow">${I.arrow}</div>
      <div class="rc"><div class="ic">then</div>Listen for ‘then’</div><div class="rc-arrow">${I.arrow}</div><div class="rc"><div class="ic">1 · 2</div>Do it in order</div></div>`);
    const rc = $$('.rc', view);
    office.load(); // get the Stage 2 illustrations ready while the recap plays
    gsap.from('.recap', { y: 40, opacity: 0, duration: .5 });
    gsap.set([rc, '.rc-arrow'], { opacity: 0, scale: .7 });
    const show = i => gsap.to([rc[i], $$('.rc-arrow', view)[i - 1]].filter(Boolean), { opacity: 1, scale: 1, duration: .45, ease: 'back.out(2)' });
    await c.wait(.8);
    await c.say('narrator', 'Five places, five instructions, and the same pattern every time.');
    await c.say('narrator', 'Some sentences tell you something.');
    show(0);
    await c.say('narrator', 'Instructions start with an action word.');
    show(1); gsap.delayedCall(1.6, () => show(2));
    await c.say('narrator', 'Listen for ‘then’, and do the actions in order.');
    show(2);
    cta('Continue', $('.nar-right', view), c.next);
  } };

  /* Stage 2 helper: leave the ticked answer up for a moment, then clear the scene so the action can play. */
  const clearForAction = async c => {
    await c.wait(.9);
    caption.classList.remove('on');
    setPrompt('');
    gsap.to(banner, { opacity: 0, duration: .3 });
    await c.play(gsap.to(panel, { y: 330, opacity: 0, duration: .45, ease: 'power2.in' }));
    panel.hidden = true;
    gsap.set(panel, { clearProps: 'transform,opacity' });
  };

  /* Screen 10 — enter the registration office */
  const s10 = { id: '10', office: true, run: async c => {
    office.form(0); office.show('arrive', 'door');
    await c.wait(.4);
    await c.play(office.cam('full', 3)); // Ananya approaches; the officer looks up and smiles
    await c.say('ananya', "Hello! I'm here for registration.");
    await c.say('officer', "Sure! I'll guide you through the process.");
    await c.play(office.cut('stand'));
    setPrompt('Help Ananya follow the instructions.');
    await c.say('narrator', 'The officer will give Ananya some instructions. Listen carefully and help her understand what to do.');
    await c.wait(.6);
    c.next();
  } };

  /* Screen 11 — guided tutorial: identify an instruction */
  const s11 = { id: '11', office: true, run: async c => {
    office.form(0); office.show('stand');
    const lines = async () => { await c.say('officer', 'This is the registration desk.'); await c.say('officer', 'Please sit down.'); };
    c.replay(lines);
    await c.wait(.6);
    await lines();
    setPrompt('Which sentence gives an instruction?');
    const picked = choice(c, { who: 'officer', guide: null, hint: 'Look for the sentence that asks Ananya to perform an action.',
      options: [{ text: 'This is the registration desk.' }, { text: 'Please *sit* down.', correct: true }] });
    c.say('narrator', 'One sentence gives information, while the other tells Ananya what to do. Select the instruction.')
      .then(() => { const b = $$('.opt', panel)[1]; if (b && !b.classList.contains('correct')) b.classList.add('guide'); }); // tutorial: point out B
    await picked;
    await clearForAction(c);
    await c.play(office.sit()); // only a correct answer seats Ananya
    await c.say('narrator', 'That’s right! ‘Please sit down’ tells Ananya what to do. ‘Sit’ is the action word.');
    await c.wait(.5);
    c.next();
  } };

  /* Screen 12 — identify a command */
  const s12 = { id: '12', office: true, run: async c => {
    office.form(0); office.show('seated');
    const lines = async () => { await c.say('officer', 'The forms are on the desk.'); await c.say('officer', 'Take a registration form.'); await c.say('officer', 'The form has three sections.'); };
    c.replay(lines);
    await c.wait(.5);
    await c.play(office.cut('desk', 'full', 'full', 1)); // close on the officer while he explains
    await lines();
    await c.play(office.cut('seated', 'full', 'full', 1));
    setPrompt('Select the command.');
    const picked = choice(c, { who: 'officer', hint: 'Look for the sentence that asks Ananya to perform an action.',
      options: [{ text: 'The forms are on the desk.' }, { text: '*Take* a registration form.', correct: true }, { text: 'The form has three sections.' }] });
    c.say('narrator', 'Which sentence tells Ananya what to do?');
    await picked;
    await clearForAction(c);
    await c.play(office.takeForm());
    await c.say('narrator', 'Correct! ‘Take’ tells Ananya what to do.');
    await c.wait(.5);
    c.next();
  } };

  /* Screen 13 — find the action word */
  const s13 = { id: '13', office: true, run: async c => {
    office.form(1); office.show('taking');
    c.replay(() => c.say('officer', 'Write your name at the top.'));
    await c.wait(.6);
    await c.say('officer', 'Write your name at the top.');
    setPrompt('Tap the action word.');
    const picked = wordTiles(c, { words: ['Write', 'your', 'name', 'at', 'the', 'top'], correct: 0, hint: 'Which word tells Ananya what to do?' });
    c.say('narrator', 'Which word tells Ananya what action to perform?');
    await picked;
    await clearForAction(c);
    await c.play(office.write('name'));
    await c.say('narrator', 'That’s right! ‘Write’ is the action word.');
    await c.wait(.5);
    c.next();
  } };

  /* Screen 14 — follow a two-step instruction */
  const s14 = { id: '14', office: true, run: async c => {
    office.form(2); office.show('writing');
    const line = () => c.say('officer', 'Write your contact number, then sign the form.');
    c.replay(line);
    await c.wait(.6);
    await line();
    setPrompt('Arrange the actions in order.');
    await new Promise(done => {
      sequence(c, [['sign', 'Sign the form'], ['contact', 'Write your contact number'], ['submit', 'Submit the form']], ['contact', 'sign'], async (ok, seq) => {
        if (!ok) { sfx('no'); await seq.shake(); await c.say('narrator', 'Listen again. Which action comes before ‘then’?'); await line(); return seq.reset(); }
        seq.good(); sfx('ok'); done();
      });
      c.say('narrator', 'What should Ananya do first? What should she do next? Arrange the correct actions in order.');
    });
    await clearForAction(c);
    await c.play(office.write('contact', 'sign')); // both actions, in order, only after the correct sequence
    await c.say('narrator', 'Well done! ‘Then’ tells us which action comes next.');
    await c.wait(.5);
    c.next();
  } };

  /* Screen 15 — independent practice: identify the instruction */
  const TRAY_LINE = '_Please_ *place* the form in the tray, _then_ *collect* your bag.';
  const s15 = { id: '15', office: true, run: async c => {
    office.form(3); office.show('writing');
    const lines = async () => { await c.say('officer', 'Your form is complete.'); await c.say('officer', TRAY_LINE); };
    c.replay(lines);
    await c.wait(.6);
    await lines();
    setPrompt('Find the instruction.');
    const picked = choice(c, { who: 'officer', hint: 'Find the action words and listen for ‘then’.', options: [{ text: 'Your form is complete.' }, { text: TRAY_LINE, correct: true }] });
    c.say('narrator', 'Find the instruction and help Ananya follow it in the correct order.');
    await picked;
    await c.wait(1.6);
    c.next();
  } };

  /* Screen 16 — independent practice: arrange the actions */
  const s16 = { id: '16', office: true, run: async c => {
    office.form(3); office.show('writing');
    const line = () => c.say('officer', TRAY_LINE);
    c.replay(line);
    banner.innerHTML = `<div class="strip lit"><button type="button" class="spk" aria-label="Listen again">${I.speaker}</button><span>${fmt(TRAY_LINE)}</span></div>`;
    $('.spk', banner).addEventListener('click', () => { if (!pending) line(); });
    gsap.from('.strip', { y: -30, opacity: 0, duration: .45 });
    setPrompt('Arrange the actions in order.');
    await new Promise(done => {
      sequence(c, [['bag', 'Collect your bag'], ['tray', 'Place the form in the tray'], ['pen', 'Pick up the pen']], ['tray', 'bag'], async (ok, seq) => {
        if (!ok) { sfx('no'); await seq.shake(); await c.say('narrator', 'Find the action words and listen for ‘then’.'); return seq.reset(); }
        seq.good(); sfx('ok'); done();
      });
    });
    await clearForAction(c);
    await c.play(office.submit());     // first: the form goes into the tray
    await c.play(office.collectBag()); // next: Ananya picks up her bag and faces the officer
    await c.say('narrator', 'Excellent! You identified the instruction and followed both actions in order.');
    await c.wait(.5);
    c.next();
  } };

  /* Screen 17 — registration complete */
  const s17 = { id: '17', office: true, run: async c => {
    office.form(0); office.show('arrive'); // the officer holds the checked form; Ananya has her bag and is ready to go
    await c.wait(.8);
    sfx('done');
    if (!FAST && window.confetti) confetti({ particleCount: 90, spread: 80, origin: { y: .35 }, colors: ['#397B6A', '#91517D', '#D7A16A', '#F6F1E8'], disableForReducedMotion: true });
    await c.say('officer', 'Your registration is complete.');
    await c.say('ananya', 'Thank you!');
    panel.hidden = false; // the recap sits over the plain desk front, not over the characters
    panel.innerHTML = `<div class="done-card"><h2>Registration complete!</h2><ol><li>Identify the instruction</li><li class="sep">${I.arrow}</li><li>Find the action words</li><li class="sep">${I.arrow}</li><li>Follow the order</li></ol></div>`;
    gsap.from('.done-card', { y: -40, opacity: 0, duration: .5, ease: 'back.out(1.5)' });
    gsap.from('.done-card li', { scale: .6, opacity: 0, stagger: .2, duration: .35, delay: .4, ease: 'back.out(2)' });
    await c.say('narrator', 'You helped Ananya identify instructions, understand action words and follow the steps in the correct order.');
    cta('Continue', $('.done-card', panel), async () => { // hand back to the story: Ananya leaves Room 12
      hush();
      gsap.to(panel, { opacity: 0, duration: .3, onComplete: () => { panel.hidden = true; } });
      await c.play(office.leave());
      window.dispatchEvent(new CustomEvent('segment4:complete'));
      showCover(true);
    });
  } };

  const SCREENS = [s01, s02, s03, roundScreen(0), roundScreen(1), roundScreen(2), roundScreen(3), roundScreen(4), s09, s10, s11, s12, s13, s14, s15, s16, s17];

  /* ---------- start / end cover ---------- */
  const cover = $('#cover'), btnStart = $('#btn-start');
  function showCover(finished) {
    hush();
    if (finished) {
      $('.kicker', cover).textContent = 'Segment 4 complete';
      $('.sub', cover).textContent = 'Ananya is registered and on her way out of Room 12.';
      $('.note', cover).textContent = '';
      btnStart.textContent = 'Play again';
    }
    cover.hidden = false;
    gsap.fromTo(cover, { opacity: 0 }, { opacity: 1, duration: .5 });
    btnStart.focus({ preventScroll: true });
  }
  btnStart.addEventListener('click', () => { // the first tap also unlocks speech and sound in the browser
    loadVoices();
    sfx('tap');
    const first = Math.min(Math.max((+Q.get('screen') || 1) - 1, 0), SCREENS.length - 1);
    gsap.to(cover, { opacity: 0, duration: .4, onComplete: () => { cover.hidden = true; } });
    go(btnStart.textContent === 'Play again' ? 0 : first);
  });
  gsap.from('#cover > *', { y: 30, opacity: 0, stagger: .1, duration: .6, ease: 'power2.out' });

  window.Segment4 = { go: n => go(n - 1), screens: SCREENS.length }; // for QA and host integration
})();
