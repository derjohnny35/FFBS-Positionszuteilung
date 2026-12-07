import type { PositionType } from './positions';

/** Eine Position auf einem Fahrzeug. Gleiche Rollen haben in allen Besetzungen dieselbe `id`. */
export interface Slot {
  readonly id: string;
  readonly type: PositionType;
  /** Vollständige Bezeichnung, z. B. „Angriffstrupp-Führer“. */
  readonly label: string;
  /** Kurzbezeichnung, z. B. „AT-F“. */
  readonly short: string;
  /** Farbliche Hervorhebung in der Einteilung (`null` = keine). */
  readonly tone: SlotTone | null;
}

/**
 * Hervorhebung einer Position: Einheitsführer (dunkle Umrandung), Angriffstrupp (rot),
 * Wassertrupp (blau), Schlauchtrupp (gelb).
 */
export type SlotTone = 'leader' | 'attack' | 'water' | 'hose';

/** Eine Besetzungsform eines Fahrzeugs, z. B. „Gruppe 1/8“. */
export interface Crew {
  readonly id: string;
  readonly label: string;
  readonly slots: readonly Slot[];
}

export interface VehicleDefinition {
  readonly id: string;
  readonly name: string;
  readonly callSign: string;
  /** Besetzungen von groß nach klein. Die letzte ist die Mindestbesetzung. */
  readonly crews: readonly Crew[];
  /**
   * Fahrzeuge ohne Mindestbesetzung (MTW) werden erst am Ende mit den übrigen Personen
   * aufgefüllt.
   */
  readonly fillWithRemaining: boolean;
}

function slot(
  id: string,
  type: PositionType,
  label: string,
  short: string,
  tone: SlotTone | null = null,
): Slot {
  return { id, type, label, short, tone };
}

const LF_GRUPPE: Crew = {
  id: 'gruppe',
  label: 'Gruppe 1/8',
  slots: [
    slot('GF', 'GF', 'Gruppenführer', 'GF', 'leader'),
    slot('MA', 'MA', 'Maschinist', 'Ma'),
    slot('ME', 'ME', 'Melder', 'Me'),
    slot('ATF', 'ATF', 'Angriffstrupp-Führer', 'AT-F', 'attack'),
    slot('ATM', 'ATM', 'Angriffstrupp-Mann', 'AT-M', 'attack'),
    slot('WTF', 'WTF', 'Wassertrupp-Führer', 'WT-F', 'water'),
    slot('WTM', 'WTM', 'Wassertrupp-Mann', 'WT-M', 'water'),
    slot('STF', 'STF', 'Schlauchtrupp-Führer', 'ST-F', 'hose'),
    slot('STM', 'STM', 'Schlauchtrupp-Mann', 'ST-M', 'hose'),
  ],
};

const LF_STAFFEL: Crew = {
  id: 'staffel',
  label: 'Staffel 1/5',
  slots: [
    slot('GF', 'GF', 'Gruppenführer', 'GF', 'leader'),
    slot('MA', 'MA', 'Maschinist', 'Ma'),
    slot('ATF', 'ATF', 'Angriffstrupp-Führer', 'AT-F', 'attack'),
    slot('ATM', 'ATM', 'Angriffstrupp-Mann', 'AT-M', 'attack'),
    slot('WTF', 'WTF', 'Wassertrupp-Führer', 'WT-F', 'water'),
    slot('WTM', 'WTM', 'Wassertrupp-Mann', 'WT-M', 'water'),
  ],
};

/**
 * GW-T laut Treffen: 1/5 = GF, MA, 2 TF, 2 TM; 1/2 = TF, TM, MA; 1/1 = TF, MA.
 * Hervorgehoben wird nur die Staffel (Einheitsführer muss dort GF sein).
 */
const GWT_STAFFEL: Crew = {
  id: 'staffel',
  label: 'Staffel 1/5',
  slots: [
    slot('GF', 'GF', 'Gruppenführer', 'GF', 'leader'),
    slot('MA', 'MA', 'Maschinist', 'Ma'),
    slot('T1F', 'TRF', 'Truppführer 1', 'TF 1', 'attack'),
    slot('T1M', 'TRM', 'Truppmann 1', 'TM 1', 'attack'),
    slot('T2F', 'TRF', 'Truppführer 2', 'TF 2', 'water'),
    slot('T2M', 'TRM', 'Truppmann 2', 'TM 2', 'water'),
  ],
};

const GWT_TRUPP: Crew = {
  id: 'trupp',
  label: 'Trupp 1/2',
  slots: [
    slot('T1F', 'TRF', 'Truppführer', 'TF'),
    slot('MA', 'MA', 'Maschinist', 'Ma'),
    slot('T1M', 'TRM', 'Truppmann', 'TM'),
  ],
};

