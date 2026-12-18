// SIGILCLASH — the rules, as pure functions over one duel object.
//
// The duel is a plain object: two sides, a turn counter, a phase and a winner. Every function
// below either reads it or changes it in place and returns what happened. No DOM, no timers.
//
// A turn runs Draw -> Main 1 -> Battle -> Main 2 -> End. A Warden is summoned face-up in attack
// or defence position, or set face-down in defence; a face-down Warden is flipped face-up when
// it is attacked or flip-summoned. A duelist may attack directly only while the other side
// controls no Warden.

import { CARD_POOL, DECK_LIST, TRIBUTES_FOR_LEVEL } from './cards.js';

export const START_VITALITY = 8000;
export const HAND_LIMIT = 7;
export const SLOTS = 5;
export const PHASES = ['draw', 'main1', 'battle', 'main2', 'end'];

let uidCounter = 0;

/** A fresh object id for a Warden or a Ward on the field. */
export function nextUid() {
  uidCounter += 1;
  return uidCounter;
}

/** Deterministic RNG (mulberry32): the same seed always deals the same duel. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates, in place, on the given rng. */
export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function otherSide(sideId) {
  return sideId === 'player' ? 'enemy' : 'player';
}

/** The 40 card ids of the Sigil Deck. */
export function buildDeck() {
  const deck = [];
  for (const [cardId, copies] of DECK_LIST) {
    for (let i = 0; i < copies; i += 1) deck.push(cardId);
  }
  return deck;
}

/** A Warden as it stands on the field. `turn` is the turn it was summoned on. */
export function makeWarden(cardId, turn, position = 'attack', faceDown = false) {
  const card = CARD_POOL[cardId];
  return {
    uid: nextUid(),
    cardId,
    name: card.name,
    element: card.element,
    level: card.level,
    atk: card.atk,
    baseAtk: card.atk,
    def: card.def,
    position,
    faceDown,
    summonedTurn: turn,
    attacked: false,
    changedPosition: false,
  };
}

/** A Ward as it sits face-down on the field. */
export function makeWard(cardId) {
  const card = CARD_POOL[cardId];
  return { uid: nextUid(), cardId, element: card.element };
}

export function newSide(id, name, rng) {
  const deck = shuffle(buildDeck(), rng);
  const hand = deck.splice(0, 5);
  return {
    id,
    name,
    lp: START_VITALITY,
    deck,
    hand,
    wardens: new Array(SLOTS).fill(null),
    wards: new Array(SLOTS).fill(null),
    ash: [],
    summonUsed: false,
    sigilUsed: false,
    wardUsed: false,
  };
}

/** A fresh duel: both hands dealt, nothing on the field, the player to move. */
export function newDuel(seed) {
  const rng = makeRng(seed);
  return {
    seed,
    turn: 1,
    active: 'player',
    phase: 'draw',
    winner: null,
    reason: '',
    log: [],
    player: newSide('player', 'The Kindler', rng),
    enemy: newSide('enemy', 'The Hollow Warden', rng),
  };
}

/** Append one line to the duel's short log. */
export function say(duel, line) {
  duel.log.push(line);
  if (duel.log.length > 40) duel.log.shift();
}

/** Draw one card for a side. An empty deck loses the duel; a full hand burns the card. */
export function drawCard(duel, sideId) {
  const side = duel[sideId];
  if (side.deck.length === 0) {
    duel.winner = otherSide(sideId);
    duel.reason = `${side.name} must draw from an empty deck.`;
    say(duel, `${side.name} has no card left to draw — the duel is lost.`);
    return null;
  }
  const cardId = side.deck.shift();
  if (side.hand.length >= HAND_LIMIT) {
    side.ash.push(cardId);
    say(duel, `${side.name} overdraws — ${CARD_POOL[cardId].name} is burned.`);
    return null;
  }
  side.hand.push(cardId);
  return cardId;
}

/** Start the active side's turn: reset its flags, draw one card, open Main 1. */
export function beginTurn(duel) {
  const side = duel[duel.active];
  duel.phase = 'draw';
  side.summonUsed = false;
  side.sigilUsed = false;
  side.wardUsed = false;
  for (const warden of side.wardens) {
    if (!warden) continue;
    warden.attacked = false;
    warden.changedPosition = false;
  }
  say(duel, `Turn ${duel.turn} — ${side.name} draws.`);
  drawCard(duel, duel.active);
  if (!duel.winner) duel.phase = 'main1';
  return duel;
}

