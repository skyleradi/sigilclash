// SIGILCLASH — the card pool.
//
// Five elements, ten Wardens, five Sigils and three Wards. Every card is plain data: the rules
// in engine.js read it, the renderer in render.js draws it. Nothing here touches the DOM.

export const ELEMENTS = {
  ember: { name: 'Ember', colour: '#ff7a2f', glyph: 'flame' },
  frost: { name: 'Frost', colour: '#57d7ff', glyph: 'snow' },
  gale: { name: 'Gale', colour: '#6ee7a0', glyph: 'wing' },
  umbra: { name: 'Umbra', colour: '#b07cff', glyph: 'moon' },
  lumen: { name: 'Lumen', colour: '#ffd24a', glyph: 'sun' },
};

export const ELEMENT_ORDER = ['ember', 'frost', 'gale', 'umbra', 'lumen'];

export const KIND_LABEL = { warden: 'Warden', sigil: 'Sigil', ward: 'Ward' };

/** Offerings a Warden of each cost needs: 1-2 free, 3-4 one, 5 two. */
export const OFFERINGS_FOR_COST = [0, 0, 0, 1, 1, 2];

export const CARD_POOL = {
  // ---- Wardens: cost / ATK / DEF / element ----
  cinderImp: {
    id: 'cinderImp', name: 'Cinder Imp', kind: 'warden', element: 'ember', cost: 1,
    atk: 400, def: 200, text: 'A spark with teeth.',
  },
  frostMite: {
    id: 'frostMite', name: 'Frost Mite', kind: 'warden', element: 'frost', cost: 1,
    atk: 300, def: 500, text: 'It freezes what it bites.',
  },
  galeFledgling: {
    id: 'galeFledgling', name: 'Gale Fledgling', kind: 'warden', element: 'gale', cost: 2,
    atk: 700, def: 400, text: 'First flight, first strike.',
  },
  umbraShade: {
    id: 'umbraShade', name: 'Umbra Shade', kind: 'warden', element: 'umbra', cost: 2,
    atk: 600, def: 700, text: 'It stands where the light ends.',
  },
  lumenAcolyte: {
    id: 'lumenAcolyte', name: 'Lumen Acolyte', kind: 'warden', element: 'lumen', cost: 2,
    atk: 500, def: 600, text: 'Keeps the ember of the sun.',
  },
  emberHound: {
    id: 'emberHound', name: 'Ember Hound', kind: 'warden', element: 'ember', cost: 3,
    atk: 1200, def: 700, text: 'Hunts by heat.',
  },
  rimeGolem: {
    id: 'rimeGolem', name: 'Rime Golem', kind: 'warden', element: 'frost', cost: 3,
    atk: 900, def: 1400, text: 'A wall that walks.',
  },
  stormHarrier: {
    id: 'stormHarrier', name: 'Storm Harrier', kind: 'warden', element: 'gale', cost: 4,
    atk: 1600, def: 900, text: 'Rides the thunder down.',
  },
  nightmaw: {
    id: 'nightmaw', name: 'Nightmaw', kind: 'warden', element: 'umbra', cost: 4,
    atk: 1500, def: 1100, text: 'Feeds on the dark between turns.',
  },
  sunforgedColossus: {
    id: 'sunforgedColossus', name: 'Sunforged Colossus', kind: 'warden', element: 'lumen', cost: 5,
    atk: 2400, def: 1800, text: 'Two offerings wake it.',
  },

  // ---- Sigils: one-shot spells, one per turn ----
  cinderLance: {
    id: 'cinderLance', name: 'Cinder Lance', kind: 'sigil', element: 'ember', cost: 0,
    text: 'Deal 500 to the enemy duelist.',
  },
  rimeWard: {
    id: 'rimeWard', name: 'Rime Ward', kind: 'sigil', element: 'frost', cost: 0,
    text: 'Heal 400 Vitality.',
  },
  galeInsight: {
    id: 'galeInsight', name: 'Gale Insight', kind: 'sigil', element: 'gale', cost: 0,
    text: 'Draw 2 cards.',
  },
  umbraRend: {
    id: 'umbraRend', name: 'Umbra Rend', kind: 'sigil', element: 'umbra', cost: 0,
    text: 'Destroy an enemy Warden with DEF 1000 or less.',
  },
  lumenRally: {
    id: 'lumenRally', name: 'Lumen Rally', kind: 'sigil', element: 'lumen', cost: 0,
    text: 'One of your Wardens gains +400 ATK this turn.',
  },

  // ---- Wards: set face-down, answer the next attack ----
  thornWard: {
    id: 'thornWard', name: 'Thorn Ward', kind: 'ward', element: 'gale', cost: 0,
    text: 'When the enemy attacks, its controller takes 600.',
  },
  mirrorWard: {
    id: 'mirrorWard', name: 'Mirror Ward', kind: 'ward', element: 'frost', cost: 0,
    text: 'Negate that attack.',
  },
  graveWard: {
    id: 'graveWard', name: 'Grave Ward', kind: 'ward', element: 'umbra', cost: 0,
    text: 'Destroy the attacker if its ATK is 1500 or less.',
  },
};

/** The 30-card Sigil Deck both duelists shuffle: [cardId, copies]. */
export const DECK_LIST = [
  ['cinderImp', 3],
  ['frostMite', 3],
  ['galeFledgling', 2],
  ['umbraShade', 2],
  ['lumenAcolyte', 2],
  ['emberHound', 3],
  ['rimeGolem', 2],
  ['stormHarrier', 1],
  ['nightmaw', 1],
  ['sunforgedColossus', 1],
  ['cinderLance', 2],
  ['rimeWard', 1],
  ['galeInsight', 2],
  ['umbraRend', 1],
  ['lumenRally', 1],
  ['thornWard', 1],
  ['mirrorWard', 1],
  ['graveWard', 1],
];

/** Every card id in the pool, in pool order. */
export const ALL_CARD_IDS = Object.keys(CARD_POOL);

/** The element record of a card, or the neutral fallback. */
export function elementOf(cardId) {
  const card = CARD_POOL[cardId];
  return ELEMENTS[card ? card.element : 'lumen'] || ELEMENTS.lumen;
}

/** Offerings a card needs to be summoned (0 for anything that is not a Warden). */
export function offeringsFor(cardId) {
  const card = CARD_POOL[cardId];
  if (!card || card.kind !== 'warden') return 0;
  return OFFERINGS_FOR_COST[card.cost] ?? 0;
}
