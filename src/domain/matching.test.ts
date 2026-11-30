import { describe, expect, it } from 'vitest';
import { minCostAssignment, randomAssignment, SlotMatcher } from './matching';
import { createSeededRandom } from './random';

describe('SlotMatcher', () => {
  it('nimmt Positionen auf, solange alle besetzbar bleiben', () => {
    const matcher = new SlotMatcher(2);
    expect(matcher.tryAdd([0])).toBe(0);
    expect(matcher.tryAdd([0, 1])).toBe(1);
    expect(matcher.tryAdd([0, 1])).toBe(-1);
    expect(matcher.size).toBe(2);
    expect(matcher.assignment()).toEqual([0, 1]);
  });

  it('lässt den Zustand bei einem Fehlschlag unverändert', () => {
    const matcher = new SlotMatcher(1);
    matcher.tryAdd([0]);
    const before = matcher.assignment();
    expect(matcher.tryAdd([0])).toBe(-1);
    expect(matcher.assignment()).toEqual(before);
    expect(matcher.size).toBe(1);
  });

  it('Klone sind unabhängig', () => {
    const matcher = new SlotMatcher(2);
    const clone = matcher.clone();
    clone.tryAdd([0]);
    expect(matcher.size).toBe(0);
    expect(clone.size).toBe(1);
  });

  it('verschiebt bereits besetzte Personen über mehrere Stufen', () => {
    const matcher = new SlotMatcher(3);
    expect(matcher.tryAdd([0, 1])).not.toBe(-1);
    expect(matcher.tryAdd([1, 2])).not.toBe(-1);
    expect(matcher.tryAdd([0])).not.toBe(-1);
    expect(matcher.assignment()).toEqual([1, 2, 0]);
  });
});

describe('minCostAssignment', () => {
  it('findet die kostenminimale Zuordnung', () => {
    const cost = [
      [4, 1, 3],
      [2, 0, 5],
      [3, 2, 2],
    ];
    // Optimum: 1 + 2 + 2 = 5
    expect(minCostAssignment(cost)).toEqual([1, 0, 2]);
  });

  it('unterstützt mehr Personen als Positionen und verbotene Zuordnungen', () => {
    expect(
      minCostAssignment([
        [null, 5, 1],
        [null, 1, null],
      ]),
    ).toEqual([2, 1]);
  });

  it('wirft, wenn keine vollständige Zuordnung existiert', () => {
    expect(() =>
      minCostAssignment([
        [1, null],
        [1, null],
      ]),
    ).toThrow();
    expect(() => minCostAssignment([[1], [1]])).toThrow();
  });

  it('liefert für keine Positionen ein leeres Ergebnis', () => {
    expect(minCostAssignment([])).toEqual([]);
  });
});

describe('randomAssignment', () => {
  const candidates = [[0, 1, 2], [0], [1, 2]];

  it('liefert eine gültige vollständige Besetzung', () => {
    for (let seed = 0; seed < 50; seed++) {
      const result = randomAssignment(candidates, 3, { random: createSeededRandom(seed) });
      expect(new Set(result).size).toBe(3);
      result.forEach((person, slot) => expect(candidates[slot]).toContain(person));
    }
  });

  it('ist mit gleichem Startwert reproduzierbar', () => {
    const run = () => randomAssignment(candidates, 3, { random: createSeededRandom(7) });
    expect(run()).toEqual(run());
  });

  it('verteilt zufällig', () => {
    const seen = new Set<number>();
    for (let seed = 0; seed < 100; seed++) {
      const [person] = randomAssignment([[0, 1, 2]], 3, { random: createSeededRandom(seed) });
      seen.add(person as number);
    }
    expect(seen).toEqual(new Set([0, 1, 2]));
  });

  it('minimiert die Summe der Strafen', () => {
    // Position 0 bevorzugt Person 1; Position 1 kann beide, Person 1 aber nur mit Strafe 1.
    for (let seed = 0; seed < 30; seed++) {
      const result = randomAssignment(
        [
          [0, 1],
          [0, 1],
        ],
        2,
        {
          random: createSeededRandom(seed),
          penalty: (slot, person) => (slot === 0 ? (person === 1 ? 0 : 2) : person === 1 ? 1 : 0),
        },
      );
      expect(result).toEqual([1, 0]);
    }
  });
});
