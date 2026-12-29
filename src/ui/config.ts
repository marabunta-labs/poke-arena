import type { AiLevel } from '../engine/ai';
import type { GameType } from '../engine/battle';
import { DEFAULT_RANDOM_OPTIONS, randomTeam } from '../engine/random';
import type { RandomTeamOptions } from '../engine/random';
import { normalizeTeam } from '../engine/teams';
import type { PokemonSet } from '../engine/teams';
import { DEFAULT_SCENARIO, TERRAINS, WEATHERS, getScenario } from '../data/scenarios';
import type { Terrain, Weather } from '../data/scenarios';
import { BACK_TRAINERS, DEFAULT_RIVAL, DEFAULT_TRAINER, getTrainer } from '../data/trainers';
import type { Lang } from '../i18n/names';
import { DEFAULT_SOUND } from './sound';
import type { SoundSettings } from './sound';

export interface SideConfig {
  name: string;
  trainer: string;
  team: PokemonSet[];
}

export const MODES = ['cpu', 'hotseat', 'phone', 'phones', 'online'] as const;
export type Mode = (typeof MODES)[number];

export interface Config {
  mode: Mode;
  gameType: GameType;
  lang: Lang;
  player: SideConfig;
  rival: SideConfig;
  ai: AiLevel;
  scenario: string;
  weather: Weather;
  terrain: Terrain;
  random: RandomTeamOptions;
  sound: SoundSettings;
}

const KEY = 'poke-arena:v1';

/** The saved setup, repaired field by field (localStorage may hold anything). */
export function loadConfig(): Config {
  let raw: Partial<Config> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
  } catch {
    // corrupted storage: start fresh
  }
  const side = (s: Partial<SideConfig> | undefined, trainer: string): SideConfig => ({
    name: typeof s?.name === 'string' ? s.name : '',
    trainer: getTrainer(s?.trainer ?? '') ? s!.trainer! : trainer,
    team: s?.team ? normalizeTeam(s.team) : randomTeam(),
  });
  const withBackView = (p: SideConfig) => (BACK_TRAINERS.includes(p.trainer) ? p : { ...p, trainer: DEFAULT_TRAINER });
  return {
    mode: MODES.includes(raw.mode!) ? raw.mode! : 'cpu',
    gameType: raw.gameType === 'doubles' ? 'doubles' : 'singles',
    lang: raw.lang === 'en' ? 'en' : 'es',
    player: withBackView(side(raw.player, DEFAULT_TRAINER)),
    rival: side(raw.rival, DEFAULT_RIVAL),
    ai: raw.ai === 'easy' || raw.ai === 'hard' ? raw.ai : 'normal',
    scenario: getScenario(raw.scenario ?? DEFAULT_SCENARIO).id,
    weather: WEATHERS.includes(raw.weather!) ? raw.weather! : '',
    terrain: TERRAINS.includes(raw.terrain!) ? raw.terrain! : '',
    random: { ...DEFAULT_RANDOM_OPTIONS, ...raw.random },
    sound: { ...DEFAULT_SOUND, ...raw.sound },
  };
}

export function saveConfig(config: Config): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(config));
  } catch {
    // private mode or full storage: the setup just isn't remembered
  }
}
