// Battle animations: entries, hits and effects with the Web Animations API; the moves themselves
// come from Pokémon Showdown (moveAnims.ts).
import { parseDetails, parseIdent } from '../engine/protocol';
import type { Message, SideId } from '../engine/protocol';
import { toID } from '../engine/sim';
import type { Key } from './battleView';
import { playShowdownAnim } from './moveAnims';
import { playCry, playSfx } from './sound';
import { Dex } from '../engine/sim';

const FX_URL = 'https://play.pokemonshowdown.com/fx/';

export interface Stage {
  field: HTMLElement;
  /** The moving part of the Pokémon in that place (null while nobody is there). */
  mon(key: Key): HTMLElement | null;
  /** True when the player pressed "skip": everything finishes at once. */
  fast(): boolean;
  /** Plays the character's throwing frames. */
  throwBall(side: SideId): Promise<void>;
}

export const keyOf = (ident: string | undefined): Key | null => {
  const who = parseIdent(ident);
  return who?.slot ? (`${who.side}${who.slot}` as Key) : null;
};

async function run(stage: Stage, el: Element | null | undefined, frames: Keyframe[], options: KeyframeAnimationOptions): Promise<void> {
  if (!el || stage.fast()) return;
  // `finished` rejects when the element leaves the page mid-animation.
  await el.animate(frames, options).finished.catch(() => {});
}

/** Centre of a Pokémon, in field coordinates (its platform when nobody is there). */
function centre(stage: Stage, key: Key): [number, number] {
  const field = stage.field.getBoundingClientRect();
  const r = stage.mon(key)?.getBoundingClientRect();
  if (r) return [r.left - field.left + r.width / 2, r.top - field.top + r.height / 2];
  return key.startsWith('p1') ? [field.width * 0.31, field.height * 0.75] : [field.width * 0.75, field.height * 0.35];
}

interface Particle {
  image: string;
  from: [number, number];
  to: [number, number];
  /** Fraction of the field width. */
  size?: number;
  delay?: number;
  duration?: number;
  spin?: number;
  arc?: number;
}

async function particle(stage: Stage, p: Particle): Promise<void> {
  if (stage.fast()) return;
  const size = stage.field.clientWidth * (p.size ?? 0.09);
  const img = document.createElement('img');
  img.src = p.image;
  img.className = 'fx';
  img.style.width = `${size}px`;
  stage.field.appendChild(img);
  const at = ([x, y]: [number, number], scale: number, turn: number) => `translate(${x - size / 2}px, ${y - size / 2}px) scale(${scale}) rotate(${turn}deg)`;
  const mid: [number, number] = [(p.from[0] + p.to[0]) / 2, (p.from[1] + p.to[1]) / 2 - (p.arc ?? 0) * stage.field.clientHeight];
  await run(stage, img, [
    { transform: at(p.from, 0.6, 0), opacity: 0 },
    { transform: at(p.from, 0.8, 0), opacity: 1, offset: 0.1 },
    { transform: at(mid, 1, (p.spin ?? 0) / 2), opacity: 1, offset: 0.55 },
    { transform: at(p.to, 1.15, p.spin ?? 0), opacity: 0 },
  ], { duration: p.duration ?? 550, delay: p.delay ?? 0, fill: 'both' });
  img.remove();
}

const ring = (stage: Stage, image: string, [x, y]: [number, number], rise: number) =>
  Promise.all(
    Array.from({ length: 6 }, (_, i) => {
      const dx = Math.cos((i / 6) * Math.PI * 2) * stage.field.clientWidth * 0.1;
      const dy = stage.field.clientHeight * 0.14;
      return particle(stage, { image, from: [x + dx, y + dy * rise], to: [x + dx * 0.4, y - dy * rise], size: 0.055, delay: i * 60, duration: 600 });
    }),
  );

const flash = (stage: Stage, side: Key, filter: string, duration = 600) =>
  run(stage, stage.mon(side), [{ filter: 'none' }, { filter, offset: 0.35 }, { filter: 'none', offset: 0.6 }, { filter, offset: 0.8 }, { filter: 'none' }], { duration });

/** `|move|p1a: X|Surf|p2a: Y|[spread] p2a,p2b` -> who is animated. */
function moveTargets(msg: Message, user: Key): Key[] {
  if (typeof msg.kw.spread === 'string') {
    const spread = msg.kw.spread.split(',').filter((k) => /^p[12][ab]$/.test(k)) as Key[];
    if (spread.length) return spread;
  }
  return [keyOf(msg.args[2]) ?? user];
}

/** Animations of a line that need the screen as it is before applying it. */
export async function animateBefore(stage: Stage, msg: Message): Promise<void> {
  const side = keyOf(msg.args[0]);
  if (!side) return;
  if (msg.cmd === 'faint') {
    if (!stage.fast()) playSfx('faint');
    await run(stage, stage.mon(side), [{ transform: 'none', opacity: 1 }, { transform: 'translateY(70%)', opacity: 0, clipPath: 'inset(0 0 70% 0)' }], { duration: 600, easing: 'ease-in', fill: 'forwards' });
  } else if ((msg.cmd === 'switch' || msg.cmd === 'drag') && stage.mon(side)) {
    // Recall the Pokémon that is leaving.
    await run(stage, stage.mon(side), [{ transform: 'none', filter: 'none' }, { transform: 'scale(0.05) translateY(400%)', filter: 'brightness(3) sepia(1) hue-rotate(-50deg) saturate(8)' }], { duration: 380, fill: 'forwards' });
  }
}

