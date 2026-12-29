import { Icons, Sprites } from '@pkmn/img';
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { getScenario } from '../data/scenarios';
import { typeName, fold } from '../i18n/names';
import type { Lang } from '../i18n/names';

// Showdown names Leaf's picture after its game.
export const trainerUrl = (id: string) => Sprites.getAvatar(id === 'leaf' ? 'leaf-gen3' : id);

/** The classic backgrounds come inside a console frame: this crops to the battle area. */
export function backgroundStyle(scenario: string): CSSProperties {
  const { file } = getScenario(scenario);
  const [x, y, w, h] = file.startsWith('bg-gen3') ? [156, 94, 428, 294] : [153, 93, 441, 294];
  return {
    backgroundImage: `url(https://play.pokemonshowdown.com/fx/${file})`,
    backgroundSize: `${(753 / w) * 100}% ${(500 / h) * 100}%`,
    backgroundPosition: `${(x / (753 - w)) * 100}% ${(y / (500 - h)) * 100}%`,
  };
}

/** Turns @pkmn/img's CSS object into React's style (the keys are already camelCase). */
export function MonIcon({ species }: { species: string }) {
  return <span style={Icons.getPokemon(species).css as CSSProperties} aria-hidden />;
}

export function MonSprite({ species, shiny, gender, back }: { species: string; shiny?: boolean; gender?: string; back?: boolean }) {
  const sprite = Sprites.getPokemon(species, {
    gen: 'gen5ani',
    side: back ? 'p1' : 'p2',
    shiny,
    gender: gender === 'F' ? 'F' : 'M',
  });
  return <img className="sprite" src={sprite.url} width={sprite.w} height={sprite.h} alt={species} />;
}

export function TypeBadge({ type, lang }: { type: string; lang: Lang }) {
  return <span className={`type type-${type.toLowerCase()}`}>{typeName(lang, type)}</span>;
}

export function Modal({ title, onClose, closeLabel, children }: { title: string; onClose(): void; closeLabel: string; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button onClick={onClose}>{closeLabel}</button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export interface Option {
  value: string;
  label: string;
  /** Extra text the search also matches (e.g. the English name). */
  search?: string;
  content?: ReactNode;
}

const LIMIT = 80;

/** A searchable list, for choices too long for a <select> (species, moves, items...). */
export function SearchList({ options, onPick, placeholder, moreLabel }: { options: Option[]; onPick(value: string): void; placeholder: string; moreLabel: string }) {
  const [query, setQuery] = useState('');
  const q = fold(query.trim());
  const found = q ? options.filter((o) => fold(`${o.label} ${o.search ?? ''}`).includes(q)) : options;
  return (
    <>
      <input autoFocus className="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={placeholder} />
      <ul className="options">
        {found.slice(0, LIMIT).map((o) => (
          <li key={o.value}>
            <button onClick={() => onPick(o.value)}>{o.content ?? o.label}</button>
          </li>
        ))}
      </ul>
      {found.length > LIMIT && <p className="muted">{moreLabel} (+{found.length - LIMIT})</p>}
    </>
  );
}
