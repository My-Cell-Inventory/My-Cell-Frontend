import { useContext } from 'react'
import { LocalSelectionContext } from '../contexts/local-selection-context'

export function useLocalSelection() {
  const context = useContext(LocalSelectionContext)
  if (!context) {
    throw new Error('useLocalSelection debe usarse dentro de LocalSelectionProvider.')
  }
  return context
}