const GWT_MINIMAL: Crew = {
  id: 'minimal',
  label: 'Trupp 1/1',
  slots: [slot('T1F', 'TRF', 'Truppführer', 'TF'), slot('MA', 'MA', 'Maschinist', 'Ma')],
};

/**
 * Sitzplätze im MTW (Fahrer + 8 Mitfahrer). Zur Einheitlichkeit heißt der Fahrer „Maschinist“
 * und die Mitfahrer „Truppmann“; besondere Qualifikationen brauchen sie nicht (Klasse B).
 */
export const MTW_SEATS = 9;

const MTW_FREE: Crew = {
  id: 'frei',
  label: 'ohne Mindestbesetzung',
  slots: [
    slot('FA', 'FA', 'Maschinist', 'Ma'),
    ...Array.from({ length: MTW_SEATS - 1 }, (_, index) =>
      slot(`MF${index + 1}`, 'MF', 'Truppmann', 'TM'),
    ),
  ],
};

/** Alle Fahrzeuge der Wehr. Neue Fahrzeuge werden hier ergänzt. */
export const VEHICLES: readonly VehicleDefinition[] = [
  {
    id: 'HLF20',
    name: 'HLF 20',
    callSign: '1/46',
    crews: [LF_GRUPPE, LF_STAFFEL],
    fillWithRemaining: false,
  },
  {
    id: 'LF10',
    name: 'LF 10',
    callSign: '1/42',
    crews: [LF_GRUPPE, LF_STAFFEL],
    fillWithRemaining: false,
  },
  {
    id: 'GWT',
    name: 'GW-T',
    callSign: '1/59',
    crews: [GWT_STAFFEL, GWT_TRUPP, GWT_MINIMAL],
    fillWithRemaining: false,
  },
  { id: 'MTW', name: 'MTW', callSign: '1/19', crews: [MTW_FREE], fillWithRemaining: true },
];

export function getVehicle(vehicleId: string): VehicleDefinition {
  const vehicle = VEHICLES.find((candidate) => candidate.id === vehicleId);
  if (!vehicle) throw new Error(`Unbekanntes Fahrzeug: ${vehicleId}`);
  return vehicle;
}

export function getCrew(vehicle: VehicleDefinition, crewId: string): Crew {
  const crew = vehicle.crews.find((candidate) => candidate.id === crewId);
  if (!crew) throw new Error(`Unbekannte Besetzung ${crewId} für ${vehicle.name}`);
  return crew;
}

export function getSlot(crew: Crew, slotId: string): Slot {
  const found = crew.slots.find((candidate) => candidate.id === slotId);
  if (!found) throw new Error(`Unbekannte Position ${slotId} in ${crew.label}`);
  return found;
}

export function largestCrew(vehicle: VehicleDefinition): Crew {
  const crew = vehicle.crews[0];
  if (!crew) throw new Error(`${vehicle.name} hat keine Besetzung`);
  return crew;
}

export function minimumCrew(vehicle: VehicleDefinition): Crew {
  const crew = vehicle.crews[vehicle.crews.length - 1];
  if (!crew) throw new Error(`${vehicle.name} hat keine Besetzung`);
  return crew;
}

/**
 * Besetzung, ergänzt um einen Platz einer anderen Besetzung des Fahrzeugs – z. B. den
 * Melder-Platz einer Gruppe als Platz des Zugführers in einer Staffel. Der Platz wird hinter
 * dem Platz eingereiht, der ihm in seiner Besetzung vorausgeht. Ist er schon enthalten oder
 * gibt es ihn auf dem Fahrzeug nicht, bleibt die Besetzung unverändert.
 */
export function withExtraSlot(vehicle: VehicleDefinition, crew: Crew, slotId: string | null): Crew {
  if (slotId === null || crew.slots.some((slot) => slot.id === slotId)) return crew;
  const source = vehicle.crews.find((candidate) =>
    candidate.slots.some((slot) => slot.id === slotId),
  );
  if (!source) return crew;
  const index = source.slots.findIndex((slot) => slot.id === slotId);
  const extra = source.slots[index] as Slot;
  const previous = source.slots
    .slice(0, index)
    .reverse()
    .map((slot) => crew.slots.findIndex((own) => own.id === slot.id))
    .find((position) => position !== -1);
  const at = previous === undefined ? 0 : previous + 1;
  return { ...crew, slots: [...crew.slots.slice(0, at), extra, ...crew.slots.slice(at)] };
}

/** Besetzungen ab der gewählten abwärts bis zur Mindestbesetzung. */
export function crewsFrom(vehicle: VehicleDefinition, crewId: string): Crew[] {
  const index = vehicle.crews.findIndex((crew) => crew.id === crewId);
  if (index === -1) throw new Error(`Unbekannte Besetzung ${crewId} für ${vehicle.name}`);
  return vehicle.crews.slice(index);
}
