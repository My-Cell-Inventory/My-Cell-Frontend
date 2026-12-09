import type { PasswordRequirement } from '../utils/passwordRequirements'

interface PasswordRequirementsChecklistProps {
  requirements: PasswordRequirement[]
}

export function PasswordRequirementsChecklist({
  requirements,
}: PasswordRequirementsChecklistProps) {
  return (
    <ul
      className="password-requirements"
      aria-label="Requisitos de contraseña"
      aria-live="polite"
    >
      {requirements.map((requirement) => (
        <li
          className={requirement.valid ? 'is-valid' : ''}
          key={requirement.id}
        >
          <span aria-hidden="true">{requirement.valid ? '✓' : '○'}</span>
          {requirement.label}
        </li>
      ))}
    </ul>
  )
}