/** Can this side summon this card right now, and how many tributes does it need? */
export function canSummon(duel, sideId, cardId) {
  const side = duel[sideId];
  const card = CARD_POOL[cardId];
  if (!card || card.kind !== 'warden') return { ok: false, reason: 'That is not a Warden.' };
  if (side.summonUsed) return { ok: false, reason: 'One Normal Summon per turn.' };
  if (!side.wardens.includes(null)) return { ok: false, reason: 'The monster zones are full.' };
  const need = TRIBUTES_FOR_LEVEL[card.level] ?? 0;
  const own = side.wardens.filter(Boolean).length;
  if (own < need) return { ok: false, reason: `Level ${card.level} needs ${need} tribute${need === 1 ? '' : 's'}.` };
  return { ok: true, need };
}

/**
 * Normal Summon the Warden at handIndex: face-up in attack or defence position, sending the
 * listed own Wardens to the Ash as tributes.
 */
export function summonWarden(duel, sideId, handIndex, tributeIndexes = [], position = 'attack') {
  const side = duel[sideId];
  const cardId = side.hand[handIndex];
  const check = canSummon(duel, sideId, cardId);
  if (!check.ok) return check;
  if (tributeIndexes.length !== check.need) {
    return { ok: false, reason: `Needs ${check.need} tribute${check.need === 1 ? '' : 's'}.` };
  }
  for (const i of tributeIndexes) {
    if (!side.wardens[i]) return { ok: false, reason: 'No Warden there to tribute.' };
  }
  for (const i of tributeIndexes) {
    const offered = side.wardens[i];
    side.ash.push(offered.cardId);
    side.wardens[i] = null;
    say(duel, `${side.name} tributes ${offered.name}.`);
  }
  side.hand.splice(handIndex, 1);
  const slot = side.wardens.indexOf(null);
  side.wardens[slot] = makeWarden(cardId, duel.turn, position, false);
  side.summonUsed = true;
  say(duel, `${side.name} summons ${CARD_POOL[cardId].name} in ${position} position.`);
  return { ok: true, slot, cardId };
}

/** Set the Warden at handIndex face-down in defence position. Uses the turn's Normal Summon. */
export function setMonster(duel, sideId, handIndex) {
  const side = duel[sideId];
  const cardId = side.hand[handIndex];
  const check = canSummon(duel, sideId, cardId);
  if (!check.ok) return check;
  if (check.need > 0) return { ok: false, reason: 'A tribute Warden must be summoned face-up.' };
  side.hand.splice(handIndex, 1);
  const slot = side.wardens.indexOf(null);
  side.wardens[slot] = makeWarden(cardId, duel.turn, 'defense', true);
  side.summonUsed = true;
  say(duel, `${side.name} sets a Warden face-down in defence.`);
  return { ok: true, slot, cardId };
}

/** Flip a face-down Warden face-up into attack position (a Flip Summon). */
export function flipSummon(duel, sideId, slot) {
  const warden = duel[sideId].wardens[slot];
  if (!warden || !warden.faceDown) return { ok: false, reason: 'That Warden is not face-down.' };
  warden.faceDown = false;
  warden.position = 'attack';
  say(duel, `${warden.name} is flipped face-up.`);
  return { ok: true, cardId: warden.cardId };
}

/** Change a face-up Warden between attack and defence position, once per turn. */
export function changePosition(duel, sideId, slot) {
  const warden = duel[sideId].wardens[slot];
  if (!warden) return { ok: false, reason: 'No Warden there.' };
  if (warden.faceDown) return { ok: false, reason: 'A face-down Warden is flipped, not moved.' };
  if (warden.changedPosition) return { ok: false, reason: 'That Warden already changed position this turn.' };
  warden.position = warden.position === 'attack' ? 'defense' : 'attack';
  warden.changedPosition = true;
  say(duel, `${warden.name} moves to ${warden.position} position.`);
  return { ok: true, position: warden.position };
}

