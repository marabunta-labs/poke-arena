// Turns Showdown protocol lines into what the battle screen shows: the field and a readable log.
import { BAG } from '../engine/bag';
import { parseCondition, parseDetails, parseIdent, parseLine } from '../engine/protocol';
import type { SideId } from '../engine/protocol';
import { abilityName, itemName, moveName, speciesName, typeName } from '../i18n/names';
import type { Lang } from '../i18n/names';

export interface ActiveMon {
  name: string;
  species: string;
  level: number;
  gender: 'M' | 'F' | 'N';
  shiny: boolean;
  hp: number;
  maxHp: number;
  status: string;
  fainted: boolean;
  boosts: Record<string, number>;
  tera?: string;
}

/** A place on the field: side plus position (`p1a`, and `p1b` in doubles). */
export type Key = `${SideId}${'a' | 'b'}`;

export interface View {
  active: Partial<Record<Key, ActiveMon>>;
  fainted: Record<SideId, number>;
  weather: string;
  terrain: string;
  turn: number;
  /** null while the battle goes on, '' for a tie. */
  winner: string | null;
  log: string[];
}

export const emptyView = (): View => ({
  active: {},
  fainted: { p1: 0, p2: 0 },
  weather: '',
  terrain: '',
  turn: 0,
  winner: null,
  log: [],
});

export const STATUS_LABEL: Record<Lang, Record<string, string>> = {
  es: { brn: 'QUE', par: 'PAR', slp: 'DOR', frz: 'CON', psn: 'ENV', tox: 'ENV' },
  en: { brn: 'BRN', par: 'PAR', slp: 'SLP', frz: 'FRZ', psn: 'PSN', tox: 'TOX' },
};

export const STAT_LABEL: Record<Lang, Record<string, string>> = {
  es: { hp: 'PS', atk: 'Ataque', def: 'Defensa', spa: 'At. Esp.', spd: 'Def. Esp.', spe: 'Velocidad', accuracy: 'Precisión', evasion: 'Evasión' },
  en: { hp: 'HP', atk: 'Attack', def: 'Defense', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed', accuracy: 'Accuracy', evasion: 'Evasion' },
};

export const WEATHER_NAME: Record<Lang, Record<string, string>> = {
  es: { sunnyday: 'Sol', raindance: 'Lluvia', sandstorm: 'Tormenta de arena', snowscape: 'Nieve', desolateland: 'Sol abrasador', primordialsea: 'Diluvio', deltastream: 'Turbulencias' },
  en: { sunnyday: 'Sun', raindance: 'Rain', sandstorm: 'Sandstorm', snowscape: 'Snow', desolateland: 'Harsh sun', primordialsea: 'Heavy rain', deltastream: 'Strong winds' },
};

export const TERRAIN_NAME: Record<Lang, Record<string, string>> = {
  es: { electricterrain: 'Campo eléctrico', grassyterrain: 'Campo de hierba', mistyterrain: 'Campo de niebla', psychicterrain: 'Campo psíquico' },
  en: { electricterrain: 'Electric Terrain', grassyterrain: 'Grassy Terrain', mistyterrain: 'Misty Terrain', psychicterrain: 'Psychic Terrain' },
};

const id = (text = '') => text.replace(/^(move|ability|item): /, '').toLowerCase().replace(/[^a-z0-9]/g, '');

const TEXT = {
  es: {
    foe: ' rival', go: '¡Adelante, {0}!', sends: '{0} saca a {1}.', move: '{0} usa {1}.', hurt: '{0} pierde {1}% de PS.',
    heal: '{0} recupera PS.', faint: '¡{0} se ha debilitado!', super: '¡Es supereficaz!', resisted: 'No es muy eficaz…',
    immune: 'No afecta a {0}…', crit: '¡Golpe crítico!', miss: '¡{0} ha fallado!', fail: '¡Pero falló!',
    up: '{1} de {0} sube{2}.', down: '{1} de {0} baja{2}.', much: ' mucho', turn: 'Turno {0}',
    brn: '{0} se ha quemado.', par: '{0} está paralizado.', slp: '{0} se ha dormido.', frz: '{0} se ha congelado.',
    psn: '{0} ha sido envenenado.', tox: '{0} ha sido gravemente envenenado.', cure: '{0} se ha curado.',
    cantpar: '¡{0} está paralizado y no se puede mover!', cantslp: '{0} está dormido.', cantfrz: '{0} está congelado.',
    cantflinch: '¡{0} ha retrocedido!', cant: '¡{0} no puede moverse!', mega: '¡{0} megaevoluciona!',
    z: '¡{0} libera su Poder Z!', tera: '¡{0} se teracristaliza en tipo {1}!', ability: 'Habilidad de {0}: {1}.',
    enditem: '{0} ha perdido su objeto: {1}.', item: '{0} tiene {1}.', weather: 'Clima: {0}.', clear: 'El clima vuelve a la normalidad.',
    field: 'El campo cambia: {0}.', fieldend: '{0} ha desaparecido.', side: '{1} en el lado de {0}.',
    sideend: '{1} desaparece del lado de {0}.', confused: '{0} está confuso.', sub: '{0} crea un sustituto.',
    bag: '{0} usa {1} en {2}.', win: '¡{0} gana el combate!', tie: 'El combate acaba en empate.', yourSide: 'tu equipo', foeSide: 'el rival',
  },
  en: {
    foe: ' (rival)', go: 'Go, {0}!', sends: '{0} sent out {1}.', move: '{0} used {1}.', hurt: '{0} lost {1}% HP.',
    heal: '{0} restored HP.', faint: '{0} fainted!', super: "It's super effective!", resisted: "It's not very effective…",
    immune: "It doesn't affect {0}…", crit: 'A critical hit!', miss: '{0} missed!', fail: 'But it failed!',
    up: "{0}'s {1} rose{2}.", down: "{0}'s {1} fell{2}.", much: ' sharply', turn: 'Turn {0}',
    brn: '{0} was burned.', par: '{0} is paralyzed.', slp: '{0} fell asleep.', frz: '{0} was frozen.',
    psn: '{0} was poisoned.', tox: '{0} was badly poisoned.', cure: '{0} was cured.',
    cantpar: "{0} is paralyzed! It can't move!", cantslp: '{0} is fast asleep.', cantfrz: '{0} is frozen solid.',
    cantflinch: '{0} flinched!', cant: "{0} can't move!", mega: '{0} Mega Evolved!',
    z: '{0} unleashed its Z-Power!', tera: '{0} Terastallized into the {1} type!', ability: "{0}'s ability: {1}.",
    enditem: '{0} lost its item: {1}.', item: '{0} has {1}.', weather: 'Weather: {0}.', clear: 'The weather cleared.',
    field: 'The field changed: {0}.', fieldend: '{0} faded.', side: '{1} on {0}.',
    sideend: '{1} wore off on {0}.', confused: '{0} is confused.', sub: '{0} put in a substitute.',
    bag: '{0} used {1} on {2}.', win: '{0} won the battle!', tie: 'The battle ended in a tie.', yourSide: 'your side', foeSide: "the rival's side",
  },
};

const fill = (template: string, ...values: (string | number)[]) => template.replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)]));

