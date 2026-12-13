import { useMemo, useState } from 'react'
import { useAuth } from '../../../shared/hooks/useAuth'
import { useToast } from '../../../shared/ui/toast/useToast'
import { recordDemoAuditEntry } from '../../users/api/usersService'
import type { ManagedUser } from '../../users/types'
import {
  assignLocalManager,
  createLocal,
  createSeller,
  LocalesServiceError,
  updateLocal,
  updateLocalStatus,
  updateSeller,
  updateSellerStatus,
} from '../api/localesService'
import {
  LocalFormDialog,
  ManagerAssignmentDialog,
  SellerFormDialog,
} from '../components/LocaleDialogs'
import { useLocales } from '../hooks/useLocales'
import type {
  LocalFormValues,
  LocalRecord,
  SellerFormValues,
  SellerRecord,
} from '../types'

type DialogMode = 'create-local' | 'edit-local' | 'manager' | 'create-seller' | 'edit-seller'

function getDisplayName(user: ManagedUser) {
  return `${user.firstName} ${user.lastName}`
}

function getInitials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()
}

function getRequestErrorMessage(error: unknown, fallback: string) {
  return error instanceof LocalesServiceError ? error.message : fallback
}

function LocalesSkeleton() {
  return (
    <div className="locales-list-skeleton" role="status" aria-label="Cargando locales">
      <div className="locales-table-skeleton">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="locales-table-skeleton-row" key={index}>
            {Array.from({ length: 5 }, (_, cellIndex) => <span className="locales-skeleton" key={cellIndex} />)}
          </div>
        ))}
      </div>
      <div className="locales-grid locales-card-skeleton">
        {Array.from({ length: 2 }, (_, index) => (
          <div className="local-card locales-skeleton-card" key={index}>
            <span className="locales-skeleton locales-skeleton-heading" />
            <span className="locales-skeleton" />
            <span className="locales-skeleton locales-skeleton-actions" />
          </div>
        ))}
      </div>
    </div>
  )
}

