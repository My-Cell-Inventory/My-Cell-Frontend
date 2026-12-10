const storageKey = 'mycell_demo_account_modules'

function readOverrides(): Record<string, string[]> {
  try {
    const stored = localStorage.getItem(storageKey)
    if (!stored) return {}

    const parsed: unknown = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}

    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string[]] => (
        Array.isArray(entry[1]) && entry[1].every((module) => typeof module === 'string')
      )),
    )
  } catch {
    return {}
  }
}

export function getDemoAccountModules(accountId: string): string[] | null {
  return readOverrides()[accountId] ?? null
}

export function setDemoAccountModules(accountId: string, modules: string[]) {
  const overrides = readOverrides()
  localStorage.setItem(storageKey, JSON.stringify({
    ...overrides,
    [accountId]: modules,
  }))
}
