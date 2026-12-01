import { describe, expect, it } from 'vitest';
import { getCrew, getVehicle } from './vehicles';

function tones(vehicleId: string, crewId: string) {
  return Object.fromEntries(
    getCrew(getVehicle(vehicleId), crewId).slots.map((slot) => [slot.short, slot.tone]),
  );
}

describe('Hervorhebung der Positionen', () => {
  it('LF/HLF: GF umrandet, Trupps rot/blau/gelb, MA und Melder ohne Farbe', () => {
    expect(tones('HLF20', 'gruppe')).toEqual({
      GF: 'leader',
      Ma: null,
      Me: null,
      'AT-F': 'attack',
      'AT-M': 'attack',
      'WT-F': 'water',
      'WT-M': 'water',
      'ST-F': 'hose',
      'ST-M': 'hose',
    });
    expect(tones('LF10', 'staffel').StF).toBe('leader');
  });

  it('GW-T: nur als Staffel hervorgehoben', () => {
    expect(tones('GWT', 'staffel')).toEqual({
      GF: 'leader',
      Ma: null,
      'TF 1': 'attack',
      'TM 1': 'attack',
      'TF 2': 'water',
      'TM 2': 'water',
    });
    expect(Object.values(tones('GWT', 'trupp')).every((tone) => tone === null)).toBe(true);
    expect(Object.values(tones('GWT', 'minimal')).every((tone) => tone === null)).toBe(true);
  });

  it('MTW: keine Hervorhebung', () => {
    expect(Object.values(tones('MTW', 'frei')).every((tone) => tone === null)).toBe(true);
  });

  it('MTW: Fahrer als MA, alle weiteren als TM geführt', () => {
    const slots = getCrew(getVehicle('MTW'), 'frei').slots;
    expect(slots[0]).toMatchObject({ short: 'Ma', label: 'Maschinist' });
    expect(slots.slice(1).every((slot) => slot.short === 'TM' && slot.label === 'Truppmann')).toBe(
      true,
    );
  });
});
