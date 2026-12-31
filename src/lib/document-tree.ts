import type { DocumentFolder } from '@/lib/documents'

/**
 * Leitura da árvore de pastas vinda do usuário, antes de gravar qualquer coisa:
 * - drop do Windows Explorer via webkitGetAsEntry (FileSystemDirectoryEntry);
 * - <input type="file" webkitdirectory>, que entrega a árvore em (webkit)RelativePath.
 *
 * Convenção: em ambos os casos a pasta escolhida/arrastada vira uma subpasta do
 * destino. Ex.: arrastar "DOCUMENTAÇÃO" para dentro de "EICKHOFF" cria
 * "EICKHOFF › DOCUMENTAÇÃO" (e os subníveis abaixo dela).
 */

export interface ScannedFile {
  file: File
  /** Pastas entre o destino e o arquivo, ex.: ["DOCUMENTAÇÃO", "2026"]. */
  folderPath: string[]
}

export interface ScannedTree {
  files: ScannedFile[]
}

/** Arquivos de sistema que o Windows mistura nas pastas e não fazem sentido enviar. */
const HIDDEN_FILE_NAMES = new Set(['thumbs.db', 'desktop.ini', '.ds_store'])

interface FileSystemEntryLike {
  isFile: boolean
  isDirectory: boolean
  name: string
  file?: (success: (file: File) => void, failure?: (error: unknown) => void) => void
  createReader?: () => {
    readEntries: (
      success: (entries: FileSystemEntryLike[]) => void,
      failure?: (error: unknown) => void,
    ) => void
  }
}

/** readEntries devolve no máximo ~100 entradas por chamada: repete até vir vazio. */
function readEntriesAll(reader: {
  readEntries: (
    success: (entries: FileSystemEntryLike[]) => void,
    failure?: (error: unknown) => void,
  ) => void
}): Promise<FileSystemEntryLike[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntryLike[] = []
    const step = () => {
      reader.readEntries((entries) => {
        if (entries.length === 0) {
          resolve(all)
          return
        }
        all.push(...entries)
        step()
      }, reject)
    }
    step()
  })
}

function entryToFile(entry: FileSystemEntryLike): Promise<File | null> {
  return new Promise((resolve) => {
    if (!entry.file) {
      resolve(null)
      return
    }
    entry.file(resolve, () => resolve(null))
  })
}

/**
 * Extrai, de forma SÍNCRONA, as entradas do drop (depois do primeiro await o
 * DataTransferItemList fica inacessível). Retorna null quando não há pasta
 * entre os itens — nesse caso o fluxo comum de arquivos cuida do envio.
 */
export async function scanDroppedItems(items: DataTransferItemList): Promise<ScannedTree | null> {
  const entries: FileSystemEntryLike[] = []
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i] as DataTransferItem & {
      webkitGetAsEntry?: () => FileSystemEntryLike | null
    }
    const entry = item.webkitGetAsEntry?.()
    if (entry) entries.push(entry)
  }
  if (!entries.some((entry) => entry.isDirectory)) return null

  const files: ScannedFile[] = []
  const walk = async (entry: FileSystemEntryLike, segments: string[]) => {
    if (entry.isFile) {
      if (HIDDEN_FILE_NAMES.has(entry.name.toLowerCase())) return
      const file = await entryToFile(entry)
      if (file) files.push({ file, folderPath: segments })
      return
    }
    if (!entry.createReader) return
    const children = await readEntriesAll(entry.createReader())
    for (const child of children) {
      await walk(child, [...segments, child.name])
    }
  }

  for (const entry of entries) {
    // Pasta arrastada vira subpasta do destino; arquivo solto junto vai direto ao destino
    await walk(entry, entry.isDirectory ? [entry.name] : [])
  }
  return { files }
}

/** Lê os arquivos de um <input type="file" webkitdirectory> e reconstrói a árvore. */
export function scanDirectoryInput(files: File[]): ScannedTree {
  const scanned: ScannedFile[] = []
  for (const file of files) {
    if (HIDDEN_FILE_NAMES.has(file.name.toLowerCase())) continue
    const relative =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
    // relative = "PastaEscolhida/subpasta/arquivo.pdf" → caminho sem o nome do arquivo
    const parts = relative.split('/').filter((p) => p.length > 0)
    scanned.push({ file, folderPath: parts.slice(0, -1) })
  }
  return { files: scanned }
}

/**
 * Pastas da árvore enviada que JÁ existem no destino (pelo nome, em cada nível),
 * para o diálogo de confirmação antes de reaproveitá-las em vez de duplicar.
 */
export function findExistingFoldersOnTree(
  folders: DocumentFolder[],
  destinationId: string | null,
  tree: ScannedTree,
): DocumentFolder[] {
  const childrenByParent = new Map<string | null, Map<string, DocumentFolder>>()
  for (const folder of folders) {
    const parent = folder.parent_folder_id ?? null
    let map = childrenByParent.get(parent)
    if (!map) {
      map = new Map()
      childrenByParent.set(parent, map)
    }
    map.set(folder.name.toLowerCase(), folder)
  }
  const matched = new Map<string, DocumentFolder>()
  for (const { folderPath } of tree.files) {
    let parentId = destinationId
    for (const segment of folderPath) {
      const child = childrenByParent.get(parentId)?.get(segment.toLowerCase())
      if (!child) break
      matched.set(child.id, child)
      parentId = child.id
    }
  }
  return [...matched.values()]
}
