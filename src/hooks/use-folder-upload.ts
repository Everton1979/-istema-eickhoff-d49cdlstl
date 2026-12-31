import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  createFolder,
  fetchFolders,
  uploadDocument,
  validateDocumentFile,
  type DocumentFolder,
} from '@/lib/documents'
import { findExistingFoldersOnTree, type ScannedTree } from '@/lib/document-tree'

/**
 * Upload de pastas inteiras preservando a hierarquia: percorre a árvore enviada,
 * cria (ou reaproveita) as subpastas no destino e envia cada arquivo para a sua.
 * Validação arquivo a arquivo (vídeos, 25 MB), com relatório final ao usuário.
 */

export interface FolderUploadReport {
  sent: number
  /** Arquivos bloqueados pela validação (vídeo, > 25 MB, formato não aceito). */
  ignored: number
  /** Arquivos válidos que falharam no envio. */
  failed: number
  /** Nomes das pastas criadas no destino. */
  createdFolders: string[]
  /** Nomes das pastas já existentes que foram reaproveitadas. */
  reusedFolders: string[]
}

export interface PendingConflict {
  tree: ScannedTree
  existing: DocumentFolder[]
}

/** Retorno do start() quando o usuário cancela no diálogo de conflito. */
export const FOLDER_UPLOAD_CANCELLED = Symbol('upload de pasta cancelado')

interface EnsureFolderCache {
  byKey: Map<string, string>
}

/**
 * Garante que a pasta (parentId, name) exista e devolve seu id.
 * Reaproveita pasta existente de mesmo nome no mesmo nível em vez de duplicar.
 */
async function ensureFolder(
  cache: EnsureFolderCache,
  folders: DocumentFolder[],
  userId: string,
  parentId: string | null,
  name: string,
): Promise<string | null> {
  const key = `${parentId ?? 'root'}/${name.toLowerCase()}`
  const cached = cache.byKey.get(key)
  if (cached) return cached

  const existing = folders.find(
    (folder) =>
      (folder.parent_folder_id ?? null) === parentId &&
      folder.name.toLowerCase() === name.toLowerCase(),
  )
  if (existing) {
    cache.byKey.set(key, existing.id)
    return existing.id
  }

  try {
    await createFolder(userId, name, parentId)
  } catch (error) {
    // Corrida benigna: outra aba pode ter criado a pasta no meio do upload
    const message = error instanceof Error ? error.message : String(error)
    if (!/duplicate|unique/i.test(message)) throw error
  }
  // Recarrega a lista para descobrir o id da pasta (criada aqui ou na corrida)
  const fresh = await fetchFolders()
  const created = fresh.find(
    (folder) =>
      (folder.parent_folder_id ?? null) === parentId &&
      folder.name.toLowerCase() === name.toLowerCase(),
  )
  if (!created) return null
  cache.byKey.set(key, created.id)
  folders.push(created)
  return created.id
}

interface FolderUploadOptions {
  destinationId: string | null
  folders: DocumentFolder[]
  userId: string
  uploaderName: string
  /** Chamado quando já existe pasta de mesmo nome no destino; true = reaproveitar e seguir. */
  onConflict: (pending: PendingConflict) => Promise<boolean>
}

export function useFolderUpload(): {
  uploading: boolean
  start: (
    tree: ScannedTree,
    options: FolderUploadOptions,
  ) => Promise<FolderUploadReport | typeof FOLDER_UPLOAD_CANCELLED>
} {
  // (assinatura mantida)
  const [uploading, setUploading] = useState(false)
  const uploadingRef = useRef(false)

  const start = useCallback(
    async (
      tree: ScannedTree,
      { destinationId, folders, userId, uploaderName, onConflict }: FolderUploadOptions,
    ): Promise<FolderUploadReport | typeof FOLDER_UPLOAD_CANCELLED> => {
      if (uploadingRef.current) return FOLDER_UPLOAD_CANCELLED
      const files = tree.files
      if (files.length === 0) {
        toast.info('A pasta enviada não contém arquivos.')
        return FOLDER_UPLOAD_CANCELLED
      }

      // Validação arquivo a arquivo ANTES de gravar qualquer coisa
      const report: FolderUploadReport = {
        sent: 0,
        ignored: 0,
        failed: 0,
        createdFolders: [],
        reusedFolders: [],
      }
      const valid: typeof files = []
      for (const item of files) {
        const error = validateDocumentFile(item.file)
        if (error) {
          toast.error(error)
          report.ignored += 1
        } else {
          valid.push(item)
        }
      }
      if (valid.length === 0) {
        return report
      }

      // Conflito: pasta de mesmo nome já existe no destino → pede confirmação
      const existing = findExistingFoldersOnTree(folders, destinationId, tree)
      if (existing.length > 0) {
        const accepted = await onConflict({ tree, existing })
        if (!accepted) return FOLDER_UPLOAD_CANCELLED
      }

      setUploading(true)
      uploadingRef.current = true
      const cache: EnsureFolderCache = { byKey: new Map() }
      try {
        // Cria/reaproveita todas as pastas primeiro: sem arquivo órfão se algo falhar
        const folderIdByPath = new Map<string, string | null>()
        folderIdByPath.set('', destinationId)
        const ensure = async (path: string[]): Promise<string | null> => {
          let parentId = destinationId
          for (let i = 0; i < path.length; i += 1) {
            const prefix = path.slice(0, i + 1).join('/')
            const known = folderIdByPath.get(prefix)
            if (known !== undefined) {
              parentId = known
              continue
            }
            const id = await ensureFolder(cache, folders, userId, parentId, path[i])
            if (id == null) return null
            folderIdByPath.set(prefix, id)
            parentId = id
          }
          return parentId
        }

        const allPaths = [...new Set(valid.map((item) => item.folderPath))].sort(
          (a, b) => a.length - b.length,
        )
        for (const path of allPaths) {
          await ensure(path)
        }

        // Relatório: reaproveitadas = conflitos confirmados; criadas = o resto
        const reusedNames = new Set<string>()
        const createdNames = new Set<string>()
        for (const path of allPaths) {
          if (path.length === 0) continue
          const name = path[0].toLowerCase()
          if (createdNames.has(name) || reusedNames.has(name)) continue
          if (existing.some((folder) => folder.name.toLowerCase() === name)) {
            reusedNames.add(path[0])
          } else {
            createdNames.add(path[0])
          }
        }
        report.createdFolders = [...createdNames]
        report.reusedFolders = [...reusedNames]

        // Envia os arquivos, cada um para a sua subpasta
        for (const item of valid) {
          const folderId = await ensure(item.folderPath)
          if (folderId == null) {
            report.failed += 1
            toast.error(
              `Não foi possível enviar "${item.file.name}": pasta de destino indisponível.`,
            )
            continue
          }
          try {
            await uploadDocument(item.file, folderId, userId, uploaderName)
            report.sent += 1
          } catch (error) {
            console.error('Erro ao enviar arquivo:', item.file.name, error)
            toast.error(`Não foi possível enviar "${item.file.name}".`)
            report.failed += 1
          }
        }
        return report
      } finally {
        setUploading(false)
        uploadingRef.current = false
      }
    },
    [],
  )

  return { uploading, start }
}
