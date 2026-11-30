import type { PositionType } from './positions';

/** Eine Position auf einem Fahrzeug. Gleiche Rollen haben in allen Besetzungen dieselbe `id`. */
export interface Slot {
  readonly id: string;
  readonly type: PositionType;
  /** Vollständige Bezeichnung, z. B. „Angriffstrupp-Führer“. */
  readonly label: string;
  /** Kurzbezeichnung, z. B. „AT-F“. */
  readonly short: string;
}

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

function slot(id: string, type: PositionType, label: string, short: string): Slot {
  return { id, type, label, short };
}

const LF_GRUPPE: Crew = {
  id: 'gruppe',
  label: 'Gruppe 1/8',
  slots: [
    slot('GF', 'GF', 'Gruppenführer', 'GF'),
    slot('MA', 'MA', 'Maschinist', 'Ma'),
    slot('ME', 'ME', 'Melder', 'Me'),
    slot('ATF', 'ATF', 'Angriffstrupp-Führer', 'AT-F'),
    slot('ATM', 'ATM', 'Angriffstrupp-Mann', 'AT-M'),
    slot('WTF', 'WTF', 'Wassertrupp-Führer', 'WT-F'),
    slot('WTM', 'WTM', 'Wassertrupp-Mann', 'WT-M'),
    slot('STF', 'STF', 'Schlauchtrupp-Führer', 'ST-F'),
    slot('STM', 'STM', 'Schlauchtrupp-Mann', 'ST-M'),
  ],
};

const LF_STAFFEL: Crew = {
  id: 'staffel',
  label: 'Staffel 1/5',
  slots: [
    slot('GF', 'GF', 'Staffelführer', 'StF'),
    slot('MA', 'MA', 'Maschinist', 'Ma'),
    slot('ATF', 'ATF', 'Angriffstrupp-Führer', 'AT-F'),
    slot('ATM', 'ATM', 'Angriffstrupp-Mann', 'AT-M'),
    slot('WTF', 'WTF', 'Wassertrupp-Führer', 'WT-F'),
    slot('WTM', 'WTM', 'Wassertrupp-Mann', 'WT-M'),
  ],
};

/** GW-T laut Treffen: 1/5 = GF, MA, 2 TF, 2 TM; 1/2 = TF, TM, MA; 1/1 = TF, MA. */
const GWT_STAFFEL: Crew = {
  id: 'staffel',
  label: 'Staffel 1/5',
  slots: [
    slot('GF', 'GF', 'Fahrzeugführer', 'GF'),
    slot('MA', 'MA', 'Maschinist', 'Ma'),
    slot('T1F', 'TRF', 'Truppführer 1', 'TF 1'),
    slot('T1M', 'TRM', 'Truppmann 1', 'TM 1'),
    slot('T2F', 'TRF', 'Truppführer 2', 'TF 2'),
    slot('T2M', 'TRM', 'Truppmann 2', 'TM 2'),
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

/** Sitzplätze im MTW (Fahrer + 8 Mitfahrer). */
export const MTW_SEATS = 9;

const MTW_FREE: Crew = {
  id: 'frei',
  label: 'ohne Mindestbesetzung',
  slots: [
    slot('FA', 'FA', 'Fahrer', 'Fa'),
    ...Array.from({ length: MTW_SEATS - 1 }, (_, index) =>
      slot(`MF${index + 1}`, 'MF', 'Mitfahrer', 'MF'),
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

/** Besetzungen ab der gewählten abwärts bis zur Mindestbesetzung. */
export function crewsFrom(vehicle: VehicleDefinition, crewId: string): Crew[] {
  const index = vehicle.crews.findIndex((crew) => crew.id === crewId);
  if (index === -1) throw new Error(`Unbekannte Besetzung ${crewId} für ${vehicle.name}`);
  return vehicle.crews.slice(index);
}
