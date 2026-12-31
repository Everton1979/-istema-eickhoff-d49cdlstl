import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { DocumentFolder } from '@/lib/documents'
import type { ScannedTree } from '@/lib/document-tree'

interface FolderConflictDialogProps {
  open: boolean
  tree: ScannedTree | null
  existing: DocumentFolder[]
  /** Chamado com true (reaproveitar e seguir) ou false (cancelar). */
  onResolve: (accepted: boolean) => void
}

/**
 * Confirmação quando já existe pasta com o mesmo nome no destino do upload
 * em árvore: o envio segue reaproveitando a pasta existente em vez de duplicar.
 */
export function FolderConflictDialog({
  open,
  tree,
  existing,
  onResolve,
}: FolderConflictDialogProps) {
  const fileCount = tree?.files.length ?? 0
  const description =
    existing.length === 1
      ? `A pasta "${existing[0].name}" já existe no destino. O envio vai reaproveitá-la em vez de criar uma duplicada — os arquivos serão enviados para dentro dela.`
      : `As pastas ${existing
          .slice(0, 5)
          .map((f) => `"${f.name}"`)
          .join(
            ', ',
          )}${existing.length > 5 ? ' e outras' : ''} já existem no destino. O envio vai reaproveitá-las em vez de criar duplicadas.`

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onResolve(false)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pasta já existente</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {fileCount} arquivo(s) serão enviados, respeitando o limite de 25 MB e sem vídeos.
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onResolve(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => onResolve(true)}>
            Reaproveitar e enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
