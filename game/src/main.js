// SIGILCLASH — boot, input and the turn machine.
//
// main.js is the only file that touches the page's events: it turns a click into a rules call
// in engine.js, re-draws the table with render.js and plays the matching motion from fx.js.
// ?shot=title|table|win|lose builds a fixed scene for the screenshots.

import { CARD_POOL } from './cards.js';
import {
  beginTurn, canSummon, endTurn, otherSide, playSigil, resolveAttack, setWard, summonWarden,
} from './engine.js';
import { chooseNextAction } from './ai.js';
import { buildResultScene, buildTableScene, canAttack, createStore, startDuel } from './state.js';
import { renderResult, renderTable, renderTitle } from './render.js';
import { confetti, dealHand, floatNumber, sfx, shakeStage, slamBanner } from './fx.js';

const store = createStore(1);
window.sigilclash = store;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Fit the 1280x800 stage into whatever window the browser gives us. */
function scaleStage() {
  const stage = document.getElementById('stage');
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  stage.style.transform = `scale(${scale})`;
}

/** Show one screen: title, table or result (result keeps the table behind it). */
function showScreen(name) {
  store.screen = name;
  document.getElementById('app').dataset.screen = name;
}

/** Draw the table from the store and refresh the phase button. */
function render() {
  renderTable(store);
  updatePhaseButton();
  applyHighlights();
}

/** The one button in the centre strip: to battle, end turn, or wait for the Hollow Warden. */
function updatePhaseButton() {
  const button = document.getElementById('phase-button');
  const duel = store.duel;
  if (!duel || duel.winner) { button.disabled = true; button.textContent = 'DUEL OVER'; return; }
  if (store.busy || duel.active !== 'player') { button.disabled = true; button.textContent = 'THE HOLLOW WARDEN…'; return; }
  button.disabled = false;
  button.textContent = duel.phase === 'main' ? 'TO BATTLE' : 'END TURN';
}

/** Ring the cards the player can pick right now: offerings, targets, the chosen attacker. */
function applyHighlights() {
  const duel = store.duel;
  if (!duel) return;
  document.querySelectorAll('.is-selected, .is-target, .is-offering').forEach((el) => {
    el.classList.remove('is-selected', 'is-target', 'is-offering');
  });
  if (store.pending && store.pending.type === 'summon') {
    document.querySelectorAll('#field-player .card-field').forEach((el) => el.classList.add('is-offering'));
  }
  if (store.pending && store.pending.type === 'sigilTarget') {
    document.querySelectorAll(`#field-${store.pending.side} .card-field`).forEach((el) => el.classList.add('is-target'));
  }
  if (store.selection) {
    const chosen = document.querySelector(`#field-player .slot-warden[data-slot="${store.selection.attackerSlot}"] .card-field`);
    if (chosen) chosen.classList.add('is-selected');
    document.querySelectorAll('#field-enemy .card-field').forEach((el) => el.classList.add('is-target'));
  }
}

/** A short message over the table, for a move the rules refuse. */
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('is-on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('is-on'), 1500);
}

/** A stage-space point at the centre of an element, for floating numbers. */
function stagePoint(el) {
  const stage = document.getElementById('stage');
  const box = stage.getBoundingClientRect();
  const rect = el.getBoundingClientRect();
  const scale = box.width / 1280;
  return {
    x: (rect.left + rect.width / 2 - box.left) / scale,
    y: (rect.top + rect.height / 2 - box.top) / scale,
  };
}

