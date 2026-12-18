// SIGILCLASH — the Hollow Warden's mind.
//
// One readable move at a time: chooseNextAction() looks at the duel as it stands and returns
// the single best thing the active side can do next. It never looks ahead more than the board
// in front of it, so a player who reads its board can see the move coming and answer it.

import { CARD_POOL } from './cards.js';
import { canSummon, otherSide } from './engine.js';

/** The next move for the active side, or { type: 'end' } when nothing is left to do. */
export function chooseNextAction(duel) {
  const me = duel[duel.active];
  const foe = duel[otherSide(duel.active)];

  if (duel.phase === 'main1' || duel.phase === 'main2') {
    const sigil = chooseSigil(duel, me, foe);
    if (sigil) return sigil;
    if (!me.summonUsed) {
      const summon = chooseSummon(duel, me);
      if (summon) return summon;
    }
    if (!me.wardUsed) {
      const ward = chooseWard(me);
      if (ward) return ward;
    }
    return { type: 'phase', phase: duel.phase === 'main1' ? 'battle' : 'end' };
  }

  if (duel.phase === 'battle') {
    const attack = chooseAttack(duel, me, foe);
    if (attack) return attack;
    return { type: 'phase', phase: 'main2' };
  }

  return { type: 'end' };
}

/** The Sigil worth a turn's one cast, or null. */
function chooseSigil(duel, me, foe) {
  if (me.sigilUsed) return null;
  const hand = me.hand;
  const at = (cardId) => hand.indexOf(cardId);

  if (at('cinderLance') !== -1 && foe.lp <= 500) {
    return { type: 'sigil', handIndex: at('cinderLance'), targetIndex: -1 };
  }
  if (at('rimeWard') !== -1 && me.lp <= 2000) {
    return { type: 'sigil', handIndex: at('rimeWard'), targetIndex: -1 };
  }
  if (at('galeInsight') !== -1 && hand.length <= 3) {
    return { type: 'sigil', handIndex: at('galeInsight'), targetIndex: -1 };
  }
  const rend = at('umbraRend');
  if (rend !== -1) {
    let best = -1;
    let bestAtk = 700;
    foe.wardens.forEach((warden, index) => {
      if (warden && warden.def <= 1000 && warden.atk >= bestAtk) {
        best = index;
        bestAtk = warden.atk;
      }
    });
    if (best !== -1) return { type: 'sigil', handIndex: rend, targetIndex: best };
  }
  const rally = at('lumenRally');
  if (rally !== -1) {
    const index = me.wardens.findIndex(
      (warden) => warden && !warden.faceDown && warden.position === 'attack'
        && warden.summonedTurn !== duel.turn && !warden.attacked && warden.atk + 400 >= foe.lp,
    );
    if (index !== -1) return { type: 'sigil', handIndex: rally, targetIndex: index };
  }
  return null;
}

/** The best Warden it can pay for this turn, tributing its weakest ones when the level demands. */
function chooseSummon(duel, me) {
  let best = null;
  me.hand.forEach((cardId, handIndex) => {
    const card = CARD_POOL[cardId];
    if (card.kind !== 'warden') return;
    const check = canSummon(duel, me.id, cardId);
    if (!check.ok) return;
    if (best === null || card.level > best.level) {
      best = { handIndex, cardId, level: card.level, need: check.need, atk: card.atk };
    }
  });
  if (best === null) return null;

  const tributes = [];
  if (best.need > 0) {
    const own = me.wardens
      .map((warden, index) => ({ warden, index }))
      .filter((entry) => entry.warden)
      .sort((a, b) => a.warden.atk - b.warden.atk);
    if (own.length < best.need) return null;
    const weakest = own.slice(0, best.need);
    if (weakest.some((entry) => entry.warden.atk >= best.atk)) return null;
    for (const entry of weakest) tributes.push(entry.index);
  }
  const position = best.atk >= 1000 ? 'attack' : 'defense';
  return { type: 'summon', handIndex: best.handIndex, tributes, position };
}

/** Set a Ward when one is in hand and a Ward slot is free. */
function chooseWard(me) {
  if (me.wardUsed || !me.wards.includes(null)) return null;
  const handIndex = me.hand.findIndex((cardId) => CARD_POOL[cardId].kind === 'ward');
  if (handIndex === -1) return null;
  return { type: 'ward', handIndex };
}

/** The next attack: a winning trade first, then the duelist's face while it is open. */
function chooseAttack(duel, me, foe) {
  const foes = foe.wardens.map((warden, index) => ({ warden, index })).filter((entry) => entry.warden);
  for (let index = 0; index < me.wardens.length; index += 1) {
    const warden = me.wardens[index];
    if (!warden || warden.faceDown || warden.position !== 'attack') continue;
    if (warden.attacked || warden.summonedTurn === duel.turn) continue;

    if (foes.length === 0) {
      return { type: 'attack', attackerIndex: index, target: { kind: 'direct' } };
    }

    let best = -1;
    let bestScore = -1;
    for (const entry of foes) {
      const target = entry.warden;
      const defence = target.faceDown || target.position === 'defense';
      const wall = defence ? target.def : target.atk;
      if (warden.atk > wall) {
        const score = defence ? wall : wall + (warden.atk - wall);
        if (score > bestScore) {
          bestScore = score;
          best = entry.index;
        }
      } else if (warden.atk === wall && !defence) {
        if (wall > bestScore) {
          bestScore = wall;
          best = entry.index;
        }
      }
    }
    if (best !== -1) {
      return { type: 'attack', attackerIndex: index, target: { kind: 'warden', index: best } };
    }
  }
  return null;
}

/** What a player can read off the Hollow Warden's board: wards held, strongest Warden, strike. */
export function readOpponent(duel) {
  const foe = duel.enemy;
  const setWards = foe.wards.filter(Boolean).length;
  const wardens = foe.wardens.filter(Boolean);
  const strongest = wardens.slice().sort((a, b) => b.atk - a.atk)[0] || null;
  const ready = wardens.filter(
    (warden) => !warden.faceDown && warden.position === 'attack' && !warden.attacked && warden.summonedTurn !== duel.turn,
  );
  const strike = ready.reduce((sum, warden) => sum + warden.atk, 0);
  return {
    setWards,
    strongest,
    strike,
    hand: foe.hand.length,
    rows: [
      { key: 'WARDS SET', value: `${setWards}` },
      { key: 'STRONGEST', value: strongest ? `${strongest.name} ${strongest.atk}/${strongest.def}` : 'none' },
      { key: 'STRIKE', value: `${strike}` },
      { key: 'HAND', value: `${foe.hand.length} card${foe.hand.length === 1 ? '' : 's'}` },
    ],
  };
}
