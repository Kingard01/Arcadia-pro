/* ARCADIA shell — hub, progression, characters, shop, wallet (Arbitrum) */
(() => {
'use strict';

// ───────────────────────── CONFIG ─────────────────────────
// Fill the addresses after `forge script script/Deploy.s.sol` (see contracts/README.md).
// While they are empty the app runs in DEMO mode: ETH purchases are simulated locally.
const CONFIG = window.ARCADIA_CONFIG || {
  network: 'arbitrumSepolia',           // 'arbitrumOne' | 'arbitrumSepolia'
  contracts: { characters: '', shop: '', rewards: '' },
  airdropApi: ''                        // optional: GET {api}/{dropId}/{address} → { typeId, proof: [] }
};
const NETWORKS = {
  arbitrumOne:     { chainId: 42161,  hex: '0xa4b1',  name: 'Arbitrum One',     rpc: 'https://arb1.arbitrum.io/rpc',             explorer: 'https://arbiscan.io' },
  arbitrumSepolia: { chainId: 421614, hex: '0x66eee', name: 'Arbitrum Sepolia', rpc: 'https://sepolia-rollup.arbitrum.io/rpc', explorer: 'https://sepolia.arbiscan.io' }
};
const NET = NETWORKS[CONFIG.network] || NETWORKS.arbitrumSepolia;
const ABI = window.ARCADIA_ABI || { ArcadiaCharacters: [], ArcadiaShop: [], ArcadiaRewards: [] };
const LIVE = () => !!(CONFIG.contracts.characters && CONFIG.contracts.shop);

// ───────────────────────── CATALOG ─────────────────────────
// NFT characters (typeId matches the on-chain registry seeded by Deploy.s.sol)
const CHARACTERS = [
  { id: 1, name: 'Nova',   emoji: '🦊', color: '#ff7a1a', rarity: 'common',    perk: { type: 'coinBoost', value: 0.05 }, coins: 600,   eth: '0.0005' },
  { id: 2, name: 'Pixel',  emoji: '👾', color: '#8b5cff', rarity: 'common',    perk: { type: 'xpBoost',   value: 0.05 }, coins: 600,   eth: '0.0005' },
  { id: 3, name: 'Bolt',   emoji: '⚡', color: '#22e4ff', rarity: 'rare',      perk: { type: 'magnet',    value: 1 },    coins: 2500,  eth: '0.002' },
  { id: 4, name: 'Kai',    emoji: '🐙', color: '#ff2bd6', rarity: 'rare',      perk: { type: 'shield',    value: 1 },    coins: 2500,  eth: '0.002' },
  { id: 5, name: 'Luna',   emoji: '🌙', color: '#c18bff', rarity: 'epic',      perk: { type: 'xpBoost',   value: 0.2 },  coins: 8000,  eth: '0.006' },
  { id: 6, name: 'Zara',   emoji: '🐯', color: '#ffb23d', rarity: 'epic',      perk: { type: 'coinBoost', value: 0.15 }, coins: 8000,  eth: '0.006' },
  { id: 7, name: 'Rex',    emoji: '🦖', color: '#b6ff3b', rarity: 'legendary', perk: { type: 'extraLife', value: 1 },    coins: null,  eth: '0.015' },
  { id: 8, name: 'Aurora', emoji: '🦄', color: '#ffc83d', rarity: 'legendary', perk: { type: 'coinBoost', value: 0.25 }, coins: null,  eth: '0.015' }
];
// Free buddies for the Kids zone — unlocked with learning stars only. Never sold.
const BUDDIES = [
  { id: 101, name: 'Pip',    emoji: '🐣', color: '#ffd23d', rarity: 'common', perk: { type: 'none', value: 0 }, stars: 0 },
  { id: 102, name: 'Momo',   emoji: '🐼', color: '#ffffff', rarity: 'common', perk: { type: 'none', value: 0 }, stars: 30 },
  { id: 103, name: 'Ollie',  emoji: '🦉', color: '#c18bff', rarity: 'rare',   perk: { type: 'none', value: 0 }, stars: 80 },
  { id: 104, name: 'Finn',   emoji: '🐬', color: '#22e4ff', rarity: 'rare',   perk: { type: 'none', value: 0 }, stars: 150 },
  { id: 105, name: 'Sunny',  emoji: '🦁', color: '#ffb23d', rarity: 'epic',   perk: { type: 'none', value: 0 }, stars: 250 },
  { id: 106, name: 'Blaze',  emoji: '🐲', color: '#ff2b6a', rarity: 'legendary', perk: { type: 'none', value: 0 }, stars: 400 }
];
const BOOSTS = [
  { id: 1, key: 'shield',      name: 'Shield',     emoji: '🛡️', desc: 'Start your next run protected.', coins: 150, eth: '0.0002' },
  { id: 2, key: 'revive',      name: 'Revive',     emoji: '❤️', desc: 'Come back from game over once.',                         coins: 300, eth: '0.0004' },
  { id: 3, key: 'doubleCoins', name: '2× Coins',   emoji: '💰', desc: 'Doubles coins from your next round.',                    coins: 250, eth: '0.0003' },
  { id: 4, key: 'slowmo',      name: 'Slow-Mo',    emoji: '⏳', desc: 'Slower pace for a whole Sky Stack run.',                  coins: 120, eth: '0.0002' }
];
const COIN_PACKS = [
  { id: 100, name: 'Pouch',  emoji: '🪙', amount: 1000,  eth: '0.0005' },
  { id: 101, name: 'Chest',  emoji: '💰', amount: 6000,  eth: '0.0025', tag: '+20%' },
  { id: 102, name: 'Vault',  emoji: '🏦', amount: 15000, eth: '0.005',  tag: 'BEST VALUE' }
];
const RAR_COLOR = { common: '#c9c6dd', rare: '#22e4ff', epic: '#c18bff', legendary: '#ffc83d' };
const PERK_TEXT = p => ({
  coinBoost: `+${Math.round(p.value * 100)}% coins`, xpBoost: `+${Math.round(p.value * 100)}% XP`,
  extraLife: `+${p.value} extra life`, shield: 'Starts with a shield', magnet: 'Coin magnet', none: 'Learning buddy'
})[p.type] || '';
const ZONES = {
  kids:  { name: 'Kids',  icon: '🧸', age: '5–12',  blurb: 'Learn by playing' },
  teen:  { name: 'Teens', icon: '🎮', age: '13+',   blurb: 'Fast & competitive' },
  adult: { name: 'Adults', icon: '🔥', age: '18+',  blurb: 'Deep & addictive' }
};
const QUEST_POOL = {
  main: [
    { key: 'rounds', n: 3, text: 'Play 3 rounds of anything', icon: '🎮', reward: 60 },
    { key: 'rounds', n: 6, text: 'Play 6 rounds', icon: '🕹️', reward: 120 },
    { key: 'coins_earned', n: 400, text: 'Earn 400 coins', icon: '🪙', reward: 100 },
    { key: 'enemies', n: 250, text: 'Defeat 250 enemies in Horde Survivor', icon: '🗡️', reward: 150 },
    { key: 'distance', n: 2500, text: 'Dash 2,500m in Neon Dash', icon: '⚡', reward: 120 },
    { key: 'merges', n: 80, text: 'Make 80 merges in Merge Mania', icon: '🧬', reward: 100 },
    { key: 'board_wins', n: 1, text: 'Win a game of Ayo or Draughts', icon: '🫘', reward: 120 },
    { key: 'card_wins', n: 2, text: 'Win 2 rounds of Whot!', icon: '🃏', reward: 120 },
    { key: 'ludo_wins', n: 1, text: 'Win a game of Ludo', icon: '🎲', reward: 120 },
    { key: 'blocks', n: 40, text: 'Stack 40 blocks in Sky Stack', icon: '🏙️', reward: 100 },
    { key: 'tycoon_milestones', n: 3, text: 'Hit 3 Tycoon milestones', icon: '💰', reward: 120 }
  ],
  kids: [
    { key: 'correct_answers', n: 10, text: 'Get 10 answers right', icon: '✅', reward: 15 },
    { key: 'correct_answers', n: 25, text: 'Get 25 answers right', icon: '🧠', reward: 30 },
    { key: 'kids_rounds', n: 2, text: 'Finish 2 learning games', icon: '📚', reward: 15 },
    { key: 'kids_rounds', n: 4, text: 'Finish 4 learning games', icon: '🏅', reward: 30 }
  ]
};
const STREAK_REWARDS = [50, 75, 100, 150, 200, 300, 500];

// ───────────────────────── ART: characters, icons, covers ─────────────────────────
// Hand-built vector art. One art direction for the whole suite: bold ink outline (#1b1238),
// soft two-tone shading, a single warm key light from the top-left, chibi proportions.
const OL = '#3a2140';
let artSeq = 0;
const shade = (hex, amt) => {   // amt -1..1 (negative = darker)
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
};
// stroke-outlined limb / tail: ink pass then colour pass
const limb = (d, col, w = 11) => `<path d="${d}" fill="none" stroke="${OL}" stroke-width="${w + 7}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ink = (w = 4) => `stroke="${OL}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
function mkDefs(P, list) {
  return '<defs>' + list.map(([id, type, a, b, extra]) => type === 'r'
    ? `<radialGradient id="${P}${id}" cx="${extra?.cx ?? .35}" cy="${extra?.cy ?? .3}" r="${extra?.r ?? .85}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`
    : `<linearGradient id="${P}${id}" x1="0" y1="0" x2="${extra?.x2 ?? 0}" y2="${extra?.y2 ?? 1}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('') + '</defs>';
}
// Face kit
function eyes(x, y, gap, pose, o = {}) {
  const r = o.r || 10, c = o.c || OL, L = x - gap, R = x + gap;
  if (pose === 'win') return `<g fill="none" ${ink(4.5)}><path d="M${L - 9} ${y + 3}q9 -12 18 0"/><path d="M${R - 9} ${y + 3}q9 -12 18 0"/></g>`;
  if (pose === 'sad') return `<g><ellipse cx="${L}" cy="${y + 3}" rx="${r * .8}" ry="${r * .85}" fill="${c}"/><ellipse cx="${R}" cy="${y + 3}" rx="${r * .8}" ry="${r * .85}" fill="${c}"/>
    <circle cx="${L - 2}" cy="${y}" r="2.6" fill="#fff"/><circle cx="${R - 2}" cy="${y}" r="2.6" fill="#fff"/>
    <path d="M${L - 10} ${y - 10}l14 -5M${R + 10} ${y - 10}l-14 -5" ${ink(3.5)}/><path d="M${R + 6} ${y + 9}q4 8 0 11q-4 -3 0 -11z" fill="#7fd6ff" stroke="#2a6fb8" stroke-width="1.5"/></g>`;
  const big = (pose === 'happy' ? 1.08 : 1) * 1.14;
  return `<g class="aa-eyes">${[L, R].map(ex => `<ellipse cx="${ex}" cy="${y}" rx="${r * .86 * big}" ry="${r * big}" fill="${c}"/><ellipse cx="${ex}" cy="${y + r * .5 * big}" rx="${r * .6 * big}" ry="${r * .38 * big}" fill="${c === OL ? '#7a4fb8' : '#fff'}" opacity=".45"/><ellipse cx="${ex - r * .3}" cy="${y - r * .4}" rx="${r * .4}" ry="${r * .46}" fill="#fff"/><circle cx="${ex + r * .38}" cy="${y + r * .3}" r="${r * .17}" fill="#fff" opacity=".9"/>`).join('')}</g>`;
}
function mouth(x, y, pose, w = 1) {
  if (pose === 'sad') return `<path d="M${x - 8 * w} ${y + 5}q${8 * w} -8 ${16 * w} 0" fill="none" ${ink(3.5)}/>`;
  if (pose === 'happy' || pose === 'win') { const s = pose === 'win' ? 1.25 : 1;
    return `<path d="M${x - 10 * w * s} ${y - 2}q${10 * w * s} ${18 * s} ${20 * w * s} 0z" fill="#6b1838" ${ink(3.5)}/><path d="M${x - 5 * w * s} ${y + 6 * s}q${5 * w * s} -4 ${10 * w * s} 0q-${5 * w * s} 5 -${10 * w * s} 0z" fill="#ff6f91"/>`; }
  return `<path d="M${x - 7 * w} ${y}q${3.5 * w} 5 ${7 * w} 0q${3.5 * w} 5 ${7 * w} 0" fill="none" ${ink(3.5)}/>`;
}
const blush = (x, y, gap, col = '#ff7fa8') => [x - gap, x + gap].map(bx => `<ellipse cx="${bx}" cy="${y}" rx="9.5" ry="5.5" fill="${col}" opacity=".5"/><ellipse cx="${bx - 2}" cy="${y - 1.5}" rx="4" ry="2" fill="#fff" opacity=".35"/>`).join('');
const sparkles = (col = '#ffe066') => `<g class="aa-spark" fill="${col}" stroke="${OL}" stroke-width="2.5" stroke-linejoin="round"><path d="M28 46l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4z"/><path d="M170 30l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z"/><path d="M176 112l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5z"/></g>`;
// arms for humanoid chibis. sh = shoulder y; returns [behindHead, front]
function arms(pose, col, sh = 132, spread = 28, hand) {
  const hx = hand || col, Lx = 100 - spread, Rx = 100 + spread;
  const paths = {
    idle: [`M${Lx} ${sh}q-12 14 -10 30`, `M${Rx} ${sh}q12 14 10 30`],
    happy: [`M${Lx} ${sh}q-12 14 -10 30`, `M${Rx} ${sh}q18 -6 24 -34`],
    sad: [`M${Lx + 4} ${sh}q-6 16 -2 32`, `M${Rx - 4} ${sh}q6 16 2 32`],
    win: [`M${Lx} ${sh}q-20 -8 -26 -40`, `M${Rx} ${sh}q20 -8 26 -40`]
  }[pose] || [];
  const ends = { idle: [[Lx - 10, sh + 30], [Rx + 10, sh + 30]], happy: [[Lx - 10, sh + 30], [Rx + 24, sh - 34]], sad: [[Lx + 2, sh + 32], [Rx - 2, sh + 32]], win: [[Lx - 26, sh - 40], [Rx + 26, sh - 40]] }[pose];
  return paths.map((d, i) => limb(d, col, 12) + `<circle cx="${ends[i][0]}" cy="${ends[i][1]}" r="8.5" fill="${hx}" ${ink(3.5)}/>`).join('');
}
const legs = (col, shoe) => `<g><rect x="78" y="166" width="18" height="20" rx="8" fill="${col}" ${ink(3.5)}/><rect x="104" y="166" width="18" height="20" rx="8" fill="${col}" ${ink(3.5)}/>
  ${shoe ? `<path d="M74 186q0 -10 12 -10h8q4 0 4 6v4z" fill="${shoe}" ${ink(3.5)}/><path d="M126 186q0 -10 -12 -10h-8q-4 0 -4 6v4z" fill="${shoe}" ${ink(3.5)}/>` : ''}</g>`;
const torso = (fill, P, extra = '') => `<path d="M68 178c-4 -30 4 -54 32 -56c28 2 36 26 32 56z" fill="${fill}" ${ink()}/>${extra}`;
const gloss = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".22"/>`;

// Each character: (P, pose) => markup on a 200×200 board, ground line ~y188
const CHAR_ART = {
  // Nova: fox scout, aviator goggles, teal scarf, huge white-tipped tail
  1: (P, pose) => { const o = '#ff7a1a';
    return mkDefs(P, [['f', 'r', '#ffb36b', '#e85a0c'], ['t', 'l', '#ff9a45', '#d9520a']]) +
    `<path d="M118 168c34 8 70 -18 62 -62c-2 -10 -10 -16 -18 -12c4 30 -14 46 -42 52z" fill="url(#${P}t)" ${ink()}/><path d="M180 106c-2 -10 -10 -16 -18 -12c1 8 2 14 0 20c8 2 16 -2 18 -8z" fill="#fff4e6" ${ink(3)}/>` +
    legs('#5a2a14', '#2b1838') + torso(`url(#${P}f)`, P, `<ellipse cx="100" cy="156" rx="16" ry="18" fill="#fff4e6"/>`) + arms(pose, o, 134, 27, '#5a2a14') +
    `<path d="M56 66l-8 -50 42 26z" fill="${o}" ${ink()}/><path d="M144 66l8 -50 -42 26z" fill="${o}" ${ink()}/><path d="M60 56l-4 -26 22 14z" fill="#3a1a24"/><path d="M140 56l4 -26 -22 14z" fill="#3a1a24"/>
    <circle cx="100" cy="84" r="48" fill="url(#${P}f)" ${ink()}/>
    <path d="M54 92c10 34 82 34 92 0c-12 8 -30 6 -46 18c-16 -12 -34 -10 -46 -18z" fill="#fff4e6"/>
    <path d="M56 48c20 -10 68 -10 88 0" stroke="#3b2a4a" stroke-width="7" fill="none"/><circle cx="82" cy="47" r="11" fill="#7fe8ff" ${ink(3.5)}/><circle cx="118" cy="47" r="11" fill="#7fe8ff" ${ink(3.5)}/><path d="M77 43l5 -4M113 43l5 -4" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
    <path d="M70 128c18 10 42 10 60 0l2 10c-20 10 -44 10 -64 0z" fill="#17c3b2" ${ink(3.5)}/><path d="M118 134l12 24 -14 -2 -6 -18z" fill="#12a597" ${ink(3)}/>` +
    eyes(100, 88, 19, pose) + `<path d="M95 101h10l-5 6z" fill="${OL}" ${ink(2.5)}/>` + mouth(100, 111, pose, .8) + blush(100, 104, 31);
  },
  // Pixel: boxy robo-alien with a CRT visor face and an antenna orb
  2: (P, pose) => { const v = '#8b5cff', on = '#6ff7ff';
    const px = (x, y) => `<rect x="${x}" y="${y}" width="6" height="6" fill="${on}"/>`;
    const eyeP = { idle: [[-26, -6], [-26, 0], [-20, -6], [-20, 0], [20, -6], [20, 0], [26, -6], [26, 0]], happy: [[-32, 0], [-26, -6], [-20, -6], [-14, 0], [14, 0], [20, -6], [26, -6], [32, 0]], sad: [[-32, -6], [-26, -6], [-20, 0], [-14, 6], [14, 6], [20, 0], [26, -6], [32, -6]], win: [[-26, -6], [-32, 0], [-26, 0], [-20, 0], [-26, 6], [26, -6], [20, 0], [26, 0], [32, 0], [26, 6]] }[pose];
    const mouthP = pose === 'sad' ? [[-9, 14], [-3, 10], [3, 10], [9, 14]] : pose === 'idle' ? [[-6, 12], [0, 12], [6, 12]] : [[-12, 10], [-6, 16], [0, 16], [6, 16], [12, 10]];
    return mkDefs(P, [['h', 'l', '#a98bff', '#6a3fe0'], ['s', 'l', '#1a0f3d', '#0b0626']]) +
    legs('#6a6f8f', '#3a2f6b') + torso(`url(#${P}h)`, P, `<rect x="86" y="140" width="28" height="20" rx="6" fill="#120a2e" ${ink(3)}/><circle cx="100" cy="150" r="5" fill="${on}" class="aa-pulse"/>`) + arms(pose, '#9e86ff', 134, 27, '#6a6f8f') +
    `<path d="M100 36v-18" ${ink(5)}/><circle class="aa-pulse" cx="100" cy="15" r="8" fill="${on}" ${ink(3.5)}/>
    <circle cx="48" cy="80" r="9" fill="#6a6f8f" ${ink(3.5)}/><circle cx="152" cy="80" r="9" fill="#6a6f8f" ${ink(3.5)}/>
    <rect x="50" y="34" width="100" height="94" rx="28" fill="url(#${P}h)" ${ink()}/>${gloss(78, 46, 18, 6)}
    <rect x="60" y="50" width="80" height="58" rx="18" fill="url(#${P}s)" ${ink(3.5)}/><rect x="64" y="54" width="72" height="50" rx="15" fill="${on}" opacity=".08"/>
    <g transform="translate(97 74)"><g class="aa-eyes">${eyeP.map(([x, y]) => px(x, y)).join('')}</g><rect x="-42" y="8" width="12" height="5" rx="2.5" fill="#ff7fa8" opacity=".7"/><rect x="36" y="8" width="12" height="5" rx="2.5" fill="#ff7fa8" opacity=".7"/></g><g transform="translate(97 74)">${mouthP.map(([x, y]) => px(x, y)).join('')}</g>
    <path d="M66 58q6 -4 12 -4" stroke="#fff" stroke-width="3" opacity=".5" stroke-linecap="round"/>`;
  },
  // Bolt: storm-kid courier — lightning hair, studio headphones, bolt hoodie
  3: (P, pose) => { const c = '#22e4ff', skin = '#c9875c';
    return mkDefs(P, [['hd', 'l', '#2fb8ff', '#1b4fd1'], ['hr', 'l', '#b8fbff', '#22c4ff'], ['sk', 'r', '#e0a57a', '#b0703f']]) +
    legs('#1d2b5c', '#ffffff') + torso(`url(#${P}hd)`, P, `<path d="M104 136l-14 20h10l-6 16 16 -22h-10l6 -14z" fill="#ffe066" ${ink(2.5)}/>`) + arms(pose, '#2a8cff', 134, 27, skin) +
    `<path d="M50 84l-6 -30 16 8 2 -26 16 14 10 -30 12 24 14 -26 6 30 18 -14 -2 28 18 -6 -10 28z" fill="url(#${P}hr)" ${ink()}/>
    <circle cx="100" cy="88" r="44" fill="url(#${P}sk)" ${ink()}/>
    <path d="M58 72l10 -14 6 12 10 -16 8 14 10 -18 8 16 10 -14 6 14 12 -6 0 14c-30 -12 -60 -12 -80 0z" fill="url(#${P}hr)" ${ink(3.5)}/>
    <path d="M52 86c0 -44 96 -44 96 0" fill="none" stroke="#1d2b5c" stroke-width="8"/><rect x="42" y="78" width="18" height="30" rx="8" fill="#1d2b5c" ${ink(3.5)}/><rect x="140" y="78" width="18" height="30" rx="8" fill="#1d2b5c" ${ink(3.5)}/><rect x="47" y="85" width="6" height="16" rx="3" fill="${c}"/><rect x="147" y="85" width="6" height="16" rx="3" fill="${c}"/>` +
    eyes(100, 92, 17, pose, { r: 9 }) + mouth(100, 112, pose, .8) + blush(100, 106, 27, '#ff7a6b');
  },
  // Kai: octopus deckhand in a captain's cap, six curling arms
  4: (P, pose) => { const k = '#ff2bd6';
    const ten = pose === 'win' ? ['M66 136q-30 -14 -30 -50', 'M134 136q30 -14 30 -50'] : pose === 'happy' ? ['M66 140q-26 10 -28 34', 'M134 136q30 -10 30 -44'] : ['M66 140q-26 10 -28 34', 'M134 140q26 10 28 34'];
    return mkDefs(P, [['b', 'r', '#ff8be6', '#d0139f']]) +
    ten.map(d => limb(d, '#e21cb8', 14)).join('') +
    ['M78 150q-10 22 -24 32', 'M92 152q-2 24 -12 34', 'M108 152q2 24 12 34', 'M122 150q10 22 24 32'].map(d => limb(d, '#e21cb8', 14)).join('') +
    `<g fill="#ffc6f2" opacity=".9"><circle cx="58" cy="178" r="3"/><circle cx="82" cy="180" r="3"/><circle cx="118" cy="180" r="3"/><circle cx="142" cy="178" r="3"/></g>
    <path d="M46 128c-10 -60 20 -96 54 -96s64 36 54 96c-10 20 -98 20 -108 0z" fill="url(#${P}b)" ${ink()}/>${gloss(76, 56, 16, 9)}
    <circle cx="62" cy="108" r="4" fill="#ffc6f2"/><circle cx="140" cy="104" r="5" fill="#ffc6f2"/><circle cx="132" cy="118" r="3" fill="#ffc6f2"/>
    <path d="M58 46c10 -26 74 -26 84 0l6 8h-96z" fill="#1d2b5c" ${ink(3.5)}/><path d="M52 54h96" ${ink(5)}/><path d="M52 52h96v6c-30 6 -66 6 -96 0z" fill="#f4f1ff" ${ink(3)}/><circle cx="100" cy="38" r="6" fill="#ffd24a" ${ink(2.5)}/>` +
    eyes(100, 88, 20, pose, { r: 11 }) + mouth(100, 110, pose) + blush(100, 102, 33, '#ff4fa0');
  },
  // Luna: moon witch — crescent hat, long night-violet hair, star staff
  5: (P, pose) => { const skin = '#ffe2d2';
    const staffUp = pose === 'win' || pose === 'happy';
    return mkDefs(P, [['hr', 'l', '#5b3aa8', '#2a1660'], ['dr', 'l', '#c18bff', '#7b45e0'], ['ht', 'l', '#4a2b9a', '#22104f']]) +
    `<path d="M56 90c-8 40 -4 70 10 86h68c14 -16 18 -46 10 -86z" fill="url(#${P}hr)" ${ink()}/>` +
    legs('#2a1660', '#1b1238') + `<path d="M64 178l10 -54h52l10 54z" fill="url(#${P}dr)" ${ink()}/><g fill="#ffe9a8"><circle cx="86" cy="160" r="2.5"/><circle cx="112" cy="148" r="2"/><circle cx="104" cy="168" r="2.5"/></g>` +
    (staffUp ? `<path d="M150 186l12 -122" ${ink(9)}/><path d="M150 186l12 -122" stroke="#a7742f" stroke-width="5"/><path d="M158 46a14 14 0 1 0 14 18a11 11 0 1 1 -14 -18z" fill="#ffd24a" ${ink(3)}/>`
      : `<path d="M150 186v-112" ${ink(9)}/><path d="M150 186v-112" stroke="#a7742f" stroke-width="5"/><path d="M146 56a14 14 0 1 0 14 18a11 11 0 1 1 -14 -18z" fill="#ffd24a" ${ink(3)}/>`) +
    arms(pose, '#9a62f0', 134, 26, skin) +
    `<circle cx="100" cy="92" r="42" fill="${skin}" ${ink()}/>
    <path d="M58 90c0 -30 18 -42 42 -42s42 12 42 42c-12 -6 -18 -18 -20 -26c-10 10 -30 14 -44 12c-6 6 -12 10 -20 14z" fill="url(#${P}hr)" ${ink(3.5)}/>
    <path d="M40 62q60 -22 120 0q-10 10 -60 10t-60 -10z" fill="url(#${P}ht)" ${ink()}/><path d="M66 60c6 -24 18 -46 44 -54c-4 12 4 18 16 22c-8 4 -12 14 -12 30z" fill="url(#${P}ht)" ${ink()}/>
    <path d="M70 58q30 8 50 0" stroke="#ffd24a" stroke-width="5" fill="none"/><path d="M96 34a8 8 0 1 0 8 10a6 6 0 1 1 -8 -10z" fill="#ffd24a"/>` +
    eyes(100, 98, 16, pose, { r: 9, c: '#2a1660' }) + mouth(100, 116, pose, .7) + blush(100, 110, 26);
  },
  // Zara: tiger brawler — red headband with flowing tails, white gi, black belt
  6: (P, pose) => { const t = '#ffa630';
    const stripes = `<g fill="${OL}"><path d="M92 40q8 10 16 0q-4 14 -8 18q-4 -4 -8 -18z"/><path d="M60 78l14 4 -14 4z"/><path d="M60 92l12 2 -12 4z"/><path d="M140 78l-14 4 14 4z"/><path d="M140 92l-12 2 12 4z"/></g>`;
    return mkDefs(P, [['f', 'r', '#ffc46b', '#e8800a'], ['t', 'l', '#ffb245', '#d97706']]) +
    `<path d="M66 168c-30 6 -50 -10 -46 -36" fill="none" stroke="${OL}" stroke-width="18" stroke-linecap="round"/><path d="M66 168c-30 6 -50 -10 -46 -36" fill="none" stroke="${t}" stroke-width="11" stroke-linecap="round" stroke-dasharray="10 7"/>` +
    legs('#f4f1ff', '#1b1238') + torso('#f8f6ff', P, `<path d="M100 124l-16 30M100 124l16 30" ${ink(3)}/><rect x="70" y="152" width="60" height="9" fill="#1b1238"/><path d="M110 160l6 16 6 -2 -4 -14z" fill="#1b1238"/>`) + arms(pose, `url(#${P}t)`, 134, 27, '#ffe9cf') +
    `<circle cx="62" cy="50" r="14" fill="${t}" ${ink()}/><circle cx="138" cy="50" r="14" fill="${t}" ${ink()}/><circle cx="62" cy="50" r="6" fill="#3a1a24"/><circle cx="138" cy="50" r="6" fill="#3a1a24"/>
    <circle cx="100" cy="86" r="48" fill="url(#${P}f)" ${ink()}/>${stripes}
    <path d="M70 104c10 24 50 24 60 0c-10 -8 -50 -8 -60 0z" fill="#fff4e6"/>
    <path d="M54 62q46 -18 92 0v10q-46 -16 -92 0z" fill="#ff3b5c" ${ink(3.5)}/><path d="M146 66q16 -2 26 12q-14 -2 -20 4M146 70q12 10 14 26q-10 -10 -16 -10" fill="#ff3b5c" ${ink(3)}/>` +
    eyes(100, 88, 19, pose, { r: 10, c: '#3a2a10' }) + `<path d="M95 101h10l-5 6z" fill="#ff7a9a" ${ink(2.5)}/>` + mouth(100, 112, pose, .8);
  },
  // Rex: legendary T-rex with back plates, gold-trim shades pushed up and a huge grin
  7: (P, pose) => { const g = '#7ee04a';
    const open = pose !== 'sad' && pose !== 'idle';
    return mkDefs(P, [['b', 'r', '#b6ff3b', '#3fa52a'], ['s', 'l', '#ffe066', '#ff9f1a']]) +
    `<path d="M78 160c-30 8 -56 4 -66 -12c18 6 38 2 56 -14z" fill="url(#${P}b)" ${ink()}/>` +
    `<g fill="url(#${P}s)" ${ink(3)}><path d="M40 92l-12 -8 14 -6z"/><path d="M48 66l-12 -14 18 -2z"/><path d="M66 46l-6 -18 16 6z"/><path d="M90 36l4 -18 10 14z"/></g>` +
    legs('#4fb02a', null) + `<path d="M72 186q2 -6 10 -6h14v6zM104 186v-6h14q8 0 10 6z" fill="#fff4e6" ${ink(2.5)}/>` +
    torso(`url(#${P}b)`, P, `<path d="M84 136c4 30 28 30 32 0z" fill="#fff0b3" ${ink(3)}/><path d="M88 146h24M90 156h20" stroke="#e3c66a" stroke-width="2.5"/>`) +
    (pose === 'win' ? limb('M78 136q-12 -6 -14 -22', g, 9) + limb('M122 136q12 -6 14 -22', g, 9) : limb('M78 136q-10 4 -10 14', g, 9) + limb('M122 136q10 4 10 14', g, 9)) +
    `<path d="M46 96c-4 -40 26 -62 60 -62c40 0 56 26 52 56c-2 20 -14 34 -34 38h-50c-18 -4 -26 -16 -28 -32z" fill="url(#${P}b)" ${ink()}/>${gloss(80, 50, 20, 8)}
    <g fill="#3fa52a" opacity=".6"><circle cx="128" cy="58" r="4"/><circle cx="140" cy="68" r="3"/><circle cx="62" cy="62" r="3"/></g>
    <path d="M62 44q40 -12 78 0" stroke="#1b1238" stroke-width="5" fill="none"/><rect x="66" y="36" width="30" height="16" rx="7" fill="#1b1238" stroke="#ffd24a" stroke-width="2.5"/><rect x="106" y="36" width="30" height="16" rx="7" fill="#1b1238" stroke="#ffd24a" stroke-width="2.5"/>` +
    eyes(100, 74, 22, pose, { r: 9 }) +
    (open ? `<path d="M62 96q38 ${pose === 'win' ? 34 : 26} 76 0z" fill="#6b1838" ${ink(3.5)}/><path d="M66 97l5 7 5 -6 5 7 5 -7 5 7 5 -7 5 7 5 -7 5 7 5 -7 5 7 5 -7 4 6z" fill="#fff"/><path d="M84 112q16 6 32 0q-16 -8 -32 0z" fill="#ff6f91"/>`
      : `<path d="M64 98q36 ${pose === 'sad' ? 2 : 14} 72 0" fill="none" ${ink(3.5)}/><path d="M78 101l4 6 4 -5M116 101l4 6 4 -5" fill="#fff" stroke="${OL}" stroke-width="2"/>`) +
    `<circle cx="88" cy="88" r="2" fill="${OL}"/><circle cx="112" cy="88" r="2" fill="${OL}"/>`;
  },
  // Aurora: legendary unicorn — aurora mane, gold spiral horn, feathered wings
  8: (P, pose) => {
    return mkDefs(P, [['b', 'r', '#ffffff', '#e2dcff'], ['m', 'l', '#ff8bd8', '#5ad8ff', { x2: 1, y2: 1 }], ['h', 'l', '#fff3b0', '#e8a91c'], ['w', 'l', '#ffffff', '#ffe08a']]) +
    `<g class="aa-wing"><path d="M70 140c-36 -2 -56 -26 -58 -54c16 10 30 10 40 6c-6 10 0 22 12 26c-4 8 0 16 6 22z" fill="url(#${P}w)" ${ink()}/><path d="M130 140c36 -2 56 -26 58 -54c-16 10 -30 10 -40 6c6 10 0 22 -12 26c4 8 0 16 -6 22z" fill="url(#${P}w)" ${ink()}/></g>` +
    legs('#f4f1ff', null) + `<path d="M76 186v-6h22v6zM102 186v-6h22v6z" fill="#ffc83d" ${ink(2.5)}/>` +
    torso(`url(#${P}b)`, P) + arms(pose, '#efeaff', 134, 27, '#ffc83d') +
    `<path d="M132 52c26 10 34 40 24 70c-4 12 -12 20 -20 22c6 -18 4 -36 -6 -50z" fill="url(#${P}m)" ${ink()}/>
    <path d="M60 62l-6 -26 26 14z" fill="#f4f1ff" ${ink()}/><path d="M140 62l6 -26 -26 14z" fill="#f4f1ff" ${ink()}/>
    <circle cx="100" cy="88" r="46" fill="url(#${P}b)" ${ink()}/>
    <path d="M90 48l10 -44 10 44z" fill="url(#${P}h)" ${ink(3.5)}/><path d="M93 38l14 -4M95 28l10 -3M97 18l6 -2" stroke="#c9850f" stroke-width="2.5"/>
    <path d="M64 70c6 -26 40 -34 58 -20c-8 0 -14 6 -14 12c-10 -6 -20 -4 -26 4c-6 -2 -12 0 -18 4z" fill="url(#${P}m)" ${ink(3.5)}/>` +
    eyes(100, 92, 19, pose, { r: 10, c: '#3a1f7a' }) + `<path d="M76 84l-6 -4M124 84l6 -4" ${ink(2.5)}/>` + mouth(100, 114, pose, .8) + blush(100, 106, 30, '#ff8bd8');
  },
  // ── Kids buddies ──
  101: (P, pose) => { // Pip: chick in its eggshell
    const wing = pose === 'win' ? ['M58 120q-20 -10 -22 -32', 'M142 120q20 -10 22 -32'] : pose === 'happy' ? ['M58 124q-16 4 -18 18', 'M142 120q20 -8 22 -30'] : ['M58 124q-16 4 -18 18', 'M142 124q16 4 18 18'];
    return mkDefs(P, [['b', 'r', '#fff3a0', '#ffc21f']]) + wing.map(d => limb(d, '#ffd23d', 14)).join('') +
    `<path d="M100 18q4 -12 14 -10q-8 4 -6 14M100 20q-6 -12 -16 -8q8 2 8 12" fill="#ffd23d" ${ink(3)}/>
    <ellipse cx="100" cy="104" rx="58" ry="66" fill="url(#${P}b)" ${ink()}/>${gloss(78, 64, 16, 10)}
    <path d="M44 132l12 -10 12 12 12 -12 12 12 12 -12 12 12 12 -12 12 12 12 -10c0 30 -26 54 -58 54s-58 -22 -58 -56z" fill="#fffaf0" ${ink()}/><path d="M60 160q10 4 16 0" stroke="#e8dcc8" stroke-width="3" fill="none"/>` +
    eyes(100, 92, 20, pose, { r: 10 }) + `<path d="M90 106h20l-10 12z" fill="#ff9a1f" ${ink(3)}/>` + (pose === 'sad' ? '' : pose === 'idle' ? '' : `<path d="M92 112h16l-8 8z" fill="#6b1838" ${ink(2)}/>`) + blush(100, 108, 34);
  },
  102: (P, pose) => { // Momo: panda with bamboo
    return mkDefs(P, [['w', 'r', '#ffffff', '#dcd8ea']]) + legs('#2b2440', null) + torso(`url(#${P}w)`, P) +
    `<path d="M150 186l-8 -108" ${ink(10)}/><path d="M150 186l-8 -108" stroke="#7bd35a" stroke-width="6"/><path d="M148 150h-10M145 116h-9" stroke="${OL}" stroke-width="3"/><path d="M144 92q14 -10 22 -4q-12 2 -20 10z" fill="#7bd35a" ${ink(2.5)}/>` +
    arms(pose, '#2b2440', 134, 27, '#2b2440') +
    `<circle cx="58" cy="50" r="16" fill="#2b2440" ${ink()}/><circle cx="142" cy="50" r="16" fill="#2b2440" ${ink()}/>
    <circle cx="100" cy="88" r="48" fill="url(#${P}w)" ${ink()}/>
    <ellipse cx="80" cy="90" rx="14" ry="17" transform="rotate(25 80 90)" fill="#2b2440"/><ellipse cx="120" cy="90" rx="14" ry="17" transform="rotate(-25 120 90)" fill="#2b2440"/>` +
    eyes(100, 90, 20, pose, { r: 7.5, c: '#fff' }).replace(/fill="#fff"\/><circle cx="[\d.]+" cy="[\d.]+" r="[\d.]+" fill="#fff" opacity=".85"\/>/g, m => m.replace(/fill="#fff"/g, `fill="${OL}"`)) +
    `<ellipse cx="100" cy="106" rx="7" ry="5" fill="${OL}"/>` + mouth(100, 114, pose, .7) + blush(100, 112, 32);
  },
  103: (P, pose) => { // Ollie: owl professor with mortarboard
    const w = pose === 'win' ? ['M56 120q-20 -14 -18 -40', 'M144 120q20 -14 18 -40'] : ['M54 118q-10 20 -2 42', 'M146 118q10 20 2 42'];
    return mkDefs(P, [['b', 'r', '#d6b3ff', '#7d4fd6']]) + w.map(d => limb(d, '#9c6bf0', 16)).join('') +
    `<path d="M80 184l6 -10 6 10M108 184l6 -10 6 10" fill="none" stroke="#ff9a1f" stroke-width="5" stroke-linecap="round"/>
    <path d="M50 70l-4 -30 24 18zM150 70l4 -30 -24 18z" fill="#7d4fd6" ${ink()}/>
    <ellipse cx="100" cy="108" rx="56" ry="70" fill="url(#${P}b)" ${ink()}/><ellipse cx="100" cy="142" rx="30" ry="32" fill="#efe4ff"/>
    <path d="M86 132q6 6 12 0M102 132q6 6 12 0M92 148q6 6 12 0M108 148q4 4 8 0" stroke="#c3a8f0" stroke-width="3" fill="none"/>
    <circle cx="78" cy="92" r="20" fill="#fff" ${ink(3.5)}/><circle cx="122" cy="92" r="20" fill="#fff" ${ink(3.5)}/>` +
    eyes(100, 92, 22, pose, { r: 11 }) + `<path d="M92 108h16l-8 14z" fill="#ff9a1f" ${ink(3)}/>` +
    `<path d="M58 44l42 -18 42 18 -42 16z" fill="#2b2440" ${ink(3.5)}/><path d="M74 50v12q26 10 52 0v-12" fill="#2b2440" ${ink(3)}/><path d="M142 44v22" stroke="#ffd24a" stroke-width="3"/><circle cx="142" cy="68" r="4" fill="#ffd24a"/>`;
  },
  104: (P, pose) => { // Finn: dolphin with a swim ring
    const fl = pose === 'win' ? ['M68 124q-22 -8 -28 -30', 'M132 124q22 -8 28 -30'] : ['M68 128q-20 4 -26 18', 'M132 128q20 4 26 18'];
    return mkDefs(P, [['b', 'l', '#6fe6ff', '#1b8fd6']]) +
    `<path d="M118 172q30 10 48 -8q-14 -2 -18 -12q-10 12 -30 12z" fill="#1b8fd6" ${ink()}/>` +
    `<path d="M60 176c-8 -50 0 -112 40 -140c8 -6 20 -6 26 2c22 30 22 90 14 138z" fill="url(#${P}b)" ${ink()}/><path d="M80 176c-2 -36 6 -70 30 -88c10 20 16 58 14 88z" fill="#dff9ff"/>
    <path d="M112 46q26 -26 40 -14q-18 6 -24 22z" fill="#1b8fd6" ${ink(3.5)}/>` +
    fl.map(d => limb(d, '#2fb5ec', 14)).join('') +
    `<ellipse cx="100" cy="152" rx="52" ry="16" fill="none" stroke="${OL}" stroke-width="20"/><ellipse cx="100" cy="152" rx="52" ry="16" fill="none" stroke="#ff4d6d" stroke-width="13"/><path d="M52 150a52 16 0 0 0 22 13M126 163a52 16 0 0 0 22 -13" fill="none" stroke="#fff" stroke-width="13"/>
    <path d="M132 92q20 2 22 12q-12 6 -24 2z" fill="#6fe6ff" ${ink(3.5)}/>` +
    eyes(108, 82, 16, pose, { r: 8.5 }) + mouth(112, 104, pose, .7) + blush(108, 96, 24);
  },
  105: (P, pose) => { // Sunny: lion with a sunflower mane
    const petals = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2; return `<circle cx="${100 + Math.cos(a) * 52}" cy="${86 + Math.sin(a) * 52}" r="18"/>`; }).join('');
    return mkDefs(P, [['f', 'r', '#ffe08a', '#f0a21c'], ['m', 'r', '#ff9f43', '#d9480f']]) +
    `<path d="M128 170c30 6 46 -14 40 -34" ${ink(9)} fill="none"/><path d="M128 170c30 6 46 -14 40 -34" stroke="#f0a21c" stroke-width="5" fill="none"/><circle cx="168" cy="132" r="9" fill="#d9480f" ${ink(3)}/>` +
    legs('#f0a21c', null) + torso(`url(#${P}f)`, P, `<ellipse cx="100" cy="158" rx="16" ry="16" fill="#fff4d6"/>`) + arms(pose, '#f6b73c', 136, 27, '#ffe08a') +
    `<g fill="url(#${P}m)" ${ink(3.5)}>${petals}</g><circle cx="66" cy="50" r="10" fill="#f0a21c" ${ink(3)}/><circle cx="134" cy="50" r="10" fill="#f0a21c" ${ink(3)}/>
    <circle cx="100" cy="86" r="44" fill="url(#${P}f)" ${ink()}/><ellipse cx="100" cy="106" rx="22" ry="15" fill="#fff4d6"/>` +
    eyes(100, 82, 17, pose, { r: 9, c: '#4a2a10' }) + `<path d="M93 96h14l-7 7z" fill="#6b2a1a" ${ink(2.5)}/>` + mouth(100, 110, pose, .7) + blush(100, 100, 28);
  },
  106: (P, pose) => { // Blaze: baby dragon, bat wings, horn nubs, belly plates
    return mkDefs(P, [['b', 'r', '#ff7a8a', '#d1123f'], ['w', 'l', '#ff9f43', '#e8590c']]) +
    `<g class="aa-wing"><path d="M70 128c-34 -4 -54 -34 -50 -66c10 12 18 12 24 8c0 12 8 18 16 18c-2 12 2 26 10 40z" fill="url(#${P}w)" ${ink()}/><path d="M130 128c34 -4 54 -34 50 -66c-10 12 -18 12 -24 8c0 12 -8 18 -16 18c2 12 -2 26 -10 40z" fill="url(#${P}w)" ${ink()}/></g>` +
    `<path d="M120 172c34 4 50 -10 48 -30" ${ink(10)} fill="none"/><path d="M120 172c34 4 50 -10 48 -30" stroke="#e8264f" stroke-width="6" fill="none"/><path d="M160 140l8 -14 10 12z" fill="#ff9f43" ${ink(3)}/>` +
    legs('#e8264f', null) + torso(`url(#${P}b)`, P, `<path d="M86 134c-2 24 2 38 14 42c12 -4 16 -18 14 -42z" fill="#ffd27a" ${ink(3)}/><path d="M88 146h24M88 158h24" stroke="#e0a84a" stroke-width="2.5"/>`) + arms(pose, '#ef2f58', 134, 27, '#ef2f58') +
    `<path d="M70 54l-8 -26 22 14zM130 54l8 -26 -22 14z" fill="#fff0c8" ${ink(3.5)}/>
    <circle cx="100" cy="88" r="46" fill="url(#${P}b)" ${ink()}/>${gloss(80, 58, 14, 8)}
    <ellipse cx="100" cy="108" rx="24" ry="14" fill="#ff9aa8"/><circle cx="92" cy="104" r="2.5" fill="${OL}"/><circle cx="108" cy="104" r="2.5" fill="${OL}"/>` +
    eyes(100, 84, 19, pose, { r: 10 }) + mouth(100, 116, pose, .7) +
    (pose === 'win' ? `<path class="aa-flame" d="M100 132q-10 10 0 24q10 -14 0 -24z" fill="#ffd24a"/>` : '');
  }
};
const RARITY_FRAME = { common: ['#d8d4ee', '#7c7898'], rare: ['#7ff3ff', '#1597d6'], epic: ['#e2c2ff', '#8b46f0'], legendary: ['#ffe9a3', '#e09a12'] };
function charSVG(id, opt = {}) {
  const c = typeof charById === 'function' ? charById(+id) : null;
  const draw = CHAR_ART[+id] || CHAR_ART[1];
  const size = opt.size || 128, pose = ['idle', 'happy', 'sad', 'win'].includes(opt.pose) ? opt.pose : 'idle';
  const P = 'aa' + (++artSeq) + '_';
  const col = (c && c.color) || '#8b5cff', [f1, f2] = RARITY_FRAME[(c && c.rarity) || 'common'];
  const bg = opt.bg ? `<defs><radialGradient id="${P}bg" cx=".5" cy=".38" r=".75"><stop offset="0" stop-color="${shade(col, -.35)}"/><stop offset="1" stop-color="#0d0a24"/></radialGradient><linearGradient id="${P}fr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${f1}"/><stop offset="1" stop-color="${f2}"/></linearGradient></defs>
    <rect x="4" y="4" width="192" height="192" rx="34" fill="url(#${P}bg)" stroke="url(#${P}fr)" stroke-width="6"/>
    <g opacity=".16" fill="${f1}">${Array.from({ length: 12 }, (_, i) => `<path d="M100 92L${100 + Math.cos(i * .5236) * 150} ${92 + Math.sin(i * .5236) * 150}L${100 + Math.cos(i * .5236 + .2) * 150} ${92 + Math.sin(i * .5236 + .2) * 150}z"/>`).join('')}</g>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="${size}" height="${size}" class="aa aa-${pose}" role="img" aria-label="${c ? esc(c.name) : 'character'}">${bg}
    <ellipse cx="100" cy="189" rx="46" ry="7" fill="#000" opacity=".28"/><g class="aa-body">${draw(P, pose)}${pose === 'win' ? sparkles() : ''}</g></svg>`;
}
const artImgCache = {};
const ArcadiaArt = {
  ids: [],
  svg: (charId, opt = {}) => charSVG(charId, opt),
  image(charId, size = 128, pose = 'idle') {
    const k = `${charId}|${size}|${pose}`;
    if (artImgCache[k]) return artImgCache[k];
    const img = new Image(size, size);
    img.decoding = 'async';
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(charSVG(charId, { size, pose }));
    return (artImgCache[k] = img);
  }
};

// ── UI icon set (24×24, 2px strokes, round caps) ──
const IC = {
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
  chars: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  shop: '<path d="M5 8h14l-1.2 11.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  quests: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  me: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="10.5" r="2.8"/><path d="M7.5 18c1-2.3 2.6-3.4 4.5-3.4s3.5 1.1 4.5 3.4"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 9.5h17"/><circle cx="16.5" cy="14" r="1.2" fill="currentColor"/><path d="M6 6l9-2.5 1.2 2.5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3M12 13v3M9 20h6M10 16h4v4h-4z"/>',
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.8 3.1-5.6 3.7-9.3 2.3 1.4 3.4 3.3 3.6 5.1 1-.7 1.6-1.9 1.7-3.2 2.4 2 4 4.6 4 7.4 0 3.6-2.6 6.2-6.5 6.2z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1.5S10 9 12 9zm0 0c2-4 6-4 6-1.5S14 9 12 9z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chevron: '<path d="M9 5l7 7-7 7"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  shield: '<path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.8-3.3 3-5 5.5-5s4.7 1.7 5.5 5"/><circle cx="16.5" cy="9.5" r="2.6"/><path d="M16.5 14c2 0 3.6 1.4 4.2 4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="17.5" cy="6" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="M8.3 10.8l7-3.6M8.3 13.2l7 3.6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4L11.5 6"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0L5 12.6A4.5 4.5 0 0 0 11.4 19l1.1-1"/>',
  sparkle: '<path d="M12 3l2.2 6.3L20.5 12l-6.3 2.2L12 20.5l-2.2-6.3L3.5 12l6.3-2.7z"/>',
  parachute: '<path d="M3 11a9 7 0 0 1 18 0zM3 11l9 7 9-7M9 11l3 7 3-7"/><rect x="10" y="18" width="4" height="3" rx="1"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.5 3.9 5.5 3.9 9s-1.3 6.5-3.9 9c-2.6-2.5-3.9-5.5-3.9-9s1.3-6.5 3.9-9z"/>',
  kid: '<circle cx="12" cy="7" r="3.5"/><path d="M6 21v-5a6 6 0 0 1 12 0v5"/><path d="M9.5 6.5h0M14.5 6.5h0"/>'
};
const icon = (n, s = 20, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
// filled currency / token marks
const coinSVG = (s = 18) => `<svg class="cur-ic" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#b9780d"/><circle cx="12" cy="11" r="10" fill="#ffd34d"/><circle cx="12" cy="11" r="7" fill="#f2b21c" stroke="#ffe88f" stroke-width="1.2"/><path d="M12 6.5l3.4 7.5h-1.9l-.6-1.5h-1.8l-.6 1.5H8.6zM11.6 11h.8L12 9.8z" fill="#fff2b8"/></svg>`;
const starSVG = (s = 18) => `<svg class="cur-ic" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.2 1.3-6.6L2.5 9.3l6.6-.8z" fill="#ffc83d" stroke="#b9780d" stroke-width="1.4" stroke-linejoin="round"/><path d="M9.5 8.5l1.5-3" stroke="#fff6c8" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const arbSVG = (s = 18) => `<svg class="cur-ic" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path d="M12 1.8l8.8 5.1v10.2L12 22.2l-8.8-5.1V6.9z" fill="#1c2c4f" stroke="#2d9cff" stroke-width="1.4"/><path d="M12.6 6.5l4.6 10.4h-2.2L12 10.2 9 16.9H6.8l4.6-10.4z" fill="#fff"/><path d="M14.4 13l1.2 3.9" stroke="#2d9cff" stroke-width="1.6"/></svg>`;
const ethMark = (s = 14) => `<svg class="cur-ic" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path d="M12 2l6 10-6 3.6L6 12z" fill="currentColor" opacity=".9"/><path d="M12 16.8l6-3.6-6 8.8-6-8.8z" fill="currentColor" opacity=".6"/></svg>`;

// ── Boost & pack item art (64×64) ──
const ITEM_ART = {
  shield: `<path d="M32 6l20 8v14c0 14-9 24-20 30C21 52 12 42 12 28V14z" fill="#2d9cff" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/><path d="M32 12l14 6v10c0 10-6 18-14 22z" fill="#7fd6ff"/><path d="M24 30l6 6 11-12" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
  revive: `<path d="M32 55C14 43 7 33 7 23 7 14 14 8 21.5 8c4.5 0 8 2.3 10.5 6 2.5-3.7 6-6 10.5-6C50 8 57 14 57 23c0 10-7 20-25 32z" fill="#ff4d6d" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/><path d="M16 20c1-4 4-6 8-6" stroke="#ffc2cd" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M20 31h8l3-6 4 12 3-6h6" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  doubleCoins: `<circle cx="24" cy="36" r="17" fill="#e8a91c" stroke="${OL}" stroke-width="3.5"/><circle cx="24" cy="34" r="11" fill="#ffd34d"/><circle cx="40" cy="26" r="17" fill="#ffd34d" stroke="${OL}" stroke-width="3.5"/><circle cx="40" cy="25" r="11" fill="#f2b21c" stroke="#ffe88f" stroke-width="1.5"/><text x="40" y="31" text-anchor="middle" font-size="15" font-weight="900" fill="#fff8d6" font-family="system-ui,sans-serif">2×</text>`,
  slowmo: `<path d="M18 6h28M18 58h28" stroke="${OL}" stroke-width="5" stroke-linecap="round"/><path d="M20 8h24c0 12-8 16-12 24 4 8 12 12 12 24H20c0-12 8-16 12-24-4-8-12-12-12-24z" fill="#b3a4ff" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/><path d="M25 14h14c-1 6-5 9-7 13-2-4-6-7-7-13zM24 52c1-6 5-9 8-12 3 3 7 6 8 12z" fill="#ffd34d"/>`,
  pouch: `<path d="M18 26c-6 6-8 14-6 22 2 8 10 10 20 10s18-2 20-10c2-8 0-16-6-22z" fill="#a8672d" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/><path d="M20 26c4-4 20-4 24 0l4-12c-8 4-24 4-32 0z" fill="#c98544" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/><path d="M20 26c6 3 18 3 24 0" stroke="#ffd34d" stroke-width="4" fill="none"/><circle cx="32" cy="42" r="8" fill="#ffd34d" stroke="${OL}" stroke-width="2.5"/>`,
  chest: `<rect x="8" y="28" width="48" height="28" rx="4" fill="#8a4b1f" stroke="${OL}" stroke-width="3.5"/><path d="M8 28c0-12 8-18 24-18s24 6 24 18z" fill="#b5652a" stroke="${OL}" stroke-width="3.5"/><path d="M8 34h48" stroke="#ffd34d" stroke-width="4"/><rect x="27" y="30" width="10" height="12" rx="2" fill="#ffd34d" stroke="${OL}" stroke-width="2.5"/><g fill="#ffd34d" stroke="${OL}" stroke-width="2"><circle cx="16" cy="12" r="5"/><circle cx="46" cy="10" r="4"/></g>`,
  vault: `<rect x="6" y="8" width="52" height="48" rx="8" fill="#5a6a8c" stroke="${OL}" stroke-width="3.5"/><rect x="11" y="13" width="42" height="38" rx="5" fill="#7d8fb3"/><circle cx="32" cy="32" r="12" fill="#2d3a58" stroke="#ffd34d" stroke-width="3"/><path d="M32 22v20M22 32h20M25 25l14 14M39 25L25 39" stroke="#ffd34d" stroke-width="2"/><circle cx="32" cy="32" r="4" fill="#ffd34d"/><rect x="50" y="22" width="6" height="20" rx="2" fill="#2d3a58"/>`
};
const itemSVG = (k, s = 64) => `<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true">${ITEM_ART[k] || ''}</svg>`;

// ── Game cover illustrations (320×200). One per game, same lighting and ink language as characters ──
const COVER = {
  'xo': P => mkDefs(P, [['s', 'r', '#3a1670', '#07041a', { cx: .5, cy: .45, r: .8 }], ['x', 'l', '#7ff3ff', '#2d6bff'], ['o', 'l', '#ffb3f0', '#ff2bd6'], ['f', 'l', '#fff6c9', '#d18a0e'], ['g', 'l', '#2a1a6a', '#120a36']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/>
    ${Array.from({ length: 24 }, (_, i) => `<rect x="${-60 + i * 22}" y="-20" width="9" height="260" fill="#fff" opacity="${.025 + (i % 3) * .015}" transform="rotate(24 160 100)"/>`).join('')}
    <g transform="translate(160 104)">
      <rect x="-92" y="-88" width="184" height="176" rx="14" fill="url(#${P}f)" stroke="${OL}" stroke-width="4"/>
      <rect x="-84" y="-80" width="168" height="160" rx="10" fill="url(#${P}g)"/>
      <rect x="-84" y="-80" width="168" height="22" rx="10" fill="#000" opacity=".25"/>
      
      <text x="74" y="-64" text-anchor="end" font-size="12" font-weight="900" fill="#ffd25e" font-family="system-ui,sans-serif">★ HOLO · X/O</text>
      <g transform="translate(0 12)">
        <circle r="62" fill="#ff2bd6" opacity=".14"/><circle r="44" fill="#22e4ff" opacity=".12"/>
        <g stroke="#e9e4ff" stroke-width="5" stroke-linecap="round" opacity=".9"><path d="M-20 -58v116M20 -58v116M-58 -20h116M-58 20h116"/></g>
        ${[[-39, -39, 'x'], [0, -39, 'o'], [39, -39, 'x'], [-39, 0, 'o'], [0, 0, 'x'], [39, 0, ''], [-39, 39, 'o'], [0, 39, ''], [39, 39, 'x']].map(([x, y, k]) => k === 'x'
          ? `<g transform="translate(${x} ${y})"><path d="M-11 -11L11 11M11 -11L-11 11" stroke="${OL}" stroke-width="11" stroke-linecap="round"/><path d="M-11 -11L11 11M11 -11L-11 11" stroke="url(#${P}x)" stroke-width="6.5" stroke-linecap="round"/></g>`
          : k === 'o' ? `<g transform="translate(${x} ${y})"><circle r="11" fill="none" stroke="${OL}" stroke-width="11"/><circle r="11" fill="none" stroke="url(#${P}o)" stroke-width="6.5"/></g>` : '').join('')}
        <path d="M-52 -52L52 52" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".95"/><path d="M-52 -52L52 52" stroke="#ffd25e" stroke-width="3" stroke-linecap="round"/>
      </g>
    </g>
    ${[[34, 40, 9], [286, 52, 7], [52, 162, 6], [270, 158, 10], [300, 112, 5], [20, 104, 5]].map(([x, y, r]) => `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z" fill="#fff6c9"/>`).join('')}`,
  'number-galaxy': P => mkDefs(P, [['s', 'l', '#2a1b6e', '#0c0830'], ['p', 'r', '#ffb36b', '#e8590c'], ['q', 'r', '#7fe8ff', '#2a6fe0']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/>${stars(P, 40, 320, 200)}<circle cx="262" cy="52" r="34" fill="url(#${P}p)" stroke="${OL}" stroke-width="4"/><ellipse cx="262" cy="52" rx="56" ry="12" fill="none" stroke="#ffe08a" stroke-width="5" transform="rotate(-18 262 52)"/>
    <circle cx="46" cy="160" r="22" fill="url(#${P}q)" stroke="${OL}" stroke-width="4"/>
    <g transform="translate(150 112) rotate(-28)"><path d="M0 -58c20 16 26 44 18 74h-36c-8 -30 -2 -58 18 -74z" fill="#f4f1ff" stroke="${OL}" stroke-width="5" stroke-linejoin="round"/><circle cx="0" cy="-16" r="11" fill="#7fe8ff" stroke="${OL}" stroke-width="4"/><path d="M-18 6l-16 22 16 -4zM18 6l16 22 -16 -4z" fill="#ff4d6d" stroke="${OL}" stroke-width="4" stroke-linejoin="round"/><path d="M-10 18q10 34 20 0z" fill="#ffd24a"/><path d="M-6 18q6 20 12 0z" fill="#ff7a1a"/></g>
    <g font-family="system-ui,sans-serif" font-weight="900" stroke="${OL}" stroke-width="3" paint-order="stroke"><text x="40" y="70" font-size="40" fill="#ffd24a">7</text><text x="208" y="150" font-size="34" fill="#7fe8ff">×</text><text x="250" y="176" font-size="30" fill="#ff8bd8">12</text><text x="86" y="42" font-size="24" fill="#b6ff3b">+</text></g>`,
  'spell-sprout': P => mkDefs(P, [['s', 'l', '#bdf0ff', '#7fd0ff'], ['g', 'l', '#7ee04a', '#2f9a2a']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/><circle cx="270" cy="40" r="22" fill="#fff3a0"/><path d="M0 150q80 -26 160 -6t160 -6v62H0z" fill="url(#${P}g)" stroke="${OL}" stroke-width="4"/>
    <path d="M160 150c0 -30 4 -52 0 -78" stroke="${OL}" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M160 150c0 -30 4 -52 0 -78" stroke="#4fb02a" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M160 96c-30 -4 -46 -24 -44 -44 22 0 40 14 44 44zM162 84c26 -10 46 -4 54 14 -20 10 -42 4 -54 -14z" fill="#7ee04a" stroke="${OL}" stroke-width="4" stroke-linejoin="round"/><circle cx="160" cy="62" r="14" fill="#ff8bd8" stroke="${OL}" stroke-width="4"/><circle cx="160" cy="62" r="5" fill="#ffd24a"/>
    ${['A', 'B', 'C'].map((l, i) => `<g transform="translate(${30 + i * 44} ${100 + (i % 2) * 14}) rotate(${-8 + i * 8})"><rect x="-17" y="-17" width="34" height="34" rx="7" fill="#fff8e6" stroke="${OL}" stroke-width="4"/><text y="9" text-anchor="middle" font-size="24" font-weight="900" fill="#ff7a1a" font-family="system-ui,sans-serif">${l}</text></g>`).join('')}
    ${['S', 'U', 'N'].map((l, i) => `<g transform="translate(${220 + i * 36} ${110 - (i % 2) * 12}) rotate(${6 - i * 6})"><rect x="-15" y="-15" width="30" height="30" rx="6" fill="#fff8e6" stroke="${OL}" stroke-width="4"/><text y="8" text-anchor="middle" font-size="20" font-weight="900" fill="#2a6fe0" font-family="system-ui,sans-serif">${l}</text></g>`).join('')}`,
  'code-critter': P => mkDefs(P, [['s', 'l', '#ffe9b0', '#ffc46b']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/><g transform="translate(160 120) scale(1 .55) rotate(45)">${Array.from({ length: 25 }, (_, i) => `<rect x="${(i % 5) * 30 - 75}" y="${Math.floor(i / 5) * 30 - 75}" width="28" height="28" rx="5" fill="${[6, 7, 8, 13, 18].includes(i) ? '#ffd24a' : (i % 2 ? '#7ee04a' : '#5fcf3a')}" stroke="${OL}" stroke-width="2.5"/>`).join('')}</g>
    <g transform="translate(118 84)"><rect x="-22" y="-16" width="44" height="34" rx="12" fill="#22c55e" stroke="${OL}" stroke-width="4"/><rect x="-14" y="-8" width="28" height="16" rx="6" fill="#0f3a24"/><circle cx="-6" cy="0" r="3.5" fill="#b6ff3b"/><circle cx="6" cy="0" r="3.5" fill="#b6ff3b"/><path d="M0 -16v-10" stroke="${OL}" stroke-width="4"/><circle cx="0" cy="-28" r="5" fill="#ff4d6d" stroke="${OL}" stroke-width="3"/></g>
    <g transform="translate(214 104)"><path d="M0 -16l5 10 11 2 -8 8 2 11 -10 -5 -10 5 2 -11 -8 -8 11 -2z" fill="#ff8bd8" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/></g>
    ${['▶', '↻', '?'].map((s, i) => `<g transform="translate(${36 + i * 52} 176)"><rect x="-22" y="-16" width="44" height="32" rx="9" fill="${['#7b5cff', '#ff7a1a', '#2a9df4'][i]}" stroke="${OL}" stroke-width="4"/><text y="7" text-anchor="middle" font-size="18" font-weight="900" fill="#fff" font-family="system-ui,sans-serif">${s}</text></g>`).join('')}`,
  'planet-explorer': P => mkDefs(P, [['s', 'l', '#1a3a8f', '#0a1840'], ['e', 'r', '#7fd0ff', '#1b6fd6']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/>${stars(P, 30, 320, 200)}<circle cx="150" cy="120" r="66" fill="url(#${P}e)" stroke="${OL}" stroke-width="5"/>
    <path d="M110 80c14 -6 30 4 26 18s-24 10 -30 24c-6 -14 -10 -36 4 -42zM168 66c16 2 30 14 26 30 -14 -2 -18 10 -30 4 -4 -12 -8 -24 4 -34zM150 160c10 -12 34 -10 42 -2 -10 14 -30 14 -42 2z" fill="#5fcf3a" stroke="${OL}" stroke-width="3"/>
    <ellipse cx="150" cy="120" rx="96" ry="22" fill="none" stroke="#ffd24a" stroke-width="3" stroke-dasharray="6 8" transform="rotate(-14 150 120)"/>
    <g transform="translate(250 82) rotate(-14)"><path d="M-22 0h36l10 -6h6l-4 10 4 10h-6l-10 -6h-36z" fill="#f4f1ff" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/><path d="M-4 0l-10 -16h8l14 16zM-4 8l-10 14h8l14 -14z" fill="#ff4d6d" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/></g>
    <g transform="translate(52 56) rotate(-12)"><rect x="-26" y="-20" width="52" height="40" rx="6" fill="none" stroke="#ff8bd8" stroke-width="4" stroke-dasharray="5 3"/><text y="6" text-anchor="middle" font-size="14" font-weight="900" fill="#ff8bd8" font-family="system-ui,sans-serif">PASS</text></g>`,
  'neon-dash': P => mkDefs(P, [['s', 'l', '#2a0b4a', '#ff3d81'], ['sun', 'l', '#ffe45c', '#ff2bd6']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/><circle cx="160" cy="104" r="52" fill="url(#${P}sun)"/><g fill="#2a0b4a">${[78, 88, 97, 105, 112].map((y, i) => `<rect x="100" y="${y + 12}" width="120" height="${2 + i}"/>`).join('')}</g>
    <path d="M0 116q40 -24 70 -8t60 -10 60 6 70 -14 60 12v14H0z" fill="#1a0533"/>
    <rect y="124" width="320" height="76" fill="#12032a"/><g stroke="#ff2bd6" stroke-width="2" opacity=".85">${[-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(i => `<path d="M${160 + i * 14} 124L${160 + i * 90} 200"/>`).join('')}${[128, 136, 148, 166, 192].map(y => `<path d="M0 ${y}H320"/>`).join('')}</g>
    <g transform="translate(160 168)"><path d="M-26 10l8 -26h36l8 26z" fill="#00f0ff" stroke="${OL}" stroke-width="4" stroke-linejoin="round"/><rect x="-28" y="6" width="56" height="12" rx="4" fill="#0a7f9a" stroke="${OL}" stroke-width="4"/><rect x="-24" y="9" width="10" height="5" rx="2" fill="#ff4d6d"/><rect x="14" y="9" width="10" height="5" rx="2" fill="#ff4d6d"/></g>
    <path d="M60 170l-30 30M260 170l30 30" stroke="#00f0ff" stroke-width="3" opacity=".6"/>`,
  'merge-mania': P => mkDefs(P, [['s', 'l', '#3b1460', '#12062a']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/><g transform="translate(70 22)">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const x = (i % 3) * 62, y = Math.floor(i / 3) * 54; const cols = ['#ff6b6b', '#4dd4ff', '#c77dff', '#ffd24a', '#7ee04a', '#ff8bd8', '#ffa630', '#4dd4ff', '#ff6b6b'];
      return `<rect x="${x}" y="${y}" width="56" height="48" rx="12" fill="${cols[i]}" stroke="${OL}" stroke-width="4"/><circle cx="${x + 21}" cy="${y + 21}" r="4.5" fill="${OL}"/><circle cx="${x + 35}" cy="${y + 21}" r="4.5" fill="${OL}"/><circle cx="${x + 20}" cy="${y + 19.5}" r="1.6" fill="#fff"/><circle cx="${x + 34}" cy="${y + 19.5}" r="1.6" fill="#fff"/><path d="M${x + 22} ${y + 31}q6 6 12 0" fill="none" stroke="${OL}" stroke-width="3" stroke-linecap="round"/>${i === 4 ? `<text x="${x + 28}" y="${y - 6}" text-anchor="middle" font-size="16" font-weight="900" fill="#fff" stroke="${OL}" stroke-width="3" paint-order="stroke" font-family="system-ui,sans-serif">2048</text>` : ''}`; }).join('')}</g>
    <path d="M24 60l6 14 14 6 -14 6 -6 14 -6 -14 -14 -6 14 -6z M290 130l4 9 9 4 -9 4 -4 9 -4 -9 -9 -4 9 -4z" fill="#ffd24a"/>`,
  'sky-stack': P => mkDefs(P, [['s', 'l', '#0f1a4f', '#5ab0ff'], ['a', 'l', '#ff9aa8', '#ff6b6b'], ['b', 'l', '#9ee6ff', '#4dabf7']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/>${stars(P, 18, 320, 80)}<circle cx="60" cy="150" r="30" fill="#fff" opacity=".18"/><circle cx="260" cy="170" r="40" fill="#fff" opacity=".14"/>
    ${[0, 1, 2, 3, 4, 5].map(i => { const y = 170 - i * 24, w = 64 - i * 2, x = 160 + (i === 5 ? 18 : 0); const c = ['#ffd24a', '#ff8bd8', '#7ee04a', '#4dd4ff', '#c77dff', '#ffa630'][i];
      return `<g transform="translate(${x} ${y})"><path d="M0 -12L${w} 0 0 12 -${w} 0z" fill="${shade(c, .35)}" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/><path d="M-${w} 0L0 12v14L-${w} 14z" fill="${c}" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/><path d="M${w} 0L0 12v14L${w} 14z" fill="${shade(c, -.25)}" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/></g>`; }).join('')}
    <text x="262" y="56" text-anchor="middle" font-size="20" font-weight="900" fill="#ffd24a" stroke="${OL}" stroke-width="3" paint-order="stroke" font-family="system-ui,sans-serif">PERFECT</text>`,
  'ayo': P => mkDefs(P, [['s', 'r', '#5a2e14', '#1c0c04', { cx: .5, cy: .4 }], ['w', 'l', '#c98544', '#7a4518']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/><g transform="translate(160 110) rotate(-8)"><rect x="-140" y="-54" width="280" height="108" rx="50" fill="url(#${P}w)" stroke="${OL}" stroke-width="5"/>
    <path d="M-120 -30q60 -10 120 0t120 0" stroke="#e0a964" stroke-width="2" fill="none" opacity=".5"/>
    ${Array.from({ length: 12 }, (_, i) => { const x = -105 + (i % 6) * 42, y = i < 6 ? -22 : 24; const n = [4, 2, 5, 3, 4, 6, 1, 4, 3, 5, 2, 4][i];
      return `<ellipse cx="${x}" cy="${y}" rx="17" ry="16" fill="#3a1a08" stroke="${OL}" stroke-width="3"/>` + Array.from({ length: n }, (_, k) => `<ellipse cx="${x + Math.cos(k * 2.4) * (k ? 8 : 0)}" cy="${y + Math.sin(k * 2.4) * (k ? 7 : 0)}" rx="5" ry="4" fill="${k % 2 ? '#f2e3c6' : '#d8c29b'}" stroke="${OL}" stroke-width="1.5"/>`).join(''); }).join('')}</g>
    <g transform="translate(262 40)"><ellipse rx="9" ry="7" fill="#f2e3c6" stroke="${OL}" stroke-width="2"/></g><g transform="translate(286 56)"><ellipse rx="8" ry="6" fill="#d8c29b" stroke="${OL}" stroke-width="2"/></g>`,
  'draughts': P => mkDefs(P, [['s', 'l', '#2a1a10', '#0e0805'], ['k', 'r', '#ffe9b0', '#e0a944'], ['d', 'r', '#5a4636', '#1b120c']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/><g transform="translate(160 118) scale(1 .5) rotate(45)">${Array.from({ length: 36 }, (_, i) => `<rect x="${(i % 6) * 30 - 90}" y="${Math.floor(i / 6) * 30 - 90}" width="30" height="30" fill="${(i + Math.floor(i / 6)) % 2 ? '#4a2e1a' : '#e8c890'}"/>`).join('')}<rect x="-90" y="-90" width="180" height="180" fill="none" stroke="${OL}" stroke-width="6"/></g>
    ${[[110, 92, 'k'], [140, 110, 'd'], [196, 100, 'd'], [168, 134, 'k'], [226, 124, 'k']].map(([x, y, c]) => `<g transform="translate(${x} ${y})"><ellipse cy="6" rx="18" ry="9" fill="${OL}"/><ellipse cy="4" rx="18" ry="9" fill="url(#${P}${c})" stroke="${OL}" stroke-width="3"/><ellipse cy="2" rx="11" ry="5" fill="none" stroke="${c === 'k' ? '#b98a3c' : '#7a6450'}" stroke-width="2"/></g>`).join('')}
    <g transform="translate(168 70)"><ellipse cy="10" rx="20" ry="10" fill="${OL}"/><ellipse cy="8" rx="20" ry="10" fill="url(#${P}k)" stroke="${OL}" stroke-width="3"/><ellipse cy="0" rx="20" ry="10" fill="url(#${P}k)" stroke="${OL}" stroke-width="3"/><path d="M-9 -2l4 -8 5 6 5 -6 4 8z" fill="#ff4d6d" stroke="${OL}" stroke-width="2" stroke-linejoin="round"/></g>`,
  'whot': P => mkDefs(P, [['s', 'l', '#3a0b2a', '#14051a']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/><g transform="translate(160 214) scale(.92)">${[['circle', -36, '#4dabf7'], ['tri', -18, '#69db7c'], ['cross', 0, '#f783ac'], ['square', 18, '#ffd43b'], ['star', 36, '#ff6b6b']].map(([s, a, c]) => `<g transform="rotate(${a}) translate(0 -110)"><rect x="-34" y="-50" width="68" height="100" rx="10" fill="#fdf6ea" stroke="${OL}" stroke-width="4"/><rect x="-28" y="-44" width="56" height="88" rx="7" fill="none" stroke="#a01848" stroke-width="2"/>
      ${{ circle: `<circle r="16" fill="${c}" stroke="${OL}" stroke-width="3"/>`, tri: `<path d="M0 -18l17 30h-34z" fill="${c}" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>`, cross: `<path d="M-6 -18h12v12h12v12h-12v12h-12v-12h-12v-12h12z" fill="${c}" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>`, square: `<rect x="-15" y="-15" width="30" height="30" fill="${c}" stroke="${OL}" stroke-width="3"/>`, star: `<path d="M0 -18l5 11 12 1 -9 8 3 12 -11 -6 -11 6 3 -12 -9 -8 12 -1z" fill="${c}" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/>` }[s]}
      <text x="-22" y="-28" font-size="14" font-weight="900" fill="#a01848" font-family="system-ui,sans-serif">${{ circle: 1, tri: 2, cross: 5, square: 7, star: 8 }[s]}</text></g>`).join('')}</g>
    <text x="160" y="36" text-anchor="middle" font-size="28" font-weight="900" fill="#ffd43b" stroke="${OL}" stroke-width="4" paint-order="stroke" font-family="system-ui,sans-serif" font-style="italic">WHOT!</text>`,
  'ludo': P => mkDefs(P, [['s', 'l', '#0f3d2a', '#06180f'], ['d', 'l', '#ffffff', '#e2dcff']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/><g transform="translate(160 104) scale(1 .62) rotate(45)"><rect x="-80" y="-80" width="160" height="160" rx="10" fill="#fdf6ea" stroke="${OL}" stroke-width="6"/>
    ${[['#ff4d6d', -80, -80], ['#2fb36a', 16, -80], ['#ffd24a', 16, 16], ['#4dabf7', -80, 16]].map(([c, x, y]) => `<rect x="${x + 4}" y="${y + 4}" width="56" height="56" rx="8" fill="${c}" stroke="${OL}" stroke-width="3"/><rect x="${x + 16}" y="${y + 16}" width="32" height="32" rx="16" fill="#fdf6ea"/>`).join('')}
    <path d="M-16 -16h32v32h-32z" fill="#7b5cff" stroke="${OL}" stroke-width="3"/></g>
    ${[[96, 96, '#ff4d6d'], [212, 86, '#2fb36a'], [138, 138, '#4dabf7']].map(([x, y, c]) => `<g transform="translate(${x} ${y})"><path d="M-10 12q0 -12 6 -16a8 8 0 1 1 8 0q6 4 6 16z" fill="${c}" stroke="${OL}" stroke-width="3.5" stroke-linejoin="round"/><circle cx="-3" cy="-12" r="2.5" fill="#fff" opacity=".7"/></g>`).join('')}
    <g transform="translate(252 152) rotate(14)"><rect x="-22" y="-22" width="44" height="44" rx="10" fill="url(#${P}d)" stroke="${OL}" stroke-width="4"/>${[[-10, -10], [10, -10], [-10, 0], [10, 0], [-10, 10], [10, 10]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${OL}"/>`).join('')}</g>
    <g transform="translate(56 156) rotate(-18)"><rect x="-18" y="-18" width="36" height="36" rx="8" fill="url(#${P}d)" stroke="${OL}" stroke-width="4"/><circle r="4.5" fill="#ff4d6d"/></g>`,
  'arb-escape': P => mkDefs(P, [['s', 'l', '#0a0830', '#05040f'], ['r', 'l', '#1a1840', '#0b0a20'], ['c', 'l', '#22e4ff', '#0a6c8a'], ['h', 'l', '#ff2bd6', '#2d6bff']]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/>
    <circle cx="160" cy="62" r="46" fill="#ff2bd6" opacity=".22"/><circle cx="160" cy="62" r="30" fill="#ffd24a" opacity=".35"/>
    ${[[18, 58, 22, 40], [46, 44, 18, 54], [70, 66, 26, 32], [232, 50, 24, 48], [262, 38, 20, 60], [288, 60, 26, 38]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#141236"/><rect x="${x + 4}" y="${y + 6}" width="${w - 8}" height="2" fill="#22e4ff" opacity=".5"/><rect x="${x + 4}" y="${y + 14}" width="${w - 8}" height="2" fill="#ff2bd6" opacity=".4"/>`).join('')}
    <path d="M0 200 L138 98 L182 98 L320 200z" fill="url(#${P}r)"/>
    <path d="M138 98 L0 200 M182 98 L320 200" stroke="url(#${P}h)" stroke-width="3"/>
    ${[0, 1, 2, 3, 4].map(i => { const t = (i + .5) / 5, y = 98 + t * t * 102, w = 2 + t * 6, h = 4 + t * 16; return `<rect x="${160 - w / 2}" y="${y}" width="${w}" height="${h}" fill="#ffd24a" opacity=".9"/>`; }).join('')}
    <g transform="translate(232 150) scale(.92)">
      <ellipse rx="64" ry="12" cy="26" fill="#000" opacity=".5"/>
      <path d="M-58 18 Q-60 -4 -40 -10 L-26 -26 Q0 -34 26 -26 L40 -10 Q60 -4 58 18z" fill="url(#${P}c)" stroke="${OL}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M-22 -22 Q0 -29 22 -22 L32 -10 L-32 -10z" fill="#0b1630" stroke="${OL}" stroke-width="3"/>
      <rect x="-54" y="-2" width="20" height="8" rx="3" fill="#ff2b4a"/><rect x="34" y="-2" width="20" height="8" rx="3" fill="#ff2b4a"/>
      <rect x="-60" y="16" width="16" height="12" rx="3" fill="#0b0b12"/><rect x="44" y="16" width="16" height="12" rx="3" fill="#0b0b12"/>
      <rect x="-46" y="-14" width="92" height="5" rx="2.5" fill="#fff" opacity=".7"/>
      <rect x="-12" y="4" width="24" height="9" rx="2" fill="#fff"/><text y="11.5" text-anchor="middle" font-size="8" font-weight="900" fill="#0b1630" font-family="system-ui,sans-serif">ARB</text>
    </g>
    <g opacity=".75">${Array.from({ length: 9 }, (_, i) => `<rect x="${i % 2 ? 8 : 250}" y="${110 + i * 9}" width="${30 + (i * 13) % 40}" height="2" fill="#fff" opacity=".35"/>`).join('')}</g>
    <circle cx="70" cy="120" r="26" fill="#ff2b4a" opacity=".25"/><circle cx="250" cy="120" r="26" fill="#2b6bff" opacity=".25"/>
    <g transform="translate(278 28)"><polygon points="0,-18 16,-9 16,9 0,18 -16,9 -16,-9" fill="#12224a" stroke="#2d9cff" stroke-width="2.5"/><path d="M1 -10l7 18h-4l-4 -11 -4 11h-4l7 -18z" fill="#fff"/></g>
    <g transform="translate(28 22)">${[0, 1, 2, 3].map(i => [0, 1, 2].map(j => `<rect x="${i * 7}" y="${j * 7}" width="7" height="7" fill="${(i + j) % 2 ? '#fff' : '#0b0920'}"/>`).join('')).join('')}<rect x="-2" y="0" width="2" height="34" fill="#ccc"/></g>`,
  'tycoon-tower': P => mkDefs(P, [['s', 'l', '#1a1040', '#3b1f6e'], ['t', 'l', '#ffd34d', '#c98a0c', { x2: 1, y2: 0 }]]) +
    `<rect width="320" height="200" fill="url(#${P}s)"/>${stars(P, 20, 320, 90)}<g fill="#2a1a5a">${[[20, 120, 40], [64, 100, 34], [220, 110, 38], [262, 92, 44]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${200 - y}"/>`).join('')}</g>
    <g fill="#ffe08a" opacity=".5">${Array.from({ length: 14 }, (_, i) => `<rect x="${[28, 42, 72, 86, 228, 244, 270, 288][i % 8]}" y="${130 + Math.floor(i / 8) * 20 + (i % 3) * 8}" width="6" height="8"/>`).join('')}</g>
    <path d="M128 200V58l32 -30 32 30v142z" fill="url(#${P}t)" stroke="${OL}" stroke-width="5" stroke-linejoin="round"/><path d="M160 28V8" stroke="${OL}" stroke-width="4"/><circle cx="160" cy="8" r="5" fill="#ff4d6d"/>
    <g fill="#2a1a5a">${Array.from({ length: 12 }, (_, i) => `<rect x="${140 + (i % 3) * 14}" y="${74 + Math.floor(i / 3) * 28}" width="8" height="14" rx="2"/>`).join('')}</g>
    ${[[96, 160], [226, 150], [108, 70], [214, 60]].map(([x, y], i) => `<g transform="translate(${x} ${y}) rotate(${i * 20 - 20})"><ellipse rx="13" ry="13" fill="#e8a91c" stroke="${OL}" stroke-width="3"/><ellipse rx="8" ry="8" fill="#ffd34d"/></g>`).join('')}`
};
function stars(P, n, w, h) { let s = '', seed = P.length * 7 + n; const r = () => (seed = (seed * 9301 + 49297) % 233280) / 233280; for (let i = 0; i < n; i++) s += `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(r() * 1.4 + .4).toFixed(1)}" fill="#fff" opacity="${(r() * .6 + .3).toFixed(2)}"/>`; return s; }
function coverSVG(g, cls = '') {
  const P = 'cv' + (++artSeq) + '_', f = COVER[g.id];
  const body = f ? f(P) : `<rect width="320" height="200" fill="${g.color || '#3b2a8a'}"/><text x="160" y="124" text-anchor="middle" font-size="72">${g.icon || ''}</text>`;
  return `<svg class="cover ${cls}" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`;
}

ArcadiaArt.ids = CHARACTERS.concat(BUDDIES).map(c => c.id);
window.ArcadiaArt = ArcadiaArt;   // public: see WAGER-ART-INTERFACE.md §1

// ───────────────────────── STORAGE ─────────────────────────
const KEY = 'arcadia.v1';
const mem = {};
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return mem[k] ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { mem[k] = v; } }
};
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const dayDiff = (a, b) => Math.round((new Date(b.replace(/-/g, '/')) - new Date(a.replace(/-/g, '/'))) / 864e5);
const fresh = () => ({
  name: 'Player', xp: 0, level: 1, coins: 250, stars: 0,
  owned: [1], ownedBuddies: [101], selected: 1, selectedBuddy: 101, nft: {},   // nft: typeId → [tokenIds]
  boosts: { shield: 1, revive: 1, doubleCoins: 0, slowmo: 0 },
  best: {}, plays: {}, gameStore: {}, streak: { count: 0, last: null, claimed: null },
  quests: { day: null, main: [], kids: [], bonusClaimed: { main: false, kids: false } },
  zone: 'teen', ageOk: { teen: false, adult: false }, kidMode: false, muted: false,
  airdrops: { welcome: false }, wallet: null, stats: { rounds: 0, coins: 0 }
});
let S;
try { S = Object.assign(fresh(), JSON.parse(ls.get(KEY) || '{}')); } catch { S = fresh(); }
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => ls.set(KEY, JSON.stringify(S)), 150); };

// ───────────────────────── AUDIO ─────────────────────────
let AC;
const tone = (f, d = 0.1, type = 'sine', v = 0.12, slide = 0, delay = 0) => {
  if (S.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
  } catch { /* audio unavailable */ }
};
const SFX = {
  click: () => tone(660, 0.05, 'triangle', 0.08),
  coin: () => { tone(988, 0.07, 'square', 0.06); tone(1319, 0.12, 'square', 0.06, 0, 0.06); },
  hit: () => tone(180, 0.15, 'sawtooth', 0.12, -120),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 'triangle', 0.1, 0, i * 0.09)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, 0, i * 0.12)),
  power: () => tone(300, 0.3, 'sawtooth', 0.08, 900),
  level: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.2, 'square', 0.07, 0, i * 0.08)),
  pop: () => tone(520, 0.06, 'sine', 0.12, 300),
  whoosh: () => tone(900, 0.18, 'sine', 0.05, -700),
  error: () => tone(140, 0.2, 'square', 0.08)
};
const sfx = n => (SFX[n] || SFX.click)();

// ───────────────────────── HELPERS ─────────────────────────
const $ = (s, el = document) => el.querySelector(s);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : Math.floor(n).toLocaleString();
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const short = a => a ? a.slice(0, 6) + '…' + a.slice(-4) : '';
const xpFor = l => Math.floor(120 * Math.pow(l, 1.45));
const allChars = () => CHARACTERS.concat(BUDDIES);
const charById = id => allChars().find(c => c.id === id);
const games = () => (window.ArcadeGames ? window.ArcadeGames.list : []);
const gameById = id => games().find(g => g.id === id);

const TOAST_IC = { '🪙': () => coinSVG(18), '⭐': () => starSVG(18), '🔥': () => icon('flame', 18), '⬆️': () => icon('sparkle', 18), '🎁': () => icon('gift', 18), '🏆': () => icon('trophy', 18), '✅': () => icon('check', 18), '⚠️': () => icon('info', 18), '🔗': () => icon('link', 18), '🔒': () => icon('lock', 18), '🏅': () => icon('trophy', 18) };
function toast(text, ms = 2200, ic) {
  text = String(text);
  if (!ic) for (const k in TOAST_IC) if (text.startsWith(k)) { ic = TOAST_IC[k](); text = text.slice(k.length).trim(); break; }
  const el = h(`<div class="toast">${ic ? `<span class="ti">${ic}</span>` : ''}<span>${text}</span></div>`);
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
}
function confetti(n = 120) {
  const c = document.createElement('canvas'); c.className = 'confetti';
  const dpr = Math.min(2, devicePixelRatio || 1);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr; document.body.appendChild(c);
  const x = c.getContext('2d'); x.scale(dpr, dpr);
  const cols = ['#ff2bd6', '#22e4ff', '#ffc83d', '#b6ff3b', '#8b5cff', '#ff7a1a'];
  const ps = Array.from({ length: n }, () => ({ x: innerWidth / 2, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 14 - 4, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4, s: 5 + Math.random() * 6, c: cols[(Math.random() * cols.length) | 0] }));
  let t = 0;
  (function f() {
    x.clearRect(0, 0, innerWidth, innerHeight);
    ps.forEach(p => { p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); });
    if (++t < 160) requestAnimationFrame(f); else c.remove();
  })();
}
const bigIc = (n, tone = '') => `<div class="big-ic ${tone}">${icon(n, 34)}</div>`;
function sheet(html, onMount) {
  const sc = h(`<div class="scrim"><div class="sheet" role="dialog" aria-modal="true"><button class="sx" data-close aria-label="Close">${icon('close', 16)}</button>${html}</div></div>`);
  const close = () => { sc.remove(); };
  sc.addEventListener('click', e => { if (e.target === sc) close(); });
  document.body.appendChild(sc);
  sc.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { sfx('click'); close(); }));
  onMount && onMount(sc.firstElementChild, close);
  return close;
}

