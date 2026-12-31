import { Download, Eye, FolderInput, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  canViewInBrowser,
  formatDocumentDate,
  formatFileSize,
  formatFolderPath,
  type DocumentFile,
} from '@/lib/documents'

interface DocumentTableProps {
  documents: DocumentFile[]
  /** Caminho completo de cada pasta (tipo "Contratos › 2026"), para a coluna Pasta. */
  folderPaths: Record<string, string>
  showFolder: boolean
  busyId: string | null
  onView: (doc: DocumentFile) => void
  onDownload: (doc: DocumentFile) => void
  onRename: (doc: DocumentFile) => void
  onMove: (doc: DocumentFile) => void
  onDelete: (doc: DocumentFile) => void
}

export function DocumentTable({
  documents,
  folderPaths,
  showFolder,
  busyId,
  onView,
  onDownload,
  onRename,
  onMove,
  onDelete,
}: DocumentTableProps) {
  if (documents.length === 0) {
    return <p className="text-sm text-slate-500 py-8 text-center">Nenhum arquivo para exibir.</p>
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nome</TableHead>
            {showFolder && <TableHead>Pasta</TableHead>}
            <TableHead>Tamanho</TableHead>
            <TableHead>Enviado em</TableHead>
            <TableHead>Enviado por</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {documents.map((doc) => {
            const viewable = canViewInBrowser(doc.name)
            const busy = busyId === doc.id
            return (
              <TableRow key={doc.id}>
                <TableCell className="max-w-[260px]">
                  <span
                    className="block truncate font-medium text-slate-800 dark:text-slate-200"
                    title={doc.name}
                  >
                    {doc.name}
                  </span>
                  {!viewable && <span className="text-xs text-slate-500">Somente download</span>}
                </TableCell>
                {showFolder && (
                  <TableCell className="text-sm text-slate-600">
                    {folderPaths[doc.folder_id] ?? '—'}
                  </TableCell>
                )}
                <TableCell className="text-sm whitespace-nowrap">
                  {formatFileSize(doc.size_bytes)}
                </TableCell>
                <TableCell className="text-sm whitespace-nowrap">
                  {formatDocumentDate(doc.created_at)}
                </TableCell>
                <TableCell className="text-sm">{doc.uploaded_by_name ?? '—'}</TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-1">
                    {viewable && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        disabled={busy}
                        onClick={() => onView(doc)}
                        aria-label={`Visualizar ${doc.name} no navegador`}
                        title="Visualizar no navegador"
                      >
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={busy}
                      onClick={() => onDownload(doc)}
                      aria-label={`Baixar ${doc.name}`}
                      title="Baixar"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => onRename(doc)}
                      aria-label={`Renomear ${doc.name}`}
                      title="Renomear"
                    >
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => onMove(doc)}
                      aria-label={`Mover ${doc.name}`}
                      title="Mover para outra pasta"
                    >
                      <FolderInput className="w-4 h-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-600 hover:text-red-700"
                      onClick={() => onDelete(doc)}
                      aria-label={`Excluir ${doc.name}`}
                      title="Excluir"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
