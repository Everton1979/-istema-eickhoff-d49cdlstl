import { Folder, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { DocumentFolder } from '@/lib/documents'

interface FolderListProps {
  folders: DocumentFolder[]
  counts: Record<string, number>
  selectedId: string | null
  onSelect: (id: string) => void
  onRename: (folder: DocumentFolder) => void
  onDelete: (folder: DocumentFolder) => void
}

export function FolderList({
  folders,
  counts,
  selectedId,
  onSelect,
  onRename,
  onDelete,
}: FolderListProps) {
  if (folders.length === 0) {
    return <p className="text-sm text-slate-500">Nenhuma pasta encontrada.</p>
  }

  return (
    <ul className="space-y-1">
      {folders.map((folder) => {
        const active = folder.id === selectedId
        return (
          <li
            key={folder.id}
            className={`flex items-center gap-1 rounded-md pr-1 ${active ? 'bg-blue-50 dark:bg-blue-900/30' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
          >
            <button
              type="button"
              onClick={() => onSelect(folder.id)}
              aria-pressed={active}
              className={`flex-1 min-w-0 flex items-center gap-2 px-3 py-2 text-left text-sm rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${active ? 'font-semibold text-blue-700 dark:text-blue-300' : 'text-slate-700 dark:text-slate-300'}`}
            >
              <Folder className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{folder.name}</span>
              <span className="ml-auto text-xs text-slate-500 shrink-0">
                {counts[folder.id] ?? 0}
              </span>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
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
