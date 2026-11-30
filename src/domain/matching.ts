import type { Random } from './random';

/**
 * Bipartites Matching zwischen Positionen und Personen (Kuhn-Algorithmus).
 *
 * Positionen werden nacheinander hinzugefügt. Eine Position wird nur aufgenommen, wenn sie
 * zusammen mit allen bisher aufgenommenen Positionen vollständig besetzbar ist. Werden die
 * Positionen nach Wichtigkeit hinzugefügt, ergibt das die bestmögliche Menge besetzbarer
 * Positionen (Greedy auf einem Transversalmatroid).
 */
export class SlotMatcher {
  private readonly candidates: (readonly number[])[] = [];
  private readonly personOfSlot: number[] = [];
  private readonly slotOfPerson: number[];

  constructor(personCount: number) {
    this.slotOfPerson = new Array<number>(personCount).fill(-1);
  }

  /** Anzahl aufgenommener Positionen. */
  get size(): number {
    return this.candidates.length;
  }

  clone(): SlotMatcher {
    const copy = new SlotMatcher(this.slotOfPerson.length);
    copy.candidates.push(...this.candidates);
    copy.personOfSlot.push(...this.personOfSlot);
    copy.slotOfPerson.splice(0, copy.slotOfPerson.length, ...this.slotOfPerson);
    return copy;
  }

  /**
   * Versucht, eine Position mit den angegebenen Kandidaten (Personenindizes) aufzunehmen.
   * Gibt den Index der Position zurück oder -1, wenn sie nicht zusätzlich besetzbar ist.
   * Im Fehlerfall bleibt der Zustand unverändert.
   */
  tryAdd(candidates: readonly number[]): number {
    const slotIndex = this.candidates.length;
    this.candidates.push(candidates);
    this.personOfSlot.push(-1);
    if (this.augment(slotIndex, new Set())) return slotIndex;
    this.candidates.pop();
    this.personOfSlot.pop();
    return -1;
  }

  /** Aktuelle Zuordnung Position → Person. */
  assignment(): readonly number[] {
    return [...this.personOfSlot];
  }

  private augment(slotIndex: number, visited: Set<number>): boolean {
    for (const person of this.candidates[slotIndex] ?? []) {
      if (visited.has(person)) continue;
      visited.add(person);
      const occupiedBy = this.slotOfPerson[person] ?? -1;
      if (occupiedBy === -1 || this.augment(occupiedBy, visited)) {
        this.personOfSlot[slotIndex] = person;
        this.slotOfPerson[person] = slotIndex;
        return true;
      }
    }
    return false;
  }
}

/**
 * Kosten für eine nicht erlaubte Zuordnung. Deutlich größer als jede Summe erlaubter Kosten,
 * aber klein genug, dass die Rechengenauigkeit für die Zufallsanteile erhalten bleibt.
 */
const FORBIDDEN = 1e7;

/**
 * Kostenminimale Zuordnung (Ungarische Methode, O(n²·m)).
 * `cost[row][column]` mit höchstens so vielen Zeilen wie Spalten; `null` = nicht erlaubt.
 * Gibt je Zeile die zugeordnete Spalte zurück. Wirft, wenn nicht jede Zeile zuordenbar ist.
 */
export function minCostAssignment(cost: readonly (readonly (number | null)[])[]): number[] {
  const rows = cost.length;
  if (rows === 0) return [];
  const columns = cost[0]?.length ?? 0;
  if (rows > columns) throw new Error('Mehr Positionen als Personen');
  const at = (row: number, column: number) => cost[row - 1]?.[column - 1] ?? null;

  // Potenziale und Zuordnung, 1-basiert; Spalte 0 ist ein Hilfsknoten.
  const u = new Array<number>(rows + 1).fill(0);
  const v = new Array<number>(columns + 1).fill(0);
  const rowOfColumn = new Array<number>(columns + 1).fill(0);
  const way = new Array<number>(columns + 1).fill(0);

  for (let row = 1; row <= rows; row++) {
    rowOfColumn[0] = row;
    let column0 = 0;
    const minValue = new Array<number>(columns + 1).fill(Number.POSITIVE_INFINITY);
    const used = new Array<boolean>(columns + 1).fill(false);
    do {
      used[column0] = true;
      const row0 = rowOfColumn[column0] as number;
      let delta = Number.POSITIVE_INFINITY;
      let column1 = 0;
      for (let column = 1; column <= columns; column++) {
        if (used[column]) continue;
        const value = at(row0, column) ?? FORBIDDEN;
        const reduced = value - (u[row0] as number) - (v[column] as number);
        if (reduced < (minValue[column] as number)) {
          minValue[column] = reduced;
          way[column] = column0;
        }
        if ((minValue[column] as number) < delta) {
          delta = minValue[column] as number;
          column1 = column;
        }
      }
      for (let column = 0; column <= columns; column++) {
        if (used[column]) {
          const r = rowOfColumn[column] as number;
          u[r] = (u[r] as number) + delta;
          v[column] = (v[column] as number) - delta;
        } else {
          minValue[column] = (minValue[column] as number) - delta;
        }
      }
      column0 = column1;
    } while (rowOfColumn[column0] !== 0);
    do {
      const column1 = way[column0] as number;
      rowOfColumn[column0] = rowOfColumn[column1] as number;
      column0 = column1;
    } while (column0 !== 0);
  }

  const result = new Array<number>(rows).fill(-1);
  for (let column = 1; column <= columns; column++) {
    const row = rowOfColumn[column] as number;
    if (row !== 0) result[row - 1] = column - 1;
  }
  result.forEach((column, row) => {
    if (column === -1 || at(row + 1, column + 1) === null) {
      throw new Error('Keine vollständige Zuordnung möglich');
    }
  });
  return result;
}

export interface RandomAssignmentOptions {
  readonly random: Random;
  /**
   * Strafkosten eines Kandidaten für eine Position (0 = passt genau). Die Summe der Strafen
   * wird minimiert; bei Gleichstand entscheidet der Zufall.
   */
  readonly penalty?: (slotIndex: number, person: number) => number;
}

/**
 * Zufällige vollständige Besetzung aller Positionen mit minimaler Gesamtstrafe.
 * Voraussetzung: Jede Position hat Kandidaten, und eine vollständige Besetzung existiert.
 */
export function randomAssignment(
  candidates: readonly (readonly number[])[],
  personCount: number,
  { random, penalty = () => 0 }: RandomAssignmentOptions,
): number[] {
  // Strafen dominieren den Zufallsanteil (< 1 je Position) immer.
  const penaltyWeight = candidates.length + 1;
  const cost = candidates.map((list, slotIndex) => {
    const row = new Array<number | null>(personCount).fill(null);
    for (const person of list) row[person] = penalty(slotIndex, person) * penaltyWeight + random();
    return row;
  });
  return minCostAssignment(cost);
}
