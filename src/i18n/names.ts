import esNames from '../data/names.es.json';
import { Dex, toID } from '../engine/sim';

export type Lang = 'es' | 'en';

interface NamesFile {
  species: Record<string, string>;
  moves: Record<string, string>;
  abilities: Record<string, string>;
  items: Record<string, string>;
  types: Record<string, string>;
  natures: Record<string, string>;
}

const ES = esNames as unknown as NamesFile;

const REGION_ES: Record<string, string> = { Alola: 'de Alola', Galar: 'de Galar', Hisui: 'de Hisui', Paldea: 'de Paldea' };
const FORME_ES: Record<string, string> = {
  Origin: 'Forma Origen', Therian: 'Forma Tótem', Incarnate: 'Forma Avatar', Altered: 'Forma Modificada',
  Attack: 'Forma Ataque', Defense: 'Forma Defensa', Speed: 'Forma Velocidad', Sky: 'Forma Cielo', Land: 'Forma Tierra',
  Black: 'Negro', White: 'Blanco', Resolute: 'Forma Habitual', Ordinary: 'Forma Habitual', Pirouette: 'Forma Danza',
  Aria: 'Forma Lírica', Blade: 'Forma Filo', Shield: 'Forma Escudo', Zen: 'Modo Daruma', Totem: 'Tótem',
  Small: 'Tamaño Pequeño', Large: 'Tamaño Grande', Super: 'Tamaño Supremo', Dusk: 'Forma Crepuscular',
  Midnight: 'Forma Nocturna', Midday: 'Forma Diurna', Crowned: 'Forma Suprema', Eternamax: 'Eternamax',
  Starter: 'Iniciador', Female: 'Hembra', F: 'Hembra', Hangry: 'Forma Voraz', Noice: 'Cara Deshielo', Ice: 'Cara Hielo',
  Wellspring: 'Máscara Cimiento', Hearthflame: 'Máscara Horno', Cornerstone: 'Máscara Cimiento', Teal: 'Máscara Turquesa',
  Terastal: 'Teracristal', Stellar: 'Astral', Bloodmoon: 'Luna Sangrienta', 'Rapid-Strike': 'Estilo Brusco',
  'Single-Strike': 'Estilo Fluido',
};

function formeSuffix(forme: string): string {
  const parts = forme.split('-');
  const region = parts.find((p) => REGION_ES[p]);
  if (region) {
    const rest = parts.filter((p) => p !== region);
    return rest.length ? `${REGION_ES[region]} (${rest.map((r) => FORME_ES[r] ?? r).join(' ')})` : REGION_ES[region];
  }
  return FORME_ES[forme] ?? `(${forme})`;
}

export function speciesName(lang: Lang, name: string): string {
  if (lang === 'en' || !name) return name;
  const s = Dex.species.get(name);
  if (!s.exists) return name;
  const base = ES.species[s.num] ?? s.baseSpecies;
  return s.forme ? `${base} ${formeSuffix(s.forme)}` : base;
}

export const moveName = (lang: Lang, name: string): string => (lang === 'es' ? ES.moves[toID(name)] ?? name : name);
export const abilityName = (lang: Lang, name: string): string => (lang === 'es' ? ES.abilities[toID(name)] ?? name : name);
export const itemName = (lang: Lang, name: string): string => (lang === 'es' ? ES.items[toID(name)] ?? name : name);
export const typeName = (lang: Lang, name: string): string => (lang === 'es' ? ES.types[toID(name)] ?? name : name);
export const natureName = (lang: Lang, name: string): string => (lang === 'es' ? ES.natures[toID(name)] ?? name : name);

/** Lower-cases and strips accents so "pokemon" finds "Pokémon" and "rayo" finds "Rayo". */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
