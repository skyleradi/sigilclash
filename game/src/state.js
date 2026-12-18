// SIGILCLASH — the UI-facing store: the duel, the current selection and the scenes the
// screenshots are taken from. Selectors here answer the questions render.js asks.

import { CARD_POOL } from './cards.js';
import { newDuel, makeWarden, makeWard, beginTurn, otherSide } from './engine.js';

/** A fresh store, sitting on the title screen until the player clicks through. */
export function createStore(seed = 1) {
  return {
    seed,
    duel: null,
    screen: 'title',
    selection: null,
    pending: null,
    mode: 'summon',
    busy: false,
  };
}

/** Start a new duel in the store: deal, draw the first card and show the table. */
export function startDuel(store, seed = store.seed) {
  store.duel = newDuel(seed);
  beginTurn(store.duel);
  store.screen = 'table';
  store.selection = null;
  store.pending = null;
  store.mode = 'summon';
  return store.duel;
}

/** The cards a side holds in hand, as card ids in hand order. */
export function handOf(duel, sideId) {
  return duel[sideId].hand;
}

/** The Wardens a side has on the field, with their slot index kept. */
export function wardensOf(duel, sideId) {
  return duel[sideId].wardens.map((warden, slot) => ({ warden, slot })).filter((entry) => entry.warden);
}

/** The set Wards a side has on the field, with their slot index kept. */
export function wardsOf(duel, sideId) {
  return duel[sideId].wards.map((ward, slot) => ({ ward, slot })).filter((entry) => entry.ward);
}

/** Can this Warden attack right now? */
export function canAttack(duel, sideId, warden) {
  if (!warden) return false;
  if (warden.faceDown) return false;
  if (warden.position !== 'attack') return false;
  if (warden.attacked) return false;
  if (warden.summonedTurn === duel.turn) return false;
  return duel.active === sideId && duel.phase === 'battle';
}

/** The side whose turn it is, and whether that side is the player. */
export function activeSide(duel) {
  return { id: duel.active, isPlayer: duel.active === 'player', name: duel[duel.active].name };
}

/** A mid-duel table: turn four, both sides bloodied, five zones busy. Used by ?shot=table. */
export function buildTableScene() {
  const duel = newDuel(7);
  duel.turn = 4;
  duel.active = 'player';
  duel.phase = 'battle';
  duel.player.lp = 5200;
  duel.enemy.lp = 3400;
  duel.player.hand = ['emberHound', 'cinderLance', 'umbraRend', 'lumenRally', 'frostMite'];
  duel.enemy.hand = ['galeFledgling', 'cinderImp', 'thornWard', 'rimeWard'];
  duel.player.wardens = [
    makeWarden('emberHound', 3, 'attack'),
    makeWarden('rimeGolem', 3, 'defense'),
    makeWarden('cinderImp', 4, 'attack'),
    null,
    null,
  ];
  duel.enemy.wardens = [
    makeWarden('nightmaw', 3, 'attack'),
    makeWarden('galeFledgling', 3, 'defense'),
    null,
    null,
    null,
  ];
  duel.player.wards = [makeWard('thornWard'), null, null, null, null];
  duel.enemy.wards = [makeWard('mirrorWard'), null, null, null, null];
  duel.player.ash = ['cinderImp', 'frostMite', 'galeInsight'];
  duel.enemy.ash = ['umbraShade', 'cinderLance'];
  duel.player.deck.length = 20;
  duel.enemy.deck.length = 22;
  duel.player.summonUsed = true;
  duel.player.sigilUsed = true;
  duel.player.wardUsed = true;
  duel.log = [
    'The Hollow Warden sets a Ward face-down.',
    'You summon Cinder Imp in attack position.',
    'Nightmaw strikes you directly for 1500 — you hold at 5200.',
    'Your turn: BATTLE phase. Two Wardens are ready.',
  ];
  return duel;
}

/** The table with a finished duel on it: 0 Vitality on the losing side. Used by ?shot=win|lose. */
export function buildResultScene(winner) {
  const duel = buildTableScene();
  duel.phase = 'end';
  duel.winner = winner;
  if (winner === 'player') {
    duel.enemy.lp = 0;
    duel.reason = 'The Hollow Warden\'s Vitality is spent.';
    duel.log.push('Ember Hound strikes for 1200 — the Hollow Warden falls.');
  } else {
    duel.player.lp = 0;
    duel.reason = 'The Kindler\'s Vitality is spent.';
    duel.log.push('Nightmaw strikes for 1500 — the Kindler falls.');
  }
  return duel;
}

/** The side that lost, when a duel is over. */
export function loserOf(duel) {
  if (!duel.winner) return null;
  return otherSide(duel.winner);
}

/** A short label for a card's kind, for the aria labels and the log. */
export function cardLabel(cardId) {
  const card = CARD_POOL[cardId];
  return card ? card.name : cardId;
}