function SellerListSkeleton() {
  return (
    <div className="seller-list-skeleton" role="status" aria-label="Cargando vendedores">
      <div className="seller-skeleton-rows">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="seller-skeleton-row" key={index}>
            {Array.from({ length: 5 }, (_, cellIndex) => (
              <span className="locales-skeleton" key={cellIndex} />
            ))}
          </div>
        ))}
      </div>
      <div className="seller-skeleton-cards">
        {Array.from({ length: 3 }, (_, index) => (
          <div className="seller-skeleton-card" key={index}>
            <span className="locales-skeleton" />
            <span className="locales-skeleton" />
            <span className="locales-skeleton" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function LocalesListScreen() {
  const { user: actor } = useAuth()
  const { showToast } = useToast()
  const [sellerFilter, setSellerFilter] = useState('all')
  const {
    locals,
    sellers,
    users,
    isLoadingLocals,
    isLoadingSellers,
    isLoadingUsers,
    localsError,
    sellersError,
    usersError,
    reloadLocals,
    reloadSellers,
    reloadUsers,
    reload,
  } = useLocales()
  const [dialogMode, setDialogMode] = useState<DialogMode | null>(null)
  const [selectedLocal, setSelectedLocal] = useState<LocalRecord | undefined>()
  const [selectedSeller, setSelectedSeller] = useState<SellerRecord | undefined>()
  const [isSaving, setIsSaving] = useState(false)
  const [managerChangeError, setManagerChangeError] = useState('')
  const [sellerSaveError, setSellerSaveError] = useState<{
    message: string
    fields: Partial<Record<'name' | 'localId', string>>
  }>()
  const [localSaveError, setLocalSaveError] = useState<{
    message: string
    fields: Array<'name' | 'address'>
  }>()

  const managers = useMemo(() => users.filter((candidate) => (
    candidate.role === 'ENCARGADO' && candidate.status === 'active'
  )), [users])
  const sellerCounts = useMemo(() => sellers.reduce<Record<string, number>>((counts, seller) => {
    if (seller.status === 'active') counts[seller.localId] = (counts[seller.localId] ?? 0) + 1
    return counts
  }, {}), [sellers])
  const selectedManager = selectedLocal
    ? users.find((candidate) => candidate.id === selectedLocal.managerId)
    : undefined
  const visibleSellers = useMemo(() => {
    const filtered = sellerFilter === 'all'
      ? sellers
      : sellers.filter((seller) => seller.localId === sellerFilter)
    return filtered
  }, [sellerFilter, sellers])

  if (!actor) return null

  const closeDialog = () => {
    if (isSaving) return
    setDialogMode(null)
    setSelectedLocal(undefined)
    setSelectedSeller(undefined)
    setLocalSaveError(undefined)
    setManagerChangeError('')
    setSellerSaveError(undefined)
  }

  const openDialog = (mode: DialogMode, local?: LocalRecord, seller?: SellerRecord) => {
    const resolvedManager = local?.managerId
      ? undefined
      : users.find((candidate) => (
        candidate.role === 'ENCARGADO'
        && getDisplayName(candidate).toLocaleLowerCase() === local?.managerName?.toLocaleLowerCase()
      ))
    setSelectedLocal(local && resolvedManager
      ? { ...local, managerId: resolvedManager.id }
      : local)
    setSelectedSeller(seller)
    setLocalSaveError(undefined)
    setManagerChangeError('')
    setSellerSaveError(undefined)
    setDialogMode(mode)
  }

  const saveLocal = async (values: LocalFormValues) => {
    setLocalSaveError(undefined)
    setIsSaving(true)
    try {
      const saved = selectedLocal
        ? await updateLocal(selectedLocal.id, values)
        : await createLocal(values)
      await recordDemoAuditEntry({
        userName: actor.name,
        userRole: actor.role,
        store: saved.name,
        action: 'Locales',
        detail: `${selectedLocal ? 'Actualizó' : 'Registró'} el local ${saved.name}`,
      })
      showToast('Local guardado', 'success')
      setDialogMode(null)
      setSelectedLocal(undefined)
      await reload()
    } catch (requestError) {
      if (requestError instanceof LocalesServiceError && [400, 409].includes(requestError.status)) {
        setLocalSaveError({
          message: requestError.message,
          fields: requestError.status === 409 ? ['name'] : ['name', 'address'],
        })
      } else {
        showToast(getRequestErrorMessage(requestError, 'No fue posible guardar el local.'), 'error')
      }
    } finally {
      setIsSaving(false)
    }
  }

  const saveManager = async (managerId: string | null) => {
    if (!selectedLocal) return
    setManagerChangeError('')
    setIsSaving(true)
    try {
      const manager = managers.find((candidate) => candidate.id === managerId)
      const updated = await assignLocalManager(
        selectedLocal,
        managerId,
        manager ? getDisplayName(manager) : null,
      )
      await recordDemoAuditEntry({
        userName: actor.name,
        userRole: actor.role,
        store: updated.name,
        action: 'Locales',
        detail: `Cambió el encargado del local ${updated.name} a ${manager ? getDisplayName(manager) : 'Sin encargado'}`,
      })
      showToast('Encargado actualizado', 'success')
      setDialogMode(null)
      setSelectedLocal(undefined)
      await reload()
    } catch (requestError) {
      if (requestError instanceof LocalesServiceError && [400, 409].includes(requestError.status)) {
        setManagerChangeError(requestError.status === 409
          ? requestError.message || 'El Encargado ya está asignado a otro local.'
          : requestError.message)
      } else {
        showToast(getRequestErrorMessage(requestError, 'No fue posible cambiar el encargado.'), 'error')
      }
    } finally {
      setIsSaving(false)
    }
  }

  const toggleLocalStatus = async (local: LocalRecord) => {
    setIsSaving(true)
    try {
      const status = local.status === 'active' ? 'inactive' : 'active'
      await updateLocalStatus(local, status)
      await recordDemoAuditEntry({
        userName: actor.name,
        userRole: actor.role,
        store: local.name,
        action: 'Locales',
        detail: `${status === 'active' ? 'Reactivó' : 'Desactivó'} el local ${local.name}`,
      })
      showToast(status === 'active' ? 'Local reactivado' : 'Local desactivado', 'success')
      await reload()
    } catch (requestError) {
      showToast(getRequestErrorMessage(requestError, 'No fue posible actualizar el local.'), 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const saveSeller = async (values: SellerFormValues) => {
    setSellerSaveError(undefined)
    setIsSaving(true)
    try {
      const saved = selectedSeller
        ? await updateSeller(selectedSeller, values)
        : await createSeller(values)
      const local = locals.find((candidate) => candidate.id === saved.localId)
      await recordDemoAuditEntry({
        userName: actor.name,
        userRole: actor.role,
        store: local?.name ?? 'Todos los locales',
        action: 'Vendedores',
        detail: `${selectedSeller ? 'Actualizó' : 'Registró'} al vendedor ${saved.name}`,
      })
      showToast(selectedSeller ? 'Vendedor actualizado' : 'Vendedor registrado', 'success')
      setDialogMode(null)
      setSelectedSeller(undefined)
      await reload()
    } catch (requestError) {
      if (requestError instanceof LocalesServiceError && [400, 409].includes(requestError.status)) {
        const fields = { ...requestError.fieldErrors }
        if (requestError.status === 400 && !fields.name && !fields.localId) {
          fields.name = 'Revisa este campo.'
          fields.localId = 'Selecciona un local válido.'
        }
        setSellerSaveError({
          message: requestError.message,
          fields,
        })
      } else {
        showToast(getRequestErrorMessage(requestError, 'No fue posible guardar el vendedor.'), 'error')
      }
    } finally {
      setIsSaving(false)
    }
  }

  const toggleSellerStatus = async (seller: SellerRecord) => {
    setIsSaving(true)
    try {
      const status = seller.status === 'active' ? 'inactive' : 'active'
      await updateSellerStatus(seller, status)
      await recordDemoAuditEntry({
        userName: actor.name,
        userRole: actor.role,
        store: locals.find((local) => local.id === seller.localId)?.name ?? 'Todos los locales',
        action: 'Vendedores',
        detail: `${status === 'active' ? 'Reactivó' : 'Desactivó'} al vendedor ${seller.name}`,
      })
      showToast(status === 'active' ? 'Vendedor reactivado' : 'Vendedor desactivado', 'success')
      await reload()
    } catch (requestError) {
      showToast(getRequestErrorMessage(requestError, 'No fue posible actualizar el vendedor.'), 'error')
    } finally {
      setIsSaving(false)
    }
  }

  const clearSellerServerError = (field: 'name' | 'localId') => {
    setSellerSaveError((current) => {
      if (!current) return undefined
      const fields = { ...current.fields }
      delete fields[field]
      return Object.keys(fields).length > 0
        ? { ...current, fields }
        : undefined
    })
  }

  return (
    <section className="locales-page" aria-labelledby="locales-title">
      <header className="locales-page-heading">
        <div>
          <h1 id="locales-title">Locales y vendedores</h1>
          <p>Cada local tiene su propio inventario, caja y ventas.</p>
        </div>
        <div className="locales-heading-actions">
          <button className="button-secondary" type="button" onClick={() => openDialog('create-local')}>
            <span aria-hidden="true">＋</span> Nuevo local
          </button>
          <button
            className="button-primary"
            type="button"
            onClick={() => openDialog('create-seller')}
            disabled={!locals.some((local) => local.status === 'active')}
          >
            <span aria-hidden="true">♟</span> Registrar vendedor
          </button>
        </div>
      </header>

      {usersError && (
        <div className="locales-resource-warning" role="alert">
          <span>{usersError}</span>
          <button className="button-secondary" type="button" onClick={() => void reloadUsers()}>
            Reintentar encargados
          </button>
        </div>
      )}

      {isLoadingLocals
        ? <LocalesSkeleton />
        : localsError
          ? (
            <div className="locales-empty-state" role="alert">
              <span className="locales-empty-icon" aria-hidden="true">!</span>
              <h2>No fue posible cargar los locales</h2>
              <p>{localsError}</p>
              <button className="button-primary" type="button" onClick={() => void reloadLocals()}>
                Reintentar
              </button>
            </div>
          )
        : locals.length === 0
          ? (
            <div className="locales-empty-state">
              <span className="locales-empty-icon" aria-hidden="true">▣</span>
              <h2>No hay locales registrados</h2>
              <p>Registra el primer local para organizar encargados y vendedores.</p>
              <button className="button-primary" type="button" onClick={() => openDialog('create-local')}>
                Crear local
              </button>
            </div>
          )
          : (
              <>
              <div className="locales-table-wrap">
                <table className="locales-table">
                  <thead>
                    <tr>
                      <th>Local</th>
                      <th>Dirección</th>
                      <th>Encargado</th>
                      <th>Estado</th>
                      <th><span className="sr-only">Acciones</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {locals.map((local) => {
                      const manager = users.find((candidate) => candidate.id === local.managerId)
                      const managerName = manager ? getDisplayName(manager) : local.managerName ?? 'Sin encargado'
                      return (
                        <tr className={local.status === 'inactive' ? 'is-inactive-row' : ''} key={local.id}>
                          <td><strong>{local.name}</strong></td>
                          <td>{local.address}</td>
                          <td>{managerName}</td>
                          <td>
                            <span className={`local-status-badge ${local.status === 'active' ? 'is-active' : 'is-inactive'}`}>
                              <span aria-hidden="true">●</span>
                              {local.status === 'active' ? 'Activo' : 'Inactivo'}
                            </span>
                          </td>
                          <td>
                            <div className="locales-row-actions">
                              <button
                                className="button-secondary"
                                type="button"
                                onClick={() => openDialog('manager', local)}
                                disabled={isLoadingUsers || Boolean(usersError)}
                                title={usersError || (isLoadingUsers ? 'Cargando encargados' : undefined)}
                              >
                                {local.managerId || local.managerName ? 'Cambiar encargado' : 'Asignar encargado'}
                              </button>
                              <button className="button-secondary" type="button" onClick={() => openDialog('edit-local', local)}>
                                Editar
                              </button>
                              <button
                                className="button-secondary"
                                type="button"
                                onClick={() => void toggleLocalStatus(local)}
                                disabled={isSaving}
                              >
                                {local.status === 'active' ? 'Desactivar' : 'Reactivar'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="locales-grid">
              {locals.map((local) => {
                const manager = users.find((candidate) => candidate.id === local.managerId)
                const managerName = manager ? getDisplayName(manager) : local.managerName ?? 'Sin encargado'
                const count = sellerCounts[local.id] ?? 0
                return (
                  <article className="local-card" key={local.id}>
                    <header className="local-card-header">
                      <span className="local-card-icon" aria-hidden="true">▣</span>
                      <div className="local-card-title">
                        <h2>{local.name}</h2>
                        <p>{local.address}</p>
                      </div>
                      <span className={`local-status-badge ${local.status === 'active' ? 'is-active' : 'is-inactive'}`}>
                        <span aria-hidden="true">●</span>
                        {local.status === 'active' ? 'Activo' : 'Inactivo'}
                      </span>
                    </header>
                    <div className="local-card-summary">
                      <div>
                        <span>Encargado actual</span>
                        <strong>{managerName}</strong>
                      </div>
                      <div>
                        <span>Vendedores activos</span>
                        <strong>{count}</strong>
                      </div>
                    </div>
                    <footer className="local-card-actions">
                      <button
                        className="button-secondary"
                        type="button"
                        onClick={() => openDialog('manager', local)}
                        disabled={isLoadingUsers || Boolean(usersError)}
                        title={usersError || (isLoadingUsers ? 'Cargando encargados' : undefined)}
                      >
                        <span aria-hidden="true">♟</span>
                        {local.managerId || local.managerName ? 'Cambiar Encargado' : 'Asignar Encargado'}
                      </button>
                      <button className="button-secondary" type="button" onClick={() => openDialog('edit-local', local)}>
                        <span aria-hidden="true">✎</span> Editar
                      </button>
                      <button
                        className="button-secondary"
                        type="button"
                        onClick={() => void toggleLocalStatus(local)}
                        disabled={isSaving}
                      >
                        <span aria-hidden="true">{local.status === 'active' ? '⏻' : '♙'}</span>
                        {local.status === 'active' ? 'Desactivar' : 'Reactivar'}
                      </button>
                    </footer>
                  </article>
                )
              })}
            </div>
            </>
          )}

      <section className="local-sellers-card" aria-labelledby="local-sellers-title">
        <header className="local-sellers-heading">
          <div>
            <h2 id="local-sellers-title">Vendedores</h2>
            <p>Sin cuenta de acceso. Se usan para saber quién vendió o dañó un producto.</p>
          </div>
          <label className="local-seller-filter">
            <span className="sr-only">Filtrar vendedores por local</span>
            <select value={sellerFilter} onChange={(event) => setSellerFilter(event.target.value)}>
              <option value="all">Todos los locales</option>
              {locals.map((local) => <option key={local.id} value={local.id}>{local.name}</option>)}
            </select>
          </label>
        </header>

        {isLoadingSellers
          ? <SellerListSkeleton />
          : sellersError
            ? (
              <div className="local-sellers-empty" role="alert">
                <p>{sellersError}</p>
                <button className="button-secondary" type="button" onClick={() => void reloadSellers()}>
                  Reintentar vendedores
                </button>
              </div>
            )
          : visibleSellers.length === 0
            ? (
              <div className="local-sellers-empty">
                <p>No hay vendedores para mostrar.</p>
                <button
                  className="button-secondary"
                  type="button"
                  onClick={() => openDialog('create-seller')}
                  disabled={!locals.some((local) => local.status === 'active')}
                  title={!locals.some((local) => local.status === 'active')
                    ? 'Registra primero un local activo'
                    : undefined}
                >
                  Registrar vendedor
                </button>
              </div>
            )
            : (
              <>
                <div className="local-sellers-table-scroll">
                  <table className="local-sellers-table">
                    <thead>
                      <tr>
                        <th>Vendedor</th>
                        <th>Local</th>
                        <th>Ventas registradas</th>
                        <th>Dañados</th>
                        <th>Estado</th>
                        <th><span className="sr-only">Acciones</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleSellers.map((seller) => (
                        <tr key={seller.id}>
                          <td data-label="Vendedor">
                            <span className="seller-person">
                              <span className="seller-avatar">{getInitials(seller.name)}</span>
                              <strong>{seller.name}</strong>
                            </span>
                          </td>
                          <td data-label="Local">{locals.find((local) => local.id === seller.localId)?.name ?? 'Local no disponible'}</td>
                          <td data-label="Ventas registradas">{seller.salesCount}</td>
                          <td data-label="Dañados">{seller.damagedCount}</td>
                          <td data-label="Estado">
                            <span className={`local-status-badge ${seller.status === 'active' ? 'is-active' : 'is-inactive'}`}>
                              <span aria-hidden="true">●</span>
                              {seller.status === 'active' ? 'Activo' : 'Inactivo'}
                            </span>
                          </td>
                          <td data-label="Acciones">
                            <div className="seller-row-actions">
                              <button className="button-secondary" type="button" onClick={() => openDialog('edit-seller', undefined, seller)}>
                                ✎ <span>Editar</span>
                              </button>
                              <button
                                className="button-secondary"
                                type="button"
                                onClick={() => void toggleSellerStatus(seller)}
                                disabled={isSaving}
                              >
                                {seller.status === 'active' ? '⊘' : '♟'}
                                <span>{seller.status === 'active' ? 'Desactivar' : 'Reactivar'}</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="local-sellers-cards">
                  {visibleSellers.map((seller) => (
                    <article className="seller-card" key={seller.id}>
                      <header>
                        <span className="seller-avatar">{getInitials(seller.name)}</span>
                        <strong>{seller.name}</strong>
                        <span className={`local-status-badge ${seller.status === 'active' ? 'is-active' : 'is-inactive'}`}>
                          {seller.status === 'active' ? 'Activo' : 'Inactivo'}
                        </span>
                      </header>
                      <p><span>Local</span>{locals.find((local) => local.id === seller.localId)?.name ?? 'Local no disponible'}</p>
                      <p><span>Ventas registradas</span>{seller.salesCount}</p>
                      <p><span>Dañados</span>{seller.damagedCount}</p>
                      <footer className="seller-row-actions">
                        <button className="button-secondary" type="button" onClick={() => openDialog('edit-seller', undefined, seller)}>✎ Editar</button>
                        <button className="button-secondary" type="button" onClick={() => void toggleSellerStatus(seller)} disabled={isSaving}>
                          {seller.status === 'active' ? 'Desactivar' : 'Reactivar'}
                        </button>
                      </footer>
                    </article>
                  ))}
                </div>
              </>
            )}
      </section>

      {dialogMode === 'create-local' && (
        <LocalFormDialog
          isSaving={isSaving}
          serverError={localSaveError?.message}
          serverInvalidFields={localSaveError?.fields}
          onClearServerError={(field) => setLocalSaveError((current) => (
            current && current.fields.some((invalidField) => invalidField !== field)
              ? { ...current, fields: current.fields.filter((invalidField) => invalidField !== field) }
              : undefined
          ))}
          onCancel={closeDialog}
          onSubmit={(values) => void saveLocal(values)}
        />
      )}
      {dialogMode === 'edit-local' && selectedLocal && (
        <LocalFormDialog
          local={selectedLocal}
          isSaving={isSaving}
          serverError={localSaveError?.message}
          serverInvalidFields={localSaveError?.fields}
          onClearServerError={(field) => setLocalSaveError((current) => (
            current && current.fields.some((invalidField) => invalidField !== field)
              ? { ...current, fields: current.fields.filter((invalidField) => invalidField !== field) }
              : undefined
          ))}
          onCancel={closeDialog}
          onSubmit={(values) => void saveLocal(values)}
        />
      )}
      {dialogMode === 'manager' && selectedLocal && (
        <ManagerAssignmentDialog
          local={selectedLocal}
          managers={managers}
          currentManagerName={selectedManager
            ? getDisplayName(selectedManager)
            : selectedLocal.managerName ?? 'Sin encargado'}
          isSaving={isSaving}
          serverError={managerChangeError}
          onClearError={() => setManagerChangeError('')}
          onCancel={closeDialog}
          onSubmit={(managerId) => void saveManager(managerId)}
        />
      )}
      {dialogMode === 'create-seller' && (
        <SellerFormDialog
          locals={locals}
          isSaving={isSaving}
          serverError={sellerSaveError?.message}
          serverErrors={sellerSaveError?.fields}
          onClearServerError={clearSellerServerError}
          onCancel={closeDialog}
          onSubmit={(values) => void saveSeller(values)}
        />
      )}
      {dialogMode === 'edit-seller' && selectedSeller && (
        <SellerFormDialog
          seller={selectedSeller}
          locals={locals}
          isSaving={isSaving}
          serverError={sellerSaveError?.message}
          serverErrors={sellerSaveError?.fields}
          onClearServerError={clearSellerServerError}
          onCancel={closeDialog}
          onSubmit={(values) => void saveSeller(values)}
        />
      )}
    </section>
  )
}
