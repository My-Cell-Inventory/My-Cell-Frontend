import { BrowserRouter } from 'react-router-dom'
import { AppRoutes } from '../routes/AppRoutes'
import { SessionTimeoutManager } from '../../shared/auth/SessionTimeoutManager'
import { ApiAccessDeniedHandler } from '../../shared/routing/ApiAccessDeniedHandler'
import { AuthProvider } from '../../shared/contexts/AuthContext'
import { ThemeProvider } from '../../shared/contexts/ThemeContext'

export function AppProviders() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <SessionTimeoutManager />
          <ApiAccessDeniedHandler />
          <AppRoutes />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
