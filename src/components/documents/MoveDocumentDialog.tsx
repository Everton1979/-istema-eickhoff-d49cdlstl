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
  folders: DocumentFolder[]
  currentFolderId: string
  /** Retorna true para fechar o diálogo; false mantém aberto. */
  onSubmit: (folderId: string) => Promise<boolean>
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

  const handleMove = async () => {
    if (saving || target === currentFolderId) return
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
              {folders.map((folder) => (
                <SelectItem key={folder.id} value={folder.id}>
                  {folder.name}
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
