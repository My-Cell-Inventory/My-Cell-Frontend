import { useCallback, useState, type Dispatch, type SetStateAction } from 'react'
import { useToast } from '../../../shared/ui/toast/useToast'
import { downloadLoadTemplate } from '../api/inventarioService'

type ShowToast = ReturnType<typeof useToast>['showToast']

async function downloadTemplate(
  showToast: ShowToast,
  setIsDownloading: Dispatch<SetStateAction<boolean>>,
) {
  setIsDownloading(true)
  try {
    const file = await downloadLoadTemplate()
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = 'plantilla_carga_mycell.csv'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    showToast('Plantilla descargada', 'success')
  } catch {
    showToast('No se pudo descargar la plantilla', 'error', {
      label: 'Reintentar',
      onClick: () => void downloadTemplate(showToast, setIsDownloading),
    })
  } finally {
    setIsDownloading(false)
  }
}

export function useDownloadTemplate() {
  const [isDownloading, setIsDownloading] = useState(false)
  const { showToast } = useToast()
  const download = useCallback(
    () => downloadTemplate(showToast, setIsDownloading),
    [showToast],
  )

  return { isDownloading, download }
}
