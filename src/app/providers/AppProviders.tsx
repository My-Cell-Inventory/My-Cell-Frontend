import type { ReactNode } from 'react'
import { AuthProvider } from '../../shared/contexts/AuthContext'

export function AppProviders({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>
}
