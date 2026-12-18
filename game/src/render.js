// SIGILCLASH — DOM builders: every pixel of the table is made here.
//
// render.js owns the shape of the page: the card faces, the two fields, the HUDs, the phase
// ribbon, the Read panel, the title screen and the result banner. It reads the duel and writes
// elements; it never changes the duel.

import { CARD_POOL, ELEMENTS, KIND_LABEL } from './cards.js';
import { START_VITALITY } from './engine.js';
import { readOpponent } from './ai.js';
import { canAttack } from './state.js';

const PHASE_ORDER = ['draw', 'main1', 'battle', 'main2', 'end'];
const PHASE_LABEL = { draw: 'DRAW', main1: 'MAIN 1', battle: 'BATTLE', main2: 'MAIN 2', end: 'END' };

/** The five element marks, drawn once and reused on every card and badge. */
export function glyphSvg(glyph) {
  const marks = {
    flame: '<path d="M12 2c2.6 3.4 4.6 5.6 4.6 8.8a4.6 4.6 0 0 1-9.2 0c0-1.8.8-3 1.9-4.1.2 1.6.9 2.5 1.7 2.8-.5-2.6.2-5.1 1-7.5z"/>',
    snow: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.3"/>',
    wing: '<path d="M3 17c4-1 7-3 9-6 2 3 5 5 9 6-4 1-7 1-9 3-2-2-5-2-9-3z"/>',
    moon: '<path d="M15 3a9 9 0 1 0 6 15A7.5 7.5 0 0 1 15 3z"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M19.4 4.6l-2.1 2.1M6.7 17.3l-2.1 2.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${marks[glyph] || marks.sun}</svg>`;
}

/** One card face: a Warden with level and ATK/DEF, or a Sigil or Ward with its rule text. */
export function cardElement(cardId, options = {}) {
  const { faceDown = false, small = false, tiny = false, extraClass = '' } = options;
  const el = document.createElement('div');
  const sizeClass = tiny ? 'card-tiny' : small ? 'card-small' : '';
  if (faceDown) {
    el.className = `card card-back ${sizeClass} ${extraClass}`.trim();
    el.innerHTML = `<div class="card-back-mark">${glyphSvg('moon')}</div>`;
    return el;
  }
  const card = CARD_POOL[cardId];
  const element = ELEMENTS[card.element];
  el.className = `card card-${card.kind} el-${card.element} ${sizeClass} ${extraClass}`.trim();
  el.dataset.cardId = cardId;
  el.style.setProperty('--el', element.colour);

  if (card.kind === 'warden') {
    el.innerHTML = `
      <div class="card-head">
        <span class="card-cost">${card.level}</span>
        <span class="card-glyph">${glyphSvg(element.glyph)}</span>
      </div>
      <div class="card-art">${glyphSvg(element.glyph)}</div>
      <div class="card-name">${card.name}</div>
      <div class="card-stats"><span class="stat stat-atk"><em>ATK</em><b>${card.atk}</b></span><span class="stat stat-def"><em>DEF</em><b>${card.def}</b></span></div>`;
  } else {
    el.innerHTML = `
      <div class="card-head">
        <span class="card-kind">${KIND_LABEL[card.kind]}</span>
        <span class="card-glyph">${glyphSvg(element.glyph)}</span>
      </div>
      <div class="card-art">${glyphSvg(element.glyph)}</div>
      <div class="card-name">${card.name}</div>
      <div class="card-text">${card.text}</div>`;
  }
  return el;
}

/** The life-total strip: name, a bar and the number, hand / deck / ash counts. */
export function renderHud(container, duel, sideId) {
  const side = duel[sideId];
  const percent = Math.max(0, Math.min(100, (side.lp / START_VITALITY) * 100));
  container.innerHTML = `
    <div class="hud-name">${side.name}</div>
    <div class="lp-block">
      <div class="lp-bar"><div class="lp-fill" style="width:${percent}%"></div></div>
      <div class="lp-number">${side.lp}</div>
    </div>
    <div class="hud-piles">
      <span class="pile"><b>${side.hand.length}</b> hand</span>
      <span class="pile"><b>${side.deck.length}</b> deck</span>
      <span class="pile"><b>${side.ash.length}</b> ash</span>
    </div>`;
}

/** One side's half of the table: five monster zones, then five Ward zones. */
export function renderField(container, duel, sideId) {
  const side = duel[sideId];
  container.innerHTML = '';
  container.dataset.side = sideId;

  const wardenRow = document.createElement('div');
  wardenRow.className = 'field-row field-wardens';
  side.wardens.forEach((warden, slot) => {
    const cell = document.createElement('div');
    cell.className = 'slot slot-warden';
    cell.dataset.slot = String(slot);
    if (warden) {
      const card = cardElement(warden.cardId, { faceDown: warden.faceDown, extraClass: 'card-field' });
      card.dataset.uid = String(warden.uid);
      card.classList.add(warden.position === 'attack' ? 'is-attack' : 'is-defense');
      if (canAttack(duel, sideId, warden)) card.classList.add('is-ready');
      if (warden.summonedTurn === duel.turn) card.classList.add('is-sleeping');
      if (warden.attacked) card.classList.add('is-spent');
      if (warden.atk !== warden.baseAtk) card.classList.add('is-rallied');
      cell.appendChild(card);
    } else {
      cell.classList.add('slot-empty');
      cell.innerHTML = '<span class="slot-mark">✦</span>';
    }
    wardenRow.appendChild(cell);
  });

  const wardRow = document.createElement('div');
  wardRow.className = 'field-row field-wards';
  side.wards.forEach((ward, slot) => {
    const cell = document.createElement('div');
    cell.className = 'slot slot-ward';
    cell.dataset.slot = String(slot);
    if (ward) {
      const card = cardElement(ward.cardId, { faceDown: true, small: true, extraClass: 'card-set' });
      cell.appendChild(card);
    } else {
      cell.classList.add('slot-empty');
      cell.innerHTML = '<span class="slot-mark">✧</span>';
    }
    wardRow.appendChild(cell);
  });

  const deck = document.createElement('div');
  deck.className = 'deck-pile';
  deck.innerHTML = `<span class="deck-count">${side.deck.length}</span>`;

  container.appendChild(deck);
  container.appendChild(wardenRow);
  container.appendChild(wardRow);
}

/** A hand: the player's cards face-up and fanned, the opponent's face-down and fanned. */
export function renderHand(container, duel, sideId) {
  const hand = duel[sideId].hand;
  container.innerHTML = '';
  const fan = document.createElement('div');
  fan.className = 'hand-fan';
  const middle = (hand.length - 1) / 2;
  hand.forEach((cardId, index) => {
    const card = cardElement(cardId, {
      faceDown: sideId === 'enemy',
      tiny: sideId === 'enemy',
      extraClass: 'hand-card',
    });
    card.style.setProperty('--turn', `${(index - middle) * 3.2}deg`);
    card.style.setProperty('--lift', `${Math.abs(index - middle) * 4}px`);
    card.style.setProperty('--delay', `${index * 60}ms`);
    card.dataset.handIndex = String(index);
    fan.appendChild(card);
  });
  container.appendChild(fan);
}

/** The phase ribbon, the turn tag and the last line of the log. */
export function renderCentre(container, duel) {
  const at = PHASE_ORDER.indexOf(duel.phase);
  const ribbon = PHASE_ORDER.map((phase, index) => {
    const state = index < at ? 'done' : index === at ? 'now' : 'next';
    return `<span class="phase phase-${state}">${PHASE_LABEL[phase]}</span>`;
  }).join('<span class="phase-arrow">›</span>');
  const whose = duel.active === 'player' ? 'YOUR TURN' : 'THE HOLLOW WARDEN';
  container.innerHTML = `
    <div class="ribbon">${ribbon}</div>
    <div class="turn-tag">TURN ${duel.turn} · ${whose}</div>
    <div class="log-line">${duel.log[duel.log.length - 1] || ''}</div>`;
}

/** The Read panel: what the Hollow Warden holds, its strongest Warden and its coming strike. */
export function renderRead(container, duel) {
  const read = readOpponent(duel);
  const rows = read.rows
    .map((row) => `<div class="read-row"><span class="read-key">${row.key}</span><span class="read-val">${row.value}</span></div>`)
    .join('');
  container.innerHTML = `<h3 class="read-title">READ THE WARDEN</h3>${rows}`;
}

/** The title screen: the wordmark, its tagline, the five elements and the duel button. */
export function renderTitle(container) {
  const glyphs = Object.entries(ELEMENTS)
    .map(([key, element]) => `<span class="title-element" style="--el:${element.colour}">${glyphSvg(element.glyph)}<em>${element.name}</em></span>`)
    .join('');
  container.innerHTML = `
    <div class="title-fan"></div>
    <div class="title-inner">
      <div class="title-kicker">A DUEL OF CARDS FOR TWO</div>
      <h1 class="title-logo">SIGILCLASH</h1>
      <p class="title-tagline">Duel of the Five Sigils</p>
      <div class="title-elements">${glyphs}</div>
      <button id="duel-button" class="duel-button" type="button">CLICK TO DUEL</button>
      <p class="title-hint">You are the Kindler · 8000 Vitality · The Hollow Warden waits</p>
    </div>`;
  const fan = container.querySelector('.title-fan');
  ['emberHound', 'nightmaw', 'rimeGolem', 'cinderLance', 'sunforgedColossus'].forEach((cardId, index) => {
    const card = cardElement(cardId, { extraClass: 'title-card' });
    card.style.setProperty('--turn', `${(index - 2) * 7}deg`);
    card.style.setProperty('--lift', `${Math.abs(index - 2) * 14}px`);
    fan.appendChild(card);
  });
}

/** The result banner over the darkened table: VICTORY in gold, DEFEAT in violet. */
export function renderResult(container, duel) {
  const won = duel.winner === 'player';
  container.innerHTML = `
    <div class="result-inner ${won ? 'result-won' : 'result-lost'}">
      <div class="result-kicker">${won ? 'THE DUEL IS YOURS' : 'THE DUEL IS LOST'}</div>
      <h2 class="result-banner">${won ? 'VICTORY' : 'DEFEAT'}</h2>
      <p class="result-reason">${duel.reason}</p>
      <p class="result-line">Turn ${duel.turn} · ${duel.player.lp} Vitality to ${duel.enemy.lp}</p>
      <button id="again-button" class="duel-button" type="button">DUEL AGAIN</button>
    </div>`;
}

/** Draw the whole table from the store's duel. */
export function renderTable(store) {
  const duel = store.duel;
  renderHud(document.getElementById('hud-enemy'), duel, 'enemy');
  renderHud(document.getElementById('hud-player'), duel, 'player');
  renderField(document.getElementById('field-enemy'), duel, 'enemy');
  renderField(document.getElementById('field-player'), duel, 'player');
  renderHand(document.getElementById('hand-enemy'), duel, 'enemy');
  renderHand(document.getElementById('hand-player'), duel, 'player');
  renderCentre(document.getElementById('centre-info'), duel);
  renderRead(document.getElementById('read-panel'), duel);
}
