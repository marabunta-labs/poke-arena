// The command, party and bag menus of the battle screen.
import { useState } from 'react';
import { CHOSEN_TARGETS } from '../engine/ai';
import { BAG, itemWorksOn } from '../engine/bag';
import type { BagItem, BagTarget } from '../engine/bag';
import { getSpecies, typeMultiplier } from '../engine/dex';
import { isFainted, parseCondition, parseDetails } from '../engine/protocol';
import type { BattleRequest, RequestActive, RequestMon } from '../engine/protocol';
import { Dex } from '../engine/sim';
import type { Prompt } from '../net/match';
import { abilityName, itemName, moveName, speciesName, typeName } from '../i18n/names';
import type { Lang } from '../i18n/names';
import { STATUS_LABEL, STAT_LABEL } from './battleView';
import type { ActiveMon } from './battleView';
import type { Strings } from './i18n';
import { MonIcon, MonSprite, TypeBadge } from './shared';

export function HpBar({ hp, maxHp }: { hp: number; maxHp: number }) {
  const pct = maxHp ? Math.max(0, (hp / maxHp) * 100) : 0;
  return (
    <span className="hpbar" role="meter" aria-label="HP" aria-valuenow={Math.round(pct)}>
      <i>PS</i>
      <span><span style={{ width: `${pct}%` }} className={pct > 50 ? 'ok' : pct > 20 ? 'mid' : 'low'} /></span>
    </span>
  );
}

export function StatusTag({ status, lang }: { status: string; lang: Lang }) {
  return status ? <span className={`status ${status}`}>{STATUS_LABEL[lang][status] ?? status}</span> : null;
}

interface FightProps {
  active: RequestActive;
  foe: ActiveMon | undefined;
  /** What the other Pokémon already chose: only one Mega, Z-Move and Tera per turn. */
  used: string;
  lang: Lang;
  s: Strings;
  onMove(index: number, suffix: string, target: string): void;
  onBack(): void;
}

function FightMenu({ active, foe, used, lang, s, onMove, onBack }: FightProps) {
  const [modifier, setModifier] = useState('');
  const [hover, setHover] = useState(0);
  const foeTypes = foe ? typesOf(foe) : null;
  const modifiers = [
    active.canMegaEvo && { id: 'mega', label: 'Mega' },
    active.canZMove?.some(Boolean) && { id: 'zmove', label: 'Z' },
    active.canTerastallize && { id: 'terastallize', label: `Tera ${typeName(lang, active.canTerastallize)}` },
  ].filter((m): m is { id: string; label: string } => !!m && !used.includes(m.id));
  const info = active.moves[hover] ?? active.moves[0];
  const data = Dex.moves.get(info.id);
  const mult = data.category !== 'Status' && foeTypes ? typeMultiplier(data.type, foeTypes) : 1;

  return (
    <div className="fight" data-nav>
      <div className="box move-grid">
        {active.moves.map((m, i) => {
          const usable = !m.disabled && m.pp !== 0 && (modifier !== 'zmove' || !!active.canZMove?.[i]);
          const target = (modifier === 'zmove' ? active.canZMove?.[i]?.target : m.target) ?? 'self';
          return (
            <button key={m.id} className="cmd" disabled={!usable} onFocus={() => setHover(i)} onMouseEnter={() => setHover(i)}
              onClick={() => onMove(i, modifier ? ` ${modifier}` : '', target)}>
              {moveName(lang, m.move)}
            </button>
          );
        })}
      </div>
      <div className="box move-info" title={data.shortDesc}>
        <div>PP {info.maxpp !== undefined ? `${info.pp}/${info.maxpp}` : '—'}</div>
        <div><TypeBadge type={data.type} lang={lang} />{mult !== 1 && <span className={mult > 1 ? 'up' : 'down'}>×{mult}</span>}</div>
        <div className="row wrap">
          {modifiers.map((m) => (
            <button key={m.id} aria-pressed={modifier === m.id} className={modifier === m.id ? 'small selected' : 'small'} onClick={() => setModifier(modifier === m.id ? '' : m.id)}>{m.label}</button>
          ))}
          <button className="small" data-back onClick={onBack}>{s.back}</button>
        </div>
      </div>
    </div>
  );
}