// ───────────────────────── PROGRESSION ─────────────────────────
function addXP(xp) {
  S.xp += xp;
  let leveled = false;
  while (S.xp >= xpFor(S.level)) {
    S.xp -= xpFor(S.level); S.level++; leveled = true;
    const bonus = 50 * S.level; S.coins += bonus;
    setTimeout(() => { sfx('level'); confetti(); toast(`⬆️ LEVEL ${S.level}! +${bonus} coins`); }, 400);
    if (S.level % 5 === 0) { S.boosts.revive++; setTimeout(() => toast('🎁 Level reward: +1 Revive ❤️'), 1400); }
  }
  return leveled;
}
function ensureQuests() {
  const d = today();
  if (S.quests.day === d) return;
  const pick = (pool, k) => { const p = pool.slice().sort(() => Math.random() - 0.5); const out = []; const seen = new Set();
    for (const q of p) { if (out.length >= k) break; if (seen.has(q.key)) continue; seen.add(q.key); out.push({ ...q, have: 0, claimed: false }); } return out; };
  S.quests = { day: d, main: pick(QUEST_POOL.main, 3), kids: pick(QUEST_POOL.kids, 2), bonusClaimed: { main: false, kids: false } };
  save();
}
function progress(key, n) {
  ensureQuests();
  let changed = false;
  ['main', 'kids'].forEach(set => S.quests[set].forEach(q => {
    if (q.key === key && q.have < q.n) { q.have = Math.min(q.n, q.have + n); changed = true; if (q.have >= q.n) toast(`${q.icon} Quest complete: ${q.text} — claim it!`); }
  }));
  if (changed) { save(); updatePips(); }
}
function questPending() {
  ensureQuests();
  const set = currentZone() === 'kids' ? 'kids' : 'main';
  return S.quests[set].some(q => q.have >= q.n && !q.claimed) || streakClaimable();
}
function streakClaimable() { return S.streak.claimed !== today(); }
function claimStreak() {
  const d = today();
  if (!streakClaimable()) return;
  const gap = S.streak.last ? dayDiff(S.streak.last, d) : 1;
  S.streak.count = gap === 1 ? S.streak.count + 1 : 1;
  S.streak.last = d; S.streak.claimed = d;
  const idx = (S.streak.count - 1) % 7, amt = STREAK_REWARDS[idx];
  if (currentZone() === 'kids') { S.stars += Math.ceil(amt / 10); toast(`🔥 Day ${S.streak.count} streak! +${Math.ceil(amt / 10)} ⭐`); }
  else { S.coins += amt; toast(`🔥 Day ${S.streak.count} streak! +${amt} coins`); if (idx === 6) { S.boosts.revive++; S.boosts.doubleCoins++; toast('🎁 Week complete: +1 Revive, +1 2× Coins'); } }
  sfx('win'); confetti(80); save(); render();
}

