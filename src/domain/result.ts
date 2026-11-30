import type { VehicleResult } from './allocation';
import type { GroupResult } from './groups';

/** Ergebnis einer Losung im Fahrzeug- oder Gruppen-Modus. */
export type AllocationResult = VehicleResult | GroupResult;
