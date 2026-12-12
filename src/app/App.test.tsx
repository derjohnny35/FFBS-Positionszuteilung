import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type * as RandomModule from '../domain/random';
import { createMember, type Member } from '../domain/members';
import { createInitialState, serializeState } from '../state/appState';
import { createMemoryStore, STORAGE_KEY, loadState } from '../state/storage';
import { App } from './App';
import { AppStateProvider } from './AppStateProvider';

// Reproduzierbare Losung in Tests.
vi.mock('../domain/random', async (importOriginal) => {
  const original = await importOriginal<typeof RandomModule>();
  return { ...original, createSecureRandom: () => original.createSeededRandom(1) };
});

function renderApp(members: Member[] = []) {
  const storage = createMemoryStore(
    members.length > 0
      ? { [STORAGE_KEY]: serializeState({ ...createInitialState(), members }) }
      : {},
  );
  render(
    <AppStateProvider storage={storage}>
      <App />
    </AppStateProvider>,
  );
  return { storage, user: userEvent.setup() };
}

const staffel = [
  createMember('Anna', ['GF'], 'a'),
  createMember('Ben', ['MA'], 'b'),
  createMember('Carla', ['TF', 'AGT'], 'c'),
  createMember('Dirk', ['AGT'], 'd'),
  createMember('Eva', ['TF'], 'e'),
  createMember('Finn', [], 'f'),
];

/** Standard ist „Wassertrupp braucht AGT“; die Testmannschaft hat dafür zu wenige AGT. */
async function turnOffWaterTeamAgt(user: ReturnType<typeof userEvent.setup>) {
  const toggle = screen.getByRole('switch', { name: 'Wassertrupp braucht AGT' });
  expect(toggle).toHaveAttribute('aria-checked', 'true');
  await user.click(toggle);
  expect(toggle).toHaveAttribute('aria-checked', 'false');
}

