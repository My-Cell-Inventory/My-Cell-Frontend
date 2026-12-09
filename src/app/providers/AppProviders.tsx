import { BrowserRouter } from 'react-router-dom'
import { AppRoutes } from '../routes/AppRoutes'
import { SessionTimeoutManager } from '../../shared/auth/SessionTimeoutManager'
import { AuthProvider } from '../../shared/contexts/AuthContext'
import { ThemeProvider } from '../../shared/contexts/ThemeContext'
import { ErrorBoundary } from '../../shared/errors/ErrorBoundary'
import { ToastProvider } from '../../shared/ui/toast/ToastProvider'

export function AppProviders() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <BrowserRouter>
          <ThemeProvider>
            <AuthProvider>
              <SessionTimeoutManager />
              <AppRoutes />
            </AuthProvider>
          </ThemeProvider>
        </BrowserRouter>
      </ToastProvider>
    </ErrorBoundary>
  )
}
