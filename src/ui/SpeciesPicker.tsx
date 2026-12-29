import { useState } from 'react';
import { TYPES, pickableSpecies } from '../engine/dex';
import { speciesName, typeName } from '../i18n/names';
import type { Lang } from '../i18n/names';
import type { Strings } from './i18n';
import { Modal, MonIcon, SearchList, TypeBadge } from './shared';

export function SpeciesPicker({ lang, s, onPick, onClose }: { lang: Lang; s: Strings; onPick(species: string): void; onClose(): void }) {
  const [type, setType] = useState('');
  const [gen, setGen] = useState(0);
  const options = pickableSpecies()
    .filter((e) => (!type || e.types.includes(type)) && (!gen || e.gen === gen))
    .map((e) => {
      const label = speciesName(lang, e.name);
      return {
        value: e.name,
        label,
        search: `${e.name} ${e.num}`,
        content: (
          <>
            <MonIcon species={e.name} />
            <span className="grow">{label}</span>
            {e.types.map((t) => <TypeBadge key={t} type={t} lang={lang} />)}
            <span className="muted">{e.bst}</span>
          </>
        ),
      };
    });
  return (
    <Modal title={s.species} onClose={onClose} closeLabel={s.close}>
      <div className="row">
        <label>{s.type}
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{s.all}</option>
            {TYPES.map((t) => <option key={t} value={t}>{typeName(lang, t)}</option>)}
          </select>
        </label>
        <label>Gen
          <select value={gen} onChange={(e) => setGen(Number(e.target.value))}>
            <option value={0}>{s.all}</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
      </div>
      <SearchList options={options} onPick={onPick} placeholder={s.search} moreLabel={s.more} />
    </Modal>
  );
}
