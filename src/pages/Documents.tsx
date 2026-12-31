import { useMemo, useRef, useState } from 'react'
import { DashboardHeader } from '@/components/dashboard/DashboardHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { Download, FileText, FolderPlus, Upload } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { useDocuments } from '@/hooks/use-documents'
import { FolderList } from '@/components/documents/FolderList'
import { DocumentTable } from '@/components/documents/DocumentTable'
import { NameDialog } from '@/components/documents/NameDialog'
import { MoveDocumentDialog } from '@/components/documents/MoveDocumentDialog'
import { DeleteConfirmDialog } from '@/components/documents/DeleteConfirmDialog'
import {
  DOCUMENT_ACCEPT,
  createFolder,
  deleteDocument,
  deleteFolder,
  getDocumentBlob,
  getDocumentViewUrl,
  moveDocument,
  renameDocument,
  renameFolder,
  saveBlob,
  uploadDocument,
  validateDocumentFile,
  canViewInBrowser,
  getFileExtension,
  type DocumentFile,
  type DocumentFolder,
} from '@/lib/documents'

type NameTarget =
  | { kind: 'create-folder' }
  | { kind: 'rename-folder'; folder: DocumentFolder }
  | { kind: 'rename-document'; doc: DocumentFile }

type DeleteTarget =
  | { kind: 'folder'; folder: DocumentFolder }
  | { kind: 'document'; doc: DocumentFile }

