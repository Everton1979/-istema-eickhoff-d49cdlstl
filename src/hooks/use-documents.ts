import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  fetchDocuments,
  fetchFolders,
  type DocumentFile,
  type DocumentFolder,
} from '@/lib/documents'

/** Carrega pastas e arquivos do usuário logado (RLS restringe ao dono). */
export function useDocuments() {
  const [folders, setFolders] = useState<DocumentFolder[]>([])
  const [documents, setDocuments] = useState<DocumentFile[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    try {
      const [folderRows, docRows] = await Promise.all([fetchFolders(), fetchDocuments()])
      setFolders(folderRows)
      setDocuments(docRows)
    } catch (error) {
      console.error('Erro ao carregar documentos:', error)
      toast.error('Não foi possível carregar os documentos.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  return { folders, documents, loading, reload }
}
