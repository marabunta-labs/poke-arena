import { useState } from 'react';
import { normalizeSet } from '../engine/teams';
import type { PokemonSet } from '../engine/teams';

export const withLevel = (team: PokemonSet[], level: number) => team.map((m) => normalizeSet({ ...m, level }));

export function LevelButton({ label, apply, initial, disabled, onApply }: { label: string; apply: string; initial: number; disabled?: boolean; onApply(level: number): void }) {
  const [value, setValue] = useState(String(initial));
  const level = Math.min(100, Math.max(1, Math.round(Number(value)) || initial));
  return (
    <span className="level-button">
      <label className="inline">{label}
        <input type="number" min={1} max={100} value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button disabled={disabled} onClick={() => { setValue(String(level)); onApply(level); }}>{apply}</button>
    </span>
  );
}
