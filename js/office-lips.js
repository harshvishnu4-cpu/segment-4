/* Sprite-sheet mouth animation, in the original image coordinate system. */
(() => {
  const rigs = {
    'stand-ananya': [529,130,49,26], 'arrive-ananya': [531,132,49,29],
    'stand-officer': [1161,195,55,31], 'arrive-officer': [1159,194,55,39],
    'desk-officer': [944,224,77,38]
  };
  const states = new Map();
  const paint = (who, frame) => document.querySelectorAll(`.office-mouth[data-speaker="${who}"]`).forEach(el => {
    el.style.backgroundPosition = `${-frame * Number(el.dataset.width)}px 0px`;
    el.dataset.frame = frame;
  });
  const shape = c => {
    if (!c || !/[a-z0-9]/i.test(c)) return 0;
    if ('mbp'.includes(c)) return 1;
    if ('a'.includes(c)) return 3;
    if ('eiy'.includes(c)) return 4;
    if (c === 'o') return 5;
    if ('uwq'.includes(c)) return 6;
    if ('fvsztd'.includes(c)) return 7;
    return 2;
  };
  window.OfficeLips = {
    markup(shot) {
      return Object.entries(rigs).filter(([key]) => key.startsWith(shot+'-')).map(([key,[x,y,w,h]]) =>
        `<span class="office-mouth" data-speaker="${key.split('-')[1]}" data-width="${w}" data-frame="0" aria-hidden="true" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background-image:url('assets/office-mouths/${key}.png');background-repeat:no-repeat;pointer-events:none"></span>`).join('');
    },
    talk(who, on, line='') {
      const prev=states.get(who); if(prev) clearInterval(prev.timer);
      states.delete(who); paint(who,0);
      if(!on || !['ananya','officer'].includes(who)) return;
      const state={text:line.toLowerCase(),pos:0,hold:0,synced:false,timer:null};
      const tick=()=>{
        if(state.hold>0){state.hold--;return paint(who,0);}
        if(state.pos>=state.text.length){
          paint(who,0);
          if(!state.synced){state.pos=0;state.hold=4;}
          return;
        }
        const c=state.text[state.pos];
        if(/\s/.test(c) && state.synced) return paint(who,0);
        state.pos++;paint(who,shape(c));
        if(/[,;.!?]/.test(c))state.hold=2;
      };
      states.set(who,state);state.timer=setInterval(tick,75);tick();
    },
    sync(who,index){const s=states.get(who);if(s){s.pos=index;s.hold=0;s.synced=true;}},
    stop(){for(const who of [...states.keys()])this.talk(who,false);},
    preload(){return Promise.all(Object.keys(rigs).map(key=>new Promise(resolve=>{const img=new Image();img.onload=img.onerror=resolve;img.src=`assets/office-mouths/${key}.png`;})));}
  };
  window.addEventListener('pagehide',()=>window.OfficeLips.stop());
})();
