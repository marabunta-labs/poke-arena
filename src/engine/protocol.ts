// Helpers to read Pokémon Showdown's battle protocol (the `|move|p1a: Pikachu|Thunderbolt|...` lines).

export type SideId = 'p1' | 'p2';

export interface Message {
  cmd: string;
  args: string[];
  /** `[from] item: Life Orb` becomes { from: 'item: Life Orb' }; flags without value are `true`. */
  kw: Record<string, string | true>;
}

export function parseLine(line: string): Message | null {
  if (!line.startsWith('|')) return null;
  const [cmd, ...rest] = line.slice(1).split('|');
  const args: string[] = [];
  const kw: Record<string, string | true> = {};
  for (const part of rest) {
    const m = /^\[(\w+)\]\s?(.*)$/.exec(part);
    if (m) kw[m[1]] = m[2] === '' ? true : m[2];
    else args.push(part);
  }
  return { cmd, args, kw };
}

export interface Ident {
  side: SideId;
  slot: string;
  name: string;
}

/** `p1a: Pikachu` -> { side: 'p1', slot: 'a', name: 'Pikachu' } (also accepts `p1: Pikachu`). */
export function parseIdent(text: string | undefined): Ident | null {
  const m = /^(p[12])([a-z])?: ?(.*)$/.exec(text ?? '');
  return m ? { side: m[1] as SideId, slot: m[2] ?? '', name: m[3] } : null;
}

export interface Details {
  species: string;
  level: number;
  gender: 'M' | 'F' | 'N';
  shiny: boolean;
  tera?: string;
}

/** `Charizard, L50, M, shiny, tera:Fire` */
export function parseDetails(text: string | undefined): Details {
  const [species, ...flags] = (text ?? '').split(', ');
  const out: Details = { species: species ?? '', level: 100, gender: 'N', shiny: false };
  for (const f of flags) {
    if (/^L\d+$/.test(f)) out.level = Number(f.slice(1));
    else if (f === 'M' || f === 'F') out.gender = f;
    else if (f === 'shiny') out.shiny = true;
    else if (f.startsWith('tera:')) out.tera = f.slice(5);
  }
  return out;
}

export interface Condition {
  hp: number;
  maxHp: number;
  status: string;
  fainted: boolean;
}

/** `45/100 par`, `250/250`, `0 fnt` */
export function parseCondition(text: string | undefined): Condition {
  const [hpPart = '0', status = ''] = (text ?? '0 fnt').split(' ');
  const [hp, maxHp] = hpPart.split('/');
  const fainted = status === 'fnt' || hp === '0';
  return { hp: Number(hp) || 0, maxHp: Number(maxHp) || Number(hp) || 0, status: fainted ? '' : status, fainted };
}

/** The same line seen from the other chair: p1 and p2 trade places. */
export function mirrorLine(line: string): string {
  return line.replace(/\|p([12])(?=[a-z]?:|\|)/g, (_, n) => `|p${n === '1' ? 2 : 1}`);
}

// --- Requests sent by the simulator ----------------------------------------------------------

export interface RequestMove {
  move: string;
  id: string;
  pp?: number;
  maxpp?: number;
  target?: string;
  disabled?: boolean | string;
}

export interface RequestActive {
  moves: RequestMove[];
  trapped?: boolean;
  maybeTrapped?: boolean;
  canMegaEvo?: boolean;
  canZMove?: ({ move: string; target: string } | null)[];
  canTerastallize?: string;
}

export interface RequestMon {
  ident: string;
  details: string;
  condition: string;
  active: boolean;
  stats?: { atk: number; def: number; spa: number; spd: number; spe: number };
  moves: string[];
  baseAbility?: string;
  item?: string;
  ability?: string;
  teraType?: string;
  terastallized?: string;
}

export interface BattleRequest {
  rqid?: number;
  active?: RequestActive[];
  forceSwitch?: boolean[];
  wait?: boolean;
  noCancel?: boolean;
  side: { name: string; id: SideId; pokemon: RequestMon[] };
}

export const isFainted = (mon: RequestMon): boolean => parseCondition(mon.condition).fainted;
