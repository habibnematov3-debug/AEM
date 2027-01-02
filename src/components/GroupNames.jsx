import { useI18n } from '../i18n/LanguageContext'
import { getFacultyName, groupByFaculty } from '../utils/faculty'

/** Groups to choose from, by faculty. `picked` marks the chosen one, where there is a choice to keep. */
function GroupNames({ names, picked, onPick }) {
  const { t } = useI18n()
  return groupByFaculty(names).map((faculty) => (
    <section key={faculty.letter} className="tt-names__faculty">
      <h3>{getFacultyName(t, faculty.letter)}</h3>
      <ul>
        {faculty.names.map((name) => (
          <li key={name}>
            <button type="button" aria-pressed={picked === undefined ? undefined : name === picked} onClick={() => onPick(name)}>
              {name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  ))
}

export default GroupNames