/** Animations of a line that has just been applied. */
export async function animateAfter(stage: Stage, msg: Message): Promise<void> {
  const side = keyOf(msg.args[0]);
  const { cmd, args } = msg;
  const near = side?.startsWith('p1');

  if (cmd === 'switch' || cmd === 'drag') {
    if (!side) return;
    const mon = stage.mon(side);
    mon?.getAnimations().forEach((a) => a.cancel());
    // Stay hidden while the ball flies.
    const hidden = mon?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 10_000, fill: 'forwards' });
    const to = centre(stage, side);
    const from: [number, number] = near ? [stage.field.clientWidth * 0.08, stage.field.clientHeight * 0.75] : [stage.field.clientWidth * 0.95, stage.field.clientHeight * 0.3];
    if (cmd === 'switch') {
      if (!stage.fast()) playSfx('throw');
      await stage.throwBall(near ? 'p1' : 'p2');
      await particle(stage, { image: `${FX_URL}pokeball.png`, from, to, size: 0.055, duration: 520, arc: 0.3, spin: 900 });
    }
    hidden?.cancel();
    if (!stage.fast()) {
      playSfx('open');
      playCry(parseDetails(args[1]).species);
    }
    await run(stage, mon, [{ transform: 'scale(0.1)', filter: 'brightness(4)' }, { transform: 'scale(1.1)', filter: 'brightness(2)', offset: 0.7 }, { transform: 'none', filter: 'none' }], { duration: 420 });
    return;
  }
  if ((cmd === 'move' || cmd === '-prepare') && side) {
    const data = Dex.moves.get(args[1]);
    if (!stage.fast()) playSfx(data.category === 'Status' ? 'status' : data.category === 'Special' ? 'special' : 'physical');
    const kind = cmd === 'move' ? 'move' : 'prepare';
    return playShowdownAnim(stage, { kind, id: data.id, user: side, targets: moveTargets(msg, side) }, stage.fast);
  }
  if (cmd === 'cant' && side && ['par', 'slp', 'frz', 'flinch'].includes(args[1])) {
    return playShowdownAnim(stage, { kind: 'status', id: args[1], user: side, targets: [] }, stage.fast);
  }
  if (cmd === 'bagitem') {
    if (!stage.fast()) playSfx('heal');
    const slot = [`${args[0]}a`, `${args[0]}b`] as Key[];
    const at = centre(stage, slot[0]);
    await particle(stage, { image: `/bag/${args[1]}.png`, from: [at[0], at[1] - stage.field.clientHeight * 0.3], to: at, size: 0.09, duration: 700 });
    await ring(stage, `${FX_URL}wisp.png`, at, 1);
    return;
  }
  if (!stage.fast()) {
    if (cmd === '-supereffective') playSfx('superHit');
    else if (cmd === '-resisted') playSfx('weakHit');
    else if (cmd === '-damage') playSfx('hit');
    else if (cmd === '-heal') playSfx('heal');
    else if (cmd === '-boost') playSfx('up');
    else if (cmd === '-unboost') playSfx('down');
    else if (cmd === '-status' || cmd === '-mega' || cmd === '-terastallize') playSfx('status');
  }
  if (!side) return;
  switch (cmd) {
    case '-damage': {
      const mon = stage.mon(side);
      await Promise.all([
        run(stage, mon, [{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }], { duration: 480 }),
        run(stage, mon, [{ translate: '0' }, { translate: '-6px' }, { translate: '6px' }, { translate: '-4px' }, { translate: '0' }], { duration: 320 }),
      ]);
      break;
    }
    case '-heal':
      await Promise.all([flash(stage, side, 'brightness(1.5) drop-shadow(0 0 8px #6f8)'), ring(stage, `${FX_URL}energyball.png`, centre(stage, side), 1)]);
      break;
    case '-boost':
    case '-unboost': {
      const up = cmd === '-boost';
      const [x, y] = centre(stage, side);
      const dy = stage.field.clientHeight * (up ? 0.16 : -0.16);
      await Promise.all([
        flash(stage, side, up ? 'drop-shadow(0 0 10px #f55) brightness(1.3)' : 'drop-shadow(0 0 10px #48f) brightness(0.8)'),
        ...[-1, 0, 1].map((i) => particle(stage, { image: `${FX_URL}wisp.png`, from: [x + i * 30, y + dy], to: [x + i * 30, y - dy], size: 0.045, delay: (i + 1) * 90 })),
      ]);
      break;
    }
    case '-status':
      await playShowdownAnim(stage, { kind: 'status', id: toID(args[1]) === 'tox' ? 'psn' : toID(args[1]), user: side, targets: [] }, stage.fast);
      break;
    case '-mega':
    case '-terastallize':
    case '-zpower':
    case '-formechange':
      await Promise.all([flash(stage, side, 'brightness(4) drop-shadow(0 0 16px #fff)', 800), ring(stage, `${FX_URL}mistball.png`, centre(stage, side), 1)]);
      break;
  }
}
