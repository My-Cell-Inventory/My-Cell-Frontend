import { useCallback, useState } from 'react'
import { uploadCsvPreview, type CsvUploadPreview } from '../api/inventarioService'

export function useCsvUpload() {
  const [isUploading, setIsUploading] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)

  const upload = useCallback(async (file: File, localId: string): Promise<CsvUploadPreview | undefined> => {
    setIsUploading(true)
    setProgress(null)
    try {
      return await uploadCsvPreview(file, localId, setProgress)
    } finally {
      setIsUploading(false)
    }
  }, [])

  return { upload, isUploading, progress }
}
