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

interface MoveFolderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Todas as pastas do usuário (árvore completa, para validar ciclos). */
  folders: DocumentFolder[]
  /** Pasta que será movida. */
  folder: DocumentFolder
  /** Retorna mensagem de erro (mantém aberto) ou null em caso de sucesso. */
  onSubmit: (targetParentId: string | null) => Promise<string | null>
}

interface FolderOption {
  value: string
  label: string
  disabled: boolean
}

/** Ids proibidos como destino: a própria pasta e todas as suas descendentes. */
function invalidTargets(folder: DocumentFolder, folders: DocumentFolder[]): string[] {
  const childrenByParent = new Map<string, string[]>()
  for (const f of folders) {
    if (!f.parent_folder_id) continue
    const list = childrenByParent.get(f.parent_folder_id)
    if (list) list.push(f.id)
    else childrenByParent.set(f.parent_folder_id, [f.id])
  }
  const invalid: string[] = [folder.id]
  const stack = [folder.id]
  while (stack.length > 0) {
    const current = stack.pop() as string
    for (const child of childrenByParent.get(current) ?? []) {
      invalid.push(child)
      stack.push(child)
    }
  }
  return invalid
}

/** Ordena a árvore (mãe antes das filhas) gerando rótulos indentados. */
function buildOptions(folders: DocumentFolder[], invalid: Set<string>): FolderOption[] {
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

  const result: FolderOption[] = [
    { value: '__root__', label: 'Pasta principal (raiz)', disabled: invalid.has('__root__') },
  ]
  const visit = (parent: string | null, depth: number) => {
    for (const folder of childrenByParent.get(parent) ?? []) {
      const indent = '\u00A0'.repeat(depth * 4)
      result.push({
        value: folder.id,
        label: `${indent}${folder.name}`,
        disabled: invalid.has(folder.id),
      })
      visit(folder.id, depth + 1)
    }
  }
  visit(null, 0)
  return result
}

/** Move uma subpasta para outra pasta (árvore indentada, com "raiz" como opção). */
export function MoveFolderDialog({
  open,
  onOpenChange,
  folder,
  folders,
  onSubmit,
}: MoveFolderDialogProps) {
  const selectId = useId()
  const currentParentId = folder.parent_folder_id
  const [target, setTarget] = useState<string>(currentParentId ?? '__root__')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setTarget(currentParentId ?? '__root__')
      setError(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const invalidSet = new Set(invalidTargets(folder, folders))
  const options = buildOptions(folders, invalidSet)
  const knownTarget = options.some((o) => o.value === target && !o.disabled)

  const handleMove = async () => {
    if (saving || !knownTarget) return
    setSaving(true)
    setError(null)
    const targetParentId = target === '__root__' ? null : target
    const errorMessage = await onSubmit(targetParentId)
    setSaving(false)
    if (errorMessage) setError(errorMessage)
    else onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mover pasta</DialogTitle>
          <DialogDescription className="break-all">{folder.name}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor={selectId}>Nova pasta-mãe</Label>
          <Select value={target} onValueChange={setTarget}>
            <SelectTrigger id={selectId}>
              <SelectValue placeholder="Escolha uma pasta" />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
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
          <Button type="button" onClick={handleMove} disabled={saving || !knownTarget}>
            {saving ? 'Movendo...' : 'Mover'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