/** Applies one protocol line (returns a new view; the old one is not touched). */
export function applyLine(view: View, line: string, lang: Lang, rivalName: string, playerName = ''): View {
  const msg = parseLine(line);
  if (!msg) return view;
  const { cmd, args, kw } = msg;
  const t = TEXT[lang];
  const who = parseIdent(args[0]);
  const key = who ? (`${who.side}${who.slot || 'a'}` as Key) : 'p1a';
  // Lines about a benched Pokémon have no position (`p1: Name`): nothing on the field changes.
  const mon = who?.slot ? view.active[key] : undefined;
  const label = who ? (who.side === 'p2' ? `${mon?.name ?? who.name}${t.foe}` : (mon?.name ?? who.name)) : '';

  const next: View = { ...view };
  const say = (...texts: string[]) => {
    next.log = [...next.log, ...texts];
  };
  const patch = (changes: Partial<ActiveMon>) => {
    if (mon) next.active = { ...next.active, [key]: { ...mon, ...changes } };
  };
  const condition = (text: string | undefined) => {
    const c = parseCondition(text);
    patch({ hp: c.hp, maxHp: c.maxHp || mon?.maxHp || 100, status: c.status, fainted: c.fainted });
  };

  switch (cmd) {
    case 'switch':
    case 'drag': {
      if (!who) break;
      const d = parseDetails(args[1]);
      const c = parseCondition(args[2]);
      const species = speciesName(lang, d.species);
      const name = who.name === d.species || d.species.startsWith(`${who.name}-`) ? species : who.name;
      next.active = {
        ...next.active,
        [key]: { name, species: d.species, level: d.level, gender: d.gender, shiny: d.shiny, tera: d.tera, hp: c.hp, maxHp: c.maxHp, status: c.status, fainted: c.fainted, boosts: {} },
      };
      say(who.side === 'p1' ? fill(t.go, name) : fill(t.sends, rivalName, name));
      break;
    }
    case 'detailschange':
    case '-formechange':
      patch({ species: parseDetails(args[1]).species });
      break;
    case 'bagitem': {
      // |bagitem|p1|potion|Snorlax|revive?
      const item = BAG.find((i) => i.id === args[1]);
      const side = args[0] as SideId;
      if (args[3] === 'revive') next.fainted = { ...next.fainted, [side]: Math.max(0, next.fainted[side] - 1) };
      say(fill(t.bag, side === 'p1' ? playerName : rivalName, item?.[lang][0] ?? args[1], args[2]));
      break;
    }
    case 'move':
      say(fill(t.move, label, moveName(lang, args[1])));
      break;
    case '-damage':
    case '-heal':
    case '-sethp': {
      const before = mon && mon.maxHp ? mon.hp / mon.maxHp : 0;
      condition(args[1]);
      const after = mon ? next.active[key] : undefined;
      if (cmd === '-damage' && after) {
        const lost = Math.round((before - (after.maxHp ? after.hp / after.maxHp : 0)) * 100);
        if (lost > 0) say(fill(t.hurt, label, lost));
      } else if (cmd === '-heal' && !kw.silent) say(fill(t.heal, label));
      break;
    }
    case 'faint':
      if (!who) break;
      patch({ hp: 0, fainted: true, status: '' });
      next.fainted = { ...next.fainted, [who.side]: next.fainted[who.side] + 1 };
      say(fill(t.faint, label));
      break;
    case '-status': {
      patch({ status: args[1] });
      const key = args[1] as 'brn' | 'par' | 'slp' | 'frz' | 'psn' | 'tox';
      if (t[key]) say(fill(t[key], label));
      break;
    }
    case '-curestatus':
      // The cured Pokémon may be on the bench (Heal Bell), where there is nothing to update.
      if (who?.slot) {
        patch({ status: '' });
        say(fill(t.cure, label));
      }
      break;
    case '-boost':
    case '-unboost':
    case '-setboost': {
      if (!mon) break;
      const stat = args[1];
      const amount = Number(args[2]);
      const value = cmd === '-setboost' ? amount : (mon.boosts[stat] ?? 0) + (cmd === '-boost' ? amount : -amount);
      patch({ boosts: { ...mon.boosts, [stat]: Math.max(-6, Math.min(6, value)) } });
      if (cmd !== '-setboost') say(fill(cmd === '-boost' ? t.up : t.down, label, STAT_LABEL[lang][stat] ?? stat, amount > 1 ? t.much : ''));
      break;
    }
    case '-clearboost':
    case '-clearnegativeboost':
      patch({ boosts: cmd === '-clearboost' ? {} : Object.fromEntries(Object.entries(mon?.boosts ?? {}).filter(([, v]) => v > 0)) });
      break;
    case '-clearallboost':
      next.active = Object.fromEntries(Object.entries(view.active).map(([k, m]) => [k, { ...m, boosts: {} }]));
      break;
    case 'swap': {
      // Ally Switch: |swap|p1a: Name|1
      if (!who) break;
      const to = `${who.side}${args[1] === '1' ? 'b' : 'a'}` as Key;
      next.active = { ...next.active, [key]: next.active[to], [to]: next.active[key] };
      break;
    }
    case '-supereffective':
      say(t.super);
      break;
    case '-resisted':
      say(t.resisted);
      break;
    case '-immune':
      say(fill(t.immune, label));
      break;
    case '-crit':
      say(t.crit);
      break;
    case '-miss':
      say(fill(t.miss, label));
      break;
    case '-fail':
      say(t.fail);
      break;
    case 'cant': {
      const key = `cant${args[1]}` as 'cantpar' | 'cantslp' | 'cantfrz' | 'cantflinch';
      say(fill(t[key] ?? t.cant, label));
      break;
    }
    case '-mega':
      say(fill(t.mega, label));
      break;
    case '-zpower':
      say(fill(t.z, label));
      break;
    case '-terastallize':
      patch({ tera: args[1] });
      say(fill(t.tera, label, typeName(lang, args[1])));
      break;
    case '-ability':
      say(fill(t.ability, label, abilityName(lang, args[1])));
      break;
    case '-item':
      say(fill(t.item, label, itemName(lang, args[1])));
      break;
    case '-enditem':
      say(fill(t.enditem, label, itemName(lang, args[1])));
      break;
    case '-start':
      if (id(args[1]) === 'confusion') say(fill(t.confused, label));
      else if (id(args[1]) === 'substitute') say(fill(t.sub, label));
      break;
    case '-weather':
      if (kw.upkeep) break;
      next.weather = args[0] === 'none' ? '' : id(args[0]);
      say(next.weather ? fill(t.weather, WEATHER_NAME[lang][next.weather] ?? args[0]) : t.clear);
      break;
    case '-fieldstart':
    case '-fieldend': {
      const field = id(args[0]);
      const name = TERRAIN_NAME[lang][field] ?? moveName(lang, args[0].replace(/^move: /, ''));
      if (TERRAIN_NAME[lang][field]) next.terrain = cmd === '-fieldstart' ? field : '';
      say(fill(cmd === '-fieldstart' ? t.field : t.fieldend, name));
      break;
    }
    case '-sidestart':
    case '-sideend': {
      const side = args[0]?.startsWith('p1') ? t.yourSide : t.foeSide;
      say(fill(cmd === '-sidestart' ? t.side : t.sideend, side, moveName(lang, args[1].replace(/^move: /, ''))));
      break;
    }
    case 'turn':
      next.turn = Number(args[0]);
      say(`— ${fill(t.turn, args[0])} —`);
      break;
    case 'win':
      next.winner = args[0];
      say(fill(t.win, args[0]));
      break;
    case 'tie':
      next.winner = '';
      say(t.tie);
      break;
  }
  return next;
}
