// Plays Pokémon Showdown's own move animations over our battle screen. Their code draws on a fixed
// 640×360 stage; here every position is translated to where our Pokémon actually are.
import { $, BattleMoveAnims, BattleScene, BattleStatusAnims, PokemonSprite } from '../generated/anims.mjs';
import type { Key } from './battleView';

export interface MoveStage {
  field: HTMLElement;
  mon(key: Key): HTMLElement | null;
}

export interface Animation {
  kind: 'move' | 'prepare' | 'status';
  id: string;
  user: Key;
  targets: Key[];
}

const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
/** Where Showdown puts the near and far Pokémon, and where ours stand (fractions of the field). */
const NEAR = { ps: [210, 245], ours: [0.32, 0.76] };
const FAR = { ps: [430, 135], ours: [0.75, 0.36] };

/** Resolves when the animation ends, or as soon as `skip()` says so. */
export async function playShowdownAnim(stage: MoveStage, anim: Animation, skip: () => boolean): Promise<void> {
  const entry =
    anim.kind === 'status' ? BattleStatusAnims[anim.id]
    : anim.kind === 'prepare' ? BattleMoveAnims[anim.id]?.prepareAnim && { anim: BattleMoveAnims[anim.id].prepareAnim }
    : (BattleMoveAnims[anim.id] ?? BattleMoveAnims['tackle']);
  if (!entry || skip()) return;

  const { clientWidth: width, clientHeight: height } = stage.field;
  const near = [NEAR.ours[0] * width, NEAR.ours[1] * height];
  const far = [FAR.ours[0] * width, FAR.ours[1] * height];
  const sx = (far[0] - near[0]) / (FAR.ps[0] - NEAR.ps[0]);
  const sy = (near[1] - far[1]) / (NEAR.ps[1] - FAR.ps[1]);
  const size = (sx + sy) / 2;

  const layer = document.createElement('div');
  layer.className = 'ps-anim';
  const background = document.createElement('div');
  const sprites = document.createElement('div');
  layer.append(background, sprites);
  stage.field.appendChild(layer);

  const scene: any = Object.create(BattleScene.prototype);
  Object.assign(scene, {
    animating: true, acceleration: 1, gen: 6, mod: '', timeOffset: 0, activeCount: 1,
    activeAnimations: $(), $fx: $(sprites), $bgEffect: $(background), $bg: $(document.createElement('div')),
    battle: { mySide: { x: 0, y: 0, z: 0 } },
    pos(loc: object, sprite: object) {
      const p = BattleScene.prototype.pos.call(scene, loc, sprite);
      const x = near[0] + (p.left + p.width / 2 - NEAR.ps[0]) * sx;
      const y = near[1] + (p.top + p.height / 2 - NEAR.ps[1]) * sy;
      const w = p.width * size;
      const h = p.height * size;
      return { ...p, left: x - w / 2, top: y - h / 2, width: w, height: h };
    },
  });

  const field = stage.field.getBoundingClientRect();
  const hidden: HTMLElement[] = [];
  /** A stand-in for one of our Pokémon, at the same place and size. */
  const participant = (key: Key) => {
    const isFar = key.startsWith('p2');
    const z = isFar ? 200 : 0;
    const depth = 1.5 - 0.5 * (z / 200);
    const body = stage.mon(key);
    const img = body?.querySelector('img');
    const box = img?.getBoundingClientRect();
    const anchor = isFar ? far : near;
    const cx = box ? box.left - field.left + box.width / 2 : anchor[0];
    const cy = box ? box.top - field.top + box.height / 2 : anchor[1];
    const x = (NEAR.ps[0] + (cx - near[0]) / sx - 210 - 220 * (z / 200)) / depth;
    const y = (245 - 110 * (z / 200) - (NEAR.ps[1] + (cy - near[1]) / sy)) / depth;
    const data = { url: img?.src ?? BLANK, w: (box?.width ?? 96) / (size * depth), h: (box?.height ?? 96) / (size * depth), pixelated: true };
    const sprite = new PokemonSprite(data, { x, y, z }, scene, isFar);
    sprite.$el.css('display', box ? 'block' : 'none').appendTo(scene.$fx);
    if (body) {
      body.style.visibility = 'hidden';
      hidden.push(body);
    }
    return sprite;
  };

  try {
    const made = new Map<Key, any>();
    const keys = [anim.user, ...anim.targets];
    // The far ones first, so the near ones are painted over them.
    for (const key of [...new Set(keys)].sort().reverse()) made.set(key, participant(key));
    entry.anim(scene, keys.map((key) => made.get(key)));

    let moving = scene.activeAnimations.add($(background).children());
    for (const sprite of made.values()) moving = moving.add(sprite.$el);
    let done = false;
    void moving.promise().then(() => (done = true));
    const start = performance.now();
    while (!done && !skip() && performance.now() - start < 7000) await new Promise((r) => setTimeout(r, 50));
    moving.stop(true, false);
  } catch (error) {
    console.warn(`animation ${anim.id} failed`, error);
  } finally {
    layer.remove();
    for (const el of hidden) el.style.visibility = '';
  }
}
