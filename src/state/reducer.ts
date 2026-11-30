import { keepPreAssignmentsFor, type ExerciseConfig } from '../domain/exercise';
import type { Member } from '../domain/members';
import type { Qualification } from '../domain/qualifications';
import type { AllocationResult } from '../domain/result';
import { createSession, type AppState, type Session, type Step } from './appState';

export type Action =
  | { readonly type: 'members/add'; readonly member: Member }
  | { readonly type: 'members/update'; readonly member: Member }
  | { readonly type: 'members/delete'; readonly memberId: string }
  /** Ergebnis eines CSV-Imports: neue und geänderte Mitglieder. */
  | { readonly type: 'members/import'; readonly members: readonly Member[] }
  /** Wiederherstellung aus einem Backup: ersetzt alle Stammdaten. */
  | { readonly type: 'members/restore'; readonly members: readonly Member[] }
  | { readonly type: 'backup/exported'; readonly at: string }
  | { readonly type: 'session/new' }
  | { readonly type: 'session/goto'; readonly step: Step }
  | { readonly type: 'attendance/toggle'; readonly memberId: string }
  | { readonly type: 'attendance/clear' }
  | {
      readonly type: 'attendance/toggleQualification';
      readonly memberId: string;
      readonly qualification: Qualification;
    }
  | { readonly type: 'config/set'; readonly config: ExerciseConfig }
  /** Neue Losung. */
  | { readonly type: 'result/set'; readonly result: AllocationResult }
  /** Händische Änderung der aktuellen Einteilung. */
  | { readonly type: 'result/update'; readonly result: AllocationResult }
  | { readonly type: 'result/confirm' };

function memberChanged(state: AppState, members: readonly Member[], changes = 1): AppState {
  return {
    ...state,
    members,
    backup: { ...state.backup, changesSinceBackup: state.backup.changesSinceBackup + changes },
  };
}

/** Ohne Ergebnis kann der Ergebnis-Schritt nicht angezeigt werden. */
function withValidStep(session: Session): Session {
  return session.result === null && session.step === 'result'
    ? { ...session, step: 'exercise' }
    : session;
}

/** Änderungen an Anwesenheit oder Konfiguration machen eine bestehende Losung ungültig. */
function withSession(state: AppState, session: Session): AppState {
  return {
    ...state,
    session: withValidStep({ ...session, result: null, resultConfirmed: false }),
  };
}

function resultContains(result: AllocationResult | null, memberId: string): boolean {
  if (!result) return false;
  if (result.mode === 'groups') {
    return result.groups.some((group) => group.members.some((m) => m.memberId === memberId));
  }
  return (
    result.unassigned.includes(memberId) ||
    result.vehicles.some((vehicle) => vehicle.seats.some((seat) => seat.memberId === memberId))
  );
}

function withoutMemberInSession(session: Session, memberId: string): Session {
  const presentIds = session.presentIds.filter((id) => id !== memberId);
  const { [memberId]: _removed, ...disabledToday } = session.disabledToday;
  const dropResult = resultContains(session.result, memberId);
  return withValidStep({
    ...session,
    presentIds,
    disabledToday,
    config: keepPreAssignmentsFor(session.config, new Set(presentIds)),
    result: dropResult ? null : session.result,
    resultConfirmed: dropResult ? false : session.resultConfirmed,
  });
}

export function reducer(state: AppState, action: Action): AppState {
  const { session } = state;
  switch (action.type) {
    case 'members/add':
      return memberChanged(state, [...state.members, action.member]);

    case 'members/update':
      return memberChanged(
        state,
        state.members.map((member) => (member.id === action.member.id ? action.member : member)),
      );

    case 'members/delete': {
      const updated = memberChanged(
        state,
        state.members.filter((member) => member.id !== action.memberId),
      );
      return { ...updated, session: withoutMemberInSession(session, action.memberId) };
    }

    case 'members/import': {
      if (action.members.length === 0) return state;
      const changed = new Map(action.members.map((member) => [member.id, member]));
      const members = [
        ...state.members.map((member) => changed.get(member.id) ?? member),
        ...action.members.filter((member) => !state.members.some((m) => m.id === member.id)),
      ];
      return memberChanged(state, members, action.members.length);
    }

    case 'members/restore':
      return {
        members: action.members,
        backup: { ...state.backup, changesSinceBackup: 0 },
        session: createSession(session.config),
      };

    case 'backup/exported':
      return { ...state, backup: { lastBackupAt: action.at, changesSinceBackup: 0 } };

    case 'session/new':
      return { ...state, session: createSession() };

    case 'session/goto':
      if (action.step === 'result' && session.result === null) return state;
      return { ...state, session: { ...session, step: action.step } };

    case 'attendance/toggle': {
      const present = session.presentIds.includes(action.memberId);
      if (present) {
        return withSession(state, withoutMemberInSession(session, action.memberId));
      }
      if (!state.members.some((member) => member.id === action.memberId)) return state;
      return withSession(state, {
        ...session,
        presentIds: [...session.presentIds, action.memberId],
      });
    }

    case 'attendance/clear':
      return withSession(state, {
        ...session,
        presentIds: [],
        disabledToday: {},
        config: keepPreAssignmentsFor(session.config, new Set()),
      });

    case 'attendance/toggleQualification': {
      const current = session.disabledToday[action.memberId] ?? [];
      const next = current.includes(action.qualification)
        ? current.filter((q) => q !== action.qualification)
        : [...current, action.qualification];
      const { [action.memberId]: _previous, ...others } = session.disabledToday;
      return withSession(state, {
        ...session,
        disabledToday: next.length > 0 ? { ...others, [action.memberId]: next } : others,
      });
    }

    case 'config/set':
      return withSession(state, {
        ...session,
        config: keepPreAssignmentsFor(action.config, new Set(session.presentIds)),
      });

    case 'result/set':
      return {
        ...state,
        session: { ...session, result: action.result, resultConfirmed: false, step: 'result' },
      };

    case 'result/update':
      if (session.result === null || session.result.mode !== action.result.mode) return state;
      return { ...state, session: { ...session, result: action.result } };

    case 'result/confirm':
      if (session.result === null) return state;
      return { ...state, session: { ...session, resultConfirmed: true } };
  }
}
