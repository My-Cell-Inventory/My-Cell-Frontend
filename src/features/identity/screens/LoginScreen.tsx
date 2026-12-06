import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../shared/hooks/useAuth'
import { routes } from '../../../shared/constants/routes'

export function LoginScreen() {
  const [role, setRole] = useState<'OWNER_PRINCIPAL' | 'STORE_MANAGER'>('OWNER_PRINCIPAL')
  const { login } = useAuth()
  const navigate = useNavigate()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    login(role)
    navigate(role === 'STORE_MANAGER' ? routes.manager.root : routes.owner.root)
  }

  return (
    <main className="auth-shell">
      <section className="auth-brand">
        <div className="brand-mark">MY</div>
        <p className="eyebrow">Sistema de inventario</p>
        <h1>Controla tu negocio desde un solo lugar.</h1>
        <p>Ventas, stock, locales y reportes con informacion siempre actualizada.</p>
      </section>
      <section className="auth-card">
        <div>
          <p className="eyebrow">Bienvenido</p>
          <h2>Iniciar sesion</h2>
        </div>
        <form onSubmit={submit} className="auth-form">
          <label>
            Correo electronico
            <input type="email" placeholder="nombre@empresa.com" defaultValue="demo@mycell.com" required />
          </label>
          <label>
            Contrasena
            <input type="password" placeholder="********" defaultValue="demo1234" required />
          </label>
          <label>
            Perfil de demostracion
            <select value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
              <option value="OWNER_PRINCIPAL">Propietario</option>
              <option value="STORE_MANAGER">Gerente de tienda</option>
            </select>
          </label>
          <button className="primary-button" type="submit">Ingresar</button>
        </form>
      </section>
    </main>
  )
}