// ───────────────────────── ZONES & GATES ─────────────────────────
function currentZone() { return S.kidMode ? 'kids' : S.zone; }
function setZone(z) {
  if (S.kidMode && z !== 'kids') return parentGate(() => { S.kidMode = false; save(); setZone(z); });
  if (z !== 'kids' && !S.ageOk[z]) {
    const age = z === 'adult' ? '18' : '13';
    return sheet(`<div class="big-art">${charSVG(ZONE_MASCOT[z], { size: 120, pose: 'happy', bg: true })}</div><h3>${ZONES[z].name} zone · ${age}+</h3>
      <p>This zone has in-game purchases, wallet features and NFTs${z === 'adult' ? ', and games designed to be hard to put down' : ''}. Confirm you are ${age} or older.</p>
      <div class="acts"><button class="btn ghost" data-close>Not yet</button><button class="btn primary" id="ok">I'm ${age}+</button></div>`,
      (el, close) => $('#ok', el).onclick = () => { S.ageOk[z] = true; if (z === 'adult') S.ageOk.teen = true; save(); close(); setZone(z); });
  }
  S.zone = z; save(); sfx('click'); render();
}
function parentGate(onPass, reason = 'Ask a grown-up to unlock this.') {
  const a = 6 + ((Math.random() * 7) | 0), b = 6 + ((Math.random() * 7) | 0); let v = '';
  sheet(`${bigIc('lock')}<h3>Grown-ups only</h3><p>${reason}</p>
    <p class="gate-q">What is ${a} × ${b}?</p>
    <input class="txt" id="pg" inputmode="numeric" readonly placeholder="Answer" style="text-align:center;font-size:22px">
    <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✓'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>
    <button class="btn ghost" data-close style="width:100%">Cancel</button>`, (el, close) => {
    el.querySelectorAll('[data-k]').forEach(btn => btn.onclick = () => {
      const k = btn.dataset.k; sfx('click');
      if (k === '⌫') v = v.slice(0, -1); else if (k === '✓') { if (+v === a * b) { close(); onPass(); } else { sfx('error'); v = ''; toast('Not quite — try again'); } } else if (v.length < 3) v += k;
      $('#pg', el).value = v;
    });
  });
}