/** Pop a freshly played card into its slot. */
function popCard(el) {
  if (!el) return;
  el.animate(
    [
      { transform: 'scale(0.55) rotate(-8deg)', opacity: 0.3 },
      { transform: 'scale(1.07) rotate(2deg)', opacity: 1, offset: 0.7 },
      { transform: 'scale(1)' },
    ],
    { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' },
  );
}

/** The title screen and its Duel button. */
function showTitle() {
  showScreen('title');
  renderTitle(document.getElementById('screen-title'));
  document.getElementById('duel-button').addEventListener('click', () => startGame());
}

/** Deal a fresh duel and show the table. */
function startGame() {
  startDuel(store, store.seed);
  showScreen('table');
  render();
  dealHand(document.querySelector('#hand-player .hand-fan'));
  sfx.flip();
}

/** A click on one of the player's hand cards. */
function onHandClick(index) {
  const duel = store.duel;
  if (!duel || store.busy || duel.winner || duel.active !== 'player' || duel.phase !== 'main') return;
  const cardId = duel.player.hand[index];
  const card = CARD_POOL[cardId];
  if (!card) return;

  if (card.kind === 'warden') {
    const check = canSummon(duel, 'player', cardId);
    if (!check.ok) { toast(check.reason); return; }
    if (check.need === 0) { doSummon(index, []); return; }
    store.pending = { type: 'summon', handIndex: index, need: check.need, offerings: [] };
    toast(`Choose ${check.need} Warden${check.need === 1 ? '' : 's'} to offer.`);
    render();
    return;
  }

  if (card.kind === 'sigil') {
    if (duel.player.sigilUsed) { toast('One Sigil per turn.'); return; }
    if (cardId === 'umbraRend') { store.pending = { type: 'sigilTarget', handIndex: index, side: 'enemy' }; render(); return; }
    if (cardId === 'lumenRally') { store.pending = { type: 'sigilTarget', handIndex: index, side: 'player' }; render(); return; }
    doSigil(index, -1);
    return;
  }

  if (card.kind === 'ward') doSetWard(index);
}

/** A click on a Warden on either field. */
function onWardenClick(side, slot) {
  const duel = store.duel;
  if (!duel || store.busy || duel.winner) return;

  if (store.pending && store.pending.type === 'summon') {
    if (side !== 'player') return;
    const at = store.pending.offerings.indexOf(slot);
    if (at === -1) store.pending.offerings.push(slot);
    else store.pending.offerings.splice(at, 1);
    if (store.pending.offerings.length === store.pending.need) {
      const { handIndex, offerings } = store.pending;
      store.pending = null;
      doSummon(handIndex, offerings);
    } else {
      render();
    }
    return;
  }

  if (store.pending && store.pending.type === 'sigilTarget') {
    if (side !== store.pending.side) return;
    const { handIndex } = store.pending;
    store.pending = null;
    doSigil(handIndex, slot);
    return;
  }

  if (duel.active !== 'player' || duel.phase !== 'battle') return;

  if (side === 'player') {
    const warden = duel.player.wardens[slot];
    if (!warden) return;
    if (!canAttack(duel, 'player', warden)) { toast('That Warden cannot attack now.'); return; }
    store.selection = { attackerSlot: slot };
    render();
    return;
  }

  if (store.selection) doAttack(store.selection.attackerSlot, { kind: 'warden', index: slot });
}

/** A click on the Hollow Warden's life bar: a direct attack with the chosen Warden. */
function onDirectAttack() {
  const duel = store.duel;
  if (!duel || store.busy || duel.winner) return;
  if (duel.active !== 'player' || duel.phase !== 'battle' || !store.selection) return;
  doAttack(store.selection.attackerSlot, { kind: 'direct' });
}

/** Summon a Warden from hand, offering the chosen own Wardens. */
function doSummon(handIndex, offerings) {
  const duel = store.duel;
  const result = summonWarden(duel, 'player', handIndex, offerings);
  if (!result.ok) { toast(result.reason); return; }
  sfx.summon();
  render();
  popCard(document.querySelector(`#field-player .slot-warden[data-slot="${result.slot}"] .card-field`));
}

/** Play a Sigil from hand at an optional target slot. */
function doSigil(handIndex, targetIndex) {
  const duel = store.duel;
  const result = playSigil(duel, 'player', handIndex, targetIndex);
  if (!result.ok) { toast(result.reason); return; }
  sfx.ward();
  render();
  const layer = document.getElementById('fx-layer');
  if (result.cardId === 'cinderLance') floatNumber(layer, 640, 40, '-500', 'damage');
  if (result.cardId === 'rimeWard') floatNumber(layer, 640, 760, '+400', 'heal');
  if (result.cardId === 'lumenRally') floatNumber(layer, 640, 430, '+400', 'buff');
  checkEnd();
}

/** Set a Ward face-down. */
function doSetWard(handIndex) {
  const duel = store.duel;
  const result = setWard(duel, 'player', handIndex);
  if (!result.ok) { toast(result.reason); return; }
  sfx.flip();
  render();
  popCard(document.querySelector(`#field-player .slot-ward[data-slot="${result.slot}"] .card`));
}

/** Resolve one of the player's attacks and show what it did. */
function doAttack(attackerSlot, target) {
  const duel = store.duel;
  const attacker = duel.player.wardens[attackerSlot];
  const result = resolveAttack(duel, 'player', attackerSlot, target);
  store.selection = null;
  if (!result.ok) { toast(result.reason); return; }
  sfx.attack();
  shakeStage(document.getElementById('stage'), 7);
  const layer = document.getElementById('fx-layer');
  if (result.damage) floatNumber(layer, 640, 40, `-${result.damage}`, 'damage');
  if (result.negated) floatNumber(layer, 640, 40, 'NEGATED', 'buff');
  if (attacker) sfx.damage();
  render();
  checkEnd();
}

/** The Hollow Warden's turn: one visible move at a time until it ends its turn. */
async function runEnemyTurn() {
  store.busy = true;
  updatePhaseButton();
  await wait(520);
  while (!store.duel.winner && store.duel.active === 'enemy') {
    const duel = store.duel;
    const action = chooseNextAction(duel);
    if (action.type === 'phase') {
      duel.phase = action.phase;
      render();
      await wait(380);
      continue;
    }
    if (action.type === 'end') {
      endTurn(duel);
      render();
      break;
    }
    applyEnemyAction(action);
    render();
    await wait(620);
  }
  store.busy = false;
  updatePhaseButton();
  if (store.duel.winner) showResult();
}

/** Carry out one chosen enemy action through the same rules the player uses. */
function applyEnemyAction(action) {
  const duel = store.duel;
  if (action.type === 'summon') {
    summonWarden(duel, 'enemy', action.handIndex, action.offerings);
    sfx.summon();
  } else if (action.type === 'sigil') {
    playSigil(duel, 'enemy', action.handIndex, action.targetIndex);
    sfx.ward();
  } else if (action.type === 'ward') {
    setWard(duel, 'enemy', action.handIndex);
    sfx.flip();
  } else if (action.type === 'attack') {
    const result = resolveAttack(duel, 'enemy', action.attackerIndex, action.target);
    sfx.attack();
    shakeStage(document.getElementById('stage'), 6);
    if (result.damage) floatNumber(document.getElementById('fx-layer'), 640, 760, `-${result.damage}`, 'damage');
  }
  const last = duel.log[duel.log.length - 1];
  if (last) toast(last);
}

/** After a move: if the duel is decided, let the banner land. */
function checkEnd() {
  if (!store.duel.winner) return;
  setTimeout(() => showResult(), 420);
}

/** The result screen: banner, reason, and the flourish of a won duel. */
function showResult() {
  const duel = store.duel;
  showScreen('result');
  renderResult(document.getElementById('screen-result'), duel);
  slamBanner(document.querySelector('.result-banner'));
  if (duel.winner === 'player') {
    sfx.victory();
    confetti(document.getElementById('fx-layer'), ['#ffd24a', '#ff7a2f', '#6ee7a0', '#57d7ff', '#b07cff']);
  } else {
    sfx.defeat();
  }
  document.getElementById('again-button').addEventListener('click', () => startGame());
}

/** The fixed scenes behind ?shot=title|table|win|lose. */
function applyShot(shot) {
  if (shot === 'title') { showTitle(); return; }
  if (shot === 'table') {
    store.duel = buildTableScene();
    showScreen('table');
    render();
    return;
  }
  if (shot === 'win' || shot === 'victory') {
    store.duel = buildResultScene('player');
    showScreen('table');
    render();
    showResult();
    return;
  }
  if (shot === 'lose' || shot === 'defeat') {
    store.duel = buildResultScene('enemy');
    showScreen('table');
    render();
    showResult();
  }
}

/** Wire the page's events and show the first screen. */
function boot() {
  scaleStage();
  window.addEventListener('resize', scaleStage);

  document.getElementById('screen-table').addEventListener('click', (event) => {
    const handCard = event.target.closest('.hand-player .hand-card');
    if (handCard) { onHandClick(Number(handCard.dataset.handIndex)); return; }
    const fieldCard = event.target.closest('.field .card-field');
    if (fieldCard) {
      const slot = Number(fieldCard.closest('.slot').dataset.slot);
      onWardenClick(fieldCard.closest('.field').dataset.side, slot);
      return;
    }
    if (event.target.closest('#hud-enemy')) onDirectAttack();
  });

  document.getElementById('phase-button').addEventListener('click', () => {
    const duel = store.duel;
    if (!duel || store.busy || duel.active !== 'player' || duel.winner) return;
    if (duel.phase === 'main') {
      duel.phase = 'battle';
      store.selection = null;
      render();
      return;
    }
    if (duel.phase === 'battle') {
      store.selection = null;
      endTurn(duel);
      render();
      if (duel.winner) showResult();
      else runEnemyTurn();
    }
  });

  const shot = new URLSearchParams(window.location.search).get('shot');
  if (shot) applyShot(shot);
  else showTitle();
}

boot();
