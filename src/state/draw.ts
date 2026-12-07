import { allocateVehicles } from '../domain/allocation';
import { allocateGroups } from '../domain/groups';
import { buildParticipants, type Participant } from '../domain/participants';
import type { Random } from '../domain/random';
import type { AllocationResult } from '../domain/result';
import type { AppState } from './appState';

/** Anwesende mit ihren heute einsetzbaren Qualifikationen. */
export function selectParticipants(state: AppState): Participant[] {
  return buildParticipants(
    state.members,
    state.session.presentIds,
    state.session.qualificationsToday,
  );
}

/** Führt die Losung für die aktuelle Übung aus (Fahrzeug- oder Gruppen-Modus). */
export function drawAllocation(state: AppState, random: Random): AllocationResult {
  const participants = selectParticipants(state);
  const { config } = state.session;
  return config.mode === 'groups'
    ? allocateGroups({
        participants,
        groupCount: config.groupCount,
        random,
        pickLeaders: config.groupLeaders,
      })
    : allocateVehicles({ participants, config, random });
}
