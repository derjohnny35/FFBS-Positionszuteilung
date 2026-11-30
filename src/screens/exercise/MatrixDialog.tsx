import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import {
  DEFAULT_MATRIX,
  POSITION_TYPE_INFO,
  POSITION_TYPES,
  setRequirement,
  type RequirementMatrix,
} from '../../domain/positions';
import { QUALIFICATIONS } from '../../domain/qualifications';
import styles from '../ExerciseScreen.module.css';

export interface MatrixDialogProps {
  readonly matrix: RequirementMatrix;
  readonly onChange: (matrix: RequirementMatrix) => void;
  readonly onClose: () => void;
}

/** Bearbeiten der Positions-Matrix für die aktuelle Übung. */
export function MatrixDialog({ matrix, onChange, onClose }: MatrixDialogProps) {
  return (
    <Dialog
      title="Positions-Matrix dieser Übung"
      wide
      onClose={onClose}
      actions={
        <>
          <Button onClick={() => onChange(DEFAULT_MATRIX)}>Standard wiederherstellen</Button>
          <Button variant="primary" onClick={onClose}>
            Fertig
          </Button>
        </>
      }
    >
      <p>Welche Qualifikationen braucht eine Person für die Position? Gilt nur für diese Übung.</p>
      <table className={styles.matrix}>
        <thead>
          <tr>
            <th scope="col">Position</th>
            {QUALIFICATIONS.map((qualification) => (
              <th key={qualification} scope="col">
                {qualification}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {POSITION_TYPES.map((type) => (
            <tr key={type}>
              <th scope="row">{POSITION_TYPE_INFO[type].label}</th>
              {QUALIFICATIONS.map((qualification) => (
                <td key={qualification}>
                  <input
                    type="checkbox"
                    aria-label={`${POSITION_TYPE_INFO[type].label} braucht ${qualification}`}
                    checked={matrix[type].includes(qualification)}
                    onChange={(event) =>
                      onChange(setRequirement(matrix, type, qualification, event.target.checked))
                    }
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