// ───────────────────────── GAME LAUNCH ─────────────────────────
let running = null;
function openGameSheet(id) {
  const g = gameById(id); if (!g) return;
  if (S.kidMode && g.zone !== 'kids') return parentGate(() => { S.kidMode = false; save(); openGameSheet(id); });
  if (g.zone !== 'kids' && !S.ageOk[g.zone]) return setZone(g.zone);   // age gate before any teen/adult game
  const z = g.zone, kids = z === 'kids';
  const best = S.best[id] || 0, dc = S.boosts.doubleCoins || 0;
  let use2x = false;
  const ch = kids ? charById(S.selectedBuddy) : charById(S.selected);
  sheet(`<div class="gs-cover" style="--c:${g.color}">${coverSVG(g)}<div class="hshade"></div><span class="zt z-${g.zone}">${ZONES[g.zone].name} · ${ZONES[g.zone].age}</span></div>
    <h3>${esc(g.title)}</h3><p>${esc(g.tagline)}</p>
    ${kids && g.learns ? `<div class="kidsbanner">${icon('book', 18)}<span><b>You'll learn:</b> ${esc(g.learns)}</span></div>` : ''}
    <div class="gstats"><div><small>Best</small><b>${fmt(best)}</b></div><div><small>Played</small><b>${S.plays[id] || 0}</b></div><div class="gch"><span>${charSVG(ch.id, { size: 40 })}</span><span><small>Playing as</small><b>${esc(ch.name)}</b></span></div></div>
    ${!kids ? `<div class="toggle"><span>${itemSVG('doubleCoins', 26)}<span>Use 2× Coins<small>${dc} owned</small></span></span><div class="sw" id="sw2x" role="switch"></div></div>` : ''}
    ${!kids && ONLINE_GAMES.includes(id) ? `<div class="hint">${icon('globe', 16)}<span>Play online with a friend from the game menu. Matches can be staked in ARB, with spectators betting on the result.</span></div>` : ''}
    ${duelable(g) ? `<button class="duelbtn" id="duel"><span class="dbi">${icon('globe', 20)}</span><span><b>Challenge a friend</b><small>Same game, one run each, on your own devices. Highest score wins.</small></span>${icon('chevron', 18)}</button>` : ''}
    <div class="acts"><button class="btn ghost" data-close>Back</button><button class="btn primary" id="play">${icon('play', 16)}Play</button></div>`, (el, close) => {
    const db = $('#duel', el); if (db) db.onclick = () => { close(); sfx('click'); startDuel(id); };
    const sw = $('#sw2x', el);
    if (sw) sw.onclick = () => { if (!dc) { toast('Get 2× Coins in the Shop'); return; } use2x = !use2x; sw.classList.toggle('on', use2x); sfx('click'); };
    $('#play', el).onclick = () => { close(); launch(id, use2x); };
  });
}
function launch(id, use2x, duel) {
  if (!gameById(id) && /-duel$/.test(id) && gameById(id.slice(0, -5))) return startDuel(id.slice(0, -5));
  const g = gameById(id); if (!g) return;
  if (use2x) { S.boosts.doubleCoins--; }
  const kids = g.zone === 'kids';
  const ch = kids ? charById(S.selectedBuddy) : charById(S.selected);
  const stage = $('#stage'), root = $('#stage .root');
  root.innerHTML = '';
  stage.classList.add('on');
  let rewardedThisRound = 0;
  const api = {
    zone: g.zone, isKids: kids,
    character: { ...ch, perk: { ...ch.perk } },
    reward({ coins = 0, xp = 0, reason = '' } = {}) {
      coins = Math.max(0, Math.round(coins)); xp = Math.max(0, Math.round(xp));
      const p = ch.perk;
      if (p.type === 'coinBoost') coins = Math.round(coins * (1 + p.value));
      if (p.type === 'xpBoost') xp = Math.round(xp * (1 + p.value));
      if (use2x) coins *= 2;
      if (kids) {
        const stars = Math.max(1, Math.round(coins / 10));
        S.stars += stars; toast(`⭐ +${stars} stars${reason ? ' · ' + esc(reason) : ''}`);
      } else {
        S.coins += coins; S.stats.coins += coins; rewardedThisRound += coins;
        if (coins) { toast(`🪙 +${coins}${use2x ? ' (2×)' : ''}${xp ? ` · ✨ +${xp} XP` : ''}`); progress('coins_earned', coins); }
      }
      addXP(xp); save(); updateTop();
    },
    reportScore(score) {
      score = Math.floor(score) || 0;
      const prev = S.best[id] || 0, isNewBest = score > prev;
      if (isNewBest) S.best[id] = score;
      S.plays[id] = (S.plays[id] || 0) + 1; S.stats.rounds++;
      progress('rounds', 1); if (kids) progress('kids_rounds', 1);
      if (isNewBest && prev > 0) setTimeout(() => toast(`🏆 New best: ${fmt(score)}!`), 300);
      save();
      if (duel) duel.report(score);
      return { best: Math.max(prev, score), isNewBest };
    },
    progress: (k, n = 1) => progress(k, n),
    useBoost(n) { if (kids || !(S.boosts[n] > 0)) return false; S.boosts[n]--; save(); toast(`${(BOOSTS.find(b => b.key === n) || {}).name || n} used`, 1800, itemSVG(n, 20)); return true; },
    boostCount: n => kids ? 0 : (S.boosts[n] || 0),
    sfx, haptic: ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch { } }, toast: t => toast(esc(t)),
    storage: {
      get: (k, f) => { const s = S.gameStore[id] || {}; return k in s ? s[k] : f; },
      set: (k, v) => { (S.gameStore[id] = S.gameStore[id] || {})[k] = v; save(); }
    },
    exit: () => closeGame()
  };
  if (duel) duel.mount(stage);
  try { running = { id, inst: g.create(root, api) }; }
  catch (e) { console.error(e); toast('⚠️ This game failed to start'); closeGame(); }
}
function closeGame(keepDuel) {
  if (DUEL && !keepDuel) DUEL.end();
  if (running) { try { running.inst && running.inst.destroy && running.inst.destroy(); } catch (e) { console.error(e); } }
  running = null;
  const stage = $('#stage'); stage.classList.remove('on'); $('#stage .root').innerHTML = '';
  render();
}

// ───────────────────────── ONLINE DUEL (any single-player arcade game) ─────────────────────────
// Both players run the same game on their own device (Math.random seeded from room.seed + run), the shell
// relays each final score through the room and shows a live scoreboard; spectators watch the board only.
const ONLINE_GAMES = ['ayo', 'draughts', 'whot', 'ludo', 'chess', 'xo'];
const duelable = g => g && g.zone !== 'kids' && !ONLINE_GAMES.includes(g.id) && !!window.ArcadiaNet && currentZone() !== 'kids';
let DUEL = null;
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
async function startDuel(id) {
  const g = gameById(id); if (!g || !window.ArcadiaNet) return;
  if (S.kidMode || g.zone === 'kids') return;
  if (!S.ageOk[g.zone]) return setZone(g.zone);
  const gid = id + '-duel';
  const inv = window.ArcadiaNet.takeInvite && window.ArcadiaNet.takeInvite(gid);
  let room = null;
  try { room = await window.ArcadiaNet.lobby({ game: gid, title: g.title + ' Duel', name: S.name, char: S.selected, code: inv && inv.code }); } catch (e) { console.warn(e); }
  if (!room) return;
  const origRandom = Math.random;
  const D = DUEL = { room, g, run: 0, scores: {}, left: {}, match: null, el: null, offs: [], over: false, origRandom,
    name: i => (room.players[i] && room.players[i].name) || `Player ${i + 1}`,
    charOf: i => (room.players[i] && charById(+room.players[i].char)) ? +room.players[i].char : (i ? 3 : 1),
    report(score) { if (room.seat === 'spec' || D.scores[D.run] && D.scores[D.run][room.seat] != null) return; room.send('score', { run: D.run, score }); },
    mount(stage) { D.el && D.el.remove(); D.el = h(`<div class="duel"></div>`); stage.appendChild(D.el); D.draw(); },
    draw() {
      if (!D.el) return;
      const sc = D.scores[D.run] || {};
      const row = i => `<div class="dr ${room.seat === i ? 'me' : ''} ${D.winner === i ? 'win' : ''}"><span class="dav">${charSVG(D.charOf(i), { size: 30 })}</span><span class="dn">${esc(D.name(i))}${room.seat === i ? ' <small>(you)</small>' : ''}</span><b>${sc[i] != null ? fmt(sc[i]) : D.left[i] ? 'left' : '<i class="dots"><i></i><i></i><i></i></i>'}</b></div>`;
      D.el.innerHTML = `<div class="dhead">${icon('globe', 13)}Duel · ${esc(room.code)}${D.match ? ` · <span class="dstake">${esc(D.match.label || 'Staked')}</span>` : ''}</div>${row(0)}${row(1)}`;
    },
    async result() {
      const sc = D.scores[D.run] || {};
      const a = sc[0], b = sc[1];
      const w = a != null && b != null ? (a > b ? 0 : b > a ? 1 : null) : D.left[0] ? 1 : D.left[1] ? 0 : null;
      D.winner = w; D.draw(); D.over = true;
      if (D.match && window.ArcadiaWager && window.ArcadiaWager.settle) { const m = D.match; D.match = null; try { await window.ArcadiaWager.settle(m, w); } catch (e) { console.warn(e); } }
      const me = room.seat, txt = w == null ? "It's a draw" : me === 'spec' ? `${esc(D.name(w))} wins` : w === me ? 'You win the duel' : `${esc(D.name(w))} wins`;
      if (w != null && w === me) { sfx('win'); confetti(140); } else if (me !== 'spec') sfx(w == null ? 'pop' : 'lose');
      const stage = $('#stage');
      $('.duelend', stage) && $('.duelend', stage).remove();
      const ov = h(`<div class="duelend"><div class="dcard">${w != null ? `<div class="dwart">${charSVG(D.charOf(w), { size: 120, pose: 'win', bg: true })}</div>` : ''}<span class="eyebrow">${esc(g.title)} duel</span><h3>${txt}</h3>
        <div class="dscores">${[0, 1].map(i => `<div class="${w === i ? 'w' : ''}"><small>${esc(D.name(i))}</small><b>${sc[i] != null ? fmt(sc[i]) : '—'}</b></div>`).join('<span class="vs">vs</span>')}</div>
        <div class="acts">${me !== 'spec' && !D.left[1 - me] ? `<button class="btn primary" id="rm">${icon('reset', 15)}Rematch</button>` : ''}<button class="btn ghost" id="dx">Exit</button></div></div></div>`);
      stage.appendChild(ov);
      const rm = $('#rm', ov); if (rm) rm.onclick = () => { rm.disabled = true; room.send('rematch', { run: D.run + 1 }); };
      $('#dx', ov).onclick = () => closeGame();
    },
    async begin(run) {
      D.run = run; D.winner = undefined; D.over = false; D.scores[run] = D.scores[run] || {};
      $('.duelend') && $('.duelend').remove();
      if (room.seat !== 'spec' && window.ArcadiaWager && window.ArcadiaWager.online) {
        try { D.match = await window.ArcadiaWager.online({ room, game: gid, title: g.title + ' Duel', players: [D.name(0), D.name(1)] }); } catch (e) { D.match = null; }
      }
      if (DUEL !== D) return;
      if (room.seat === 'spec') { D.spectate(); return; }
      Math.random = mulberry((room.seed >>> 0) + run * 7919);
      if (running) { try { running.inst && running.inst.destroy && running.inst.destroy(); } catch (e) { console.error(e); } running = null; }
      launch(id, false, D);
    },
    spectate() {
      const stage = $('#stage'), root = $('#stage .root');
      root.innerHTML = `<div class="duelspec">${coverSVG(g)}<div class="hshade"></div><div class="dsc"><span class="eyebrow">${icon('eye', 13)} Spectating</span><h3>${esc(g.title)} duel</h3><p>Both players are on their own run. Scores appear here the moment each run ends.</p></div></div>`;
      stage.classList.add('on'); D.mount(stage);
    },
    end() {
      Math.random = origRandom;
      D.offs.forEach(f => { try { f(); } catch { } }); D.offs = [];
      if (D.match && window.ArcadiaWager && window.ArcadiaWager.settle) { try { window.ArcadiaWager.settle(D.match, null); } catch { } D.match = null; }
      try { room.close(); } catch { }
      D.el && D.el.remove(); $('.duelend') && $('.duelend').remove();
      DUEL = null;
    }
  };
  const onMsg = (t, data, msg) => {
    if (DUEL !== D) return;
    if (t === 'score' && data && msg && (msg.seat === 0 || msg.seat === 1)) {
      const r = data.run | 0; (D.scores[r] = D.scores[r] || {})[msg.seat] = data.score | 0;
      if (r === D.run) { D.draw(); if (!msg.mine) toast(`${esc(D.name(msg.seat))} finished: ${fmt(data.score | 0)}`, 2400, icon('globe', 18)); if (D.scores[r][0] != null && D.scores[r][1] != null && !D.over) D.result(); }
    } else if (t === 'rematch' && data && (data.run | 0) > D.run) { D.begin(data.run | 0); }
    else if (t === 'leave' && msg && (msg.seat === 0 || msg.seat === 1) && !msg.mine) { D.left[msg.seat] = true; D.draw(); toast(`${esc(D.name(msg.seat))} left the duel`, 2400, icon('info', 18)); if (!D.over && room.seat !== 'spec') { const sc = D.scores[D.run] || {}; if (sc[room.seat] != null) D.result(); } }
  };
  (room.history || []).forEach(m => { if (m.t !== 'rematch') onMsg(m.t, m.data, m); });
  D.offs.push(room.on('*', (data, msg) => onMsg(msg && msg.t, data, msg)));
  const latest = Math.max(0, ...(room.history || []).filter(m => m.t === 'rematch').map(m => (m.data && m.data.run) | 0));
  D.begin(latest);
  // my own score lands before the opponent's: close out if the opponent already left
  const origReport = D.report; D.report = sc => { origReport(sc); setTimeout(() => { if (DUEL === D && !D.over && D.left[1 - room.seat]) D.result(); }, 400); };
}

// ───────────────────────── WALLET / CHAIN ─────────────────────────
let ethersLib = null, provider = null, signer = null;
async function loadEthers() {
  if (ethersLib) return ethersLib;
  if (window.ethers) return (ethersLib = window.ethers);
  await new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/ethers/6.13.4/ethers.umd.min.js';
    s.onload = res; s.onerror = () => rej(new Error('Could not load ethers.js'));
    document.head.appendChild(s);
  });
  return (ethersLib = window.ethers);
}
async function connectWallet() {
  const eth = window.ethereum;
  if (!eth) {
    return sheet(`${bigIc('wallet')}<h3>No wallet found</h3><p>Install a browser wallet such as MetaMask or Rabby, or open ARCADIA in your wallet app's browser. You can keep playing in guest mode; coins and characters are saved on this device.</p>
      <div class="acts"><button class="btn primary" data-close>Keep playing</button></div>`);
  }
  try {
    const [addr] = await eth.request({ method: 'eth_requestAccounts' });
    const cid = await eth.request({ method: 'eth_chainId' });
    if (parseInt(cid, 16) !== NET.chainId) {
      try { await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: NET.hex }] }); }
      catch (e) {
        if (e && e.code === 4902) await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId: NET.hex, chainName: NET.name, rpcUrls: [NET.rpc], nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }, blockExplorerUrls: [NET.explorer] }] });
        else throw e;
      }
    }
    S.wallet = addr; save(); walletEvt(); sfx('power'); toast(`🔗 Connected to ${NET.name}`);
    if (!eth.__arcadiaBound) {
      eth.__arcadiaBound = true;
      eth.on && eth.on('accountsChanged', a => { S.wallet = a[0] || null; save(); walletEvt(); syncChain(); render(); });
      eth.on && eth.on('chainChanged', () => { provider = signer = null; syncChain(); });
    }
    await syncChain(); render();
  } catch (e) { console.error(e); sfx('error'); toast('⚠️ Wallet: ' + esc((e && (e.shortMessage || e.message)) || 'connection rejected')); }
}
function disconnectWallet() { S.wallet = null; provider = signer = null; save(); walletEvt(); render(); toast('Wallet disconnected'); }
async function contracts() {
  const E = await loadEthers();
  provider = provider || new E.BrowserProvider(window.ethereum);
  signer = signer || await provider.getSigner();
  return {
    E,
    chars: new E.Contract(CONFIG.contracts.characters, ABI.ArcadiaCharacters, signer),
    shop: new E.Contract(CONFIG.contracts.shop, ABI.ArcadiaShop, signer),
    rewards: CONFIG.contracts.rewards ? new E.Contract(CONFIG.contracts.rewards, ABI.ArcadiaRewards, signer) : null
  };
}
async function syncChain() {
  if (!S.wallet || !LIVE() || !window.ethereum) return;
  try {
    const { chars, shop } = await contracts();
    const ids = await chars.tokensOfOwner(S.wallet);
    const nft = {};
    for (const tid of ids) { const t = Number(await chars.typeOf(tid)); (nft[t] = nft[t] || []).push(tid.toString()); }
    S.nft = nft;
    Object.keys(nft).forEach(t => { if (!S.owned.includes(+t)) S.owned.push(+t); });
    // balancesOf returns (ids[], balances[]) — onchain receipts for items bought with ETH
    const [bIds, bBals] = await shop.balancesOf(S.wallet);
    S.chainBoosts = {};
    bIds.forEach((id, i) => { const b = BOOSTS.find(x => x.id === Number(id)); if (b) S.chainBoosts[b.key] = Number(bBals[i]); });
    save(); render();
  } catch (e) { console.warn('chain sync failed', e); }
}
async function txFlow(label, fn) {
  const close = sheet(`<div class="big-ic spin">${icon('reset', 34)}</div><h3>${esc(label)}</h3><p>Confirm in your wallet, then wait for Arbitrum to include the transaction (usually ~1 second).</p>`);
  try {
    const tx = await fn(); const rc = await tx.wait(); close(); sfx('win'); confetti();
    toast(`✅ ${esc(label)} confirmed`);
    sheet(`${bigIc('check', 'ok')}<h3>Done!</h3><p>${esc(label)} is onchain.</p><p class="addr"><a style="color:#8fb4ff" href="${NET.explorer}/tx/${rc.hash}" target="_blank" rel="noopener">View on Arbiscan ↗</a></p><div class="acts"><button class="btn primary" data-close>Nice</button></div>`);
    await syncChain(); return true;
  } catch (e) { close(); console.error(e); sfx('error'); toast('⚠️ ' + esc((e && (e.shortMessage || e.reason || e.message)) || 'Transaction failed').slice(0, 120)); return false; }
}

// ───────────────────────── HOLO TRADING CARDS ─────────────────────────
// Rarity-tiered foil: common = matte, rare = cyan sweep, epic = rainbow + sparkles, legendary = animated gold foil + glow + particles.
const HOLO_LAYERS = '<i class="hl"></i><i class="sp"></i><i class="gl"></i>';
function holoCard(c, { size = 150, pose = 'happy', cls = '' } = {}) {
  return `<div class="holo tcard r-${c.rarity} ${cls}" style="--c:${c.color};--w:${size}px"><div class="hcin"><div class="hart">${charSVG(c.id, { size: size * .9, pose })}</div>
    <div class="hcap"><b>${esc(c.name)}</b><span class="rar r-${c.rarity}">${c.rarity}</span></div></div>${HOLO_LAYERS}</div>`;
}
(function holoTilt() {
  let gyro = false;
  const setV = (el, px, py, on) => {
    el.style.setProperty('--mx', (px * 100).toFixed(1) + '%'); el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
    el.style.setProperty('--rx', ((.5 - py) * 22).toFixed(2) + 'deg'); el.style.setProperty('--ry', ((px - .5) * 26).toFixed(2) + 'deg');
    el.style.setProperty('--pos', (px * 100).toFixed(1) + '% ' + (py * 100).toFixed(1) + '%');
    el.style.setProperty('--hyp', Math.min(1, Math.hypot(px - .5, py - .5) * 2).toFixed(3));
    el.classList.toggle('act', on);
  };
  document.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' && gyro) return;
    const el = e.target.closest && e.target.closest('.holo'); if (!el) return;
    const r = el.getBoundingClientRect(); setV(el, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)), true);
  }, { passive: true });
  document.addEventListener('pointerout', e => {
    const el = e.target.closest && e.target.closest('.holo'); if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
    el.classList.remove('act'); ['--rx', '--ry', '--mx', '--my', '--pos', '--hyp'].forEach(k => el.style.removeProperty(k));
  }, { passive: true });
  window.addEventListener('deviceorientation', e => {
    if (e.gamma == null || e.beta == null) return; gyro = true;
    const px = Math.max(0, Math.min(1, .5 + e.gamma / 50)), py = Math.max(0, Math.min(1, .5 + (e.beta - 40) / 50));
    document.querySelectorAll('.holo').forEach(el => setV(el, px, py, true));
  }, { passive: true });
})();

// ───────────────────────── CHARACTER ACTIONS ─────────────────────────
function buyCharCoins(c) {
  if (S.coins < c.coins) { sfx('error'); return toast(`Need ${fmt(c.coins - S.coins)} more coins — go play!`); }
  S.coins -= c.coins; S.owned.push(c.id); S.selected = c.id; save(); sfx('win'); confetti();
  render();
  sheet(`<div class="big-art">${holoCard(c, { size: 160, pose: 'win', cls: 'reveal' })}</div><h3>${esc(c.name)} unlocked</h3><p>${PERK_TEXT(c.perk)} in every game. Equipped and ready.</p><div class="acts"><button class="btn primary" data-close>Let's play</button></div>`);
}
async function mintChar(c) {
  if (!S.wallet) { toast('Connect your wallet to mint NFTs'); return connectWallet(); }
  if (!LIVE()) {
    return sheet(`<div class="big-art">${holoCard(c, { size: 150, pose: 'happy' })}</div><h3>Mint ${esc(c.name)} · ${c.eth} ETH</h3>
      <p><span class="badge">DEMO MODE</span> Contracts aren't deployed yet, so this mint is simulated on this device. After deployment, this button sends a real <code>buy(${c.id}, 1)</code> transaction on ${NET.name}.</p>
      <div class="acts"><button class="btn ghost" data-close>Cancel</button><button class="btn eth" id="go">Simulate mint</button></div>`, (el, close) => $('#go', el).onclick = () => {
      close(); const tid = 'demo-' + Date.now().toString(36);
      (S.nft[c.id] = S.nft[c.id] || []).push(tid); if (!S.owned.includes(c.id)) S.owned.push(c.id); S.selected = c.id; save();
      sfx('win'); confetti(); render(); sheet(`<div class="big-art">${holoCard(c, { size: 160, pose: 'win', cls: 'reveal' })}</div><h3>${esc(c.name)} minted</h3><p><span class="badge">DEMO</span> Your NFT card is in your collection.</p><div class="acts"><button class="btn primary" data-close>Nice</button></div>`);
    });
  }
  const { E, chars } = await contracts();
  const t = await chars.getType(c.id).catch(() => null);
  const price = t ? (t.priceWei ?? t[3]) : E.parseEther(c.eth);
  await txFlow(`Mint ${c.name}`, () => chars.buy(c.id, 1, { value: price }));
}
function giftChar(c) {
  const toks = S.nft[c.id] || [];
  if (!toks.length) return toast('Only minted NFTs can be gifted');
  sheet(`<div class="big-art">${holoCard(c, { size: 120, pose: 'happy' })}</div><h3>Gift ${esc(c.name)}</h3><p>Send this character NFT to a friend's wallet on ${NET.name}. It leaves your wallet.</p>
    <input class="txt" id="to" placeholder="0x… recipient address" autocomplete="off">
    <div class="acts"><button class="btn ghost" data-close>Cancel</button><button class="btn eth" id="go">Send gift</button></div>`, (el, close) => $('#go', el).onclick = async () => {
    const to = $('#to', el).value.trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(to)) { sfx('error'); return toast('That address doesn\'t look right'); }
    close(); const tid = toks[toks.length - 1];
    if (!LIVE() || String(tid).startsWith('demo-')) {
      toks.pop(); if (!toks.length) { S.owned = S.owned.filter(x => x !== c.id); if (S.selected === c.id) S.selected = S.owned[0] || 1; }
      save(); render(); sfx('whoosh'); return toast(`${c.name} sent to ${short(to)} (demo)`, 2200, icon('gift', 18));
    }
    const { chars } = await contracts();
    await txFlow(`Gift ${c.name}`, () => chars.gift(to, tid));
  });
}
async function claimAirdrop() {
  if (!S.airdrops.welcome && !LIVE()) {
    S.airdrops.welcome = true; if (!S.owned.includes(2)) S.owned.push(2);
    (S.nft[2] = S.nft[2] || []).push('demo-drop'); save(); sfx('win'); confetti(160);
    return sheet(`<div class="big-art">${holoCard(charById(2), { size: 150, pose: 'win', cls: 'reveal' })}</div><h3>Airdrop claimed!</h3><p>Pixel joined your crew with +5% XP. ${LIVE() ? '' : '<span class="badge">DEMO</span> In production this is a Merkle-proof <code>claimAirdrop()</code> call.'}</p><div class="acts"><button class="btn primary" data-close>Let's go</button></div>`, () => render());
  }
  if (!LIVE()) return toast('No airdrops available right now — check back soon');
  if (!S.wallet) { toast('Connect your wallet to check airdrops'); return connectWallet(); }
  if (!CONFIG.airdropApi) return toast('No active airdrop campaign');
  try {
    const r = await fetch(`${CONFIG.airdropApi}/current/${S.wallet}`).then(x => x.json());
    if (!r || !r.proof) return toast('This wallet isn\'t eligible for the current drop');
    const { chars } = await contracts();
    await txFlow('Claim airdrop', () => chars.claimAirdrop(r.typeId, r.proof));
  } catch (e) { toast('⚠️ Airdrop check failed'); }
}