const targetOf = (mon: RequestMon): BagTarget => ({ ...parseCondition(mon.condition), active: mon.active });

interface PartyProps {
  request: BattleRequest;
  lang: Lang;
  s: Strings;
  title: string;
  /** When set, the screen picks the target of this bag item instead of switching. */
  item?: BagItem;
  canSwitch: boolean;
  /** Positions already chosen to come in this turn. */
  taken?: number[];
  onPick(slot: number): void;
  onBack?(): void;
}

function Party({ request, lang, s, title, item, canSwitch, taken = [], onPick, onBack }: PartyProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const [summary, setSummary] = useState(false);
  const mons = request.side.pokemon;
  const mon = selected === null ? null : mons[selected];

  if (mon && summary) {
    const details = parseDetails(mon.details);
    const c = parseCondition(mon.condition);
    return (
      <div className="screen summary" data-nav>
        <header>{speciesName(lang, details.species)} · Nv. {details.level}</header>
        <div className="summary-body">
          <MonSprite species={details.species} shiny={details.shiny} gender={details.gender} />
          <dl>
            <dt>PS</dt><dd>{c.fainted ? 0 : `${c.hp}/${c.maxHp}`}</dd>
            {mon.stats && Object.entries(mon.stats).map(([k, v]) => <div key={k} className="pair"><dt>{STAT_LABEL[lang][k]}</dt><dd>{v}</dd></div>)}
            <dt>{s.ability}</dt><dd>{abilityName(lang, Dex.abilities.get(mon.ability ?? mon.baseAbility ?? '').name)}</dd>
            <dt>{s.item}</dt><dd>{mon.item ? itemName(lang, Dex.items.get(mon.item).name) : s.none}</dd>
          </dl>
          <ul>
            {mon.moves.map((m) => <li key={m}><TypeBadge type={Dex.moves.get(m).type} lang={lang} /> {moveName(lang, Dex.moves.get(m).name)}</li>)}
          </ul>
        </div>
        <footer><button className="cmd" data-back onClick={() => setSummary(false)}>{s.back}</button></footer>
      </div>
    );
  }

  return (
    <div className="screen party" data-nav>
      <div className="slots">
        {mons.map((m, i) => {
          const details = parseDetails(m.details);
          const c = parseCondition(m.condition);
          const disabled = item ? !itemWorksOn(item, targetOf(m)) : false;
          return (
            <button key={m.ident} className={`slot${m.active ? ' active' : ''}${c.fainted ? ' fainted' : ''}${selected === i ? ' selected' : ''}`} disabled={disabled}
              onClick={() => (item ? onPick(i) : setSelected(i))}>
              <MonIcon species={details.species} />
              <span className="grow">
                <b>{speciesName(lang, details.species)}</b>
                <span className="line">Nv. {details.level} {details.gender === 'M' ? '♂' : details.gender === 'F' ? '♀' : ''} <StatusTag status={c.status} lang={lang} />{c.fainted && <span className="status fnt">DEB</span>}</span>
                <HpBar hp={c.hp} maxHp={c.maxHp} />
                <span className="line">{c.fainted ? 0 : `${c.hp}/${c.maxHp}`}</span>
              </span>
            </button>
          );
        })}
      </div>
      <footer>
        <span className="box prompt">{mon ? speciesName(lang, parseDetails(mon.details).species) : title}</span>
        {mon && !item && (
          <>
            <button className="cmd" disabled={!canSwitch || mon.active || taken.includes(selected!) || parseCondition(mon.condition).fainted} onClick={() => onPick(selected!)}>{s.switch}</button>
            <button className="cmd" onClick={() => setSummary(true)}>{s.data}</button>
          </>
        )}
        {(onBack || mon) && <button className="cmd" data-back onClick={() => (mon ? setSelected(null) : onBack!())}>{s.back}</button>}
      </footer>
    </div>
  );
}

