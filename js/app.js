/* Segment 4 — Instructions and Debrief
   Screen controller, voice, feedback, reusable activities and the 17 storyboard screens.
   Layout, type and motion follow the Segment 5 lesson (Reading Signs) at its 1280 × 720 design size:
   - Home: the two stages on a roadmap (left) and the chosen stage (right); Start opens it.
   - Opening a stage: navy grows from where you tapped, the stage name shows, then it lifts away.
   - The opening of each stage: the narrator stands on the left, the picture is on the right with her words under it;
     when she has finished she steps away, the picture grows, and the stage moves on by itself.
   - Every other screen: the instruction panel at the top, then containers: left = what the learner looks at,
     right = where they answer (A / B / C options, word tiles, cards to put in order).
   - Feedback is a bar along the bottom of the panel. No Next button: a right answer (or a shown answer) moves on by
     itself once it has been heard. Help on a wrong try: 1st = why it's wrong and a hint glows (Swiftee then sits in
     the bar: tap him to hear the hint again) · next wrong = the answer is shown. Two tries for "pick one answer",
     ordering and each sorting card; three for "tap the word".
   - Pause turns into "Try this again" once a screen is answered. Bottom corners: sound on / off and the jump menu
     (left), previous / next part (right).
   Animation: GSAP (+ Draggable for drag-and-drop) and the Web Animations API for the stage cover and the rise-in.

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
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const I = ART.icon;
  const sleep = ms => new Promise(r => setTimeout(r, FAST ? ms / 10 : ms));

  // *word* marks an action word, _word_ marks a signal word ("then", "please")
  const fmt = t => t.replace(/\*(.+?)\*/g, '<b class="hl a">$1</b>').replace(/_(.+?)_/g, '<b class="hl m">$1</b>');
  const plain = t => t.replace(/[*_]/g, '');
  const norm = t => plain(t).replace(/\s+/g, ' ').trim().toLowerCase();

  const stage = $('#stage'), body = $('#body'), hub = $('#home');
  const instrEl = $('#instr'), instrText = $('#instr-text');
  const sayEl = $('#say'), pip = $('#pip'), officeEl = $('#office');
  const fbEl = $('#fb'), fbMsg = $('#fb-msg'), fbBadge = $('#fb-badge'), fbSw = $('#fb-sw');
  const dotsEl = $('#dots'), titleEl = $('#title'), clockEl = $('#clock'), clockTxt = $('#clock-txt');
  const pauseBtn = $('#btn-pause'), listenBtn = $('#btn-listen'), muteBtn = $('#btn-mute'), modal = $('#modal');
  const prevBtn = $('#btn-prev'), nextBtn = $('#btn-next'), jumpSel = $('#jump-select');

  /* ---------- stage scaling (1280 × 720 design size) ---------- */
  const W = 1280, H = 720;
  let scale = 1;
  const fit = () => { scale = Math.min(innerWidth / W, innerHeight / H); gsap.set(stage, { xPercent: -50, yPercent: -50, scale }); };
  addEventListener('resize', fit);
  fit();
  if (FAST) gsap.globalTimeline.timeScale(10);
  // an element's layout box in stage pixels (ignores transforms, so it is right while a container rises in)
  const posIn = (el, root) => { let x = 0, y = 0, n = el; while (n && n !== root) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; };
  const posOf = el => posIn(el, stage);
  // where the learner last tapped, in stage pixels (the stage cover grows from there)
  let tapAt = { x: W / 2, y: H / 2 };
  addEventListener('pointerdown', e => { const r = stage.getBoundingClientRect(); tapAt = { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }; }, true);

  /* ---------- stages ---------- */
  const STAGES = [
    { name: 'Multi-Step Instructions', kind: 'Learn', icon: '📝', color: '#3557C5', first: 0, last: 8, time: '12 min',
      blurb: 'Spot an instruction, find the action words and follow the steps in order, in five everyday places.',
      stats: [['6', 'activities'], ['2 min', 'each round']] },
    { name: 'Help Ananya Follow Instructions', kind: 'Practise', icon: '🏢', color: '#1F8A5B', first: 9, last: 16, time: '7 min',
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
  let muted = false; // sound off: the voice speaks silently (same pace, the words still light up) and there are no effects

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

  /* Where a spoken line shows. In the opening of a stage every line is the caption under the picture (one line at a
     time). Inside a stage the narrator is voice only (her words are already on screen, and the panel holding them gets
     a blue ring); a character's line marks their row (Stage 1) or fills the speech strip under the office (Stage 2).
     Returns the element to read along in. */
  const showLine = (who, text, el) => {
    const cap = $('.intro-say', body);
    if (cap) {
      cap.innerHTML = `${who !== 'narrator' ? `<b>${SPEAKERS[who].label}:</b> ` : ''}<span class="cap-txt">${fmt(text)}</span>`;
      return $('.cap-txt', cap);
    }
    if (who === 'narrator') return el || null;
    const row = $$('.row', body).find(r => norm($('.rtxt', r).textContent) === norm(text));
    if (row) { row.classList.add('speaking'); return $('.rtxt', row); }
    if (!sayEl.dataset.on) return null;
    const sp = SPEAKERS[who];
    sayEl.dataset.char = who;
    sayEl.innerHTML = `${PORTRAITS.has(who) ? `<span class="av">${ART.avatar(who)}</span>` : `<span class="av ini" data-who="${who}">${sp.label[0]}</span>`}
      <div><b class="who">${sp.label}</b><p class="txt">${fmt(text)}</p></div><i class="waves"><b></b><b></b><b></b></i>`;
    sayEl.hidden = false;
    return $('.txt', sayEl);
  };

  // One line at a time: every say() joins a queue, so voices never overlap. All waits run on the GSAP clock so Pause
  // stops them. While a stage cover is up, the queue waits (gate) and the voice starts once it has lifted.
  let gen = 0, chain = Promise.resolve(), pending = 0, stopCurrent = null, gate = Promise.resolve();
  function utter(who, text, el) {
    return new Promise(res => {
      const sp = SPEAKERS[who], clean = plain(text), words = clean.split(/\s+/).length;
      let done = false, timer = null, timed = false, boundary = false;
      const dur = FAST ? .3 : .9 + words * .34;
      const ring = el && instrEl.contains(el); // the narrator reads the instruction: its panel gets the blue ring
      const finish = () => {
        if (done) return;
        done = true;
        if (timer) timer.kill();
        talk(who, false); reader.stop();
        if (ring) instrEl.classList.remove('focus');
        $$('.row.speaking').forEach(r => r.classList.remove('speaking'));
        stopCurrent = null;
        gsap.delayedCall(.2, res);
      };
      const byClock = () => { timed = true; timer = gsap.delayedCall(dur, finish); reader.timed(dur * .9); };
      stopCurrent = () => { try { synth && synth.cancel(); } catch (e) { /* ignore */ } finish(); };
      reader.start(showLine(who, text, el), clean);
      if (ring) instrEl.classList.add('focus');
      talk(who, true, clean);
      if (FAST || !synth || !voices.length) return byClock();
      const u = new SpeechSynthesisUtterance(clean), v = pickVoice(sp.g);
      if (v) { u.voice = v; u.lang = v.lang; }
      u.pitch = sp.pitch; u.rate = sp.rate; u.volume = muted ? 0 : 1;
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
    const p = chain.then(() => gate).then(() => (g === gen ? utter(who, text, el) : null)).then(() => { if (g === gen) pending--; });
    chain = p;
    return p.then(() => (g === gen ? undefined : new Promise(() => {})));
  }
  function hush() { gen++; pending = 0; if (stopCurrent) stopCurrent(); chain = Promise.resolve(); reader.stop(); }

  let actx;
  function sfx(kind) {
    if (FAST || muted) return;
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

  /* ---------- stage head ---------- */
  $('#btn-back').innerHTML = I.back; listenBtn.innerHTML = I.speaker;
  $('#jump').insertAdjacentHTML('afterbegin', I.menu);
  prevBtn.innerHTML = I.back; nextBtn.innerHTML = I.fwd;
  let replayFn = null, hintText = null, hintAct = null, ctxNow = null, replayMode = false;
  // Pause ⇄ Replay: while a screen is open the button pauses; once it is answered it starts the screen again
  const setReplay = on => {
    replayMode = on;
    pauseBtn.innerHTML = on ? I.replay : I.pause;
    pauseBtn.classList.toggle('is-replay', on);
    pauseBtn.setAttribute('aria-label', on ? 'Try this again' : 'Pause');
    pauseBtn.title = on ? 'Try this again' : 'Pause';
  };
  setReplay(false);
  listenBtn.addEventListener('click', () => { if (replayFn && !pending) { sfx('tap'); replayFn(); } });
  $('#btn-back').addEventListener('click', () => { sfx('tap'); toHub(); });
  pauseBtn.addEventListener('click', () => { if (replayMode) { sfx('swish'); go(cur); } else pause(); });
  fbSw.addEventListener('click', () => { if (hintText && ctxNow) { sfx('tap'); if (hintAct) hintAct(); if (pending) hush(); ctxNow.fb('info', hintText); } });
  const setHint = (t, act = null) => { hintText = t; hintAct = act; if (!fbEl.hidden) syncSw(); };
  const setHeader = i => {
    const S = STAGES[stageOf(i)];
    titleEl.textContent = S.name;
    // one dot for each part of the stage after its opening; none on the opening itself
    dotsEl.innerHTML = i === S.first ? '' : Array.from({ length: S.last - S.first }, (_, k) => {
      const j = S.first + 1 + k;
      return `<span class="dot${j < i ? ' ok' : j === i ? ' cur' : ''}"></span>`;
    }).join('');
  };

  /* ---------- instruction panel ---------- */
  const setInstr = text => {
    stage.classList.toggle('no-instr', !text);
    if (!text) { instrEl.hidden = true; instrText.innerHTML = ''; return; }
    instrText.innerHTML = fmt(text);
    instrEl.hidden = false;
    instrEl.classList.remove('in', 'focus'); void instrEl.offsetWidth; instrEl.classList.add('in');
  };

  /* ---------- feedback bar (along the bottom of the panel) ---------- */
  const FB = { good: ['check', 'That’s right!'], fix: ['bulb', 'Not quite.'], show: ['bulb', 'Here it is.'], info: ['speaker', ''] };
  const syncSw = () => { const on = !!hintText && (fbEl.classList.contains('fix') || fbEl.classList.contains('info')); fbSw.hidden = !on; fbEl.classList.toggle('sw-on', on); };
  function showFb(kind, text) {
    const [ic, title] = FB[kind];
    fbEl.className = kind;
    fbBadge.innerHTML = I[ic];
    fbMsg.innerHTML = `${title ? `<b class="fb-title">${title}</b> ` : ''}<span class="fb-text">${fmt(text)}</span>`;
    fbEl.hidden = false;
    syncSw();
    fbEl.classList.remove('pop'); void fbEl.offsetWidth; fbEl.classList.add('pop');
    stage.style.setProperty('--fbLift', `${H - fbEl.offsetTop}px`);
    stage.classList.add('fb-on');
  }
  const hideFb = () => { fbEl.hidden = true; fbMsg.innerHTML = ''; stage.classList.remove('fb-on'); };
  const spoken = (kind, text) => `${FB[kind][1]} ${plain(text)}`.trim();

  /* ---------- timer: a half ring that fills as the time is used; amber in the last 30 s ---------- */
  let timerTween = null;
  const killTimer = () => { if (timerTween) timerTween.kill(); timerTween = null; clockEl.hidden = true; clockEl.classList.remove('warn', 'over', 'paused'); };
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function startTimer(c, secs = ROUND_SECONDS) {
    killTimer();
    const tp = $('.tp', clockEl), st = { p: 0 };
    clockEl.hidden = false; tp.style.strokeDashoffset = 1; tp.style.opacity = 0; clockTxt.textContent = clock(secs);
    timerTween = gsap.to(st, {
      p: 1, duration: FAST ? secs * 10 : secs, ease: 'none',
      onUpdate: () => { const left = secs * (1 - st.p); tp.style.strokeDashoffset = 1 - st.p; tp.style.opacity = st.p > .001 ? 1 : 0; clockTxt.textContent = clock(Math.ceil(left)); clockEl.classList.toggle('warn', left > 0 && left <= 30); },
      onComplete: () => { // time is up: a gentle note; nothing is lost and the learner finishes the screen
        clockEl.classList.add('over');
        hideFb(); sfx('no');
        openModal({ icon: 'hourglass', title: 'Time is up', text: 'Nothing is lost. Take your time and finish this one.', actions: [['Keep going', () => {}]] });
        c.say('narrator', 'Time is up. Take your time and finish this one.');
      }
    });
  }

  /* ---------- pop-ups and pause ---------- */
  function openModal({ icon, sw, title, text, actions = [] }) {
    const art = sw ? `<img class="msw" src="assets/swiftee/${sw}.webp" alt="">` : icon ? `<span class="mi">${I[icon]}</span>` : '';
    modal.innerHTML = `<div class="m-card">${art ? `<div class="m-art">${art}</div>` : ''}<h3>${title}</h3>${text ? `<p>${text}</p>` : ''}<div class="m-btns"></div></div>`;
    actions.forEach(([label, fn, kind = 'primary']) => {
      const b = html(`<button type="button" class="btn ${kind}">${label}</button>`);
      b.addEventListener('click', () => { sfx('tap'); closeModal(); fn(); }, { once: true });
      $('.m-btns', modal).append(b);
    });
    modal.hidden = false;
    const last = $('.m-btns button:last-child', modal);
    if (last) last.focus({ preventScroll: true });
  }
  const closeModal = () => { modal.hidden = true; modal.innerHTML = ''; };
  let paused = false;
  function pause() { // stops the timer, the voice and every animation
    if (paused || stage.dataset.layout === 'home') return;
    paused = true; sfx('tap');
    gsap.globalTimeline.pause();
    clockEl.classList.add('paused');
    try { synth && synth.pause(); } catch (e) { /* ignore */ }
    narratorRig.talk(false); OfficeLips.stop();
    openModal({ icon: 'pause', title: 'Paused', text: 'Take a break. The timer is stopped.',
      actions: [['Back to the stages', () => { resume(); toHub(); }, 'ghost'], ['Resume', resume]] });
  }
  function resume() {
    if (!paused) return;
    paused = false;
    clockEl.classList.remove('paused');
    gsap.globalTimeline.resume();
    try { synth && synth.resume(); } catch (e) { /* ignore */ }
  }
  addEventListener('keydown', e => { if ((e.key === 'p' || e.key === 'P') && modal.hidden && !replayMode && stage.dataset.layout === 'stage') pause(); });

  /* ---------- sound on / off · full screen ---------- */
  const syncMute = () => {
    muteBtn.innerHTML = muted ? I.mute : I.speaker;
    muteBtn.classList.toggle('off', muted);
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.setAttribute('aria-label', muted ? 'Sound off · tap to turn it on' : 'Sound on · tap to turn it off');
    muteBtn.title = muteBtn.getAttribute('aria-label');
  };
  muteBtn.addEventListener('click', () => {
    muted = !muted; syncMute(); sfx('tap');
    if (muted && synth && synth.speaking) { try { synth.cancel(); } catch (e) { /* ignore */ } } // the line carries on silently, on the clock
  });
  syncMute();
  {
    const root = document.documentElement, fsOn = () => !!document.fullscreenElement;
    const can = !!root.requestFullscreen && document.fullscreenEnabled;
    const sync = () => $$('.fs').forEach(b => { b.innerHTML = fsOn() ? I.fullExit : I.full; b.setAttribute('aria-label', fsOn() ? 'Exit full screen' : 'Full screen'); b.title = b.getAttribute('aria-label'); });
    $$('.fs').forEach(b => {
      if (!can) { b.hidden = true; return; }
      b.addEventListener('click', () => { sfx('tap'); if (fsOn()) document.exitFullscreen(); else root.requestFullscreen().catch(() => {}); });
    });
    document.addEventListener('fullscreenchange', sync); sync();
  }

  /* ---------- motion ---------- */
  // every new screen: its containers rise in one after another (Segment 5: fade, 96 % → 100 %, blur 4 px → 0)
  const rise = els => {
    if (REDUCED) return;
    els.filter(e => e && e.isConnected).slice(0, 16).forEach((e, k) => e.animate(
      [{ opacity: 0, transform: 'scale(.96)', filter: 'blur(4px)' }, { opacity: 1, transform: 'scale(1)', filter: 'blur(0)' }],
      { duration: FAST ? 70 : 700, delay: FAST ? 0 : 80 + k * 70, easing: 'cubic-bezier(.28,.11,.32,1)', fill: 'backwards' }));
  };
  // fill the content area and rise its containers in
  const fill = markup => { body.innerHTML = markup; rise($$(':scope > .box, :scope > .steps-box, :scope > .lay > .box', body)); };
  // opening a stage (or going back home): navy grows in a circle from where you tapped, the name shows, then the navy
  // lifts away upwards. swap() changes the screen underneath; the voice waits until the cover has gone.
  let covering = false;
  async function cover(label, title, swap) {
    if (REDUCED || covering) { swap(); return; }
    covering = true;
    let open; gate = new Promise(r => { open = r; });
    const el = $('#cover'), inner = $('.cv-in', el), { x, y } = tapAt;
    $('.cv-k', el).textContent = label; $('.cv-t', el).textContent = title;
    el.hidden = false; inner.style.opacity = 0;
    const k = FAST ? .1 : 1, far = Math.ceil(Math.hypot(Math.max(x, W - x), Math.max(y, H - y))) + 24;
    sfx('swish');
    await el.animate([{ clipPath: `circle(24px at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }],
      { duration: 550 * k, easing: 'cubic-bezier(.7,0,.84,0)', fill: 'forwards' }).finished.catch(() => {});
    inner.style.opacity = '';
    inner.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 450 * k, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    try { swap(); } catch (e) { console.error(e); }
    await sleep(1300);
    inner.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-28px)' }], { duration: 300 * k, easing: 'ease-in', fill: 'forwards' });
    await el.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }],
      { duration: 650 * k, delay: 60 * k, easing: 'cubic-bezier(.7,0,.25,1)', fill: 'forwards' }).finished.catch(() => {});
    el.hidden = true; el.getAnimations().forEach(a => a.cancel()); inner.getAnimations().forEach(a => a.cancel());
    covering = false; open();
  }

  /* ---------- small helpers ---------- */
  const shake = els => new Promise(r => gsap.to(els, { keyframes: { x: [0, -7, 7, -4, 4, 0] }, duration: .42, ease: 'power1.inOut', onComplete: r }));
  const wob = el => { el.classList.remove('wob'); void el.offsetWidth; el.classList.add('wob'); };
  const pop = el => gsap.fromTo(el, { scale: 1.08 }, { scale: 1, duration: .3, ease: 'back.out(2.5)' });
  const flash = (els, cls, secs) => { const list = (Array.isArray(els) ? els : [els]).filter(Boolean); list.forEach(e => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }); gsap.delayedCall(secs, () => list.forEach(e => e.classList.remove(cls))); };
  const pulse = els => flash(els, 'pulse', 2.7); // hint: the key word pulses (1.3 s × 2)
  const glow = els => flash(els, 'glow', 3.7);   // answer shown: the right answer glows (1.2 s × 3)
  const onKey = (el, fn) => el.addEventListener('keydown', e => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(); } });
  const preload = ids => ids.forEach(id => { const src = ART.cardSrc(id); if (src) new Image().src = src; });
  // a blue highlight passes over each answer in turn, so the learner sees where to tap
  const sweep = els => els.forEach((o, i) => { o.classList.remove('sweep'); void o.offsetWidth; o.style.setProperty('--d', `${.45 + i * .4}s`); o.classList.add('sweep'); });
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
    gsap.from(cards, { y: 20, opacity: 0, stagger: .08, duration: .4, ease: 'back.out(1.6)', delay: .3 });
    return api;
  }

  /* ---------- tap one option (A / B / C): 2 tries, then the answer is shown ----------
     A wrong option greys out, so it can't be tapped again. Options show plain words; once the answer is found the
     right option shows its action words. Resolves true when the answer had to be shown, false when the learner found it. */
  function choice(c, host, { options, hint, whyWrong, onHint }) {
    return new Promise(resolve => {
      const box = html(`<div class="opts">${options.map(o => `<button type="button" class="opt${plain(o.text).length > 44 ? ' small' : ''}"><span class="otxt">${plain(o.text)}</span></button>`).join('')}</div>`);
      host.append(box);
      const els = $$('.opt', box), ri = options.findIndex(o => o.correct), right = els[ri];
      let busy = false, misses = 0;
      sweep(els);
      const finish = shown => {
        els.forEach(e => { e.disabled = true; if (e !== right && !e.classList.contains('wrong')) e.classList.add('dim'); });
        right.classList.add(shown ? 'reveal' : 'right'); pop(right);
        $('.otxt', right).innerHTML = fmt(options[ri].text);
        if (shown) glow(right);
        resolve(shown);
      };
      els.forEach((el, i) => el.addEventListener('click', () => {
        if (busy || el.disabled) return;
        if (pending) hush(); // the learner acted: the narrator stops mid-line
        hideFb();
        if (options[i].correct) { busy = true; sfx('ok'); return finish(false); }
        el.classList.add('wrong'); el.disabled = true; wob(el); sfx('no'); misses++;
        if (misses === 1) { setHint(hint, onHint); if (onHint) onHint(); c.fb('fix', `${whyWrong(options[i])} ${hint}`); } // they can try again while it is read
        else { busy = true; sfx('reveal'); finish(true); }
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
      sweep(els);
      const finish = shown => { els[correct].classList.add('right'); pop(els[correct]); if (shown) glow(els[correct]); els.forEach((e, i) => i !== correct && e.classList.add('out')); resolve(shown); };
      els.forEach((el, i) => el.addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        if (pending) hush();
        hideFb();
        if (i === correct) { sfx('ok'); return finish(false); }
        el.classList.add('wrong'); sfx('no'); misses++;
        await shake(el);
        el.classList.remove('wrong'); el.classList.add('out');
        if (misses === 1) { busy = false; c.fb('fix', `‘${words[i]}’ does not tell Ananya what to do.`); }
        else if (misses === 2) { setHint(hint, onHint); if (onHint) onHint(); busy = false; c.fb('fix', hint); }
        else { sfx('reveal'); finish(true); }
      }));
    });
  }

  /* ---------- Stage 2: the registration office ----------
     Nine illustrations ("shots") of the same room, one for each moment of the story. Ananya's state carries from
     screen to screen: standing → seated → holding the form → writing → form in the tray → bag collected → leaving.
     #office is the full 1920 × 1080 scene; place() scales, moves and crops it into a box on the stage (the opening
     picture, or the picture container of a question). Shots are cross-faded and moved with a GSAP camera. Each has an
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
    const fromPip = (px, py) => {
      const p = posOf(pip);
      return { x: ob.x + px * K * ob.s - (p.x + p.w / 2), y: ob.y + py * K * ob.s - (p.y + p.h / 2) };
    };
    const hold = s => gsap.to({}, { duration: s });
    const formOn = on => { pip.hidden = !on; };

    return {
      get placed() { return !!ob; },
      load() { // fetch and decode every frame once, just before Stage 2 needs them
        loaded = loaded || Promise.all([OfficeLips.preload(), ...$$('img', root).map(img => { img.src = img.dataset.src; return img.decode ? img.decode().catch(() => {}) : null; })]);
        return loaded;
      },
      // Fit the scene to a box: scaled to the box's width, cropped top and bottom (fy = where the crop sits), rounded
      // corners (top: the top corners only, for a picture at the top of a container).
      place(box, dur = 0) {
        const s = box.w / 1920, cut = Math.max(0, 1080 - box.h / s), top = cut * (box.fy == null ? .5 : box.fy), bot = cut - top;
        const r = ((box.r || 0) / s).toFixed(1), round = box.top ? `${r}px ${r}px 0px 0px` : `${r}px`;
        ob = { x: box.x, y: box.y - top * s, s };
        const v = { x: box.x, y: box.y - top * s, scale: s, clipPath: `inset(${top.toFixed(1)}px 0px ${bot.toFixed(1)}px 0px round ${round})` };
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
    hush(); killTimer(); closeModal(); hideFb();
    loops.forEach(t => t.kill()); loops = [];
    cleanups.forEach(f => f()); cleanups = [];
    narratorRig.unmount();
    stage.append(sayEl, pip); // the speech strip and the form copy live in a screen's containers; keep them safe
    body.innerHTML = '';
    sayEl.hidden = true; sayEl.innerHTML = ''; delete sayEl.dataset.on;
    setHint(null); replayFn = null; setReplay(false);
  };
  function go(i) {
    const my = ++runId;
    resume();
    const prev = SCREENS[cur], officeWasUp = !officeEl.hidden;
    cur = i;
    resetScreen();
    const s = SCREENS[i], alive = () => my === runId, never = new Promise(() => {});
    stage.dataset.layout = 'stage';
    stage.dataset.screen = s.id;
    setHeader(i);
    setInstr(null);
    syncNav();
    officeEl.hidden = !s.office;
    if (!s.office) office.form(0);
    const ctx = ctxNow = {
      say: (who, text, el) => (alive() ? say(who, text, el) : never),
      ask: (el = instrText) => (alive() ? say('narrator', el.textContent, el) : never), // the narrator reads the instruction; the words light up as she reads
      fb: (kind, text) => { if (!alive()) return never; showFb(kind, text); return say('narrator', spoken(kind, text), fbMsg); },
      // the answer is found (or shown): the bar says why, then the screen moves on by itself once it has been heard
      done: (kind, text) => {
        if (!alive()) return never;
        showFb(kind, text); setReplay(true);
        return say('narrator', spoken(kind, text), fbMsg).then(() => ctx.wait(kind === 'good' ? .7 : 1.4)).then(() => { if (alive()) hideFb(); });
      },
      // a learning screen has been explained: a short pause, then on by itself
      settle: () => { if (!alive()) return never; setReplay(true); return ctx.wait(1.2); },
      button: btn => new Promise(r => btn.addEventListener('click', () => { sfx('tap'); hush(); if (alive()) r(); }, { once: true })),
      wait: t => new Promise(r => gsap.delayedCall(t, () => alive() && r())),
      play: tl => new Promise(r => tl.eventCallback('onComplete', () => alive() && r())),
      next: () => alive() && openScreen(Math.min(i + 1, SCREENS.length - 1)),
      restart: () => alive() && go(i),
      replay: fn => { replayFn = fn; },
      officeFrom: officeWasUp && prev && prev.office ? prev.id : null,
      alive
    };
    if (s.office) office.load().then(() => alive() && s.run(ctx)); // office frames are fetched on first use
    else s.run(ctx);
  }
  // open a screen; crossing into another stage (or coming from home) shows the stage cover first
  function openScreen(i) {
    const k = stageOf(i), crossing = stage.dataset.layout === 'home' || cur < 0 || stageOf(cur) !== k;
    if (crossing) cover(`Stage ${k + 1} of ${STAGES.length} · ${STAGES[k].kind}`, STAGES[k].name, () => go(i));
    else go(i);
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

  /* The opening of a stage: the narrator stands on the left and speaks; the picture sits on the right with her words
     under it, one line at a time. When she has finished she steps away, the picture grows to full width, and the
     stage moves on by itself. */
  async function intro(c, { pic = '', withOffice = false, lines }) {
    body.innerHTML = `<div class="intro"><div class="nar" data-char="narrator">${ART.narrator()}</div>
      <div class="photo${pic || withOffice ? '' : ' empty'}">${pic}</div><p class="intro-say"></p></div>`;
    const wrap = $('.intro', body), nar = $('.nar', wrap), photo = $('.photo', wrap);
    narratorRig.mount(nar);
    loop($('.nar-rig', nar), { scaleY: 1.012, duration: 2.4, yoyo: true, ease: 'sine.inOut' }); // breathing
    gsap.from(nar, { x: -70, opacity: 0, duration: .8, ease: 'power2.out', delay: .15 });
    rise([photo]);
    if (withOffice) { office.place({ ...posOf(photo), r: 22, fy: .3 }); gsap.from(officeEl, { opacity: 0, duration: .5, delay: .1 }); }
    c.replay(lines);
    await c.wait(.5);
    await lines();
    // she steps away; the picture grows to the full width
    wrap.classList.add('grow'); sfx('swish');
    gsap.to(nar, { opacity: 0, xPercent: -25, scale: .92, transformOrigin: '50% 100%', duration: .7, ease: 'power2.inOut' });
    if (withOffice) office.place({ x: 130 + 45, y: 94, w: 930, h: 523, r: 22, fy: .3 }, .9);
    setReplay(true);
    await c.wait(1.9);
    c.next();
  }

  /* Stage done: Swiftee cheers, then the next stage opens by itself (after the last stage: back home) */
  const done = new Set();
  function stageDone(c, k) {
    done.add(k);
    const last = k === STAGES.length - 1, all = done.size === STAGES.length;
    hideFb(); killTimer();
    sfx('done');
    openModal({
      sw: last ? 'excited' : 'proud',
      title: last ? (all ? 'Segment 4 complete!' : 'Stage done!') : 'Stage done!',
      text: last ? (all ? 'You finished both stages.' : `${STAGES[k].name} is finished.`) : `${STAGES[k].name} · Next: ${STAGES[k + 1].name}`
    });
    if (all) window.dispatchEvent(new CustomEvent('segment4:complete'));
    Promise.all([c.say('narrator', last && all ? 'Well done! You have finished Segment 4.' : `Well done! You have finished Stage ${k + 1}.`), c.wait(2.6)])
      .then(() => { closeModal(); picked = nextStage(); if (last) toHub(); else openScreen(STAGES[k + 1].first); });
  }

  /* ---------- Stage 1 ---------- */
  /* Screen 01 — the opening of Stage 1: the lobby */
  const s01 = { id: '01', label: 'Opening: the lobby', run: c => intro(c, {
    pic: `${ART.lobby()}<span class="tag t1">${I.info}Where registration is</span><span class="tag t2">${I.act}What to do to get there</span>`,
    lines: async () => {
      gsap.set('.tag', { opacity: 0, y: 10 });
      gsap.to('.t1', { opacity: 1, y: 0, duration: .4, delay: 1.8 });
      gsap.to('.t2', { opacity: 1, y: 0, duration: .4, delay: 3.4 });
      await c.say('narrator', 'The senior told Ananya two things: where registration is, and what to do to get there.');
      await c.say('narrator', 'Every day, people tell us things and ask us to do things.');
      await c.say('narrator', 'Let’s learn how to spot an instruction.');
    }
  }) };

  /* Screen 02 — learning screen: four kinds of sentence, one at a time, in a steps strip. The picture container shows
     what each one means (a floor plan where Ananya walks, or the office where she sits); the text container shows the
     rule, the example with labels that pop in as the narrator explains them, and the check "Does it tell you to do
     something?". At the end the four sentences sort into the same two groups as Screen 03. */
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
  const steps = (list, l) => `<div class="steps-box"><div class="steps" style="--l:${l}px">${list.map(([emo, label], i) => `<div class="step"><span class="tile2">${emo}<i class="n">${i + 1}</i></span><b>${label}</b></div>`).join('')}</div></div>`;
  const s02 = { id: '02', label: 'Information or instruction?', run: async c => {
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
    setInstr('Information or instruction? Listen to each example.');
    fill(`${steps(K.map(k => [k.emo, k.label]), 120)}
      <div class="lay w45 demo"><div class="box pic d-pic">${floorPlan()}<img class="ph pa" src="assets/office-arrival.webp" alt=""><img class="ph pb" src="assets/generated/office-seated.webp" alt=""></div>
        <div class="box d-txt"><p class="rule"></p><p class="eg"></p>
          <div class="check"><span class="q2">Does it tell you to do something?</span><span class="ans"><b></b><em></em></span></div></div></div>`);
    const tabs = $$('.step', body), demo = $('.demo', body);
    const rule = $('.rule', body), eg = $('.eg', body), test = $('.check', body), ans = $('.ans', body);
    const map = $('.lmap', body), walker = $('.walker', map), pin = $('.pin', map), photoA = $('.pa', body), photoB = $('.pb', body);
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
    gsap.set([rule, eg, test], { opacity: 0 });
    gsap.set(pin, { opacity: 0 }); resetMap();
    await c.wait(.5);
    await c.ask();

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

    // the four sentences sort into the two groups the learner will use next
    summary = true;
    tabs.forEach(t => { t.classList.remove('now'); t.classList.add('done'); });
    await c.play(gsap.to($$('.box', demo), { opacity: 0, duration: .35 }));
    demo.innerHTML = [['info', I.info, 'Gives information', [K[0]]], ['act', I.act, 'Tells you to do something', K.slice(1)]]
      .map(([k, ic, h, list]) => `<div class="box sbox" data-cat="${k}"><h3>${ic}${h}</h3>${list.map(x => `<p class="sl">${plainEg(x)}</p>`).join('')}</div>`).join('');
    const [boxI, boxA] = $$('.sbox', demo);
    gsap.set([boxI, boxA, $$('.sl', demo)], { opacity: 0 });
    gsap.fromTo(boxI, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .4 });
    gsap.fromTo($$('.sl', boxI), { opacity: 0, x: -30 }, { opacity: 1, x: 0, duration: .4, delay: .25 });
    await c.say('narrator', 'Information tells you something.');
    gsap.fromTo(boxA, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .4 });
    gsap.fromTo($$('.sl', boxA), { opacity: 0, x: 30 }, { opacity: 1, x: 0, duration: .4, stagger: .3, delay: .25 });
    await c.say('narrator', 'An instruction tells you to do something.');
    await c.settle();
    c.next();
  } };

  /* Screen 03 — sort six sentences: the sentence card on the left (swipe it), the two answers on the right.
     Right = it tells you to do something; left = it gives information. Two tries per card. */
  const s03 = { id: '03', label: 'Sort six sentences', run: async c => {
    setInstr('Does this sentence tell you to do something?');
    fill(`<div class="lay w55"><div class="box sort-l"><p class="sort-note">An instruction tells you to do something. Information tells you a fact.</p><div class="stack"></div><p class="sort-count"></p></div>
      <div class="box"><p class="act-hint">Tap an answer, or swipe the card: left for information, right for an instruction. You can also press ← or →.</p>
        <div class="opts"><button type="button" class="opt ic" data-cat="info"><span class="oic">${I.info}</span>Gives information</button><button type="button" class="opt ic" data-cat="act"><span class="oic">${I.act}</span>Tells you to do something</button></div></div></div>`);
    const stackEl = $('.stack', body), count = $('.sort-count', body), btns = $$('.opt', body);
    let k = 0, misses = 0, busy = true, top = null, drag = null, finished;
    const build = () => {
      stackEl.innerHTML = `${k < SORT.length - 1 ? '<div class="scard under"><p class="txt">.</p></div>' : ''}
        <div class="scard top" tabindex="0"><span class="kicker">Sentence ${k + 1} of ${SORT.length}</span><button type="button" class="spk" aria-label="Listen">${I.speaker}</button>
        <p class="txt">${SORT[k][0]}</p><span class="stamp info">INFORMATION</span><span class="stamp act">INSTRUCTION</span></div>`;
      count.textContent = `${k} of ${SORT.length} sorted`;
      top = $('.scard.top', stackEl); misses = 0;
      btns.forEach(b => b.classList.remove('right', 'reveal', 'flash-wrong', 'dim'));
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
    const btnOf = cat => btns.find(b => b.dataset.cat === cat);
    const fly = (cat, cls) => new Promise(r => { top.classList.add(cls); gsap.to(top, { xPercent: cat === 'act' ? 140 : -140, x: 0, rotation: cat === 'act' ? 18 : -18, opacity: 0, duration: .45, ease: 'power2.in', delay: .25, onComplete: r }); });
    const decide = async cat => {
      if (busy) return;
      busy = true;
      if (pending) hush();
      hideFb();
      const [text, right, why] = SORT[k];
      const b = btnOf(cat);
      if (cat === right) {
        sfx('ok'); sfx('swish');
        b.classList.add('right'); btnOf(cat === 'act' ? 'info' : 'act').classList.add('dim');
        await fly(cat, cat === 'act' ? 'ring-act' : 'ring-info');
        return nextCard();
      }
      sfx('no'); misses++;
      top.classList.add('ring-fix'); b.classList.add('flash-wrong'); wob(b);
      gsap.to(top, { x: 0, rotation: 0, duration: .25 });
      await shake(top);
      top.classList.remove('ring-fix');
      const first = $('.txt', top);
      if (misses === 1) { // why it's wrong, and the first word glows
        const glowFirst = () => { if (!$('.kw', first)) first.innerHTML = first.textContent.replace(/^(\S+)/, '<span class="kw">$1</span>'); pulse($('.kw', first)); };
        setHint('Does it start with an action word? Then it tells you to do something.', glowFirst);
        glowFirst();
        gsap.delayedCall(.9, () => b.classList.remove('flash-wrong'));
        busy = false;
        c.fb('fix', right === 'info' ? 'This sentence has no action word. Look at the first word.' : 'Look at the first word. Is it an action word?');
        return;
      }
      b.classList.remove('flash-wrong'); b.classList.add('dim');
      sfx('reveal'); glow(top); btnOf(right).classList.add('reveal');
      await c.wait(.4);
      await fly(right, right === 'act' ? 'ring-act' : 'ring-info');
      await c.done('show', `${text} ${why}`);
      nextCard();
    };
    const nextCard = () => {
      if (drag) drag.kill();
      k++;
      setHint(null);
      if (k >= SORT.length) return finished();
      build();
      c.say('narrator', SORT[k][0], $('.txt', top)); // each sentence is read aloud as its card comes up
    };
    btns.forEach(b => b.addEventListener('click', () => decide(b.dataset.cat)));
    const key = e => { if (stage.dataset.screen !== '03' || !modal.hidden) return; if (e.key === 'ArrowLeft') decide('info'); if (e.key === 'ArrowRight') decide('act'); };
    addEventListener('keydown', key); cleanups.push(() => removeEventListener('keydown', key));
    c.replay(() => c.ask());
    await c.wait(.5);
    build(); busy = true;
    await c.say('narrator', 'Some sentences give information. Some tell you to do something.');
    await c.ask();
    c.say('narrator', SORT[0][0], $('.txt', top));
    busy = false;
    startTimer(c);
    await new Promise(r => { finished = r; });
    killTimer(); sfx('done');
    count.textContent = `${SORT.length} of ${SORT.length} sorted`;
    stackEl.innerHTML = '';
    await c.done('good', 'All six sentences are sorted.');
    c.next();
  } };

  /* Screens 04–08 — five everyday rounds. Left: the place, who is speaking and their two sentences. Right: the answer.
     Step 1: put the actions in order. Step 2: pick the sentence that told you what to do. */
  const roundScreen = n => ({ id: '0' + (n + 4), label: `Round ${n + 1}: ${ROUNDS[n].id}`, run: async c => {
    const r = ROUNDS[n], sp = SPEAKERS[r.who];
    if (ROUNDS[n + 1]) { preload(ROUNDS[n + 1].order); new Image().src = ART.sceneSrc(ROUNDS[n + 1].id); }
    setInstr('Put the steps in order.');
    fill(`<div class="lay"><div class="box pic"><div class="ph-top" style="height:196px">${ART.scene(r.id)}</div>
        <div class="box-in"><div class="who-row"><span class="av">${ART.avatar(r.who)}</span>${sp.label} says</div>
          <div class="rows">${[['info', r.info], ['instr', r.instr]].map(([k, t]) => `<div class="row" data-k="${k}"><button type="button" class="spk" aria-label="Listen">${I.speaker}</button><span class="rtxt">${fmt(t)}</span></div>`).join('')}</div></div></div>
      <div class="box abox"><p class="act-hint">Drag each card to a box, or tap a card and then a box.</p><div class="seq-host" style="flex:1;display:flex;min-height:0"></div></div></div>`);
    const rows = $$('.row', body), instrRow = rows[1], ansBox = $('.abox', body), seqHost = $('.seq-host', body);
    const audio = async () => { await c.say(r.who, r.info); await c.say(r.who, r.instr); };
    rows.forEach((row, i) => $('.spk', row).addEventListener('click', () => { if (!pending) c.say(r.who, i ? r.instr : r.info); }));
    c.replay(audio);
    const hintGlow = () => pulse($$('.hl.a', instrRow));

    // step 1 · put the actions in order
    await c.wait(.6);
    await audio(); // plays once on entry
    const [a, b] = r.order.map(id => r.cards.find(k => k[0] === id)[1]);
    const orderText = `First ${lower(a)}, then ${lower(b)}.`;
    let misses = 0, shown = false;
    startTimer(c);
    await new Promise(done => {
      sequence(seqHost, r.cards, r.order, async (ok, seq) => {
        hideFb();
        if (ok) { seq.good(); sfx('ok'); return done(); }
        sfx('no'); await seq.shake();
        if (++misses === 1) { // why it's wrong, then the action words glow
          setHint(r.hint, hintGlow); hintGlow();
          await c.fb('fix', `The action after ‘then’ comes second. ${r.hint}`);
          seq.reset();
        } else { // second wrong try: the right order is shown
          sfx('reveal'); shown = true;
          await seq.demo(c);
          done();
        }
      });
      c.ask();
    });
    await c.done(shown ? 'show' : 'good', orderText);

    // step 2 · which sentence told you what to do?
    setHint(null); setReplay(false);
    setInstr('Which sentence told you what to do?');
    ansBox.innerHTML = '<p class="act-hint">Tap one answer.</p>';
    rise([ansBox]);
    const options = [{ text: r.info }, { text: r.instr, correct: true }];
    if (n % 2) options.reverse();
    const picked = choice(c, ansBox, { options, hint: r.hint, whyWrong: infoWrong, onHint: hintGlow });
    c.ask();
    shown = await picked;
    killTimer();
    instrRow.classList.add('found');
    await c.done(shown ? 'show' : 'good', whyOf(r.instr));
    c.next();
  } });

  /* Screen 09 — learning screen: the three steps, worked through on Mother's instruction from the kitchen. */
  const s09 = { id: '09', label: 'The pattern', run: async c => {
    const r = ROUNDS[0], [a, b] = r.order.map(id => r.cards.find(k => k[0] === id));
    setInstr('Three steps to follow an instruction');
    fill(`${steps([['🔎', 'Find the action word'], ['👂', 'Listen for ‘then’'], ['✅', 'Do them in order']], 250)}
      <div class="lay w45 demo"><div class="box pic d-pic">${ROUNDS.map(x => ART.scene(x.id)).join('')}
          <div class="who-chip"><span class="av">${ART.avatar(r.who)}</span>Mother</div>
          <div class="order">${[a, b].map(([id, label], i) => `${i ? `<span class="o-ar">${I.arrow}</span>` : ''}<div class="mini"><b>${i + 1}</b><span class="pic">${ART.card(id)}</span>${label}</div>`).join('')}</div></div>
        <div class="box d-txt"><p class="inf"><span class="inf-tag">${I.info}Information</span>${r.info}</p>
          <p class="eg"><span class="ln"><i class="sn">1</i>${Wd('act', 'Boil', 'action word', true)} the water, ${Wd('mk', 'then', 'what comes next', true)}</span><span class="ln"><i class="sn">2</i>${Wd('act', 'add', 'action word')} the tea leaves.</span></p></div></div>`);
    office.load(); // get the Stage 2 illustrations ready while the recap plays
    const tabs = $$('.step', body), scenes = $$('.d-pic .scene-img', body), eg = $('.eg', body), inf = $('.inf', body);
    const chip = $('.who-chip', body), order = $('.order', body), minis = $$('.mini', body), sns = $$('.sn', eg);
    const step = i => { tabs.forEach((s, j) => { s.classList.toggle('now', j === i); s.classList.toggle('done', j < i); }); pop($('.tile2', tabs[i])); };
    gsap.set([scenes, chip, inf, eg, order, minis, $$('.o-ar', body)], { opacity: 0 });
    gsap.set($$('.note i', eg), { opacity: 0, scale: .5 });
    gsap.set(sns, { opacity: .25 });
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
        .to($('.o-ar', body), { opacity: 1, duration: .25 })
        .add(() => { gsap.to(sns[1], { opacity: 1, duration: .2 }); pop(sns[1]); })
        .fromTo(minis[1], { opacity: 0, y: 20, scale: .8 }, { opacity: 1, y: 0, scale: 1, duration: .4, ease: 'back.out(2)' });
    });
    await c.say('narrator', 'Listen for ‘then’, and do the actions in order.');
    await c.wait(1.6);
    tabs.forEach(s => { s.classList.remove('now'); s.classList.add('done'); });
    await c.settle();
    stageDone(c, 0);
  } };

  /* ---------- Stage 2 ---------- */
  /* Screen 10 — the opening of Stage 2: Room 12. The office picture sits in the opening picture; the narrator beside it. */
  const s10 = { id: '10', office: true, label: 'Opening: Room 12', run: c => {
    office.form(0); office.show('arrive', 'full');
    return intro(c, { withOffice: true, lines: async () => {
      await c.say('narrator', 'Ananya has found Room 12. The officer will give her some instructions.');
      await c.say('narrator', 'Listen carefully and help her understand what to do.');
      await c.say('ananya', 'Hello! I’m here for registration.');
      await c.say('officer', 'Sure! I’ll guide you through the process.');
    } });
  } };

  /* Screens 11–16. Left: the office, with the speech strip (and Ananya's form) under it. Right: the answer. */
  const officeScreen = (c, { shot, form, q, help }) => {
    office.form(form); office.show(shot);
    setInstr(q);
    fill(`<div class="lay w55"><div class="box pic"><div class="oslot" style="height:272px"></div><div class="ostrip"></div></div>
      <div class="box abox"><p class="act-hint">${help}</p></div></div>`);
    const strip = $('.ostrip', body);
    strip.append(sayEl, pip);
    sayEl.dataset.on = '1';
    office.place({ ...posOf($('.oslot', body)), r: 18, top: true, fy: .4 }, c.officeFrom ? .9 : 0);
    if (!c.officeFrom) gsap.from(officeEl, { opacity: 0, duration: .5, delay: .3 });
    return $('.abox', body);
  };

  const s11 = { id: '11', office: true, label: 'Please sit down', run: async c => {
    const host = officeScreen(c, { shot: 'stand', form: 0, q: 'Select the instruction.', help: 'One sentence gives information. The other tells Ananya what to do. Tap one answer.' });
    const lines = async () => { await c.say('officer', 'This is the registration desk.'); await c.say('officer', '_Please_ *sit* down.'); };
    c.replay(lines);
    await c.wait(.6);
    await lines();
    const why = '‘Please sit down’ tells Ananya what to do. ‘Sit’ is the action word.';
    const picked = choice(c, host, { hint: 'Look for the sentence that asks Ananya to do something.', whyWrong: infoWrong, onHint: () => pulse($$('.hl.a', sayEl)),
      options: [{ text: 'This is the registration desk.' }, { text: '_Please_ *sit* down.', correct: true }] });
    c.ask();
    const shown = await picked;
    c.play(office.sit()); // only a right answer seats Ananya
    await c.done(shown ? 'show' : 'good', why);
    c.next();
  } };

  const s12 = { id: '12', office: true, label: 'Take a registration form', run: async c => {
    const host = officeScreen(c, { shot: 'seated', form: 0, q: 'Which sentence tells Ananya what to do?', help: 'Select the command. Tap one answer.' });
    const lines = async () => { await c.say('officer', 'The forms are on the desk.'); await c.say('officer', '*Take* a registration form.'); await c.say('officer', 'The form has three sections.'); };
    c.replay(lines);
    await c.wait(.5);
    await c.play(office.cut('desk', 'full', 'full', 1)); // close on the officer while he explains
    await lines();
    await c.play(office.cut('seated', 'full', 'full', 1));
    const why = '‘Take’ is the action word. It tells Ananya what to do.';
    const picked = choice(c, host, { hint: 'Look for the sentence that asks Ananya to do something.', whyWrong: infoWrong,
      options: [{ text: 'The forms are on the desk.' }, { text: '*Take* a registration form.', correct: true }, { text: 'The form has three sections.' }] });
    c.ask();
    const shown = await picked;
    c.play(office.takeForm());
    await c.done(shown ? 'show' : 'good', why);
    c.next();
  } };

  const s13 = { id: '13', office: true, label: 'Tap the action word', run: async c => {
    const host = officeScreen(c, { shot: 'taking', form: 1, q: 'Which word tells Ananya what to do?', help: 'Tap the action word.' });
    const line = () => c.say('officer', 'Write your name at the top.');
    c.replay(line);
    await c.wait(.6);
    await line();
    const why = '‘Write’ is the action word. It tells Ananya what to do.';
    const picked = wordTiles(c, host, { words: ['Write', 'your', 'name', 'at', 'the', 'top'], correct: 0, hint: 'Which word tells Ananya what to do? It is the first word.',
      onHint: () => { const t = $('.txt', sayEl); if (t) { if (!$('.kw', t)) t.innerHTML = t.textContent.replace(/^(\S+)/, '<span class="kw">$1</span>'); pulse($('.kw', t)); } } });
    c.ask();
    const shown = await picked;
    c.play(office.write('name'));
    await c.done(shown ? 'show' : 'good', why);
    c.next();
  } };

  const s14 = { id: '14', office: true, label: 'Contact number, then sign', run: async c => {
    const host = officeScreen(c, { shot: 'writing', form: 2, q: 'What should Ananya do first, and what next?', help: 'Put the actions in order. Drag each card to a box, or tap a card and then a box.' });
    const line = () => c.say('officer', '*Write* your contact number, _then_ *sign* the form.');
    c.replay(line);
    await c.wait(.6);
    await line();
    let misses = 0, shown = false;
    const hintGlow = () => pulse($$('.hl', sayEl));
    await new Promise(done => {
      sequence(host, [['sign', 'Sign the form'], ['contact', 'Write your contact number'], ['submit', 'Submit the form']], ['contact', 'sign'], async (ok, seq) => {
        hideFb();
        if (ok) { seq.good(); sfx('ok'); return done(); }
        sfx('no'); await seq.shake();
        if (++misses === 1) { setHint('Which action comes before ‘then’?', hintGlow); hintGlow(); await c.fb('fix', 'The action before ‘then’ comes first. Which action comes before ‘then’?'); seq.reset(); }
        else { sfx('reveal'); shown = true; await seq.demo(c); done(); }
      });
      c.ask();
    });
    c.play(office.write('contact', 'sign')); // both actions, in order, only after the right sequence
    await c.done(shown ? 'show' : 'good', shown ? 'First write the contact number, then sign the form.' : 'First the contact number, then the signature. ‘Then’ tells us which action comes next.');
    c.next();
  } };

  const TRAY_LINE = '_Please_ *place* the form in the tray, _then_ *collect* your bag.';
  const s15 = { id: '15', office: true, label: 'Find the instruction', run: async c => {
    const host = officeScreen(c, { shot: 'writing', form: 3, q: 'Find the instruction.', help: 'Tap one answer.' });
    const lines = async () => { await c.say('officer', 'Your form is complete.'); await c.say('officer', TRAY_LINE); };
    c.replay(lines);
    await c.wait(.6);
    await lines();
    const why = 'It has two action words, ‘place’ and ‘collect’, and ‘then’ gives the order.';
    const picked = choice(c, host, { hint: 'Find the action words and listen for ‘then’.', whyWrong: infoWrong, onHint: () => pulse($$('.hl', sayEl)),
      options: [{ text: 'Your form is complete.' }, { text: TRAY_LINE, correct: true }] });
    c.ask();
    const shown = await picked;
    await c.done(shown ? 'show' : 'good', why);
    c.next();
  } };

  const s16 = { id: '16', office: true, label: 'Tray, then bag', run: async c => {
    const host = officeScreen(c, { shot: 'writing', form: 3, q: 'Put the actions in order.', help: 'Drag each card to a box, or tap a card and then a box.' });
    const line = () => c.say('officer', TRAY_LINE);
    c.replay(line);
    await c.wait(.6);
    await line();
    let misses = 0, shown = false;
    const hintGlow = () => pulse($$('.hl', sayEl));
    await new Promise(done => {
      sequence(host, [['bag', 'Collect your bag'], ['tray', 'Place the form in the tray'], ['pen', 'Pick up the pen']], ['tray', 'bag'], async (ok, seq) => {
        hideFb();
        if (ok) { seq.good(); sfx('ok'); return done(); }
        sfx('no'); await seq.shake();
        if (++misses === 1) { setHint('Find the action words and listen for ‘then’.', hintGlow); hintGlow(); await c.fb('fix', 'Picking up the pen is not in the instruction. Find the action words and listen for ‘then’.'); seq.reset(); }
        else { sfx('reveal'); shown = true; await seq.demo(c); done(); }
      });
      c.ask();
    });
    c.play(gsap.timeline().add(office.submit()).add(office.collectBag())); // first the tray, then the bag
    await c.done(shown ? 'show' : 'good', shown ? 'First place the form in the tray, then collect the bag.' : 'You found the instruction and followed both actions in order.');
    c.next();
  } };

  /* Screen 17 — learning screen: what Ananya did, then Stage 2 is done */
  const s17 = { id: '17', office: true, label: 'Registration complete', run: async c => {
    office.form(0); office.show('arrive'); // the officer holds the checked form; Ananya has her bag and is ready to go
    setInstr('Look at what you helped Ananya do.');
    fill(`<div class="lay w55"><div class="box pic"><div class="oslot" style="height:272px"></div><div class="ostrip"></div></div>
      <div class="box done-card"><h3>Registration complete!</h3><ol>${['Identify the instruction', 'Find the action words', 'Follow the order'].map(t => `<li><i>${I.check}</i>${t}</li>`).join('')}</ol></div></div>`);
    $('.ostrip', body).append(sayEl);
    sayEl.dataset.on = '1';
    office.place({ ...posOf($('.oslot', body)), r: 18, top: true, fy: .45 }, c.officeFrom ? .9 : 0);
    gsap.from('.done-card li', { x: 30, opacity: 0, stagger: .2, duration: .4, delay: .5, ease: 'back.out(1.6)' });
    await c.wait(.8);
    await c.ask();
    await c.say('officer', 'Your registration is complete.');
    await c.say('ananya', 'Thank you!');
    await c.say('narrator', 'You helped Ananya identify instructions, understand action words and follow the steps in the correct order.');
    await c.play(office.leave());
    await c.settle();
    stageDone(c, 1);
  } };

  const SCREENS = [s01, s02, s03, roundScreen(0), roundScreen(1), roundScreen(2), roundScreen(3), roundScreen(4), s09, s10, s11, s12, s13, s14, s15, s16, s17];

  /* ---------- previous / next part · jump menu ---------- */
  function syncNav() {
    prevBtn.disabled = cur <= 0; nextBtn.disabled = cur >= SCREENS.length - 1;
    const name = i => `${STAGES[stageOf(i)].name} · ${SCREENS[i].label}`;
    prevBtn.title = cur > 0 ? `Back: ${name(cur - 1)}` : 'This is the first part';
    nextBtn.title = cur < SCREENS.length - 1 ? `Next: ${name(cur + 1)}` : 'This is the last part';
    prevBtn.setAttribute('aria-label', prevBtn.title); nextBtn.setAttribute('aria-label', nextBtn.title);
  }
  prevBtn.addEventListener('click', () => { if (cur > 0) { sfx('tap'); openScreen(cur - 1); } });
  nextBtn.addEventListener('click', () => { if (cur < SCREENS.length - 1) { sfx('tap'); openScreen(cur + 1); } });
  jumpSel.innerHTML = '<option value="" disabled selected>Jump to…</option>' + STAGES.map((s, k) => `<optgroup label="${k + 1}. ${s.name}">${SCREENS.slice(s.first, s.last + 1).map((sc, j) =>
    `<option value="${s.first + j}">${sc.label}</option>`).join('')}</optgroup>`).join('');
  jumpSel.addEventListener('change', () => { const v = jumpSel.value; jumpSel.value = ''; if (v === '') return; loadVoices(); firstStart = false; sfx('swish'); openScreen(+v); });

  /* ---------- home: the stages on a roadmap (left), the chosen stage (right) ---------- */
  let picked = 0, firstStart = true, roadLen = null;
  const nextStage = () => { const k = STAGES.findIndex((_, j) => !done.has(j)); return k < 0 ? 0 : k; };
  // the line runs through the stage dots; Swiftee rides it to the chosen stage and the dot lights up when he lands
  function drawRoad(instant) {
    const nav = $('.roadmap', hub), svg = $('.rm-line', nav), bird = $('.rm-sw', nav), dots = $$('.rm-dot', nav), steps = $$('.rm-step', nav);
    const pts = dots.map(d => { const p = posIn(d, nav); return { x: p.x + p.w / 2, y: p.y + p.h / 2 }; });
    const x = pts[0].x, last = pts[pts.length - 1];
    svg.innerHTML = `<defs><linearGradient id="rmFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9DCE2"/><stop offset="1" stop-color="#D9DCE2" stop-opacity="0"/></linearGradient></defs>
      <path class="grey" d="M${x} ${pts[0].y}V${last.y}"/><path d="M${x} ${last.y}V${last.y + 70}" stroke="url(#rmFade)" stroke-width="2.5" fill="none"/><path class="blue" d="M${x} ${pts[0].y}V${last.y}"/>`;
    const blue = $('.blue', svg), total = last.y - pts[0].y, target = pts[picked].y - pts[0].y;
    blue.style.strokeDasharray = `${total} ${total + 1}`;
    const set = len => { blue.style.strokeDashoffset = total - len; gsap.set(bird, { x: x - 26, y: pts[0].y + len - 13 }); };
    const arrive = () => steps.forEach((li, i) => li.classList.toggle('lit', i === picked));
    if (instant || roadLen === null || REDUCED || roadLen === target) { roadLen = target; set(target); arrive(); return; }
    steps.forEach(li => li.classList.remove('lit'));
    const st = { v: roadLen };
    roadLen = target;
    gsap.to(st, { v: target, duration: Math.min(.95, Math.max(.42, Math.abs(target - st.v) * .0026)), ease: 'power3.inOut', onUpdate: () => set(st.v), onComplete: arrive });
    gsap.fromTo(bird, { rotation: 0 }, { keyframes: { rotation: [0, -8, 8, -6, 0] }, duration: .6 });
  }
  function renderHub(instant) {
    const up = STAGES.findIndex((_, j) => !done.has(j));
    $('.rm-steps', hub).innerHTML = STAGES.map((s, k) => `<li class="rm-step${k === picked ? ' sel' : ''}${done.has(k) ? ' done' : ''}"><button type="button" data-k="${k}" aria-pressed="${k === picked}">
      <span class="rm-num">${k + 1}</span><span class="rm-dot">${done.has(k) ? I.check : ''}</span>
      <span class="rm-txt"><b>${s.name}</b><small>${s.kind} · ${s.time}${done.has(k) ? ' · Done' : k === up ? ' · <span class="rm-here">Up next</span>' : ''}</small></span></button></li>`).join('');
    const S = STAGES[picked], ov = $('.overview', hub);
    ov.style.setProperty('--c', S.color);
    ov.innerHTML = `<div class="ov-in"><div class="ov-main"><h3 class="ov-title">${S.name}</h3><p class="ov-short">${S.blurb}</p>
        <div class="ov-stats">${S.stats.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>
        <button type="button" class="ov-go" id="btn-start"><i>${I.play}</i><span>${done.has(picked) ? 'Play again' : 'Start'}</span></button></div>
      <div class="ov-art" aria-hidden="true"><i class="ov-ring r1"></i><i class="ov-ring r2"></i><span class="ov-ico">${S.icon}</span></div></div>`;
    rise([$('.ov-title', ov), $('.ov-short', ov), ...$$('.ov-stats > div', ov), $('.ov-go', ov), $('.ov-art', ov)]);
    $$('.rm-step button', hub).forEach(b => b.addEventListener('click', () => pickStage(+b.dataset.k)));
    $('#btn-start', hub).addEventListener('click', startStage);
    requestAnimationFrame(() => drawRoad(instant));
  }
  const pickStage = k => { if (k === picked) return; sfx('tap'); picked = k; renderHub(); };
  addEventListener('keydown', e => {
    if (stage.dataset.layout !== 'home' || !modal.hidden) return;
    if (['ArrowDown', 'ArrowRight'].includes(e.key) && picked < STAGES.length - 1) { e.preventDefault(); pickStage(picked + 1); }
    if (['ArrowUp', 'ArrowLeft'].includes(e.key) && picked > 0) { e.preventDefault(); pickStage(picked - 1); }
  });
  function startStage() { // the first tap also unlocks speech and sound in the browser
    loadVoices();
    sfx('tap');
    const q = +Q.get('screen');
    const first = firstStart && q ? Math.min(Math.max(q - 1, 0), SCREENS.length - 1) : STAGES[picked].first;
    firstStart = false;
    openScreen(first);
  }
  function showHub() {
    runId++;
    resume();
    resetScreen();
    officeEl.hidden = true; office.form(0);
    stage.dataset.layout = 'home';
    stage.classList.remove('no-instr');
    delete stage.dataset.screen;
    cur = -1;
    renderHub(true);
  }
  // back home from a stage: the cover shows the segment's name on the way
  function toHub() {
    if (stage.dataset.layout === 'home') return showHub();
    hush(); killTimer();
    cover('Segment 4', 'Instructions and Debrief', showHub);
  }

  showHub();
  window.Segment4 = { go: n => openScreen(n - 1), screens: SCREENS.length, hub: toHub }; // for QA and host integration
})();
