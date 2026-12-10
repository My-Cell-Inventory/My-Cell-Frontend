import { useCallback, useEffect, useState } from 'react'
import {
  getManagedUserModules,
  updateManagedUserModules,
  UsersServiceError,
} from '../api/usersService'
import type { ManagedUser } from '../types'

interface ModuleRequestError {
  status: number
  message: string
  operation: 'load' | 'save'
}

function toModuleRequestError(
  error: unknown,
  operation: ModuleRequestError['operation'],
): ModuleRequestError {
  if (error instanceof UsersServiceError) {
    return {
      status: error.status,
      message: error.status === 400
        ? error.message
        : error.status === 403
          ? 'No tienes permiso para consultar o modificar estos módulos.'
          : error.status === 404
            ? 'No se encontró el Dueño secundario.'
            : operation === 'load'
              ? 'No fue posible cargar los permisos. Intenta de nuevo.'
              : 'No fue posible guardar los permisos. Intenta de nuevo.',
      operation,
    }
  }

  return {
    status: 500,
    message: operation === 'load'
      ? 'No fue posible cargar los permisos. Intenta de nuevo.'
      : 'No fue posible guardar los permisos. Intenta de nuevo.',
    operation,
  }
}

export function useUserModules(userId: string, enabled: boolean) {
  const [targetUser, setTargetUser] = useState<ManagedUser | null>(null)
  const [modules, setModules] = useState<string[]>([])
  const [savedModules, setSavedModules] = useState<string[]>([])
  const [isRequestLoading, setIsRequestLoading] = useState(Boolean(enabled && userId))
  const [loadedUserId, setLoadedUserId] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<ModuleRequestError | null>(null)

  const loadModules = useCallback(async () => {
    if (!enabled || !userId) return
    setIsRequestLoading(true)
    setError(null)
    try {
      const result = await getManagedUserModules(userId)
      setTargetUser(result.user)
      setModules(result.modules)
      setSavedModules(result.modules)
    } catch (requestError) {
      setError(toModuleRequestError(requestError, 'load'))
    } finally {
      setLoadedUserId(userId)
      setIsRequestLoading(false)
    }
  }, [enabled, userId])

  useEffect(() => {
    if (!enabled || !userId) return
    let active = true
    getManagedUserModules(userId)
      .then((result) => {
        if (!active) return
        setTargetUser(result.user)
        setModules(result.modules)
        setSavedModules(result.modules)
      })
      .catch((requestError: unknown) => {
        if (active) setError(toModuleRequestError(requestError, 'load'))
      })
      .finally(() => {
        if (active) {
          setLoadedUserId(userId)
          setIsRequestLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [enabled, userId])

  const saveModules = async () => {
    if (!enabled || !userId) return false
    setIsSaving(true)
    setError(null)
    try {
      const saved = await updateManagedUserModules(userId, modules)
      setModules(saved)
      setSavedModules(saved)
      return true
    } catch (requestError) {
      setError(toModuleRequestError(requestError, 'save'))
      return false
    } finally {
      setIsSaving(false)
    }
  }

  const hasChanges = modules.length !== savedModules.length
    || modules.some((module) => !savedModules.includes(module))
  const isLoading = isRequestLoading || loadedUserId !== userId

  return {
    targetUser,
    modules,
    setModules,
    isLoading,
    isSaving,
    error,
    hasChanges,
    reload: loadModules,
    saveModules,
  }
}