function Bag({ counts, lang, s, canUse, onUse, onBack }: { counts: Record<string, number>; lang: Lang; s: Strings; canUse(item: BagItem): boolean; onUse(item: BagItem): void; onBack(): void }) {
  const [pocket, setPocket] = useState<'medicine' | 'battle'>('medicine');
  const [hover, setHover] = useState('');
  const items = BAG.filter((i) => (i.kind === 'boost') === (pocket === 'battle') && counts[i.id] > 0);
  const shown = items.find((i) => i.id === hover) ?? items[0];
  return (
    <div className="screen bag" data-nav>
      <header>
        <button className={pocket === 'medicine' ? 'cmd selected' : 'cmd'} onClick={() => setPocket('medicine')}>{s.medicine}</button>
        <button className={pocket === 'battle' ? 'cmd selected' : 'cmd'} onClick={() => setPocket('battle')}>{s.battleItems}</button>
      </header>
      <ul>
        {items.map((i) => (
          <li key={i.id}>
            <button disabled={!canUse(i)} onFocus={() => setHover(i.id)} onMouseEnter={() => setHover(i.id)} onClick={() => onUse(i)}>
              <img src={`/bag/${i.id}.png`} alt="" />
              <span className="grow">{i[lang][0]}</span>
              <span>× {counts[i.id]}</span>
            </button>
          </li>
        ))}
      </ul>
      <footer>
        <span className="box prompt">{shown ? shown[lang][1] : s.noItems}</span>
        <button className="cmd" data-back onClick={onBack}>{s.back}</button>
      </footer>
    </div>
  );
}

interface CommandsProps {
  prompt: Prompt;
  /** The rival's Pokémon by position (for targets and type effectiveness). */
  foes: (ActiveMon | undefined)[];
  lang: Lang;
  s: Strings;
  onChoose(choice: string): void;
  onForfeit(): void;
}

type Menu =
  | { at: 'main' }
  | { at: 'fight' }
  | { at: 'party' }
  | { at: 'bag' }
  | { at: 'run' }
  | { at: 'target'; item: BagItem }
  | { at: 'aim'; choice: (target: string) => string; type: string; move: string };

const typesOf = (m: ActiveMon) => (m.tera && m.tera !== 'Stellar' ? [m.tera] : getSpecies(m.species).types);

