// The trainer's bag. The simulator has no items used from outside a Pokémon, so using one is a
// hidden move added for that turn: it acts before anything else and then cancels itself.
import { Dex } from './sim';

export type BagKind = 'heal' | 'restore' | 'cure' | 'revive' | 'boost';

export interface BagItem {
  id: string;
  kind: BagKind;
  count: number;
  /** HP restored (heal) or fraction of max HP (revive). */
  amount?: number;
  stat?: 'atk' | 'def' | 'spa' | 'spd' | 'spe';
  es: [name: string, description: string];
  en: [name: string, description: string];
}

export const BAG: BagItem[] = [
  { id: 'potion', kind: 'heal', amount: 20, count: 5, es: ['Poción', 'Restaura 20 PS.'], en: ['Potion', 'Restores 20 HP.'] },
  { id: 'super-potion', kind: 'heal', amount: 60, count: 3, es: ['Superpoción', 'Restaura 60 PS.'], en: ['Super Potion', 'Restores 60 HP.'] },
  { id: 'hyper-potion', kind: 'heal', amount: 120, count: 2, es: ['Hiperpoción', 'Restaura 120 PS.'], en: ['Hyper Potion', 'Restores 120 HP.'] },
  { id: 'max-potion', kind: 'heal', amount: 9999, count: 1, es: ['Máx. Poción', 'Restaura todos los PS.'], en: ['Max Potion', 'Restores all HP.'] },
  { id: 'full-restore', kind: 'restore', count: 1, es: ['Restaurar Todo', 'Restaura los PS y cura el estado.'], en: ['Full Restore', 'Restores HP and status.'] },
  { id: 'full-heal', kind: 'cure', count: 3, es: ['Cura Total', 'Cura cualquier problema de estado.'], en: ['Full Heal', 'Cures any status.'] },
  { id: 'revive', kind: 'revive', amount: 0.5, count: 2, es: ['Revivir', 'Revive con la mitad de los PS.'], en: ['Revive', 'Revives with half HP.'] },
  { id: 'max-revive', kind: 'revive', amount: 1, count: 1, es: ['Máx. Revivir', 'Revive con todos los PS.'], en: ['Max Revive', 'Revives with full HP.'] },
  { id: 'x-attack', kind: 'boost', stat: 'atk', count: 2, es: ['Ataque X', 'Sube mucho el Ataque.'], en: ['X Attack', 'Sharply raises Attack.'] },
  { id: 'x-defense', kind: 'boost', stat: 'def', count: 2, es: ['Defensa X', 'Sube mucho la Defensa.'], en: ['X Defense', 'Sharply raises Defense.'] },
  { id: 'x-sp-atk', kind: 'boost', stat: 'spa', count: 2, es: ['At. Esp. X', 'Sube mucho el At. Esp.'], en: ['X Sp. Atk', 'Sharply raises Sp. Atk.'] },
  { id: 'x-sp-def', kind: 'boost', stat: 'spd', count: 2, es: ['Def. Esp. X', 'Sube mucho la Def. Esp.'], en: ['X Sp. Def', 'Sharply raises Sp. Def.'] },
  { id: 'x-speed', kind: 'boost', stat: 'spe', count: 2, es: ['Velocidad X', 'Sube mucho la Velocidad.'], en: ['X Speed', 'Sharply raises Speed.'] },
];

export interface BagTarget {
  hp: number;
  maxHp: number;
  status: string;
  fainted: boolean;
  active: boolean;
}

/** Whether using the item on that Pokémon would do anything. */
export function itemWorksOn(item: BagItem, t: BagTarget): boolean {
  if (item.kind === 'revive') return t.fainted;
  if (t.fainted) return false;
  if (item.kind === 'heal') return t.hp < t.maxHp;
  if (item.kind === 'cure') return !!t.status;
  if (item.kind === 'restore') return t.hp < t.maxHp || !!t.status;
  return t.active;
}

export const BAG_MOVE = 'bagitem';

let registered = false;

export function registerBagMove(): void {
  if (registered) return;
  registered = true;
  (Dex.data.Moves as unknown as Record<string, unknown>)[BAG_MOVE] = {
    num: -999, name: 'Bag Item', accuracy: true, basePower: 0, category: 'Status', pp: 1, priority: 0,
    flags: {}, target: 'self', type: 'Normal',
    beforeTurnCallback(this: any, user: any) {
      const { itemId, slot } = user.m.bag;
      const item = BAG.find((i) => i.id === itemId)!;
      const target = user.side.pokemon[slot];
      const onField = target.isActive;
      // No move happens: no PP, no sleep or paralysis check.
      this.queue.cancelMove(user);
      user.moveSlots = user.moveSlots.filter((m: any) => m.id !== BAG_MOVE);
      this.add('bagitem', user.side.id, item.id, target.name, item.kind === 'revive' ? 'revive' : '');

      if (item.kind === 'revive') {
        target.fainted = false;
        target.faintQueued = false;
        target.clearStatus();
        target.hp = Math.max(1, Math.floor(target.maxhp * item.amount!));
        user.side.pokemonLeft++;
        return;
      }
      if (item.kind === 'boost') {
        this.boost({ [item.stat!]: 2 }, target, target);
        return;
      }
      if (item.kind === 'heal' || item.kind === 'restore') {
        const healed = target.heal(item.amount ?? target.maxhp);
        if (healed && onField) this.add('-heal', target, target.getHealth);
      }
      if (item.kind === 'cure' || item.kind === 'restore') {
        if (target.status) target.cureStatus();
        if (onField) target.removeVolatile('confusion');
      }
    },
  };
}
