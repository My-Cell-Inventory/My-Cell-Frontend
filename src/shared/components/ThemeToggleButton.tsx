import { useTheme } from '../hooks/useTheme'

export function ThemeToggleButton() {
  const { theme, toggleTheme } = useTheme()
  const nextTheme = theme === 'light' ? 'oscuro' : 'claro'

  return (
    <button
      className="theme-toggle"
      type="button"
      onClick={toggleTheme}
      aria-label={`Cambiar a tema ${nextTheme}`}
      title={`Cambiar a tema ${nextTheme}`}
    >
      <span aria-hidden="true">{theme === 'light' ? '☾' : '☀'}</span>
      Tema
    </button>
  )
}
