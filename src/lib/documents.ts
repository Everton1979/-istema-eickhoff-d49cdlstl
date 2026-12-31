import { supabase } from '@/lib/supabase/client'

// Tabelas novas ainda não estão em types.ts: acesso tipado manualmente.
const db = supabase as any

export const DOCUMENTS_BUCKET = 'documentos'
export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024
export const SIGNED_URL_SECONDS = 300

export interface DocumentFolder {
  id: string
  user_id: string
  project_id: string | null
  name: string
  parent_folder_id: string | null
  created_at: string
}

export interface DocumentFile {
  id: string
  user_id: string
  project_id: string | null
  folder_id: string
  name: string
  storage_path: string
  mime_type: string | null
  size_bytes: number | null
  uploaded_by_name: string | null
  created_at: string
}

const VIDEO_EXTENSIONS = new Set([
  'mp4',
  'm4v',
  'mov',
  'avi',
  'mkv',
  'webm',
  'wmv',
  'flv',
  'mpeg',
  'mpg',
  'ogv',
  '3gp',
  'vob',
  'ts',
  'm2ts',
  'qt',
  'asf',
  'rmvb',
])

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
  txt: 'text/plain',
  rtf: 'application/rtf',
  csv: 'text/csv',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
}

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'])

/** Formatos aceitos no upload (lista fechada; vídeos e demais tipos são bloqueados). */
export const DOCUMENT_ACCEPT = Object.keys(MIME_BY_EXTENSION)
  .map((ext) => `.${ext}`)
  .join(',')

export function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.')
  return idx > 0 ? name.slice(idx + 1).toLowerCase() : ''
}

/** Retorna a mensagem de erro para o arquivo, ou null quando é aceito. */
export function validateDocumentFile(file: File): string | null {
  const ext = getFileExtension(file.name)
  if (VIDEO_EXTENSIONS.has(ext) || file.type.startsWith('video/')) {
    return `"${file.name}" é um vídeo. Vídeos não são permitidos na tela Documentos.`
  }
  if (!MIME_BY_EXTENSION[ext]) {
    return `"${file.name}" tem um formato não suportado. Use PDF, Word, Excel, PowerPoint, texto ou imagens.`
  }
  if (file.size === 0) {
    return `"${file.name}" está vazio.`
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return `"${file.name}" excede o limite de 25 MB.`
  }
  return null
}

/** PDFs e imagens abrem no navegador; Word e Excel são apenas download. */
export function canViewInBrowser(name: string): boolean {
  const ext = getFileExtension(name)
  return ext === 'pdf' || IMAGE_EXTENSIONS.has(ext)
}

