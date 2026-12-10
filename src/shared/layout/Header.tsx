import { ThemeToggleButton } from '../components/ThemeToggleButton'
import { useColombiaDateTime } from '../hooks/useColombiaDateTime'

interface HeaderProps {
  pageTitle: string
  onToggleSidebar: () => void
  onToggleMobileMenu: () => void
  isSidebarCollapsed: boolean
  isMenuOpen: boolean
}

interface MenuToggleButtonProps {
  className: string
  label: string
  isExpanded: boolean
  isOpen: boolean
  onClick: () => void
}

function MenuToggleButton({
  className,
  label,
  isExpanded,
  isOpen,
  onClick,
}: MenuToggleButtonProps) {
  return (
    <button
      className={`drawer-toggle ${className}`}
      type="button"
      aria-label={label}
      aria-expanded={isExpanded}
      aria-controls="primary-sidebar"
      title={label}
      onClick={onClick}
    >
      <span className={`drawer-toggle-icon${isOpen ? ' is-open' : ''}`} aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    </button>
  )
}

export function Header({
  pageTitle,
  onToggleSidebar,
  onToggleMobileMenu,
  isSidebarCollapsed,
  isMenuOpen,
}: HeaderProps) {
  const { date, time, iso } = useColombiaDateTime()

  return (
    <header className="dashboard-header">
      <div className="header-leading">
        <MenuToggleButton
          className="desktop-sidebar-toggle"
          label={isSidebarCollapsed ? 'Expandir menú' : 'Colapsar menú'}
          isExpanded={!isSidebarCollapsed}
          isOpen={false}
          onClick={onToggleSidebar}
        />
        <MenuToggleButton
          className="mobile-sidebar-toggle"
          label={isMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
          isExpanded={isMenuOpen}
          isOpen={isMenuOpen}
          onClick={onToggleMobileMenu}
        />
        <div className="header-page-title">
          <p>{pageTitle}</p>
          <time dateTime={iso}>{date}</time>
        </div>
      </div>
      <div className="header-tools">
        <div className="header-colombia-time">
          <span aria-hidden="true">◷</span>
          <span>Hora de Colombia</span>
          <time dateTime={iso}>{time}</time>
        </div>
        <ThemeToggleButton />
      </div>
    </header>
  )
}