export default function Documents() {
  const { user, profile } = useAuth()
  const { folders, documents, loading, reload } = useDocuments()
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [uploading, setUploading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [nameTarget, setNameTarget] = useState<NameTarget | null>(null)
  const [moveTarget, setMoveTarget] = useState<DocumentFile | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const uploaderName = profile?.responsavel || profile?.email || user?.email || ''
  const effectiveFolderId =
    selectedFolderId && folders.some((f) => f.id === selectedFolderId)
      ? selectedFolderId
      : (folders[0]?.id ?? null)
  const selectedFolder = folders.find((f) => f.id === effectiveFolderId) ?? null

  const folderNames = useMemo(
    () => Object.fromEntries(folders.map((f) => [f.id, f.name])),
    [folders],
  )
  const counts = useMemo(() => {
    const result: Record<string, number> = {}
    for (const doc of documents) result[doc.folder_id] = (result[doc.folder_id] ?? 0) + 1
    return result
  }, [documents])

  const term = search.trim().toLowerCase()
  const visibleFolders = term ? folders.filter((f) => f.name.toLowerCase().includes(term)) : folders
  // Com busca ativa, procura em todas as pastas; sem busca, mostra só a pasta selecionada
  const visibleDocs = documents.filter((doc) => {
    if (term) return doc.name.toLowerCase().includes(term)
    return doc.folder_id === effectiveFolderId
  })

  const handleFiles = async (files: File[]) => {
    if (!user || !effectiveFolderId || files.length === 0) return
    const valid: File[] = []
    for (const file of files) {
      const error = validateDocumentFile(file)
      if (error) toast.error(error)
      else valid.push(file)
    }
    if (valid.length === 0) return

    setUploading(true)
    let sent = 0
    for (const file of valid) {
      try {
        await uploadDocument(file, effectiveFolderId, user.id, uploaderName)
        sent += 1
      } catch (error) {
        console.error('Erro ao enviar arquivo:', file.name, error)
        toast.error(`Não foi possível enviar "${file.name}".`)
      }
    }
    setUploading(false)
    if (sent > 0) toast.success(`${sent} arquivo(s) enviado(s).`)
    await reload()
  }

  const onFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    void handleFiles(files)
  }

  const handleView = async (doc: DocumentFile) => {
    setBusyId(doc.id)
    try {
      const url = await getDocumentViewUrl(doc)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (error) {
      console.error('Erro ao abrir arquivo:', error)
      toast.error('Não foi possível abrir o arquivo.')
    } finally {
      setBusyId(null)
    }
  }

  const handleDownload = async (doc: DocumentFile) => {
    setBusyId(doc.id)
    try {
      const blob = await getDocumentBlob(doc)
      saveBlob(blob, doc.name)
    } catch (error) {
      console.error('Erro ao baixar arquivo:', error)
      toast.error('Não foi possível baixar o arquivo.')
    } finally {
      setBusyId(null)
    }
  }

  const handleNameSubmit = async (name: string): Promise<boolean> => {
    if (!nameTarget || !user) return false
    try {
      if (nameTarget.kind === 'create-folder') {
        await createFolder(user.id, name)
        toast.success('Pasta criada.')
      } else if (nameTarget.kind === 'rename-folder') {
        await renameFolder(nameTarget.folder.id, name)
        toast.success('Pasta renomeada.')
      } else {
        // Mantém a extensão original para que a visualização no navegador continue correta
        const ext = getFileExtension(nameTarget.doc.name)
        const fullName = ext ? `${name}.${ext}` : name
        await renameDocument(nameTarget.doc.id, fullName)
        toast.success('Arquivo renomeado.')
      }
      await reload()
      return true
    } catch (error) {
      console.error('Erro ao salvar nome:', error)
      toast.error('Não foi possível salvar o nome.')
      return false
    }
  }

  const handleMove = async (folderId: string): Promise<boolean> => {
    if (!moveTarget) return false
    try {
      await moveDocument(moveTarget.id, folderId)
      toast.success('Arquivo movido.')
      await reload()
      return true
    } catch (error) {
      console.error('Erro ao mover arquivo:', error)
      toast.error('Não foi possível mover o arquivo.')
      return false
    }
  }

  const handleDelete = async (): Promise<boolean> => {
    if (!deleteTarget) return false
    try {
      if (deleteTarget.kind === 'folder') {
        await deleteFolder(deleteTarget.folder.id)
        toast.success('Pasta excluída.')
      } else {
        await deleteDocument(deleteTarget.doc)
        toast.success('Arquivo excluído.')
      }
      await reload()
      return true
    } catch (error) {
      console.error('Erro ao excluir:', error)
      toast.error('Não foi possível excluir.')
      return false
    }
  }

  const nameDialogProps = (() => {
    if (!nameTarget) return null
    if (nameTarget.kind === 'create-folder') {
      return {
        title: 'Nova pasta',
        label: 'Nome da pasta',
        submitLabel: 'Criar pasta',
        initialValue: '',
      }
    }
    if (nameTarget.kind === 'rename-folder') {
      return {
        title: 'Renomear pasta',
        label: 'Nome da pasta',
        submitLabel: 'Salvar',
        initialValue: nameTarget.folder.name,
      }
    }
    const doc = nameTarget.doc
    const ext = getFileExtension(doc.name)
    return {
      title: 'Renomear arquivo',
      description: ext ? `A extensão .${ext} será mantida.` : undefined,
      label: 'Nome do arquivo',
      submitLabel: 'Salvar',
      initialValue: ext ? doc.name.slice(0, -(ext.length + 1)) : doc.name,
    }
  })()

  return (
    <div className="flex flex-col h-[calc(100vh-5rem)] bg-white rounded-md shadow-md border overflow-hidden animate-fade-in print:hidden">
      <DashboardHeader />
      <div className="flex-1 p-4 sm:p-6 overflow-y-auto bg-[#f1f5f9]">
        <div className="w-full max-w-7xl mx-auto space-y-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-100 text-blue-700 rounded-md">
              <FileText className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-800">Documentos</h1>
              <p className="text-sm text-slate-500">
                Organize contratos, notas fiscais e outros arquivos em pastas. Vídeos não são
                aceitos.
              </p>
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-4">
            <aside className="md:w-72 shrink-0 bg-white p-4 rounded-md shadow-sm border space-y-4">
              <div className="space-y-2">
                <Label htmlFor="documents-search">Buscar por nome</Label>
                <Input
                  id="documents-search"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nome de arquivo ou pasta"
                  autoComplete="off"
                />
              </div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-700">Pastas</h2>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setNameTarget({ kind: 'create-folder' })}
                >
                  <FolderPlus className="w-4 h-4 mr-1" aria-hidden="true" />
                  Nova pasta
                </Button>
              </div>
              {loading ? (
                <p className="text-sm text-slate-500">Carregando...</p>
              ) : (
                <FolderList
                  folders={visibleFolders}
                  counts={counts}
                  selectedId={effectiveFolderId}
                  onSelect={(id) => {
                    setSelectedFolderId(id)
                    setSearch('')
                  }}
                  onRename={(folder) => setNameTarget({ kind: 'rename-folder', folder })}
                  onDelete={(folder) => setDeleteTarget({ kind: 'folder', folder })}
                />
              )}
            </aside>

            <section className="flex-1 min-w-0 bg-white p-4 rounded-md shadow-sm border space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-slate-800 truncate">
                  {term
                    ? `Resultados para "${search.trim()}"`
                    : (selectedFolder?.name ?? 'Nenhuma pasta')}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={DOCUMENT_ACCEPT}
                    className="hidden"
                    onChange={onFileInputChange}
                    aria-label="Selecionar arquivos para enviar"
                  />
                  <Button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={!effectiveFolderId || uploading}
                  >
                    <Upload className="w-4 h-4 mr-2" aria-hidden="true" />
                    {uploading ? 'Enviando...' : 'Enviar arquivos'}
                  </Button>
                </div>
              </div>

              <p className="text-xs text-slate-500">
                Formatos aceitos: PDF, Word (.doc, .docx), Excel (.xls, .xlsx), PowerPoint, texto e
                imagens. PDFs e imagens abrem no navegador; Word e Excel são apenas para download.
                Vídeos são bloqueados.
              </p>

              {!loading && folders.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Crie uma pasta para começar a enviar arquivos.
                </p>
              ) : (
                <DocumentTable
                  documents={visibleDocs}
                  folderNames={folderNames}
                  showFolder={!!term}
                  busyId={busyId}
                  onView={handleView}
                  onDownload={handleDownload}
                  onRename={(doc) => setNameTarget({ kind: 'rename-document', doc })}
                  onMove={(doc) => setMoveTarget(doc)}
                  onDelete={(doc) => setDeleteTarget({ kind: 'document', doc })}
                />
              )}
            </section>
          </div>
        </div>
      </div>

      {nameDialogProps && (
        <NameDialog
          open={!!nameTarget}
          onOpenChange={(open) => {
            if (!open) setNameTarget(null)
          }}
          title={nameDialogProps.title}
          description={nameDialogProps.description}
          label={nameDialogProps.label}
          submitLabel={nameDialogProps.submitLabel}
          initialValue={nameDialogProps.initialValue}
          onSubmit={handleNameSubmit}
        />
      )}

      {moveTarget && (
        <MoveDocumentDialog
          open={!!moveTarget}
          onOpenChange={(open) => {
            if (!open) setMoveTarget(null)
          }}
          fileName={moveTarget.name}
          folders={folders}
          currentFolderId={moveTarget.folder_id}
          onSubmit={handleMove}
        />
      )}

      <DeleteConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title={deleteTarget?.kind === 'folder' ? 'Excluir pasta?' : 'Excluir arquivo?'}
        description={
          deleteTarget?.kind === 'folder'
            ? `A pasta "${deleteTarget.folder.name}" e todos os arquivos dentro dela serão excluídos. Esta ação não pode ser desfeita.`
            : `O arquivo "${deleteTarget?.kind === 'document' ? deleteTarget.doc.name : ''}" será excluído. Esta ação não pode ser desfeita.`
        }
        onConfirm={handleDelete}
      />
    </div>
  )
}