/** Play the Sigil at handIndex. targetIndex is the Warden it points at, when it needs one. */
export function playSigil(duel, sideId, handIndex, targetIndex = -1) {
  const side = duel[sideId];
  const foe = duel[otherSide(sideId)];
  const cardId = side.hand[handIndex];
  const card = CARD_POOL[cardId];
  if (!card || card.kind !== 'sigil') return { ok: false, reason: 'That is not a Sigil.' };
  if (side.sigilUsed) return { ok: false, reason: 'One Sigil per turn.' };

  if (cardId === 'umbraRend') {
    const target = foe.wardens[targetIndex];
    if (!target || target.def > 1000) return { ok: false, reason: 'Pick an enemy Warden with DEF 1000 or less.' };
  }
  if (cardId === 'lumenRally' && !side.wardens[targetIndex]) {
    return { ok: false, reason: 'Pick one of your Wardens.' };
  }

  side.hand.splice(handIndex, 1);
  side.ash.push(cardId);
  side.sigilUsed = true;
  let detail = '';

  if (cardId === 'cinderLance') {
    foe.lp -= 500;
    detail = '500 to the enemy duelist';
  } else if (cardId === 'rimeWard') {
    const healed = Math.min(400, START_VITALITY - side.lp);
    side.lp += healed;
    detail = `${healed} Vitality restored`;
  } else if (cardId === 'galeInsight') {
    drawCard(duel, sideId);
    drawCard(duel, sideId);
    detail = 'two cards drawn';
  } else if (cardId === 'umbraRend') {
    const target = foe.wardens[targetIndex];
    foe.wardens[targetIndex] = null;
    foe.ash.push(target.cardId);
    detail = `${target.name} unmade`;
  } else if (cardId === 'lumenRally') {
    const target = side.wardens[targetIndex];
    target.atk += 400;
    detail = `${target.name} rises to ${target.atk} ATK`;
  }
  say(duel, `${side.name} plays ${card.name} — ${detail}.`);
  checkWinner(duel);
  return { ok: true, cardId, detail };
}

/** Set the Ward at handIndex face-down in the first free Ward slot. */
export function setWard(duel, sideId, handIndex) {
  const side = duel[sideId];
  const cardId = side.hand[handIndex];
  const card = CARD_POOL[cardId];
  if (!card || card.kind !== 'ward') return { ok: false, reason: 'That is not a Ward.' };
  if (side.wardUsed) return { ok: false, reason: 'One Ward set per turn.' };
  const slot = side.wards.indexOf(null);
  if (slot === -1) return { ok: false, reason: 'The Ward row is full.' };
  side.hand.splice(handIndex, 1);
  side.wards[slot] = makeWard(cardId);
  side.wardUsed = true;
  say(duel, `${side.name} sets a Ward face-down.`);
  return { ok: true, slot, cardId };
}

/** Does this set Ward answer an attack from this Warden? */
export function wardAnswers(wardCardId, attacker) {
  if (wardCardId === 'thornWard') return true;
  if (wardCardId === 'mirrorWard') return true;
  if (wardCardId === 'graveWard') return attacker.atk <= 1500;
  return false;
}

/** The first set Ward on the defender's row that can answer this attacker, or -1. */
export function firstAnsweringWard(defender, attacker) {
  return defender.wards.findIndex((ward) => ward && wardAnswers(ward.cardId, attacker));
}

/**
 * Declare one attack: attackerIndex of sideId strikes a Warden (target.index) or the duelist
 * (target.kind === 'direct', only while the other side controls no Warden). The defender's
 * first answering Ward fires before the blow lands.
 */
