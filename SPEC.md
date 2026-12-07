# ARCADIA — Game Module Contract

ARCADIA is an onchain game suite on Arbitrum. The shell (hub, wallet, XP, coins, shop, NFT characters)
lives in `shell/`. Every game is ONE self-contained vanilla-JS file in `games/<id>.js` that
registers itself with the shell. All games are bundled into a single HTML page by `build.py`.

## Hard rules for every game file
- Vanilla JS only (ES2020). NO external libraries, NO imports, NO network requests, NO images/fonts files.
  Art = canvas drawing, gradients, particles, emoji. Make it look GOOD: neon/glow, juice, screen shake,
  particles, easing, floating score text. Polish matters more than feature count.
- Wrap the whole file in an IIFE. Do not define globals other than calling `ArcadeGames.register`.
- Never use alert/confirm/prompt. Never use localStorage directly (use `api.storage`).
- Must work with mouse, touch AND keyboard. Must work on a phone in portrait (~380x700) and desktop.
- The game gets a `root` <div> that fills the play area. Create your own canvas/DOM inside it,
  size from `root.clientWidth/clientHeight`, handle window resize (use devicePixelRatio).
- `destroy()` MUST cancel every requestAnimationFrame/timer and remove every event listener
  (including ones on window/document). The shell calls it when the player exits.
- Include your own start screen ("Tap to start" + how to play in one line), pause on visibility
  change, and a game-over/round-end screen with score, best, "Play again" and "Exit" (calls api.exit()).
- Keep CSS scoped: prefix any class names with the game id, or use inline styles.
- Target 500–1000 lines per game. Must pass `node --check games/<id>.js`.

## Registration
```js
(() => {
  ArcadeGames.register({
    id: 'neon-dash',            // kebab-case, matches filename
    title: 'Neon Dash',
    zone: 'kids' | 'teen' | 'adult',
    tagline: 'One-line hook',
    icon: '⚡',                  // single emoji for the hub card
    color: '#ff2bd6',            // accent colour for the hub card
    learns: 'Times tables',     // kids games only: what the child learns
    create(root, api) {
      // build game...
      return { destroy() { /* full cleanup */ } };
    }
  });
})();
```

## The `api` object (provided by the shell)
```js
api.zone                      // 'kids' | 'teen' | 'adult'
api.isKids                    // boolean
api.character                 // { id, name, emoji, color, rarity, perk: { type, value } }
                              //   perk.type: 'coinBoost' (value = 0.1 → +10% coins),
                              //   'xpBoost', 'extraLife' (value = 1), 'shield', 'magnet', 'none'
                              //   Use character.emoji + color to draw the player avatar where it fits,
                              //   and apply perks where they make sense (extraLife, shield, magnet).
api.reward({ coins, xp, reason })   // grant currency at round end / milestones. Shell applies boosts,
                              //   shows a toast, updates quests. Typical round: 10–150 coins, 20–200 xp.
api.reportScore(score)        // → { best, isNewBest }. Call once at game over.
api.progress(key, amount)     // quest hooks, e.g. api.progress('correct_answers', 1),
                              //   api.progress('enemies', 5), api.progress('rounds', 1)
api.useBoost(name)            // name: 'shield' | 'revive' | 'doubleCoins' | 'slowmo'
                              //   → true if the player owned one (it is consumed). Always false in kids zone.
                              //   Offer revive on game over ("Use Revive ❤️ (n)") when api.boostCount('revive')>0.
api.boostCount(name)          // → number owned
api.sfx(name)                 // 'click','coin','hit','win','lose','power','level','pop','whoosh','error'
api.haptic(ms)                // vibrate if supported
api.toast(text)
api.storage.get(key, fallback) / api.storage.set(key, value)   // per-game persistent JSON storage
api.exit()                    // return to hub
```

## Design goals by zone
- **kids** (ages ~5–12): bright, friendly, big tap targets, encouraging feedback, never punishing.
  Every game teaches a real subject and adapts difficulty (start easy, ramp on streaks, ease off on misses).
  Offer an age band picker on the start screen (5–7, 8–10, 11–12) and store it. Short sessions (2–4 min).
  NO purchases, NO boosts, NO timers that cause stress for the youngest band. Celebrate learning ("You
  learned 12 facts!"). Show what was learned at round end.
- **teen / adult**: compulsively replayable. Fast restart (one tap), tight feel, escalating difficulty,
  combos/multipliers, near-miss tension, visible progression inside a run, "best score" chase,
  satisfying juice. Honest mechanics — no paid randomness.