// ───────────────────────── SHOP ACTIONS ─────────────────────────
function buyBoostCoins(b) {
  if (S.coins < b.coins) { sfx('error'); return toast(`Need ${fmt(b.coins - S.coins)} more coins`); }
  S.coins -= b.coins; S.boosts[b.key] = (S.boosts[b.key] || 0) + 1; save(); sfx('coin'); toast(`+1 ${b.name}`, 2000, itemSVG(b.key, 20)); render();
}
async function buyEth(kind, item) {
  if (!S.wallet) { toast('Connect your wallet to buy with ETH'); return connectWallet(); }
  const grant = () => { if (kind === 'pack') { S.coins += item.amount; toast(`🪙 +${fmt(item.amount)} coins`); } else { S.boosts[item.key] = (S.boosts[item.key] || 0) + 1; toast(`+1 ${item.name}`, 2000, itemSVG(item.key, 20)); } save(); render(); };
  if (!LIVE()) {
    return sheet(`<div class="big-art item">${itemSVG(item.key || ['pouch', 'chest', 'vault'][COIN_PACKS.indexOf(item)] , 96)}</div><h3>${esc(item.name)} · ${item.eth} ETH</h3><p><span class="badge">DEMO MODE</span> Simulated purchase. After deployment this calls <code>ArcadiaShop.buy(${item.id}, 1)</code> on ${NET.name}.</p>
      <div class="acts"><button class="btn ghost" data-close>Cancel</button><button class="btn eth" id="go">Simulate</button></div>`, (el, close) => $('#go', el).onclick = () => { close(); sfx('win'); confetti(60); grant(); });
  }
  const { E, shop } = await contracts();
  const price = await shop.price(item.id).catch(() => E.parseEther(item.eth));
  const ok = await txFlow(`Buy ${item.name}`, () => shop.buy(item.id, 1, { value: price }));
  if (ok) grant();
}