export function resolveAttack(duel, sideId, attackerIndex, target) {
  const side = duel[sideId];
  const foeId = otherSide(sideId);
  const foe = duel[foeId];
  const attacker = side.wardens[attackerIndex];
  if (!attacker) return { ok: false, reason: 'No Warden there.' };
  if (attacker.faceDown) return { ok: false, reason: 'A face-down Warden cannot attack.' };
  if (attacker.position !== 'attack') return { ok: false, reason: 'Only a Warden in attack position can attack.' };
  if (attacker.attacked) return { ok: false, reason: 'That Warden has already attacked.' };
  if (attacker.summonedTurn === duel.turn) {
    return { ok: false, reason: 'A Warden cannot attack the turn it is summoned.' };
  }
  if (target.kind === 'direct' && foe.wardens.some(Boolean)) {
    return { ok: false, reason: 'A direct attack needs the other side to control no Warden.' };
  }
  attacker.attacked = true;

  const wardIndex = firstAnsweringWard(foe, attacker);
  if (wardIndex !== -1) {
    const ward = foe.wards[wardIndex];
    foe.wards[wardIndex] = null;
    foe.ash.push(ward.cardId);
    say(duel, `${foe.name}'s ${CARD_POOL[ward.cardId].name} answers ${attacker.name}.`);
    if (ward.cardId === 'mirrorWard') {
      say(duel, 'The attack is negated.');
      return { ok: true, ward: ward.cardId, negated: true };
    }
    if (ward.cardId === 'thornWard') {
      side.lp -= 600;
      say(duel, `${side.name} takes 600 from the Thorn Ward.`);
      checkWinner(duel);
      if (duel.winner) return { ok: true, ward: ward.cardId, damage: 600, ended: true };
    }
    if (ward.cardId === 'graveWard') {
      side.wardens[attackerIndex] = null;
      side.ash.push(attacker.cardId);
      say(duel, `${attacker.name} is dragged into the grave.`);
      return { ok: true, ward: ward.cardId, destroyed: true };
    }
  }

  if (target.kind === 'direct') {
    foe.lp -= attacker.atk;
    say(duel, `${attacker.name} strikes ${foe.name} directly for ${attacker.atk}.`);
    checkWinner(duel);
    return { ok: true, damage: attacker.atk, target: 'direct' };
  }

  const defender = foe.wardens[target.index];
  if (!defender) return { ok: false, reason: 'No Warden there to attack.' };

  let flipped = false;
  if (defender.faceDown) {
    defender.faceDown = false;
    defender.position = 'defense';
    flipped = true;
    say(duel, `${defender.name} is flipped face-up by the attack.`);
  }

  if (defender.position === 'attack') {
    if (attacker.atk > defender.atk) {
      const spill = attacker.atk - defender.atk;
      foe.wardens[target.index] = null;
      foe.ash.push(defender.cardId);
      foe.lp -= spill;
      say(duel, `${attacker.name} breaks ${defender.name} and deals ${spill}.`);
      checkWinner(duel);
      return { ok: true, destroyed: defender.cardId, damage: spill, flipped };
    }
    if (attacker.atk < defender.atk) {
      const spill = defender.atk - attacker.atk;
      side.wardens[attackerIndex] = null;
      side.ash.push(attacker.cardId);
      side.lp -= spill;
      say(duel, `${defender.name} breaks ${attacker.name} and deals ${spill}.`);
      checkWinner(duel);
      return { ok: true, lost: attacker.cardId, damage: spill, flipped };
    }
    foe.wardens[target.index] = null;
    side.wardens[attackerIndex] = null;
    foe.ash.push(defender.cardId);
    side.ash.push(attacker.cardId);
    say(duel, `${attacker.name} and ${defender.name} fall together.`);
    return { ok: true, trade: true, flipped };
  }

  // the defender is in defence position: only a higher ATK breaks it, and no damage is dealt
  if (attacker.atk > defender.def) {
    foe.wardens[target.index] = null;
    foe.ash.push(defender.cardId);
    say(duel, `${attacker.name} breaks the defence of ${defender.name}.`);
    return { ok: true, destroyed: defender.cardId, damage: 0, flipped };
  }
  if (attacker.atk < defender.def) {
    const spill = defender.def - attacker.atk;
    side.wardens[attackerIndex] = null;
    side.ash.push(attacker.cardId);
    side.lp -= spill;
    say(duel, `${defender.name} holds — ${attacker.name} is destroyed and ${side.name} takes ${spill}.`);
    checkWinner(duel);
    return { ok: true, lost: attacker.cardId, damage: spill, flipped };
  }
  say(duel, `${attacker.name} cannot break ${defender.name}.`);
  return { ok: true, blocked: true, flipped };
}

/** Close the active side's turn: its Rally buffs fade, the other side begins. */
export function endTurn(duel) {
  if (duel.winner) return duel;
  const side = duel[duel.active];
  for (const warden of side.wardens) if (warden) warden.atk = warden.baseAtk;
  duel.active = otherSide(duel.active);
  duel.turn += 1;
  beginTurn(duel);
  return duel;
}

/** The winner, if any: 0 Vitality loses, and so does an empty deck when a draw is due. */
export function checkWinner(duel) {
  if (duel.winner) return duel.winner;
  if (duel.player.lp <= 0) {
    duel.winner = 'enemy';
    duel.reason = 'The Kindler\'s Vitality is spent.';
  } else if (duel.enemy.lp <= 0) {
    duel.winner = 'player';
    duel.reason = 'The Hollow Warden\'s Vitality is spent.';
  }
  return duel.winner;
}
