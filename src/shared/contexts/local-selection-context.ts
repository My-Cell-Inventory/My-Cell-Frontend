import { createContext } from 'react'
import type { LocalRecord } from '../../features/locales/types'

export interface LocalSelectionContextValue {
  locals: LocalRecord[]
  selectedLocalId: string
  setSelectedLocalId: (localId: string) => void
  isLoadingLocals: boolean
  localsError: string
  reloadLocals: () => Promise<void>
}

export const LocalSelectionContext = createContext<LocalSelectionContextValue | null>(null)
