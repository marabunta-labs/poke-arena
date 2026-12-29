// Just enough of the rest of Showdown's client for its animation files.
import $ from 'jquery';

const CDN = 'https://play.pokemonshowdown.com/';
export const Config = { routes: { client: 'play.pokemonshowdown.com' } };
export const toID = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
export const Dex = {
  resourcePrefix: CDN,
  fxPrefix: `${CDN}fx/`,
  prefs: () => undefined,
  getSpriteData: (name, isFront) => ({ url: `${CDN}sprites/gen5${isFront ? '' : '-back'}/${toID(name)}.png`, w: 96, h: 96 }),
};
// The animation file only completes its effect URLs when `window.Dex` exists.
globalThis.Dex = Dex;

export const eHTML = String.raw;
export const TL = (s) => s;
export class BattleLog {}
export class BattleSound {}
export class BattleTooltips {}
export class BattleTextParser {}
export const BattleNatures = {};
export { $ };
