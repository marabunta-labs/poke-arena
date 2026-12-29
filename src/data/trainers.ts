// Trainer sprites served by the Pokémon Showdown CDN (only names that exist there).
export type TrainerKind = 'hero' | 'leader' | 'villain' | 'other' | 'class';

export interface Trainer {
  id: string;
  name: string;
  es?: string;
  kind: TrainerKind;
}

const t = (id: string, name: string, kind: TrainerKind, es?: string): Trainer => ({ id, name, kind, es });

export const TRAINERS: Trainer[] = [
  // Heroes and rivals
  t('red', 'Red', 'hero', 'Rojo'),
  t('blue', 'Blue', 'hero', 'Azul'),
  t('green', 'Green', 'hero', 'Verde'),
  t('ethan', 'Ethan', 'hero', 'Ethan'),
  t('lyra', 'Lyra', 'hero'),
  t('leaf', 'Leaf', 'hero', 'Hoja'),
  t('cheryl', 'Cheryl', 'hero', 'Malta'),
  t('buck', 'Buck', 'hero', 'Bruno (Buck)'),
  t('riley', 'Riley', 'hero', 'Quinoa'),
  t('marley', 'Marley', 'hero', 'Maiza'),
  t('mira', 'Mira', 'hero', 'Sémola'),
  t('kris', 'Kris', 'hero'),
  t('silver', 'Silver', 'hero', 'Plata'),
  t('brendan', 'Brendan', 'hero'),
  t('may', 'May', 'hero'),
  t('wally', 'Wally', 'hero'),
  t('lucas', 'Lucas', 'hero'),
  t('dawn', 'Dawn', 'hero'),
  t('barry', 'Barry', 'hero'),
  t('hilbert', 'Hilbert', 'hero'),
  t('hilda', 'Hilda', 'hero'),
  t('cheren', 'Cheren', 'hero'),
  t('bianca', 'Bianca', 'hero'),
  t('nate', 'Nate', 'hero'),
  t('calem', 'Calem', 'hero'),
  t('serena', 'Serena', 'hero'),
  t('elio', 'Elio', 'hero'),
  t('selene', 'Selene', 'hero'),
  t('gladion', 'Gladion', 'hero'),
  t('victor', 'Victor', 'hero'),
  t('gloria', 'Gloria', 'hero'),
  t('hop', 'Hop', 'hero'),
  t('marnie', 'Marnie', 'hero'),
  t('penny', 'Penny', 'hero'),
  t('kieran', 'Kieran', 'hero'),
  t('oak', 'Professor Oak', 'hero', 'Profesor Oak'),
  t('kukui', 'Kukui', 'hero'),
  // Gym leaders, Elite Four and champions
  t('brock', 'Brock', 'leader'),
  t('misty', 'Misty', 'leader'),
  t('ltsurge', 'Lt. Surge', 'leader', 'Tt. Surge'),
  t('erika', 'Erika', 'leader'),
  t('koga', 'Koga', 'leader'),
  t('sabrina', 'Sabrina', 'leader'),
  t('blaine', 'Blaine', 'leader'),
  t('giovanni', 'Giovanni', 'leader'),
  t('bruno', 'Bruno', 'leader'),
  t('lance', 'Lance', 'leader'),
  t('falkner', 'Falkner', 'leader'),
  t('bugsy', 'Bugsy', 'leader'),
  t('whitney', 'Whitney', 'leader'),
  t('morty', 'Morty', 'leader'),
  t('chuck', 'Chuck', 'leader'),
  t('jasmine', 'Jasmine', 'leader'),
  t('pryce', 'Pryce', 'leader'),
  t('clair', 'Clair', 'leader'),
  t('roxanne', 'Roxanne', 'leader'),
  t('brawly', 'Brawly', 'leader'),
  t('wattson', 'Wattson', 'leader'),
  t('flannery', 'Flannery', 'leader'),
  t('norman', 'Norman', 'leader'),
  t('winona', 'Winona', 'leader'),
  t('tate', 'Tate', 'leader'),
  t('liza', 'Liza', 'leader'),
  t('juan', 'Juan', 'leader'),
  t('wallace', 'Wallace', 'leader'),
  t('sidney', 'Sidney', 'leader'),
  t('glacia', 'Glacia', 'leader'),
  t('steven', 'Steven', 'leader'),
  t('roark', 'Roark', 'leader'),
  t('gardenia', 'Gardenia', 'leader'),
  t('maylene', 'Maylene', 'leader'),
  t('crasherwake', 'Crasher Wake', 'leader'),
  t('fantina', 'Fantina', 'leader'),
  t('byron', 'Byron', 'leader'),
  t('candice', 'Candice', 'leader'),
  t('volkner', 'Volkner', 'leader'),
  t('aaron', 'Aaron', 'leader'),
  t('bertha', 'Bertha', 'leader'),
  t('flint', 'Flint', 'leader'),
  t('lucian', 'Lucian', 'leader'),
  t('cynthia', 'Cynthia', 'leader'),
  t('cilan', 'Cilan', 'leader'),
  t('chili', 'Chili', 'leader'),
  t('cress', 'Cress', 'leader'),
  t('burgh', 'Burgh', 'leader'),
  t('elesa', 'Elesa', 'leader'),
  t('clay', 'Clay', 'leader'),
  t('skyla', 'Skyla', 'leader'),
  t('brycen', 'Brycen', 'leader'),
  t('drayden', 'Drayden', 'leader'),
  t('roxie', 'Roxie', 'leader'),
  t('iris', 'Iris', 'leader'),
  t('shauntal', 'Shauntal', 'leader'),
  t('grimsley', 'Grimsley', 'leader'),
  t('caitlin', 'Caitlin', 'leader'),
  t('marshal', 'Marshal', 'leader'),
  t('alder', 'Alder', 'leader'),
  t('clemont', 'Clemont', 'leader'),
  t('valerie', 'Valerie', 'leader'),
  t('olympia', 'Olympia', 'leader'),
  t('grant', 'Grant', 'leader'),
  t('korrina', 'Korrina', 'leader'),
  t('ramos', 'Ramos', 'leader'),
  t('wulfric', 'Wulfric', 'leader'),
  t('siebold', 'Siebold', 'leader'),
  t('wikstrom', 'Wikstrom', 'leader'),
  t('drasna', 'Drasna', 'leader'),
  t('diantha', 'Diantha', 'leader'),
  t('hala', 'Hala', 'leader'),
  t('olivia', 'Olivia', 'leader'),
  t('nanu', 'Nanu', 'leader'),
  t('hapu', 'Hapu', 'leader'),
  t('leon', 'Leon', 'leader'),
  t('raihan', 'Raihan', 'leader'),
  t('bede', 'Bede', 'leader'),
  t('opal', 'Opal', 'leader'),
  t('nessa', 'Nessa', 'leader'),
  t('kabu', 'Kabu', 'leader'),
  t('bea', 'Bea', 'leader'),
  t('allister', 'Allister', 'leader'),
  t('melony', 'Melony', 'leader'),
  t('piers', 'Piers', 'leader'),
  t('larry', 'Larry', 'leader'),
  t('rika', 'Rika', 'leader'),
  t('poppy', 'Poppy', 'leader'),
  t('kofu', 'Kofu', 'leader'),
  t('tulip', 'Tulip', 'leader'),
  t('ryme', 'Ryme', 'leader'),
  t('grusha', 'Grusha', 'leader'),
  t('brassius', 'Brassius', 'leader'),
  t('iono', 'Iono', 'leader'),
  t('mela', 'Mela', 'leader'),
  t('atticus', 'Atticus', 'leader'),
  t('ortega', 'Ortega', 'leader'),
  t('eri', 'Eri', 'leader'),
  t('giacomo', 'Giacomo', 'leader'),
  t('katy', 'Katy', 'leader'),
  t('lacey', 'Lacey', 'leader'),
  t('carmine', 'Carmine', 'leader'),
  // Villains
  t('ghetsis', 'Ghetsis', 'villain'),
  t('n', 'N', 'villain'),
  t('lysandre', 'Lysandre', 'villain'),
  t('lusamine', 'Lusamine', 'villain'),
  t('guzma', 'Guzma', 'villain'),
  t('oleana', 'Oleana', 'villain'),
  t('rose', 'Rose', 'villain'),
  t('geeta', 'Geeta', 'villain'),
  t('cyrus', 'Cyrus', 'villain'),
  t('mars', 'Mars', 'villain'),
  t('jupiter', 'Jupiter', 'villain'),
  t('saturn', 'Saturn', 'villain'),
  t('matt', 'Matt', 'villain'),
  t('shelly', 'Shelly', 'villain'),
  t('courtney', 'Courtney', 'villain'),
  t('tabitha', 'Tabitha', 'villain'),
  t('archer', 'Archer', 'villain'),
  t('ariana', 'Ariana', 'villain'),
  t('petrel', 'Petrel', 'villain'),
  t('proton', 'Proton', 'villain'),
  t('teamrocket', 'Team Rocket Grunt', 'villain', 'Recluta Team Rocket'),
  // Trainer classes
  t('acetrainer', 'Ace Trainer', 'class', 'Entrenador Experto'),
  t('youngster', 'Youngster', 'class', 'Joven'),
  t('lass', 'Lass', 'class', 'Chica'),
  t('hiker', 'Hiker', 'class', 'Montañero'),
  t('fisherman', 'Fisherman', 'class', 'Pescador'),
  t('sailor', 'Sailor', 'class', 'Marinero'),
  t('scientist', 'Scientist', 'class', 'Científico'),
  t('backpacker', 'Backpacker', 'class', 'Mochilero'),
  t('pokemonbreeder', 'Pokémon Breeder', 'class', 'Criapokémon'),
];

