import { useDownloadTemplate } from '../hooks/useDownloadTemplate'

export function DownloadTemplateButton() {
  const { isDownloading, download } = useDownloadTemplate()

  return (
    <button
      className="button-secondary inventory-csv-template-button"
      type="button"
      onClick={() => void download()}
      disabled={isDownloading}
    >
      {isDownloading
        ? <><span className="spinner" aria-hidden="true" /> Descargando…</>
        : <><span aria-hidden="true">⇩</span> Descargar plantilla CSV</>}
    </button>
  )
}
