// Music and Pokémon cries come from Pokémon Showdown's CDN; the short effects are synthesised here.
import { Dex, toID } from '../engine/sim';

const AUDIO = 'https://play.pokemonshowdown.com/audio';

export const TRACKS: [id: string, name: string][] = [
  ['hgss-kanto-trainer', 'HeartGold · Kanto'], ['hgss-johto-trainer', 'HeartGold · Johto'], ['dpp-trainer', 'Platino'],
  ['dpp-rival', 'Platino · Rival'], ['bw-trainer', 'Negro y Blanco'], ['bw-rival', 'Negro y Blanco · Rival'],
  ['bw-subway-trainer', 'Metro Batalla'], ['bw2-rival', 'Negro 2 · Rival'], ['bw2-kanto-gym-leader', 'Negro 2 · Líder de Kanto'],
  ['bw2-homika-dogars', 'Negro 2 · Hiedra'], ['xy-trainer', 'X e Y'], ['xy-rival', 'X e Y · Rival'], ['oras-trainer', 'Rubí Omega'],
  ['oras-rival', 'Rubí Omega · Rival'], ['sm-trainer', 'Sol y Luna'], ['sm-rival', 'Sol y Luna · Rival'],
  ['colosseum-miror-b', 'Colosseum'], ['xd-miror-b', 'XD'], ['spl-elite4', 'Alto Mando (fan)'],
];

export interface SoundSettings {
  music: boolean;
  effects: boolean;
  /** A track id, or '' for a random one each battle. */
  track: string;
}

export const DEFAULT_SOUND: SoundSettings = { music: true, effects: true, track: '' };

let effectsOn = true;
export const setEffects = (on: boolean) => {
  effectsOn = on;
};

/** Starts the battle theme on a loop; returns how to stop it. */
export function playMusic(track: string): () => void {
  const id = TRACKS.some(([t]) => t === track) ? track : TRACKS[Math.floor(Math.random() * TRACKS.length)][0];
  const audio = new Audio(`${AUDIO}/${id}.mp3`);
  audio.loop = true;
  audio.volume = 0.3;
  void audio.play().catch(() => {}); // autoplay blocked or offline: the battle goes on in silence
  return () => audio.pause();
}

export function playCry(speciesName: string): void {
  if (!effectsOn) return;
  const s = Dex.species.get(speciesName);
  if (!s.exists) return;
  const audio = new Audio(`${AUDIO}/cries/${toID(s.baseSpecies)}${s.forme ? `-${toID(s.forme)}` : ''}.mp3`);
  audio.volume = 0.5;
  // Some formes have no cry of their own.
  audio.onerror = () => {
    audio.onerror = null;
    audio.src = `${AUDIO}/cries/${toID(s.baseSpecies)}.mp3`;
    void audio.play().catch(() => {});
  };
  void audio.play().catch(() => {});
}

type Note = [freq: number, start: number, length: number, endFreq?: number];

let context: AudioContext | null = null;

function tones(notes: Note[], type: OscillatorType = 'square', volume = 0.08): void {
  const ctx = (context ??= new AudioContext());
  void ctx.resume();
  for (const [freq, start, length, endFreq] of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + start;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + length);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length);
  }
}

function noise(length: number, cutoff: number, volume = 0.25): void {
  const ctx = (context ??= new AudioContext());
  void ctx.resume();
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
}

const EFFECTS = {
  select: () => tones([[1050, 0, 0.05]], 'square', 0.04),
  throw: () => tones([[300, 0, 0.4, 900]], 'triangle'),
  open: () => { noise(0.15, 5000, 0.12); tones([[500, 0, 0.2, 1600]]); },
  hit: () => noise(0.18, 1400),
  superHit: () => { noise(0.35, 3500, 0.4); tones([[220, 0, 0.25, 60]]); },
  weakHit: () => noise(0.12, 500, 0.18),
  special: () => tones([[180, 0, 0.45, 700], [270, 0.05, 0.4, 900]], 'sawtooth', 0.05),
  physical: () => noise(0.25, 900, 0.12),
  status: () => tones([[660, 0, 0.12], [880, 0.1, 0.12], [660, 0.2, 0.18]], 'sine', 0.09),
  heal: () => tones([[523, 0, 0.12], [659, 0.09, 0.12], [784, 0.18, 0.12], [1047, 0.27, 0.3]], 'triangle', 0.12),
  up: () => tones([[300, 0, 0.12, 500], [450, 0.1, 0.12, 750], [650, 0.2, 0.2, 1100]]),
  down: () => tones([[800, 0, 0.12, 500], [600, 0.1, 0.12, 380], [420, 0.2, 0.2, 200]]),
  faint: () => tones([[500, 0.1, 0.55, 50]], 'sawtooth', 0.07),
  // An original little victory tune.
  win: () => tones([[523, 0, 0.14], [523, 0.16, 0.14], [659, 0.32, 0.14], [784, 0.48, 0.3], [698, 0.8, 0.14], [880, 0.96, 0.14], [1047, 1.12, 0.6]], 'square', 0.07),
  lose: () => tones([[392, 0, 0.3], [330, 0.32, 0.3], [262, 0.64, 0.7]], 'triangle', 0.12),
};

export function playSfx(name: keyof typeof EFFECTS): void {
  if (effectsOn) EFFECTS[name]();
}