describe('App', () => {
  it('führt ohne Mitglieder zu den Stammdaten und legt ein Mitglied an', async () => {
    const { user, storage } = renderApp();
    expect(screen.getByRole('heading', { name: 'Noch keine Mitglieder' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Stammdaten öffnen' }));
    await user.click(screen.getByRole('button', { name: 'Mitglied' }));
    const dialog = screen.getByRole('dialog', { name: 'Mitglied anlegen' });
    await user.type(within(dialog).getByLabelText('Name'), '  Anna   Becker ');
    await user.click(within(dialog).getByRole('checkbox', { name: 'AGT' }));
    await user.click(within(dialog).getByRole('button', { name: 'Speichern' }));

    expect(screen.getByRole('button', { name: 'Anna Becker bearbeiten' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Anna Becker: Atemschutzgeräteträger' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(loadState(storage).state.members).toEqual([
      expect.objectContaining({ name: 'Anna Becker', qualifications: ['AGT'] }),
    ]);
    expect(screen.getByText(/1 Änderung/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Zurück zur Übung' }));
    expect(screen.getByRole('heading', { name: 'Wer ist heute da?' })).toBeInTheDocument();
  });

  it('blendet inaktive Mitglieder in der Anwesenheit aus', async () => {
    const { user, storage } = renderApp([
      createMember('Anna', ['GF'], 'a'),
      createMember('Bernd', ['MA'], 'b', true),
    ]);
    expect(screen.queryByRole('button', { name: 'Bernd' })).toBeNull();
    expect(screen.getByText('von 1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Inaktive anzeigen (1)' }));
    await user.click(screen.getByRole('button', { name: 'Bernd' }));
    await user.click(screen.getByRole('button', { name: 'Inaktive ausblenden' }));
    // Bereits anwesende Inaktive bleiben sichtbar.
    expect(screen.getByRole('button', { name: 'Bernd' })).toBeInTheDocument();
    expect(loadState(storage).state.session.presentIds).toEqual(['b']);
  });

  it('markiert ein Mitglied in den Stammdaten als inaktiv', async () => {
    const { user, storage } = renderApp([createMember('Anna', ['GF'], 'a')]);
    await user.click(screen.getByRole('button', { name: 'Stammdaten' }));
    await user.click(screen.getByRole('button', { name: 'Anna bearbeiten' }));
    await user.click(screen.getByRole('checkbox', { name: /Inaktiv/ }));
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(loadState(storage).state.members[0]?.inactive).toBe(true);
    expect(screen.getByText('inaktiv')).toBeInTheDocument();
  });

  it('zeigt in der Anwesenheit nur die höchste Führungsqualifikation', async () => {
    const { user } = renderApp([createMember('Zora', ['ZF', 'GF', 'TF', 'AGT'], 'z')]);
    await user.click(screen.getByRole('button', { name: 'Zora' }));
    const tile = screen.getByRole('button', { name: 'Zora' }).closest('div')?.parentElement;
    if (!tile) throw new Error('Kachel fehlt');
    expect(within(tile).getByText('ZF')).toBeInTheDocument();
    expect(within(tile).getByText('AGT')).toBeInTheDocument();
    expect(within(tile).queryByText('GF')).toBeNull();
    expect(within(tile).queryByText('TF')).toBeNull();
  });

  it('verhindert doppelte Namen', async () => {
    const { user } = renderApp([createMember('Anna', [], 'a')]);
    await user.click(screen.getByRole('button', { name: 'Stammdaten' }));
    await user.click(screen.getByRole('button', { name: 'Mitglied' }));
    await user.type(screen.getByLabelText('Name'), 'anna');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByRole('alert')).toHaveTextContent('gibt es bereits');
  });

  it('lost eine Staffel aus und zeigt die Einteilung', async () => {
    const { user, storage } = renderApp(staffel);

    for (const member of staffel) {
      await user.click(screen.getByRole('button', { name: member.name }));
    }
    expect(screen.getByText('6').closest('section')).toHaveTextContent('von 6');
    await user.click(screen.getByRole('button', { name: /Weiter: Übung einrichten/ }));

    // Nur das HLF 20 als Staffel.
    await user.click(screen.getByRole('switch', { name: 'LF 10 besetzen' }));
    await turnOffWaterTeamAgt(user);
    const hlfCrew = screen.getByRole('group', { name: 'Besetzung HLF 20' });
    await user.click(within(hlfCrew).getByRole('button', { name: 'Staffel 1/5' }));
    expect(screen.getByText(/Bedarf 6, anwesend 6/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Einteilung auslosen' }));
    const hlf = screen.getByRole('region', { name: 'HLF 20' });
    expect(
      within(hlf).getByRole('button', { name: 'HLF 20, Gruppenführer: Anna' }),
    ).toBeInTheDocument();
    expect(
      within(hlf).getByRole('button', { name: 'HLF 20, Maschinist: Ben' }),
    ).toBeInTheDocument();
    expect(
      within(hlf).getByRole('button', { name: 'HLF 20, Angriffstrupp-Führer: Carla' }),
    ).toBeInTheDocument();
    expect(
      within(hlf).getByRole('button', { name: 'HLF 20, Angriffstrupp-Mann: Dirk' }),
    ).toBeInTheDocument();
    expect(
      within(hlf).getByRole('button', { name: 'HLF 20, Wassertrupp-Führer: Eva' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Alle Anwesenden haben eine Position.')).toBeInTheDocument();

    // Dezente Farben: Führer umrandet, Trupps eingefärbt, Maschinist ohne Farbe.
    const toneOf = (name: string) =>
      within(hlf).getByRole('button', { name }).getAttribute('data-tone');
    expect(toneOf('HLF 20, Gruppenführer: Anna')).toBe('leader');
    expect(toneOf('HLF 20, Maschinist: Ben')).toBeNull();
    expect(toneOf('HLF 20, Angriffstrupp-Führer: Carla')).toBe('attack');
    expect(toneOf('HLF 20, Wassertrupp-Führer: Eva')).toBe('water');

    await user.click(screen.getByRole('button', { name: 'Einteilung übernehmen' }));
    expect(screen.getByText(/Einteilung übernommen/)).toBeInTheDocument();
    expect(loadState(storage).state.session.resultConfirmed).toBe(true);
  });

  it('fragt beim Tausch auf eine Position ohne Qualifikation nach', async () => {
    const { user } = renderApp(staffel);
    for (const member of staffel)
      await user.click(screen.getByRole('button', { name: member.name }));
    await user.click(screen.getByRole('button', { name: /Weiter: Übung einrichten/ }));
    await user.click(screen.getByRole('switch', { name: 'LF 10 besetzen' }));
    await turnOffWaterTeamAgt(user);
    await user.click(
      within(screen.getByRole('group', { name: 'Besetzung HLF 20' })).getByRole('button', {
        name: 'Staffel 1/5',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Einteilung auslosen' }));

    await user.click(screen.getByRole('button', { name: 'HLF 20, Gruppenführer: Anna' }));
    await user.click(screen.getByRole('button', { name: 'HLF 20, Wassertrupp-Mann: Finn' }));
    const dialog = screen.getByRole('dialog', { name: 'Qualifikation fehlt' });
    expect(dialog).toHaveTextContent('Finn hat kein GF');

    await user.click(within(dialog).getByRole('button', { name: 'Zurückziehen' }));
    expect(screen.getByRole('button', { name: 'HLF 20, Gruppenführer: Anna' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'HLF 20, Gruppenführer: Anna' }));
    await user.click(screen.getByRole('button', { name: 'HLF 20, Wassertrupp-Mann: Finn' }));
    await user.click(screen.getByRole('button', { name: 'Trotzdem tauschen' }));
    const leader = screen.getByRole('button', { name: 'HLF 20, Gruppenführer: Finn' });
    expect(leader).toHaveTextContent('händisch');
    expect(leader).toHaveTextContent('ohne GF');
    expect(
      screen.getByText('Finn ist als Gruppenführer auf HLF 20 eingeteilt, hat aber kein GF.'),
    ).toBeInTheDocument();
  });

  it('zeigt alle Plätze der gewählten Gruppe und graut leere Zusatzplätze aus', async () => {
    const { user } = renderApp(staffel);
    for (const member of staffel)
      await user.click(screen.getByRole('button', { name: member.name }));
    await user.click(screen.getByRole('button', { name: /Weiter: Übung einrichten/ }));
    await user.click(screen.getByRole('switch', { name: 'LF 10 besetzen' }));
    await turnOffWaterTeamAgt(user);
    await user.click(screen.getByRole('button', { name: 'Einteilung auslosen' }));

    // 6 Personen für eine Gruppe 1/8: Die Staffel ist voll, Melder und Schlauchtrupp bleiben frei.
    const hlf = screen.getByRole('region', { name: 'HLF 20' });
    expect(within(hlf).getAllByRole('button')).toHaveLength(9);
    expect(within(hlf).getByText('Gruppe 1/8 · 3 frei')).toBeInTheDocument();
    for (const label of ['Melder', 'Schlauchtrupp-Führer', 'Schlauchtrupp-Mann']) {
      expect(
        within(hlf).getByRole('button', { name: `HLF 20, ${label}: nicht besetzt` }),
      ).toHaveAttribute('data-optional', 'true');
    }
    expect(
      within(hlf).getByRole('button', { name: 'HLF 20, Gruppenführer: Anna' }),
    ).not.toHaveAttribute('data-optional');
  });

  it('begrenzt die Fahrzeuge auf die Zahl der Maschinisten', async () => {
    const { user } = renderApp(staffel); // nur Ben ist Maschinist
    for (const member of staffel)
      await user.click(screen.getByRole('button', { name: member.name }));
    await user.click(screen.getByRole('button', { name: /Weiter: Übung einrichten/ }));

    // Standard: HLF 20 und LF 10 aktiv – mehr LKW als Maschinisten, Losen gesperrt.
    expect(screen.getByRole('alert')).toHaveTextContent('Nur 1 Maschinist anwesend');
    expect(screen.getByRole('button', { name: 'Einteilung auslosen' })).toBeDisabled();

    await user.click(screen.getByRole('switch', { name: 'LF 10 besetzen' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Einteilung auslosen' })).toBeEnabled();

    // Weitere LKW sind gesperrt, der MTW (ohne Klasse C) bleibt wählbar.
    expect(screen.getByRole('switch', { name: 'LF 10 besetzen' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'GW-T besetzen' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'MTW besetzen' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'GW-T auswählen' })).toBeDisabled();

    // Auch das Kästchen links schaltet ein Fahrzeug an und ab.
    const mtwBox = screen.getByRole('button', { name: 'MTW auswählen' });
    expect(mtwBox).toHaveAttribute('aria-pressed', 'false');
    await user.click(mtwBox);
    expect(mtwBox).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('switch', { name: 'MTW besetzen' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.click(mtwBox);
    expect(screen.getByRole('switch', { name: 'MTW besetzen' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('lost immer Verantwortliche je Gruppe, zeigt sie oben und lässt sie ändern', async () => {
    const team = [...staffel, createMember('Gero', ['GF'], 'g')];
    const { user } = renderApp(team);
    for (const member of team) await user.click(screen.getByRole('button', { name: member.name }));
    await user.click(screen.getByRole('button', { name: /Weiter: Übung einrichten/ }));
    await user.click(screen.getByRole('button', { name: 'Gruppen (Stationen)' }));
    await user.click(screen.getByRole('button', { name: '2 Gruppen' }));
    // Die Verantwortlichen werden immer ausgelost, es gibt keinen Schalter dafür.
    expect(screen.queryByRole('switch', { name: /Verantwortliche/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Einteilung auslosen' }));

    // Anna und Gero (beide GF) sind je in einer Gruppe verantwortlich und stehen oben.
    const groups = screen.getAllByRole('region', { name: /^Gruppe \d$/ });
    for (const group of groups) {
      expect(within(group).getAllByText('verantwortlich')).toHaveLength(1);
      const [top] = within(group).getAllByRole('button', { name: /^Gruppe \d: / });
      expect(top).toHaveTextContent('verantwortlich');
    }
    const [first] = groups;
    if (!first) throw new Error('Gruppe fehlt');
    const setButton = within(first).getAllByRole('button', { name: /als Verantwortliche\(n\)/ })[0];
    if (!setButton) throw new Error('Knopf fehlt');
    await user.click(setButton);
    expect(within(first).getAllByText('verantwortlich')).toHaveLength(1);
    expect(
      screen.getByText(/ist verantwortlich für Gruppe 1, hat aber kein GF/),
    ).toBeInTheDocument();
  });

  it('lost einen Zugführer auf den gewählten Platz', async () => {
    const team = [...staffel, createMember('Zora', ['ZF'], 'z')];
    const { user } = renderApp(team);
    for (const member of team) await user.click(screen.getByRole('button', { name: member.name }));
    await user.click(screen.getByRole('button', { name: /Weiter: Übung einrichten/ }));
    await user.click(screen.getByRole('switch', { name: 'LF 10 besetzen' }));
    await turnOffWaterTeamAgt(user);

    const toggle = screen.getByRole('switch', { name: 'Zugführer auslosen' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await user.click(toggle);
    expect(screen.getByLabelText('Platz des Zugführers')).toHaveDisplayValue('HLF 20 · Melder');
    // Trennstrich zwischen den typischen ZF-Plätzen und den übrigen.
    const options = within(screen.getByLabelText('Platz des Zugführers')).getAllByRole('option', {
      hidden: true,
    }) as HTMLOptionElement[];
    expect(options[0]?.textContent).toBe('HLF 20 · Melder');
    expect(options[1]?.disabled).toBe(true);
    expect(options[1]?.textContent).toMatch(/^─+$/);
    expect(options[2]?.textContent).toBe('HLF 20 · Gruppenführer');
    await user.click(screen.getByRole('button', { name: 'Einteilung auslosen' }));

    const leader = screen.getByRole('button', { name: 'HLF 20, Zugführer: Zora' });
    expect(leader).toHaveTextContent('ZF');
    expect(leader).toHaveAttribute('data-tone', 'platoon');
  });

  it('warnt bei einer Vorab-Zuteilung ohne ZF auf den Zugführer-Platz', async () => {
    const { user } = renderApp(staffel);
    for (const member of staffel)
      await user.click(screen.getByRole('button', { name: member.name }));
    await user.click(screen.getByRole('button', { name: /Weiter: Übung einrichten/ }));
    await user.click(screen.getByRole('switch', { name: 'LF 10 besetzen' }));
    await user.click(screen.getByRole('switch', { name: 'Zugführer auslosen' }));

    await user.click(screen.getByRole('button', { name: 'Person fest zuteilen' }));
    const dialog = screen.getByRole('dialog', { name: 'Person fest zuteilen' });
    await user.selectOptions(within(dialog).getByLabelText('Person'), 'Finn');
    await user.selectOptions(within(dialog).getByLabelText('Position'), 'ZF – Zugführer');
    expect(within(dialog).getByText(/Das ist der Platz des Zugführers/)).toHaveTextContent(
      'Finn hat heute kein ZF',
    );
  });

  it('teilt im Gruppen-Modus gleich große Gruppen ein', async () => {
    const { user } = renderApp(staffel);
    for (const member of staffel)
      await user.click(screen.getByRole('button', { name: member.name }));
    await user.click(screen.getByRole('button', { name: /Weiter: Übung einrichten/ }));
    await user.click(screen.getByRole('button', { name: 'Gruppen (Stationen)' }));
    await user.click(screen.getByRole('button', { name: '2 Gruppen' }));
    await user.click(screen.getByRole('button', { name: 'Einteilung auslosen' }));

    const groups = screen.getAllByRole('region', { name: /^Gruppe \d$/ });
    expect(groups).toHaveLength(2);
    for (const group of groups) {
      expect(within(group).getAllByRole('button', { name: /^Gruppe \d: / })).toHaveLength(3);
    }
    // Führungskräfte werden in den Gruppen nicht umrandet.
    for (const group of groups) {
      for (const button of within(group).getAllByRole('button', { name: /^Gruppe \d: / })) {
        expect(button).not.toHaveAttribute('data-tone', 'leader');
      }
    }
  });

  it('ändert Qualifikationen für heute über den Stift-Dialog', async () => {
    const { user, storage } = renderApp(staffel);
    // Ohne Anwesenheit gibt es keinen Stift.
    expect(screen.queryByRole('button', { name: /Qualifikationen von Dirk/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Dirk' }));

    // Die Chips sind nicht antippbar.
    const tile = screen.getByRole('button', { name: 'Dirk' }).closest('div')?.parentElement;
    if (!tile) throw new Error('Kachel fehlt');
    expect(within(tile).getByText('AGT').closest('button')).toBeNull();

    await user.click(
      screen.getByRole('button', { name: 'Qualifikationen von Dirk für heute ändern' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Dirk: Qualifikationen heute' });
    await user.click(within(dialog).getByRole('switch', { name: 'AGT – Atemschutzgeräteträger' }));
    await user.click(within(dialog).getByRole('switch', { name: 'TF – Truppführer' }));
    await user.click(within(dialog).getByRole('button', { name: 'Übernehmen' }));

    expect(loadState(storage).state.session.qualificationsToday).toEqual({
      d: { added: ['TF'], removed: ['AGT'] },
    });
    expect(within(tile).getByText('heute nicht')).toBeInTheDocument();
    expect(within(tile).getByText('heute')).toBeInTheDocument();
    // Stammdaten und Anwesenheit bleiben unverändert.
    expect(loadState(storage).state.members.find((m) => m.id === 'd')?.qualifications).toEqual([
      'AGT',
    ]);
    expect(loadState(storage).state.session.presentIds).toEqual(['d']);
  });

  it('meldet über die ganze Kachel an und ab', async () => {
    const { user, storage } = renderApp(staffel);
    const tileOf = (name: string): HTMLElement => {
      const tile = screen.getByRole('button', { name }).parentElement?.parentElement;
      if (!tile) throw new Error(`Kachel fehlt: ${name}`);
      return tile;
    };
    // Tipp auf den Text „nicht anwesend“ unter dem Namen, nicht auf den Namen selbst.
    await user.click(within(tileOf('Eva')).getByText('nicht anwesend'));
    expect(loadState(storage).state.session.presentIds).toEqual(['e']);

    // Tipp auf die leere Fläche der Kachel meldet wieder ab.
    await user.click(tileOf('Eva'));
    expect(loadState(storage).state.session.presentIds).toEqual([]);
  });

  it('beginnt nach Rückfrage eine neue Übung', async () => {
    const { user, storage } = renderApp(staffel);
    await user.click(screen.getByRole('button', { name: 'Anna' }));
    await user.click(screen.getByRole('button', { name: 'Neue Übung' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Neue Übung beginnen?' })).getByRole('button', {
        name: 'Neue Übung',
      }),
    );
    expect(loadState(storage).state.session.presentIds).toEqual([]);
    expect(loadState(storage).state.members).toHaveLength(6);
  });

  it('löscht ein Mitglied erst nach Bestätigung', async () => {
    const { user, storage } = renderApp(staffel);
    await user.click(screen.getByRole('button', { name: 'Stammdaten' }));
    await user.click(screen.getByRole('button', { name: 'Finn löschen' }));
    await user.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(loadState(storage).state.members).toHaveLength(6);
    await user.click(screen.getByRole('button', { name: 'Finn löschen' }));
    await user.click(screen.getByRole('button', { name: 'Endgültig löschen' }));
    expect(loadState(storage).state.members.map((m) => m.name)).not.toContain('Finn');
  });
});
