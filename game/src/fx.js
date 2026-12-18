// SIGILCLASH — feel: the small motions and sounds that make a card land.
//
// Everything here is cosmetic. fx.js never reads or writes the duel: it takes an element or a
// point on the stage and plays a motion, a floating number or a synthesised tone over it.

/** The shared AudioContext, created on the first sound so the browser allows it. */
let audio = null;

function audioContext() {
  if (audio === null) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audio = new Ctor();
  }
  return audio;
}

/** One synthesised tone: a sine or triangle blip with an optional pitch slide. */
export function playTone({ freq = 440, to = 0, duration = 0.12, type = 'sine', gain = 0.07, delay = 0 }) {
  const ctx = audioContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + duration);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** The named sounds the game plays. */
export const sfx = {
  flip: () => playTone({ freq: 520, to: 760, duration: 0.07, type: 'triangle' }),
  summon: () => {
    playTone({ freq: 392, duration: 0.16, type: 'triangle' });
    playTone({ freq: 587, duration: 0.2, type: 'sine', delay: 0.06 });
  },
  attack: () => playTone({ freq: 180, to: 70, duration: 0.18, type: 'sawtooth', gain: 0.09 }),
  damage: () => playTone({ freq: 110, to: 55, duration: 0.22, type: 'square', gain: 0.06 }),
  ward: () => playTone({ freq: 880, to: 440, duration: 0.22, type: 'sine' }),
  victory: () => {
    [523, 659, 784, 1047].forEach((freq, index) => playTone({ freq, duration: 0.26, type: 'triangle', delay: index * 0.11 }));
  },
  defeat: () => {
    [392, 330, 262, 196].forEach((freq, index) => playTone({ freq, duration: 0.3, type: 'sine', delay: index * 0.13 }));
  },
};

/** A number that rises off the board and fades: damage, healing, a buff. */
export function floatNumber(layer, x, y, text, tone = 'damage') {
  const el = document.createElement('div');
  el.className = `float-number float-${tone}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  layer.appendChild(el);
  const motion = el.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.5)', opacity: 0 },
      { transform: 'translate(-50%, -110%) scale(1.3)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%, -190%) scale(1)', opacity: 0 },
    ],
    { duration: 950, easing: 'cubic-bezier(.2,.8,.2,1)' },
  );
  motion.onfinish = () => el.remove();
}

/** A short shake of the whole stage, used when a blow lands. */
export function shakeStage(stage, strength = 8) {
  stage.animate(
    [
      { transform: 'translate(0, 0)' },
      { transform: `translate(${strength}px, ${-strength / 2}px)` },
      { transform: `translate(${-strength}px, ${strength / 3}px)` },
      { transform: `translate(${strength / 2}px, ${strength / 4}px)` },
      { transform: 'translate(0, 0)' },
    ],
    { duration: 260, easing: 'ease-out' },
  );
}

/** A card flies from one box to another and lands with a small bounce. */
export function flyCard(from, to, layer) {
  if (!from || !to) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const ghost = from.cloneNode(true);
  ghost.classList.add('flying-card');
  ghost.style.left = `${a.left}px`;
  ghost.style.top = `${a.top}px`;
  ghost.style.width = `${a.width}px`;
  ghost.style.height = `${a.height}px`;
  layer.appendChild(ghost);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const motion = ghost.animate(
    [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      { transform: `translate(${dx}px, ${dy}px) scale(1.08) rotate(8deg)`, offset: 0.7 },
      { transform: `translate(${dx}px, ${dy}px) scale(1) rotate(0deg)` },
    ],
    { duration: 380, easing: 'cubic-bezier(.2,.7,.3,1)' },
  );
  motion.onfinish = () => ghost.remove();
}

/** The dealt hand: each card slides up from the deck with its own small delay. */
export function dealHand(fan) {
  if (!fan) return;
  [...fan.children].forEach((card, index) => {
    card.animate(
      [
        { transform: 'translateY(120px) scale(0.7)', opacity: 0 },
        { transform: 'translateY(0) scale(1)', opacity: 1 },
      ],
      { duration: 420, delay: index * 70, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
    );
  });
}

/** A burst of element glyphs from the centre of the stage, for a finished duel. */
export function confetti(layer, colours) {
  const centre = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  for (let i = 0; i < 46; i += 1) {
    const shard = document.createElement('span');
    shard.className = 'confetti-shard';
    shard.style.background = colours[i % colours.length];
    shard.style.left = `${centre.x}px`;
    shard.style.top = `${centre.y}px`;
    layer.appendChild(shard);
    const angle = (Math.PI * 2 * i) / 46 + Math.random() * 0.4;
    const distance = 180 + Math.random() * 320;
    const motion = shard.animate(
      [
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        {
          transform: `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance + 220}px) scale(0.4) rotate(${Math.random() * 720}deg)`,
          opacity: 0,
        },
      ],
      { duration: 1100 + Math.random() * 700, easing: 'cubic-bezier(.15,.7,.3,1)' },
    );
    motion.onfinish = () => shard.remove();
  }
}

/** The win banner slams in: scale from large to one with a small overshoot. */
export function slamBanner(banner) {
  if (!banner) return;
  banner.animate(
    [
      { transform: 'scale(2.4)', opacity: 0 },
      { transform: 'scale(0.92)', opacity: 1, offset: 0.6 },
      { transform: 'scale(1.04)', offset: 0.8 },
      { transform: 'scale(1)' },
    ],
    { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1)' },
  );
}
