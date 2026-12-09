import type { AuthUser } from '../../../shared/types/auth'
import { UserFormDialog } from './UserFormDialog'
import { useUpdateUser } from '../hooks/useUpdateUser'
import { useUserDetail } from '../hooks/useUserDetail'
import type { ManagedUser, UserFormValues } from '../types'

interface EditUserDialogProps {
  actor: AuthUser
  userId: string
  focusPermissionsOnly: boolean
  onCancel: () => void
  onSaved: (updatedUser: ManagedUser) => void
}

function UserDetailSkeleton({ onCancel }: { onCancel: () => void }) {
  return (
    <div className="users-dialog-backdrop">
      <section
        className="users-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-user-loading-title"
        aria-busy="true"
      >
        <header className="users-dialog-header">
          <div>
            <p className="eyebrow">MY CELL · ADMINISTRACIÓN</p>
            <h2 id="edit-user-loading-title">Cargando usuario</h2>
          </div>
          <button
            className="users-dialog-close"
            type="button"
            aria-label="Cerrar formulario"
            onClick={onCancel}
          >
            ×
          </button>
        </header>
        <div className="users-skeleton-form" role="status" aria-label="Cargando datos del usuario">
          <span className="users-skeleton users-skeleton-title" />
          <div className="users-skeleton-grid">
            <span className="users-skeleton" />
            <span className="users-skeleton" />
            <span className="users-skeleton" />
            <span className="users-skeleton" />
          </div>
          <span className="users-skeleton users-skeleton-footer" />
        </div>
      </section>
    </div>
  )
}

function UserDetailError({
  message,
  onRetry,
  onCancel,
}: {
  message: string
  onRetry: () => void
  onCancel: () => void
}) {
  return (
    <div className="users-dialog-backdrop">
      <section
        className="users-dialog users-detail-error"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-user-error-title"
      >
        <header className="users-dialog-header">
          <h2 id="edit-user-error-title">No se pudo cargar el usuario</h2>
          <button
            className="users-dialog-close"
            type="button"
            aria-label="Cerrar formulario"
            onClick={onCancel}
          >
            ×
          </button>
        </header>
        <p role="alert">{message}</p>
        <footer className="users-dialog-actions">
          <button className="button-secondary" type="button" onClick={onCancel}>
            Cancelar
          </button>
          <button className="button-primary" type="button" onClick={onRetry}>
            Reintentar
          </button>
        </footer>
      </section>
    </div>
  )
}

export function EditUserDialog({
  actor,
  userId,
  focusPermissionsOnly,
  onCancel,
  onSaved,
}: EditUserDialogProps) {
  const { user, isLoading, error, retry } = useUserDetail(userId)
  const { updateUser, isSubmitting, errors } = useUpdateUser()

  const save = async (values: UserFormValues) => {
    if (!user) return
    const updatedUser = await updateUser(user, values)
    if (updatedUser) onSaved(updatedUser)
  }

  if (isLoading) return <UserDetailSkeleton onCancel={onCancel} />
  if (error || !user) {
    return (
      <UserDetailError
        message={error || 'No se encontró el usuario.'}
        onRetry={() => void retry()}
        onCancel={onCancel}
      />
    )
  }

  return (
    <UserFormDialog
      actor={actor}
      user={user}
      focusPermissionsOnly={focusPermissionsOnly}
      isSubmitting={isSubmitting}
      serverErrors={errors}
      onCancel={onCancel}
      onSubmit={(values) => void save(values)}
    />
  )
}