/** Walks through the decision of each of the player's Pokémon and sends them together. */
export function Commands({ prompt, foes, lang, s, onChoose, onForfeit }: CommandsProps) {
  const { request } = prompt;
  const mons = request.side.pokemon;
  const forced = !!request.forceSwitch;
  const count = request.forceSwitch?.length ?? request.active?.length ?? 1;
  const doubles = count > 1;

  const switched = (list: string[]) => list.flatMap((c) => (/^switch (\d+)/.test(c) ? [Number(c.split(' ')[1]) - 1] : []));
  const needs = (position: number, list: string[]) => {
    if (forced) return !!request.forceSwitch![position] && mons.some((m, i) => !m.active && !isFainted(m) && !switched(list).includes(i));
    return !!mons[position] && !isFainted(mons[position]);
  };
  /** Positions with nothing to decide pass by themselves. */
  const fill = (list: string[]) => {
    while (list.length < count && !needs(list.length, list)) list.push('pass');
    return list;
  };

  const [choices, setChoices] = useState<string[]>(() => fill([]));
  const [menu, setMenu] = useState<Menu>({ at: 'main' });
  const main = () => setMenu({ at: 'main' });
  const position = choices.length;
  const mon = mons[position];
  const name = mon ? speciesName(lang, parseDetails(mon.details).species) : '';
  const active = request.active?.[position];
  const previous = choices.findLastIndex((c) => c !== 'pass');
  const undo = previous < 0 ? undefined : () => { setChoices(choices.slice(0, previous)); main(); };

  const select = (choice: string) => {
    const next = fill([...choices, choice]);
    main();
    if (next.length >= count) onChoose(next.join(', '));
    else setChoices(next);
  };

  const counts = { ...prompt.counts };
  for (const c of choices) if (c.startsWith('bag ')) counts[c.split(' ')[1]]--;

  if (position >= count) return null;

  const party = (title: string, onBack?: () => void) => (
    <Party key={position} request={request} lang={lang} s={s} title={title} taken={switched(choices)} canSwitch={forced || !active?.trapped}
      onPick={(slot) => select(`switch ${slot + 1}`)} onBack={onBack} />
  );
  if (forced) return party(s.choose, undo);
  if (menu.at === 'party') return party(active?.trapped ? s.trapped : s.choose, main);
  if (menu.at === 'bag') {
    return (
      <Bag counts={counts} lang={lang} s={s} onBack={main}
        canUse={(i) => mons.some((m) => itemWorksOn(i, targetOf(m)))}
        onUse={(item) => (item.kind === 'boost' ? select(`bag ${item.id} ${position}`) : setMenu({ at: 'target', item }))} />
    );
  }
  if (menu.at === 'target') {
    return (
      <Party request={request} lang={lang} s={s} title={s.useOn.replace('{0}', menu.item[lang][0])} item={menu.item} canSwitch={false}
        onPick={(slot) => select(`bag ${menu.item.id} ${slot}`)} onBack={() => setMenu({ at: 'bag' })} />
    );
  }
  if (menu.at === 'fight') {
    return (
      <FightMenu key={position} active={active!} foe={doubles ? undefined : foes[0]} used={choices.join()} lang={lang} s={s} onBack={main}
        onMove={(index, suffix, target) => {
          const choice = (at: string) => `move ${index + 1}${at}${suffix}`;
          if (doubles && CHOSEN_TARGETS.includes(target)) {
            const move = Dex.moves.get(active!.moves[index].id);
            setMenu({ at: 'aim', choice, type: target, move: move.category === 'Status' ? '' : move.type });
          } else select(choice(''));
        }} />
    );
  }
  if (menu.at === 'aim') {
    const partner = 1 - position;
    const ally = mons[partner] && !isFainted(mons[partner]) ? speciesName(lang, parseDetails(mons[partner].details).species) : '';
    const rivals = menu.type === 'adjacentAlly' || menu.type === 'adjacentAllyOrSelf' ? [] : foes;
    return (
      <div className="main-menu" data-nav>
        <p className="message">{s.aim}</p>
        <div className="box command-grid">
          {rivals.map((foe, i) => foe && !foe.fainted && (
            <button key={i} className="cmd" onClick={() => select(menu.choice(` ${i + 1}`))}>
              {foe.name}
              {menu.move && typeMultiplier(menu.move, typesOf(foe)) !== 1 && <small>×{typeMultiplier(menu.move, typesOf(foe))}</small>}
            </button>
          ))}
          {menu.type !== 'adjacentFoe' && ally && <button className="cmd" onClick={() => select(menu.choice(` -${partner + 1}`))}>{ally} ({s.ally})</button>}
          {menu.type === 'adjacentAllyOrSelf' && <button className="cmd" onClick={() => select(menu.choice(` -${position + 1}`))}>{name}</button>}
          <button className="cmd" data-back onClick={() => setMenu({ at: 'fight' })}>{s.back}</button>
        </div>
      </div>
    );
  }

  const running = menu.at === 'run';
  return (
    <div className="main-menu" data-nav>
      <p className="message">{running ? s.sure : s.what.replace('{0}', name)}</p>
      <div className="box command-grid">
        {running ? (
          <>
            <button className="cmd" onClick={onForfeit}>{s.yes}</button>
            <button className="cmd" data-back onClick={main}>No</button>
          </>
        ) : (
          <>
            <button className="cmd fight-cmd" onClick={() => setMenu({ at: 'fight' })}>{s.fightCmd}</button>
            <button className="cmd bag-cmd" disabled={!prompt.canBag[position]} onClick={() => setMenu({ at: 'bag' })}>{s.bag}</button>
            <button className="cmd party-cmd" onClick={() => setMenu({ at: 'party' })}>Pokémon</button>
            <button className="cmd run-cmd" onClick={() => setMenu({ at: 'run' })}>{s.run}</button>
            {undo && <button className="cmd undo" data-back onClick={undo}>↩ {s.back}</button>}
          </>
        )}
      </div>
    </div>
  );
}