// ───────────────────────── RENDER ─────────────────────────
const ZONE_MASCOT = { kids: 101, teen: 3, adult: 7 };
const PVP_GAMES = ['ayo', 'draughts', 'whot', 'ludo', 'chess', 'xo'];
const QUEST_IC = { rounds: 'play', coins_earned: 'coin', enemies: 'bolt', distance: 'bolt', merges: 'sparkle', board_wins: 'trophy', card_wins: 'trophy', ludo_wins: 'trophy', blocks: 'sparkle', tycoon_milestones: 'coin', correct_answers: 'check', kids_rounds: 'book' };
const qIcon = k => QUEST_IC[k] === 'coin' ? coinSVG(22) : icon(QUEST_IC[k] || 'quests', 22);
const curIcon = (kids, s = 18) => kids ? starSVG(s) : coinSVG(s);
const logoSVG = () => { const u = 'lgm' + (++artSeq); return `<svg class="mark" viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><defs><linearGradient id="${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8f7dff"/><stop offset="1" stop-color="#3ad0ff"/></linearGradient></defs><path d="M20 2l16 9v18l-16 9-16-9V11z" fill="url(#${u})"/><path d="M20 9l9.5 20h-4.2L20 17.5 14.7 29h-4.2z" fill="#fff"/><path d="M16.2 24.5h7.6" stroke="#0b0a1f" stroke-width="2.4"/></svg>`; };
function updateTop() {
  const kids = currentZone() === 'kids';
  $('#cur').innerHTML = `${curIcon(kids)}<b>${fmt(kids ? S.stars : S.coins)}</b>`;
  $('#cur').className = 'chip cur ' + (kids ? 'star' : 'coin');
  const need = xpFor(S.level), pct = Math.min(1, S.xp / need), C = 2 * Math.PI * 15;
  $('#lvl').innerHTML = `<svg width="38" height="38" viewBox="0 0 38 38"><circle cx="19" cy="19" r="15" stroke="rgba(255,255,255,.1)" stroke-width="3.5" fill="none"/><circle cx="19" cy="19" r="15" stroke="var(--za)" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg><span>${S.level}</span>`;
  $('#lvl').title = `Level ${S.level} · ${S.xp}/${need} XP`;
  const w = $('#wallet');
  w.style.display = kids ? 'none' : '';
  w.className = 'wallet' + (S.wallet ? ' on' : '');
  w.innerHTML = S.wallet ? `<span class="dot"></span><span class="wl">${short(S.wallet)}</span>` : `${icon('wallet', 17)}<span class="wl">Connect</span>`;
}
function updatePips() {
  const p = $('nav [data-v=quests] .pip'); if (p) p.style.display = questPending() ? '' : 'none';
}
let view = 'play', lastZone = null;
function render() {
  ensureQuests();
  const z = currentZone(), kids = z === 'kids';
  const app = $('#app');
  app.classList.toggle('kids', kids); app.dataset.zone = z;
  updateTop();
  if (kids && (view === 'shop' || view === 'market')) view = 'play';
  document.querySelectorAll('nav button').forEach(b => {
    b.classList.toggle('on', b.dataset.v === view);
    if (b.dataset.v === 'shop') b.style.display = kids ? 'none' : '';
    if (b.dataset.v === 'market') b.style.display = kids || !window.ArcadiaWager ? 'none' : '';   // WAGER MARKET (wager_market_dev)
  });
  $('nav [data-v=chars] .lbl').textContent = kids ? 'Buddies' : 'Characters';
  const ch = kids ? charById(S.selectedBuddy) : charById(S.selected);
  $('#railme').innerHTML = `<span class="av">${charSVG(ch.id, { size: 44 })}</span><span><b>${esc(S.name)}</b><small>Level ${S.level} · ${esc(ch.name)}</small></span>`;
  updatePips();
  const m = $('main');
  m.innerHTML = '';
  m.appendChild(({ play: viewPlay, chars: viewChars, shop: viewShop, quests: viewQuests, me: viewMe, market: () => (window.ArcadiaWager ? ArcadiaWager.marketView() : h('<div class="view"></div>')) })[view]());   // market: WAGER MARKET (wager_market_dev)
  if (lastZone !== z) { lastZone = z; try { window.dispatchEvent(new CustomEvent('arcadia:zone', { detail: { zone: z, kidMode: !!S.kidMode } })); } catch { } }
}
const sec = (title, sub, extra = '') => h(`<div class="sec"><div><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}</div>${extra}</div>`);
const HOLO_GAMES = ['xo'];   // hub cards rendered as foil trading cards
function gameCard(g, opt = {}) {
  const b = S.best[g.id], kids = g.zone === 'kids', pvp = PVP_GAMES.includes(g.id) && currentZone() !== 'kids';
  const foil = HOLO_GAMES.includes(g.id);
  const el = h(`<button class="card ${kids ? 'k' : ''} ${foil ? 'foilcard holo r-legendary' : ''}" style="--c:${g.color}" data-g="${g.id}">
    <span class="art">${coverSVG(g)}${foil ? HOLO_LAYERS : ''}${b ? `<span class="best">${icon('trophy', 13)}${fmt(b)}</span>` : ''}${pvp ? `<span class="pvp">${icon('globe', 13)}Online</span>` : !kids && currentZone() !== 'kids' && window.ArcadiaNet ? `<span class="pvp duel">${icon('globe', 13)}Duel</span>` : ''}</span>
    <span class="meta"><span class="t">${esc(g.title)}</span><span class="d">${esc(g.tagline)}</span>
    ${g.learns ? `<span class="learn">${icon('book', 13)}${esc(g.learns)}</span>` : `<span class="tags"><span class="zt z-${g.zone}">${ZONES[g.zone].name}</span>${S.plays[g.id] ? `<span>${S.plays[g.id]} plays</span>` : '<span class="new">New</span>'}</span>`}</span></button>`);
  el.onclick = () => { sfx('click'); openGameSheet(g.id); };
  return el;
}
function rail(gs, cls = '') { const r = h(`<div class="rail-row ${cls}"></div>`); gs.forEach(g => r.appendChild(gameCard(g))); return r; }
function streakPanel(kids) {
  const claim = streakClaimable();
  const pos = ((S.streak.count || 0) - (claim ? 0 : 1)) % 7;
  const sp = h(`<div class="panel streakp"><div class="row"><span class="flame">${icon('flame', 22)}</span><div style="flex:1;min-width:0"><div class="pt">${S.streak.count || 0}-day streak</div><div class="ps">Rewards grow every day until day 7.</div></div>
    ${claim ? `<button class="btn gold sm" id="cs">Claim</button>` : `<span class="chip ok">${icon('check', 14)}Claimed</span>`}</div>
    <div class="streak">${STREAK_REWARDS.map((r, i) => { const done = i < pos || (!claim && i === pos), tdy = claim && i === pos;
      return `<div class="d ${done ? 'done' : ''} ${tdy ? 'today' : ''} ${i === 6 ? 'gift' : ''}"><small>Day ${i + 1}</small><span class="di">${i === 6 ? icon('gift', 18) : done ? icon('check', 16) : curIcon(kids, 16)}</span><b>${kids ? Math.ceil(r / 10) : r}</b></div>`; }).join('')}</div></div>`);
  const cs = $('#cs', sp); if (cs) cs.onclick = claimStreak;
  return sp;
}
function viewPlay() {
  const z = currentZone(), kids = z === 'kids';
  const v = h(`<div class="view play"></div>`);
  const zt = h(`<div class="zones" role="tablist">${Object.entries(ZONES).map(([k, Z]) => `<button class="zone ${k === z ? 'active' : ''}" data-z="${k}" role="tab"><span class="zm">${charSVG(ZONE_MASCOT[k], { size: 46, pose: k === z ? 'happy' : 'idle' })}</span><span class="zl"><b>${Z.name}</b><small>${Z.age} · ${Z.blurb}</small></span>${k !== 'kids' && !S.ageOk[k] ? `<span class="zlock">${icon('lock', 12)}</span>` : ''}</button>`).join('')}</div>`);
  zt.querySelectorAll('.zone').forEach(b => b.onclick = () => setZone(b.dataset.z));
  v.appendChild(zt);
  if (S.kidMode) v.appendChild(h(`<div class="kidsbanner">${icon('lock', 18)}<span><b>Kid Mode is on.</b> No purchases, no wallet, just learning and fun. A grown-up can turn it off in Profile.</span></div>`));
  const list = games().filter(g => g.zone === z || (z === 'adult' && g.zone === 'teen'));
  const order = { adult: ['arb-escape', 'tycoon-tower'], teen: ['neon-dash', 'ayo'], kids: [] }[z];
  const pick = order.map(gameById).find(g => g && list.includes(g) && !(S.plays[g.id] > 3));
  const feat = pick || list.slice().sort((a, b) => (S.plays[a.id] || 0) - (S.plays[b.id] || 0))[0];
  const top = h(`<div class="toprow"></div>`);
  if (feat) {
    const hero = h(`<div class="hero" style="--c:${feat.color}">${coverSVG(feat, 'hb')}<div class="hshade"></div>
      <div class="hc"><span class="tag">${kids ? icon('sparkle', 13) + "Today's adventure" : icon('flame', 13) + 'Featured'}</span>
      <h3>${esc(feat.title)}</h3><p>${esc(feat.tagline)}</p>
      <div class="row"><button class="btn primary">${icon('play', 16)}Play now</button>${S.best[feat.id] ? `<span class="chip glass">${icon('trophy', 14)}Best ${fmt(S.best[feat.id])}</span>` : ''}</div></div></div>`);
    hero.onclick = () => { sfx('click'); openGameSheet(feat.id); };
    top.appendChild(hero);
  }
  const side = h(`<div class="side"></div>`);
  side.appendChild(streakPanel(kids));
  ensureQuests();
  const qs = S.quests[kids ? 'kids' : 'main'], qd = qs.filter(q => q.have >= q.n).length;
  const qp = h(`<button class="panel qmini"><span class="qring" style="--p:${qd / qs.length}">${qd}/${qs.length}</span><span style="flex:1;text-align:left"><b>Daily quests</b><small>${qs.map(q => esc(q.text)).slice(0, 1)}${qs.length > 1 ? ` and ${qs.length - 1} more` : ''}</small></span>${icon('chevron', 18)}</button>`);
  qp.onclick = () => { view = 'quests'; sfx('click'); render(); };
  side.appendChild(qp);
  top.appendChild(side);
  v.appendChild(top);
  if (!list.length) v.appendChild(h(`<div class="empty">Games are loading…</div>`));
  if (kids) {
    v.appendChild(sec('Learning games', `${list.length} games · every one teaches something real`));
    v.appendChild(rail(list, 'grid2'));
  } else {
    const GENRES = [
      ['Board & Cards', 'Naija classics vs CPU or a friend. PvP matches can be staked.', ['ayo', 'draughts', 'whot', 'ludo']],
      ['Action', 'Fast runs, high scores', ['arb-escape', 'neon-dash', 'sky-stack']],
      ['Puzzle & Idle', 'Think, merge, build', ['merge-mania', 'tycoon-tower']]
    ];
    const placed = new Set();
    GENRES.forEach(([name, sub, ids]) => {
      const gs = ids.map(id => list.find(g => g.id === id)).filter(Boolean);
      if (!gs.length) return;
      gs.forEach(g => placed.add(g.id));
      v.appendChild(sec(name, sub)); v.appendChild(rail(gs));
    });
    const rest = list.filter(g => !placed.has(g.id));
    if (rest.length) { v.appendChild(sec('More games', '')); v.appendChild(rail(rest)); }
    const others = games().filter(g => g.zone !== z && g.zone !== 'kids' && !(z === 'adult' && g.zone === 'teen'));
    if (others.length) { v.appendChild(sec('Also on ARCADIA', 'From the Adults zone')); v.appendChild(rail(others)); }
  }
  v.appendChild(h(`<div class="foot">ARCADIA · ${games().length} games · built on Arbitrum</div>`));
  return v;
}
function charCard(c, kids) {
  const own = kids ? S.ownedBuddies.includes(c.id) : S.owned.includes(c.id);
  const sel = kids ? S.selectedBuddy === c.id : S.selected === c.id, nfts = kids ? 0 : (S.nft[c.id] || []).length;
  const el = h(`<div class="char holo r-${c.rarity} ${c.rarity} ${sel ? 'sel' : ''} ${own ? 'own' : 'locked'}" style="--c:${c.color}">
    <div class="frame"><div class="rays"></div>${charSVG(c.id, { size: 150, pose: sel ? 'happy' : 'idle' })}
      ${sel ? `<span class="flag eq">${icon('check', 12)}${kids ? 'Playing' : 'Equipped'}</span>` : own ? `<span class="flag">${kids ? 'Friend' : 'Owned'}</span>` : `<span class="flag lk">${icon('lock', 12)}</span>`}
      ${nfts ? `<span class="nft">NFT ×${nfts}</span>` : ''}${HOLO_LAYERS}</div>
    <div class="info"><div class="nm">${c.name}</div><div class="rar r-${c.rarity}">${c.rarity}</div><div class="pk">${kids ? (own ? 'Learning buddy' : `Unlocks at ${c.stars} stars`) : PERK_TEXT(c.perk)}</div><div class="acts"></div></div></div>`);
  const acts = $('.acts', el);
  const add = (label, cls, fn) => { const b = h(`<button class="btn sm ${cls}">${label}</button>`); b.onclick = (e) => { e.stopPropagation(); sfx('click'); fn(); }; acts.appendChild(b); };
  if (kids) {
    add(own ? (sel ? 'Playing' : 'Play as') : `${starSVG(14)} ${c.stars}`, own ? (sel ? 'ghost' : 'primary') : 'gold', () => {
      if (own) { S.selectedBuddy = c.id; sfx('pop'); }
      else if (S.stars >= c.stars) { S.ownedBuddies.push(c.id); S.selectedBuddy = c.id; sfx('win'); confetti(); toast(`${c.name} is your new buddy!`, 2200, starSVG(18)); }
      else { sfx('error'); toast(`${c.stars - S.stars} more stars to go. You can do it!`, 2200, starSVG(18)); return; }
      save(); render();
    });
    return el;
  }
  if (own) add(sel ? 'Equipped' : 'Equip', sel ? 'ghost' : 'primary', () => { S.selected = c.id; save(); render(); toast(`${c.name} equipped`, 2000, icon('check', 18)); });
  else if (c.coins) add(`${coinSVG(14)} ${fmt(c.coins)}`, 'gold', () => buyCharCoins(c));
  add(`Mint ${ethMark(12)} ${c.eth}`, 'eth', () => mintChar(c));
  if (nfts) add(`${icon('gift', 14)} Gift`, 'ghost', () => giftChar(c));
  return el;
}
function viewChars() {
  const kids = currentZone() === 'kids';
  const v = h(`<div class="view chars-v"></div>`);
  const list = kids ? BUDDIES : CHARACTERS, ch = kids ? charById(S.selectedBuddy) : charById(S.selected);
  const owned = list.filter(c => (kids ? S.ownedBuddies : S.owned).includes(c.id)).length;
  v.appendChild(h(`<div class="showcase ${ch.rarity}" style="--c:${ch.color}"><div class="stagebg"></div><div class="podium">${holoCard(ch, { size: 150, pose: 'happy' })}</div>
    <div class="scinfo"><span class="eyebrow">${kids ? 'Your buddy' : 'Equipped'}</span><h1>${ch.name}</h1><div class="rar r-${ch.rarity}">${ch.rarity}</div>
    <p>${kids ? 'Earn stars by learning to unlock more friends. Buddies are always free.' : `${PERK_TEXT(ch.perk)} in every game.`}</p>
    <div class="row"><span class="chip">${icon('chars', 14)}<b>${owned}</b>/${list.length} collected</span>${kids ? `<span class="chip star">${starSVG(15)}<b>${fmt(S.stars)}</b></span>` : ''}</div></div></div>`));
  if (!kids) {
    const ap = h(`<div class="panel drop"><span class="dropic">${icon('parachute', 26)}</span><div style="flex:1;min-width:0"><div class="pt">Airdrops</div><div class="ps">${S.airdrops.welcome ? 'Watch this space for the next drop.' : 'A free welcome character is waiting for you.'}</div></div><button class="btn sm ${S.airdrops.welcome ? 'ghost' : 'gold'}" id="ad">${S.airdrops.welcome ? 'Check' : 'Claim'}</button></div>`);
    $('#ad', ap).onclick = claimAirdrop; v.appendChild(ap);
  }
  v.appendChild(sec(kids ? 'Your buddies' : 'Collection', kids ? 'Earn stars by learning to unlock friends.' : 'Every perk works in every game. Mint on Arbitrum to own, trade or gift.'));
  const g = h(`<div class="chars"></div>`);
  list.forEach(c => g.appendChild(charCard(c, kids)));
  v.appendChild(g);
  if (!kids) v.appendChild(h(`<p class="note">Legendary characters are NFT-only with a capped supply. Characters unlocked with coins live on this device; mint them to own them onchain, tradeable on any Arbitrum NFT marketplace with 5% creator royalties.</p>`));
  return v;
}
function viewShop() {
  const v = h(`<div class="view shop-v"></div>`);
  v.appendChild(h(`<div class="banner shopb"><div><span class="eyebrow">ARCADIA Shop</span><h1>Fixed prices.<br>No mystery boxes.</h1><p>Every item does exactly what it says. Pay with coins you earn, or ETH on ${NET.name}.</p></div><div class="bart">${itemSVG('shield', 64)}${itemSVG('revive', 72)}${itemSVG('doubleCoins', 64)}</div></div>`));
  v.appendChild(sec('Boosts', 'For teen and adult games'));
  const g = h(`<div class="shop"></div>`);
  BOOSTS.forEach(b => {
    const el = h(`<div class="item"><div class="iart">${itemSVG(b.key, 60)}<span class="ow">×${S.boosts[b.key] || 0}</span></div><div class="nm">${b.name}</div><div class="ds">${b.desc}</div>
      <div class="buy"><button class="btn sm gold">${coinSVG(14)} ${b.coins}</button><button class="btn sm eth">${ethMark(12)} ${b.eth}</button></div></div>`);
    const [bc, be] = el.querySelectorAll('button');
    bc.onclick = () => buyBoostCoins(b); be.onclick = () => buyEth('boost', b);
    g.appendChild(el);
  });
  v.appendChild(g);
  v.appendChild(sec('Coin packs', `Paid in ETH on ${NET.name}`));
  const g2 = h(`<div class="shop packs"></div>`);
  COIN_PACKS.forEach((p, i) => {
    const el = h(`<div class="item pack ${p.tag ? 'hot' : ''}">${p.tag ? `<span class="ribbon">${p.tag}</span>` : ''}<div class="iart">${itemSVG(['pouch', 'chest', 'vault'][i], 64)}</div><div class="nm">${p.name}</div><div class="amt">${coinSVG(16)}${fmt(p.amount)}</div><button class="btn sm eth">${ethMark(12)} ${p.eth} ETH</button></div>`);
    $('button', el).onclick = () => buyEth('pack', p); g2.appendChild(el);
  });
  v.appendChild(g2);
  v.appendChild(h(`<p class="note">${LIVE() ? `Purchases settle on ${NET.name}.` : '<span class="badge">DEMO MODE</span> Contracts not deployed yet: ETH purchases are simulated on this device.'} The Kids zone never shows the shop.</p>`));
  return v;
}
function viewQuests() {
  ensureQuests();
  const kids = currentZone() === 'kids', set = kids ? 'kids' : 'main', qs = S.quests[set];
  const v = h(`<div class="view quests-v"></div>`);
  const done = qs.filter(q => q.claimed).length;
  v.appendChild(h(`<div class="banner questb"><div><span class="eyebrow">Daily quests</span><h1>${done}/${qs.length} complete</h1><p>New quests every day. Clear them all for ${kids ? '25 bonus stars' : '200 coins and a Revive'}.</p></div><span class="qring big" style="--p:${done / qs.length}">${Math.round(done / qs.length * 100)}%</span></div>`));
  v.appendChild(streakPanel(kids));
  v.appendChild(sec('Today', ''));
  qs.forEach(q => {
    const ok = q.have >= q.n;
    const el = h(`<div class="quest ${ok ? 'done' : ''} ${q.claimed ? 'claimed' : ''}"><div class="qi">${qIcon(q.key)}</div><div style="flex:1;min-width:0"><div class="qt">${esc(q.text)}</div><div class="bar"><i style="width:${(q.have / q.n) * 100}%"></i></div><div class="qm"><span>${fmt(q.have)} / ${fmt(q.n)}</span><span class="rw">${curIcon(kids, 14)} ${q.reward}</span></div></div>
      ${q.claimed ? `<span class="chip ok">${icon('check', 14)}</span>` : `<button class="btn sm ${ok ? 'gold' : 'ghost'}" ${ok ? '' : 'disabled'}>Claim</button>`}</div>`);
    const b = $('button', el);
    if (b) b.onclick = () => {
      q.claimed = true; if (kids) S.stars += q.reward; else S.coins += q.reward; addXP(25); sfx('coin'); toast(`+${q.reward} ${kids ? 'stars' : 'coins'}`, 2000, curIcon(kids, 18));
      if (qs.every(x => x.claimed) && !S.quests.bonusClaimed[set]) {
        S.quests.bonusClaimed[set] = true;
        if (kids) { S.stars += 25; toast('All quests done! +25 stars', 2600, icon('trophy', 18)); } else { S.coins += 200; S.boosts.revive++; toast('All quests done! +200 coins and +1 Revive', 2600, icon('trophy', 18)); }
        confetti(150); sfx('win');
      }
      save(); render();
    };
    v.appendChild(el);
  });
  v.appendChild(sec('Your records', 'Personal bests on this device'));
  const rows = games().filter(g => (kids ? g.zone === 'kids' : g.zone !== 'kids')).map(g => `<div class="rec"><span class="th">${coverSVG(g)}</span><span class="rt"><b>${esc(g.title)}</b><small>${S.plays[g.id] || 0} plays</small></span><span class="rv">${S.best[g.id] ? fmt(S.best[g.id]) : '—'}</span></div>`).join('');
  v.appendChild(h(`<div class="panel recs">${rows}</div>`));
  return v;
}
function viewMe() {
  const kids = currentZone() === 'kids';
  const ch = kids ? charById(S.selectedBuddy) : charById(S.selected);
  const need = xpFor(S.level);
  const v = h(`<div class="view me-v"></div>`);
  v.appendChild(h(`<div class="profile" style="--c:${ch.color}"><div class="pav">${charSVG(ch.id, { size: 132, pose: 'happy', bg: true })}</div>
    <div class="pinfo"><span class="eyebrow">Player profile</span><h1>${esc(S.name)}</h1><div class="lvlbar"><span>Level ${S.level}</span><div class="bar"><i style="width:${Math.min(100, S.xp / need * 100)}%"></i></div><small>${fmt(S.xp)} / ${fmt(need)} XP</small></div></div>
    <div class="stats"><div><b>${S.stats.rounds}</b><small>Rounds</small></div><div><b>${kids ? fmt(S.stars) : fmt(S.stats.coins)}</b><small>${kids ? 'Stars' : 'Coins earned'}</small></div><div><b>${S.streak.count}</b><small>Day streak</small></div><div><b>${(kids ? S.ownedBuddies : S.owned).length}</b><small>${kids ? 'Buddies' : 'Characters'}</small></div></div></div>`));
  if (!kids) {
    const nm = h(`<div class="cols2"><div class="panel"><div class="pt">Player name</div><input class="txt" maxlength="16" value="${esc(S.name)}" aria-label="Player name"></div>
      <div class="wcard ${S.wallet ? 'on' : ''}"><div class="wtop"><span class="net">${arbSVG(20)}${NET.name}</span><span class="wst">${S.wallet ? '<span class="dot"></span>Connected' : 'Not connected'}</span></div>
      <div class="waddr">${S.wallet ? esc(S.wallet) : 'Connect a wallet to mint characters, buy with ETH and stake PvP matches.'}</div>
      <div class="wacts">${S.wallet ? `<a class="btn sm ghost" target="_blank" rel="noopener" href="${NET.explorer}/address/${S.wallet}">Arbiscan ${icon('link', 14)}</a><button class="btn sm ghost" id="dc">Disconnect</button>` : `<button class="btn sm primary" id="cw">${icon('wallet', 15)}Connect wallet</button>`}</div>
      <div class="wnote">${LIVE() ? 'Contracts live: NFTs and purchases are onchain.' : '<span class="badge">DEMO</span> Deploy the contracts and set ARCADIA_CONFIG to go live.'}</div></div></div>`);
    $('input', nm).onchange = e => { S.name = e.target.value.trim().slice(0, 16) || 'Player'; save(); render(); };
    const cw = $('#cw', nm); if (cw) cw.onclick = connectWallet;
    const dc = $('#dc', nm); if (dc) dc.onclick = disconnectWallet;
    v.appendChild(nm);
  }
  const st = h(`<div class="panel settings"><div class="pt">Settings</div>
    <div class="toggle"><span>${icon('sound', 18)}Sound effects</span><div class="sw ${S.muted ? '' : 'on'}" id="mu" role="switch"></div></div>
    <div class="toggle"><span>${icon('lock', 18)}<span>Kid Mode<small>Locks the app to the Kids zone. No shop, no wallet.</small></span></span><div class="sw ${S.kidMode ? 'on' : ''}" id="km" role="switch"></div></div>
    <button class="btn ghost sm wide" id="rs">${icon('reset', 15)}Reset progress on this device</button></div>`);
  $('#mu', st).onclick = () => { S.muted = !S.muted; save(); render(); };
  $('#km', st).onclick = () => {
    if (S.kidMode) parentGate(() => { S.kidMode = false; save(); render(); toast('Kid Mode off', 2000, icon('lock', 18)); }, 'Solve this to turn off Kid Mode.');
    else { S.kidMode = true; S.zone = 'kids'; view = 'play'; save(); render(); toast('Kid Mode on', 2000, icon('lock', 18)); }
  };
  $('#rs', st).onclick = () => (S.kidMode ? parentGate : (f) => f())(() => sheet(`${bigIc('reset', 'warn')}<h3>Reset everything?</h3><p>Coins, characters unlocked with coins, quests and bests on this device will be wiped. Onchain NFTs are not affected.</p><div class="acts"><button class="btn ghost" data-close>Cancel</button><button class="btn danger" id="y">Reset</button></div>`, (el, close) => $('#y', el).onclick = () => { S = fresh(); save(); close(); view = 'play'; render(); }));
  v.appendChild(st);
  v.appendChild(h(`<div class="foot">ARCADIA · built on Arbitrum · ${games().length} games</div>`));
  return v;
}

