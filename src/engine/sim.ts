import { Dex, Teams, BattleStreams, TeamGenerators, toID } from '../generated/sim.mjs';

Teams.setGeneratorFactory(TeamGenerators);

export { Dex, Teams, BattleStreams, toID };
export type { PokemonSet, StatID, StatsTable } from '@pkmn/sim';

export type Species = ReturnType<typeof Dex.species.get>;
export type Move = ReturnType<typeof Dex.moves.get>;
export type Item = ReturnType<typeof Dex.items.get>;
export type Ability = ReturnType<typeof Dex.abilities.get>;
