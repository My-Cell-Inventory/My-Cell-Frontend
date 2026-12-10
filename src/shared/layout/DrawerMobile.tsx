import type { ReactNode } from 'react'

interface DrawerMobileProps {
  isOpen: boolean
  onClose: () => void
  children: ReactNode
}

export function DrawerMobile({ isOpen, onClose, children }: DrawerMobileProps) {
  return (
    <div className={`mobile-drawer${isOpen ? ' is-open' : ''}`}>
      {children}
      {isOpen && (
        <button
          className="drawer-backdrop"
          type="button"
          aria-label="Cerrar menú"
          onClick={onClose}
        />
      )}
    </div>
  )
}
