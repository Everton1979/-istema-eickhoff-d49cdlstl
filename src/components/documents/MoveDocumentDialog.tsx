import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { DocumentFolder } from '@/lib/documents'

interface MoveDocumentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  fileName: string
  /** Todas as pastas do usuário, já com parent_folder_id (árvore). */
  folders: DocumentFolder[]
  currentFolderId: string
  /** Retorna true para fechar o diálogo; false mantém aberto. */
  onSubmit: (folderId: string) => Promise<boolean>
}

interface FolderOption {
  id: string
  label: string
}

/** Ordena a árvore (mãe antes das filhas) gerando rótulos indentados. */
function buildFolderOptions(folders: DocumentFolder[]): FolderOption[] {
  const childrenByParent = new Map<string | null, DocumentFolder[]>()
  for (const folder of folders) {
    const parent = folder.parent_folder_id ?? null
    const list = childrenByParent.get(parent)
    if (list) list.push(folder)
    else childrenByParent.set(parent, [folder])
  }
  for (const list of childrenByParent.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  }

  const result: FolderOption[] = []
  const visit = (parent: string | null, prefix: string) => {
    for (const folder of childrenByParent.get(parent) ?? []) {
      const label = prefix ? `${prefix}${folder.name}` : folder.name
      result.push({ id: folder.id, label })
      visit(folder.id, `${label} / `)
    }
  }
  visit(null, '')
  return result
}

export function MoveDocumentDialog({
  open,
  onOpenChange,
  fileName,
  folders,
  currentFolderId,
  onSubmit,
}: MoveDocumentDialogProps) {
  const selectId = useId()
  const [target, setTarget] = useState(currentFolderId)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) setTarget(currentFolderId)
  }, [open, currentFolderId])

  const options = buildFolderOptions(folders)
  const knownTarget = options.some((o) => o.id === target)

  const handleMove = async () => {
    if (saving || target === currentFolderId || !knownTarget) return
    setSaving(true)
    const ok = await onSubmit(target)
    setSaving(false)
    if (ok) onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mover arquivo</DialogTitle>
          <DialogDescription className="break-all">{fileName}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={selectId}>Pasta de destino</Label>
          <Select value={target} onValueChange={setTarget}>
            <SelectTrigger id={selectId}>
              <SelectValue placeholder="Escolha uma pasta" />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleMove}
            disabled={saving || target === currentFolderId}
          >
            {saving ? 'Movendo...' : 'Mover'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
