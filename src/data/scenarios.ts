export type Weather = '' | 'sunnyday' | 'raindance' | 'sandstorm' | 'snowscape';
export type Terrain = '' | 'electricterrain' | 'grassyterrain' | 'mistyterrain' | 'psychicterrain';

export const WEATHERS: Weather[] = ['', 'sunnyday', 'raindance', 'sandstorm', 'snowscape'];
export const TERRAINS: Terrain[] = ['', 'electricterrain', 'grassyterrain', 'mistyterrain', 'psychicterrain'];

export interface Scenario {
  id: string;
  file: string;
  en: string;
  es: string;
  /** Field effects that fit the place, used by the random generator. */
  weather?: Weather;
  terrain?: Terrain;
}

// Classic battle backgrounds (with their platforms) served by the Pokémon Showdown CDN.
export const SCENARIOS: Scenario[] = [
  { id: 'meadow', file: 'bg-gen4.png', en: 'Meadow', es: 'Pradera', terrain: 'grassyterrain' },
  { id: 'route', file: 'bg-gen3.png', en: 'Route', es: 'Ruta' },
  { id: 'forest', file: 'bg-gen3-forest.png', en: 'Forest', es: 'Bosque', terrain: 'grassyterrain' },
  { id: 'river', file: 'bg-gen4-water.png', en: 'Lake', es: 'Lago', weather: 'raindance' },
  { id: 'deepsea', file: 'bg-gen3-ocean.png', en: 'Ocean', es: 'Océano', weather: 'raindance' },
  { id: 'desert', file: 'bg-gen3-sand.png', en: 'Desert', es: 'Desierto', weather: 'sandstorm' },
  { id: 'earthycave', file: 'bg-gen3-cave.png', en: 'Rocky cave', es: 'Cueva rocosa' },
  { id: 'dampcave', file: 'bg-gen4-cave.png', en: 'Dark cave', es: 'Cueva oscura', terrain: 'mistyterrain' },
  { id: 'icecave', file: 'bg-gen4-snow.png', en: 'Snow', es: 'Nieve', weather: 'snowscape' },
  { id: 'city', file: 'bg-gen4-indoors.png', en: 'Gym', es: 'Gimnasio', terrain: 'electricterrain' },
  { id: 'stadium', file: 'bg-gen3-arena.png', en: 'Stadium', es: 'Estadio', terrain: 'psychicterrain' },
];

export const DEFAULT_SCENARIO = 'meadow';

export function getScenario(id: string): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}