// Every other picture Showdown has: shown with a name made from the file name.
const OTHERS = `
  aarune acerola adaman aetherfoundationf agatha-lgpe akari alain alec-anime amarys amelia-shuffle anabel
  ansha anthe anthea anvin archie-usum arezu argenta arlo artistf-gen6 arven-v ash avery az baoba becca
  bellelba bellepa bellhop bellis benga beni bill birch blanche bodybuilder-gen9 bodybuilderf-gen9 brandon
  briar brigette brycenman bryony bugmaniac-gen6 burnet calaba canari candela caraliss cedricjuniper celio
  channeler-lgpe charm charon chase choy christoph clavell-s cliff clive-v clover cogita coin colress colza
  concordia corbeau crispin crushgirl-gen3 crushkin-gen3 cueball-gen3 curtis cyllene cyrano dagero dahlia
  daisy dana darach delinquentf-gen9 delinquentf2-gen9 dendra dexio doctorf-gen8 drake-gen3 drayton dulse
  elaine elm emma emmet engineer-gen3 erbie-unite essentia eusine evelyn expert-gen6 expertf-gen6 faba fennel
  fisher-gen8 florian-s furisodegirl-white gaeric gamer-gen3 ginchiyo-conquest ginter gordie grace greta
  grisham gurkinn gwynn hanbei-conquest harmony hassel hau hayley heath hero-conquest hero2-conquest
  heroine-conquest heroine2-conquest hexmaniac-gen6 hugh hyde ilima ingo irida iscan ivor jacinthe jacq jamie
  janine jessiejames-gen1 johanna jrtrainer-gen1rb jrtrainerf-gen1rb juliana-s juniper kahili kamado karen
  kiawe kindler-gen6 klara kunoichi-conquest kunoichi2-conquest kurt lana lanette laventon laventon2 lebanne
  lenora li lian lida liko lillie lisia lorelei-lgpe lucy mable magnolia magnus mai mallow malva marlon
  masamune-conquest mateo maxie-gen6 melli miku-water milo mina miriam mirror model-gen8 mohn molayne
  mom-unova2 morgan mrbriney mrfuji-gen3 mrstone mustard nancy naveen nemona-v neroli nita nobunaga-conquest
  noland officer-gen2 oichi-conquest oldcouple-gen3 painter-gen3 palina palmer paulo-masters paxton peonia
  peony perrin pesselle phil phillipe phoebe-masters phorus-unite phyco player-go playerf-go plumeria
  pokekidf-gen8 psychicfjp-gen3 raifort ranmaru-conquest rei rhi rita river rocker-gen3 rocket-gen1rb
  rocketexecutive-gen2 rocketexecutivef-gen2 rood rosa rowan roy rye ryuki sabi sada saguaro salvatore
  samsonoak sanqua scott scottie-masters shauna shielbert sierra sina soliera sonia sophocles sordward spark
  spenser srandjr-gen3 stargrunt-v stargruntf-v swimmerf2-gen7 swimmerfjp-gen2 swimmerm-gen3rs sycamore
  tamer-gen3 taohua tarragon tateandliza-gen6 taunie teamaquabeta-gen3 teamaquagruntf-gen3 teamaquagruntm-gen3
  teammagmagruntf-gen3 teammagmagruntm-gen3 teamrocketgruntf-gen3 teamrocketgruntm-gen3 thorton tierno
  tina-masters toddsnap toddsnap2 trace trevor triathletebiker-gen6 triathletebikerf-gen3
  triathletebikerm-gen3 triathleterunner-gen6 triathleterunnerf-gen3 triathleterunnerm-gen3
  triathleteswimmer-gen6 triathleteswimmerf-gen3 triathleteswimmerm-gen3 tricia-masters trinnia-masters
  trista-masters tucker tuli turo tyme urbain vessa vince viola volo wicke will willem willow worker2-gen6
  workerf-gen8 xerosic yancy yellow yukito-hideko zinnia zinzolin zirco-unite zisu zossie
`;
const CLASSES = `
  acetrainercouple acetrainerf acetrainersnow acetrainersnowf aetheremployee aetheremployeef aetherfoundation
  aetherfoundation2 aquagrunt aquagruntf aquasuit aromalady artist backers backersf backpackerf baker ballguy
  battlegirl beauty biker birdkeeper blackbelt boarder bugcatcher burglar butler cabbie cafemaster cameraman
  camper caretaker chef clerk clerkf clown collector cook courier cowgirl cyclist cyclistf dancer delinquent
  depotagent diamondclanmember doctor doubleteam dragontamer fairytalegirl firebreather firefighter flaregrunt
  flaregruntf freediver galacticgrunt galacticgruntf gambler garcon gardener gentleman golfer guitarist
  harlequin hooligans hoopster idol infielder interviewers janitor jogger juggler kimonogirl lady leaguestaff
  leaguestafff linebacker madame magmagrunt magmagruntf magmasuit maid medium musician ninjaboy nurse
  nurseryaide officeworker officeworkerf ogreclan owner parasollady pearlclanmember picnicker pilot
  plasmagrunt plasmagruntf pokefan pokefanf pokekid pokemaniac pokemonbreederf pokemoncenterlady pokemonranger
  pokemonrangerf policeman postman preschooler preschoolerf preschoolers psychic psychicf punkgirl punkguy
  railstaff rainbowrocketgrunt rainbowrocketgruntf rancher reporter richboy risingstar risingstarf rocketgrunt
  rocketgruntf rollerskater rollerskaterf roughneck ruffian ruinmaniac sage sbcmember schoolboy schoolgirl
  schoolkid schoolkidf scientistf scubadiver securitycorps securitycorpsf shadowtriad sightseer sightseerf
  sisandbro skier skierf skullgrunt skullgruntf skytrainer skytrainerf smasher streetthug striker supernerd
  surfer swimmer swimmerf teacher teammates theroyal tourist touristf touristf2 trialguide trialguidef tuber
  tuberf twins ultraforestkartenvoy veteran veteranf waiter waitress worker workerice yellgrunt yellgruntf
  youngathlete youngathletef youngcouple youngn
`;

