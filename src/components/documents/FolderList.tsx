import { ArrowLeft, Folder, FolderInput, FolderPlus, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DocumentFolder } from '@/lib/documents'

interface FolderListProps {
  /** Todas as pastas do usuário (árvore completa; o componente filtra o nível). */
  allFolders: DocumentFolder[]
  /** Pasta atual na navegação: null = raiz. Só as filhas diretas são listadas. */
  currentParentId: string | null
  busyId: string | null
  onOpen: (id: string) => void
  onCreateSubfolder: (parent: DocumentFolder) => void
  onRename: (folder: DocumentFolder) => void
  onMove: (folder: DocumentFolder) => void
  onDelete: (folder: DocumentFolder) => void
}

/** Subpastas diretas da pasta atual, em ordem alfabética. */
function getVisibleFolders(
  allFolders: DocumentFolder[],
  parentId: string | null,
): DocumentFolder[] {
  return allFolders
    .filter((f) => (f.parent_folder_id ?? null) === parentId)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export function FolderList({
  allFolders,
  currentParentId,
  busyId,
  onOpen,
  onCreateSubfolder,
  onRename,
  onMove,
  onDelete,
}: FolderListProps) {
  const visible = getVisibleFolders(allFolders, currentParentId)

  if (visible.length === 0) {
    return (
      <p className="text-sm text-slate-500 py-4 text-center">
        {currentParentId ? 'Nenhuma subpasta aqui.' : 'Nenhuma pasta criada ainda.'}
      </p>
    )
  }

  return (
    <ul className="space-y-1">
      {visible.map((folder) => {
        const busy = busyId === folder.id
        return (
          <li
            key={folder.id}
            className="flex items-center gap-1 rounded-md pr-1 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <button
              type="button"
              onClick={() => onOpen(folder.id)}
              disabled={busy}
              className="flex-1 min-w-0 flex items-center gap-2 px-3 py-2 text-left text-sm rounded-md text-slate-700 dark:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Folder className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="break-words font-medium leading-snug">{folder.name}</span>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              disabled={busy}
              onClick={() => onCreateSubfolder(folder)}
              aria-label={`Nova subpasta em ${folder.name}`}
              title="Nova subpasta"
            >
              <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              disabled={busy}
              onClick={() => onMove(folder)}
              aria-label={`Mover pasta ${folder.name}`}
              title="Mover pasta"
            >
              <FolderInput className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              disabled={busy}
              onClick={() => onRename(folder)}
              aria-label={`Renomear pasta ${folder.name}`}
              title="Renomear pasta"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 text-red-600 hover:text-red-700"
              disabled={busy}
              onClick={() => onDelete(folder)}
              aria-label={`Excluir pasta ${folder.name}`}
              title="Excluir pasta"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

/** Cabeçalho da sidebar: botão "Voltar" quando dentro de uma subpasta. */
export function FolderListHeader({
  currentParentId,
  folders,
  onBack,
  onNewFolder,
}: {
  currentParentId: string | null
  folders: DocumentFolder[]
  onBack: () => void
  onNewFolder: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-sm font-semibold text-slate-700">Pastas</h2>
      <div className="flex items-center gap-1">
        {currentParentId && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onBack}
            aria-label="Voltar para a pasta anterior"
            title="Voltar"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onNewFolder}
          title={currentParentId ? 'Nova subpasta aqui' : 'Nova pasta'}
        >
          <FolderPlus className="w-4 h-4 mr-1" aria-hidden="true" />
          {currentParentId ? 'Nova subpasta' : 'Nova pasta'}
        </Button>
      </div>
    </div>
  )
}