export function formatFileSize(bytes: number | null): string {
  if (bytes === null || bytes === undefined) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatDocumentDate(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

export async function fetchFolders(): Promise<DocumentFolder[]> {
  const { data, error } = await db
    .from('document_folders')
    .select('*')
    .order('name', { ascending: true })
  if (error) throw error
  return (data ?? []) as DocumentFolder[]
}

export async function fetchDocuments(): Promise<DocumentFile[]> {
  const { data, error } = await db.from('documents').select('*').order('name', { ascending: true })
  if (error) throw error
  return (data ?? []) as DocumentFile[]
}

export async function createFolder(
  userId: string,
  name: string,
  parentId: string | null = null,
): Promise<void> {
  const { error } = await db
    .from('document_folders')
    .insert({ user_id: userId, name, parent_folder_id: parentId })
  if (error) throw error
}

export async function renameFolder(id: string, name: string): Promise<void> {
  const { error } = await db.from('document_folders').update({ name }).eq('id', id)
  if (error) throw error
}

/** Ids de todas as subpastas (qualquer nível) abaixo da pasta informada, ela incluída. */
export function getFolderSubtreeIds(folders: DocumentFolder[], rootId: string): string[] {
  const childrenByParent = new Map<string, string[]>()
  for (const folder of folders) {
    const parent = folder.parent_folder_id
    if (!parent) continue
    const list = childrenByParent.get(parent)
    if (list) list.push(folder.id)
    else childrenByParent.set(parent, [folder.id])
  }
  const result: string[] = []
  const stack = [rootId]
  while (stack.length > 0) {
    const current = stack.pop() as string
    result.push(current)
    for (const child of childrenByParent.get(current) ?? []) stack.push(child)
  }
  return result
}

/** Cadeia de ancestrais da pasta, da raiz até ela (para o breadcrumb). */
export function getFolderPath(folders: DocumentFolder[], folderId: string): DocumentFolder[] {
  const byId = new Map(folders.map((f) => [f.id, f]))
  const path: DocumentFolder[] = []
  let current = byId.get(folderId)
  let guard = 0
  while (current && guard < 100) {
    path.unshift(current)
    current = current.parent_folder_id ? byId.get(current.parent_folder_id) : undefined
    guard += 1
  }
  return path
}

/** Caminho legível tipo "Contratos › 2026". */
export function formatFolderPath(folders: DocumentFolder[], folderId: string): string {
  return getFolderPath(folders, folderId)
    .map((f) => f.name)
    .join(' › ')
}

export interface FolderContentCount {
  subfolders: number
  documents: number
}

/** Quantidade de subpastas (qualquer nível) e documentos dentro da pasta. */
export function countFolderContents(
  folders: DocumentFolder[],
  docs: DocumentFile[],
  folderId: string,
): FolderContentCount {
  const ids = new Set(getFolderSubtreeIds(folders, folderId))
  ids.delete(folderId)
  return {
    subfolders: ids.size,
    documents: docs.filter((d) => ids.has(d.folder_id)).length,
  }
}

/**
 * Exclui a pasta e tudo dentro dela (subpastas e documentos, em qualquer nível),
 * removendo os arquivos do Storage antes dos registros (que caem em cascata no banco).
 */
export async function deleteFolder(id: string): Promise<void> {
  const { data: folders, error: foldersError } = await db.from('document_folders').select('id')
  if (foldersError) throw foldersError
  const subtreeIds = getFolderSubtreeIds((folders ?? []) as DocumentFolder[], id)

  const { data, error: listError } = await db
    .from('documents')
    .select('storage_path')
    .in('folder_id', subtreeIds)
  if (listError) throw listError
  const paths = ((data ?? []) as { storage_path: string }[]).map((d) => d.storage_path)
  if (paths.length > 0) {
    const { error: removeError } = await supabase.storage.from(DOCUMENTS_BUCKET).remove(paths)
    if (removeError) throw removeError
  }
  // ON DELETE CASCADE leva as subpastas e os documentos junto
  const { error } = await db.from('document_folders').delete().eq('id', id)
  if (error) throw error
}

export async function renameDocument(id: string, name: string): Promise<void> {
  const { error } = await db.from('documents').update({ name }).eq('id', id)
  if (error) throw error
}

export async function moveDocument(id: string, folderId: string): Promise<void> {
  const { error } = await db.from('documents').update({ folder_id: folderId }).eq('id', id)
  if (error) throw error
}

/**
 * Move uma subpasta para outra pasta, impedindo ciclo (a própria pasta ou
 * uma descendente como destino). Retorna mensagem de erro ou null.
 */
export async function moveFolder(
  id: string,
  targetParentId: string | null,
  folders: DocumentFolder[],
): Promise<string | null> {
  if (id === targetParentId) {
    return 'A pasta não pode ser movida para dentro dela mesma.'
  }
  if (targetParentId && getFolderSubtreeIds(folders, id).includes(targetParentId)) {
    return 'A pasta não pode ser movida para dentro de uma de suas subpastas.'
  }
  const { error } = await db
    .from('document_folders')
    .update({ parent_folder_id: targetParentId })
    .eq('id', id)
  if (error) return error.message
  return null
}

export async function uploadDocument(
  file: File,
  folderId: string,
  userId: string,
  uploaderName: string,
): Promise<void> {
  const ext = getFileExtension(file.name)
  const contentType = MIME_BY_EXTENSION[ext] ?? file.type ?? 'application/octet-stream'
  // Caminho <user_id>/<uuid>.<ext>: o nome original fica só no registro
  const storagePath = `${userId}/${crypto.randomUUID()}.${ext}`

  const { error: uploadError } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .upload(storagePath, file, { contentType, upsert: false })
  if (uploadError) throw uploadError

  const { error } = await db.from('documents').insert({
    user_id: userId,
    folder_id: folderId,
    name: file.name,
    storage_path: storagePath,
    mime_type: contentType,
    size_bytes: file.size,
    uploaded_by_name: uploaderName,
  })
  if (error) {
    await supabase.storage.from(DOCUMENTS_BUCKET).remove([storagePath])
    throw error
  }
}

export async function deleteDocument(doc: DocumentFile): Promise<void> {
  const { error } = await db.from('documents').delete().eq('id', doc.id)
  if (error) throw error
  const { error: removeError } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .remove([doc.storage_path])
  if (removeError) throw removeError
}

export async function getDocumentBlob(doc: DocumentFile): Promise<Blob> {
  const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).download(doc.storage_path)
  if (error || !data) throw error ?? new Error('Arquivo não encontrado')
  return data
}

export async function getDocumentViewUrl(doc: DocumentFile): Promise<string> {
  const { data, error } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(doc.storage_path, SIGNED_URL_SECONDS)
  if (error || !data) throw error ?? new Error('Arquivo não encontrado')
  return data.signedUrl
}

export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result)
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export interface DocumentBackupEntry {
  document_id: string
  name: string
  mime_type: string | null
  content_base64?: string
  error?: string
}

/** Lê o conteúdo de cada arquivo para incluir no backup JSON. Falhas não interrompem o backup. */
export async function exportDocumentFiles(
  docs: { id: string; name: string; mime_type: string | null; storage_path: string }[],
): Promise<DocumentBackupEntry[]> {
  const entries: DocumentBackupEntry[] = []
  for (const doc of docs) {
    try {
      const blob = await getDocumentBlob(doc as DocumentFile)
      entries.push({
        document_id: doc.id,
        name: doc.name,
        mime_type: doc.mime_type,
        content_base64: await blobToBase64(blob),
      })
    } catch (error) {
      console.error('Erro ao exportar arquivo:', doc.name, error)
      entries.push({
        document_id: doc.id,
        name: doc.name,
        mime_type: doc.mime_type,
        error: 'Não foi possível ler o arquivo',
      })
    }
  }
  return entries
}