/** `acetrainerf` -> "Acetrainer ♀", `nemona-v` -> "Nemona" */
function fileName(id: string, kind: TrainerKind): string {
  const base = id.split('-')[0];
  const female = kind === 'class' && /[^f]f2?$/.test(base);
  const stem = female ? base.replace(/f(2?)$/, '$1') : base;
  return stem[0].toUpperCase() + stem.slice(1) + (female ? ' ♀' : '');
}

for (const [list, kind] of [[OTHERS, 'other'], [CLASSES, 'class']] as const) {
  for (const id of list.trim().split(/\s+/)) TRAINERS.push(t(id, fileName(id, kind), kind));
}

/** Characters with an official back view: the ones the player can be (see scripts/build-backs.mjs). */
export const BACK_TRAINERS = [
  'red', 'leaf', 'brendan', 'may', 'lucas', 'dawn', 'barry', 'wally', 'steven', 'cheryl', 'buck', 'riley', 'marley', 'mira',
];

export const DEFAULT_TRAINER = 'red';
export const DEFAULT_RIVAL = 'blue';

export function getTrainer(id: string): Trainer | undefined {
  return TRAINERS.find((tr) => tr.id === id);
}

export function trainerName(id: string, lang: 'es' | 'en'): string {
  const tr = getTrainer(id);
  if (!tr) return id;
  return lang === 'es' ? tr.es ?? tr.name : tr.name;
}
