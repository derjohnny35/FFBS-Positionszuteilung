import { useMemo, useState } from 'react';
import { ScreenBody } from '../app/Layout';
import { useApp } from '../app/appContext';
import { Button } from '../components/Button';
import { Banner, Card } from '../components/Controls';
import { Dialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { compareMembersByName, createMember, type Member } from '../domain/members';
import { QUALIFICATION_LABELS, QUALIFICATIONS, type Qualification } from '../domain/qualifications';
import styles from './MembersScreen.module.css';
import { ExportBackupDialog, ImportBackupDialog } from './members/BackupDialogs';
import { CsvImportDialog } from './members/CsvImportDialog';
import { MemberDialog } from './members/MemberDialog';

type OpenDialog =
  | { readonly kind: 'none' }
  | { readonly kind: 'member'; readonly member?: Member }
  | { readonly kind: 'delete'; readonly member: Member }
  | { readonly kind: 'export' }
  | { readonly kind: 'restore' }
  | { readonly kind: 'csv' };

function formatDate(iso: string | null): string {
  if (!iso) return 'noch keines';
  return new Date(iso).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function MembersScreen() {
  const { state, dispatch } = useApp();
  const [dialog, setDialog] = useState<OpenDialog>({ kind: 'none' });
  const close = () => setDialog({ kind: 'none' });
  const members = useMemo(() => [...state.members].sort(compareMembersByName), [state.members]);
  const { changesSinceBackup, lastBackupAt } = state.backup;
  const inactiveCount = members.filter((member) => member.inactive).length;

  const toggleQualification = (member: Member, qualification: Qualification) => {
    const has = member.qualifications.includes(qualification);
    const qualifications = has
      ? member.qualifications.filter((q) => q !== qualification)
      : [...member.qualifications, qualification];
    dispatch({
      type: 'members/update',
      member: createMember(member.name, qualifications, member.id, member.inactive),
    });
  };

  return (
    <ScreenBody>
      <div className={styles.layout}>
        <section className={styles.content} aria-labelledby="members-title">
          <div className={styles.titleRow}>
            <div>
              <h1 id="members-title" className={styles.title}>
                Mitglieder
              </h1>
              <p className={styles.lead}>
                {members.length} Mitglieder
                {inactiveCount > 0 && ` (davon ${inactiveCount} inaktiv)`} · gespeichert werden nur
                Name und Qualifikationen
              </p>
            </div>
            <Button variant="primary" icon="plus" onClick={() => setDialog({ kind: 'member' })}>
              Mitglied
            </Button>
          </div>

          {members.length > 0 && (
            <div className={styles.tableBox}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    {QUALIFICATIONS.map((qualification) => (
                      <th
                        key={qualification}
                        scope="col"
                        title={QUALIFICATION_LABELS[qualification]}
                      >
                        {qualification}
                      </th>
                    ))}
                    <th scope="col">
                      <span className="visually-hidden">Löschen</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => (
                    <tr
                      key={member.id}
                      className={member.inactive ? styles.inactiveRow : undefined}
                    >
                      <td>
                        <button
                          type="button"
                          className={styles.nameButton}
                          aria-label={`${member.name} bearbeiten`}
                          onClick={() => setDialog({ kind: 'member', member })}
                        >
                          {member.name}
                          {member.inactive && <span className={styles.inactiveBadge}>inaktiv</span>}
                          <Icon name="edit" size={16} />
                        </button>
                      </td>
                      {QUALIFICATIONS.map((qualification) => {
                        const has = member.qualifications.includes(qualification);
                        return (
                          <td key={qualification}>
                            <button
                              type="button"
                              className={styles.flag}
                              aria-pressed={has}
                              aria-label={`${member.name}: ${QUALIFICATION_LABELS[qualification]}`}
                              onClick={() => toggleQualification(member, qualification)}
                            >
                              <span className={styles.box}>
                                {has && <Icon name="check" size={14} strokeWidth={3.5} />}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                      <td>
                        <Button
                          variant="ghost"
                          icon="trash"
                          iconOnly
                          aria-label={`${member.name} löschen`}
                          onClick={() => setDialog({ kind: 'delete', member })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className={styles.aside}>
          {changesSinceBackup > 0 && (
            <Banner tone="warning">
              <strong>
                {changesSinceBackup === 1 ? '1 Änderung' : `${changesSinceBackup} Änderungen`} seit
                dem letzten Backup.
              </strong>{' '}
              Bitte jetzt ein Backup exportieren.
            </Banner>
          )}
          <Card title="Datensicherung">
            <span className={styles.muted}>Letztes Backup: {formatDate(lastBackupAt)}</span>
            <Button
              variant="dark"
              icon="lock"
              disabled={members.length === 0}
              onClick={() => setDialog({ kind: 'export' })}
            >
              Verschlüsseltes Backup exportieren
            </Button>
            <span className={styles.hint}>
              Fragt nach einem Passwort. Ablage auf dem iPad oder im Feuerwehr-OneDrive.
            </span>
            <Button onClick={() => setDialog({ kind: 'restore' })}>Backup laden</Button>
          </Card>
          <Card title="Import">
            <span className={styles.muted}>
              Mitgliederliste aus der Verwaltungssoftware übernehmen.
            </span>
            <Button onClick={() => setDialog({ kind: 'csv' })}>CSV importieren</Button>
          </Card>
        </aside>
      </div>

      {dialog.kind === 'member' && (
        <MemberDialog
          {...(dialog.member ? { member: dialog.member } : {})}
          existing={state.members}
          onClose={close}
          onSave={(member) => {
            dispatch({ type: dialog.member ? 'members/update' : 'members/add', member });
            close();
          }}
        />
      )}
      {dialog.kind === 'delete' && (
        <Dialog
          title={`${dialog.member.name} löschen?`}
          icon="trash"
          onClose={close}
          actions={
            <>
              <Button onClick={close}>Abbrechen</Button>
              <Button
                variant="danger"
                onClick={() => {
                  dispatch({ type: 'members/delete', memberId: dialog.member.id });
                  close();
                }}
              >
                Endgültig löschen
              </Button>
            </>
          }
        >
          <p>
            Name und Qualifikationen werden von diesem iPad gelöscht. In älteren Backups bleibt das
            Mitglied enthalten.
          </p>
        </Dialog>
      )}
      {dialog.kind === 'export' && (
        <ExportBackupDialog
          members={state.members}
          onClose={close}
          onExported={(at) => {
            dispatch({ type: 'backup/exported', at: at.toISOString() });
            close();
          }}
        />
      )}
      {dialog.kind === 'restore' && (
        <ImportBackupDialog
          currentCount={state.members.length}
          onClose={close}
          onRestore={(restored) => {
            dispatch({ type: 'members/restore', members: restored });
            close();
          }}
        />
      )}
      {dialog.kind === 'csv' && (
        <CsvImportDialog
          existing={state.members}
          onClose={close}
          onImport={(imported) => {
            dispatch({ type: 'members/import', members: imported });
            close();
          }}
        />
      )}
    </ScreenBody>
  );
}
