export interface PasswordRequirement {
  id: string
  label: string
  valid: boolean
}

const requirementDefinitions = [
  {
    id: 'length',
    label: 'Entre 8 y 15 caracteres',
    matches: (password: string) => {
      const characterCount = Array.from(password).length
      return characterCount >= 8 && characterCount <= 15
    },
  },
  {
    id: 'uppercase',
    label: 'Al menos una letra mayúscula',
    matches: (password: string) => /\p{Lu}/u.test(password),
  },
  {
    id: 'lowercase',
    label: 'Al menos una letra minúscula',
    matches: (password: string) => /\p{Ll}/u.test(password),
  },
  {
    id: 'number',
    label: 'Al menos un número',
    matches: (password: string) => /\d/.test(password),
  },
]

export function evaluatePasswordRequirements(password: string): PasswordRequirement[] {
  return requirementDefinitions.map(({ id, label, matches }) => ({
    id,
    label,
    valid: matches(password),
  }))
}

export function isPasswordValid(password: string) {
  return evaluatePasswordRequirements(password).every((requirement) => requirement.valid)
}