// ───────────────────────── BOOT ─────────────────────────
function boot() {
  document.body.insertAdjacentHTML('beforeend', `
  <div id="app"><div class="bgfx"></div>
    <header class="top"><div class="logo">${logoSVG()}<span>ARCADIA<small>on Arbitrum</small></span></div><div class="spacer"></div>
      <div id="cur" class="chip cur coin"></div><div id="lvl" class="lvl"></div><button id="wallet" class="wallet"></button></header>
    <main></main>
    <nav aria-label="Main">
      <div class="brand">${logoSVG()}<span>ARCADIA<small>on Arbitrum</small></span></div>
      <button data-v="play"><span class="i">${icon('play', 22)}</span><span>Play</span></button>
      <button data-v="chars"><span class="i">${icon('chars', 22)}</span><span class="lbl">Characters</span></button>
      <button data-v="shop"><span class="i">${icon('shop', 22)}</span><span>Shop</span></button>
      <!-- WAGER MARKET (wager_market_dev) --><button data-v="market"><span class="i"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></svg></span><span>Market</span></button>
      <button data-v="quests"><span class="i">${icon('quests', 22)}</span><span>Quests</span><span class="pip" style="display:none"></span></button>
      <button data-v="me"><span class="i">${icon('me', 22)}</span><span>Profile</span></button>
      <div class="railme" id="railme"></div>
    </nav>
    <div id="market-anchor" aria-hidden="true"></div>
  </div>
  <div id="stage"><div class="root"></div><button class="x" title="Exit game" aria-label="Exit game">${icon('close', 14)}</button></div>
  <div id="toasts"></div>`);
  document.querySelectorAll('nav button').forEach(b => b.onclick = () => { view = b.dataset.v; sfx('click'); render(); $('main').scrollTop = 0; });
  $('#railme').onclick = () => { view = 'me'; sfx('click'); render(); };
  $('#wallet').onclick = () => S.wallet ? (view = 'me', render()) : connectWallet();
  $('#stage .x').onclick = () => closeGame();
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && running) closeGame(); });
  if (S.kidMode) S.zone = 'kids';
  if (!S.ageOk[S.zone] && S.zone !== 'kids') S.zone = 'kids';
  render();
  if (S.wallet && window.ethereum) window.ethereum.request({ method: 'eth_accounts' }).then(a => { S.wallet = a[0] || null; save(); walletEvt(); render(); syncChain(); }).catch(() => { });
  // first-visit welcome: pick an audience
  if (!S.welcomed) {
    S.welcomed = true; save();
    sheet(`<div class="wel">${[101, 3, 7].map((id, i) => `<span style="--i:${i}">${charSVG(id, { size: 104, pose: 'happy' })}</span>`).join('')}</div><h3 class="c">Welcome to ARCADIA</h3><p class="c">${games().length} games across three zones. Earn coins, level up, collect characters and own them as NFTs on Arbitrum.</p>
      <div class="acts col"><button class="btn primary" data-z="kids">${icon('kid', 18)}I'm setting this up for a child</button><button class="btn ghost" data-z="teen">I'm 13 or older</button><button class="btn ghost" data-z="adult">I'm 18 or older</button></div>`, (el, close) => {
      el.querySelectorAll('[data-z]').forEach(b => b.onclick = () => {
        close(); const z = b.dataset.z;
        if (z === 'kids') { S.zone = 'kids'; S.kidMode = true; save(); render(); toast('Kid Mode on. A grown-up can turn it off in Profile.', 2600, icon('lock', 18)); }
        else { S.ageOk.teen = true; if (z === 'adult') S.ageOk.adult = true; S.zone = z; save(); render(); }
        sfx('win');
      });
    });
  }
}
function walletEvt() { try { window.dispatchEvent(new CustomEvent('arcadia:wallet', { detail: { address: S.wallet } })); } catch { } }
// Public surface used by games, dev scripts and shell/wager.js
window.ArcadiaShell = { duel: () => DUEL, startDuel,
  state: () => S, launch, closeGame, render,
  zone: () => currentZone(),
  isKidMode: () => !!S.kidMode || currentZone() === 'kids',
  ageOk: z => z === 'kids' || !!S.ageOk[z],
  wallet: {
    address: () => S.wallet || null,
    provider: () => window.ethereum || null,           // EIP-1193 provider (null in guest mode)
    connect: () => connectWallet(),
    ethers: () => loadEthers(),
    network: () => ({ ...NET })
  },
  toast: (text, ms) => toast(esc(text), ms),
  sheet, confetti, sfx,
  icons: { icon, coin: coinSVG, star: starSVG, arb: arbSVG }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
