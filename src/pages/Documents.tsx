import { useMemo, useRef, useState } from 'react'
import { DashboardHeader } from '@/components/dashboard/DashboardHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'
import { ChevronRight, FileText, FolderUp, Home, Upload } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { useDocuments } from '@/hooks/use-documents'
import { FolderList, FolderListHeader } from '@/components/documents/FolderList'
import { DocumentTable } from '@/components/documents/DocumentTable'
import { NameDialog } from '@/components/documents/NameDialog'
import { MoveDocumentDialog } from '@/components/documents/MoveDocumentDialog'
import { MoveFolderDialog } from '@/components/documents/MoveFolderDialog'
import { DeleteConfirmDialog } from '@/components/documents/DeleteConfirmDialog'
import { FolderConflictDialog } from '@/components/documents/FolderConflictDialog'
import { FOLDER_UPLOAD_CANCELLED, useFolderUpload } from '@/hooks/use-folder-upload'
import type { FolderUploadReport } from '@/hooks/use-folder-upload'
import { scanDroppedItems, scanDirectoryInput, type ScannedTree } from '@/lib/document-tree'
import {
  DOCUMENT_ACCEPT,
  countFolderContents,
  createFolder,
  deleteDocument,
  deleteFolder,
  formatFolderPath,
  getDocumentBlob,
  getDocumentViewUrl,
  getFolderSubtreeIds,
  moveDocument,
  moveFolder,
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
  | { kind: 'create-folder'; parentId: string | null }
  | { kind: 'rename-folder'; folder: DocumentFolder }
  | { kind: 'rename-document'; doc: DocumentFile }

type DeleteTarget =
  | { kind: 'folder'; folder: DocumentFolder }
  | { kind: 'document'; doc: DocumentFile }

export default function Documents() {
  const { user, profile } = useAuth()
  const { folders, documents, loading, reload } = useDocuments()
  // null = raiz; navegação entra nas subpastas
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [uploading, setUploading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [nameTarget, setNameTarget] = useState<NameTarget | null>(null)
  const [moveDocTarget, setMoveDocTarget] = useState<DocumentFile | null>(null)
  const [moveFolderTarget, setMoveFolderTarget] = useState<DocumentFolder | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [conflict, setConflict] = useState<{
    tree: ScannedTree
    existing: DocumentFolder[]
  } | null>(null)
  const conflictResolverRef = useRef<((accepted: boolean) => void) | null>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)
  const { uploading: uploadingFolder, start: startFolderUpload } = useFolderUpload()

  const uploaderName = profile?.responsavel || profile?.email || user?.email || ''
  const currentFolder =
    currentFolderId != null ? (folders.find((f) => f.id === currentFolderId) ?? null) : null

  const folderNames = useMemo(
    () => Object.fromEntries(folders.map((f) => [f.id, f.name])),
    [folders],
  )
  const folderPaths = useMemo(
    () => Object.fromEntries(folders.map((f) => [f.id, formatFolderPath(folders, f.id)])),
    [folders],
  )

  // Busca alcança os documentos de subpastas (qualquer nível abaixo da pasta atual).
  // Sem busca, mostra só os arquivos da pasta em que se está.
  const term = search.trim().toLowerCase()
  const visibleDocs = useMemo(() => {
    if (term) {
      const searchableIds =
        currentFolderId == null ? null : new Set(getFolderSubtreeIds(folders, currentFolderId))
      return documents.filter(
        (doc) =>
          (!searchableIds || searchableIds.has(doc.folder_id)) &&
          doc.name.toLowerCase().includes(term),
      )
    }
    return documents.filter((doc) => doc.folder_id === currentFolderId)
  }, [documents, folders, term, currentFolderId])

  const handleFiles = async (files: File[]) => {
    if (!user || currentFolderId == null || files.length === 0) return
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
        await uploadDocument(file, currentFolderId, user.id, uploaderName)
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

  /** Relatório final do upload em árvore (toast único com o resumo). */
  const showFolderUploadReport = (report: FolderUploadReport) => {
    const parts: string[] = []
    if (report.reusedFolders.length > 0) {
      parts.push(`pasta(s) reaproveitada(s): ${report.reusedFolders.join(', ')}`)
    }
    if (report.createdFolders.length > 0) {
      parts.push(`pasta(s) criada(s): ${report.createdFolders.join(', ')}`)
    }
    const summary = parts.length > 0 ? ` (${parts.join('; ')})` : ''
    if (report.sent > 0) {
      toast.success(`${report.sent} arquivo(s) enviado(s)${summary}.`)
    } else if (report.failed === 0 && report.ignored > 0) {
      toast.info(`Nenhum arquivo enviado${summary}.`)
    }
    if (report.failed > 0) {
      toast.warning(`${report.failed} arquivo(s) não puderam ser enviados.`)
    }
  }

  /** Executa o upload em árvore: cria/reaproveita pastas e envia cada arquivo. */
  const runFolderTree = async (tree: ScannedTree) => {
    if (!user) return
    try {
      const report = await startFolderUpload(tree, {
        destinationId: currentFolderId,
        folders,
        userId: user.id,
        uploaderName,
        onConflict: (pending) =>
          new Promise<boolean>((resolve) => {
            conflictResolverRef.current = resolve
            setConflict(pending)
          }),
      })
      if (report !== FOLDER_UPLOAD_CANCELLED) {
        showFolderUploadReport(report as FolderUploadReport)
      }
      await reload()
    } catch (error) {
      console.error('Erro no envio de pasta:', error)
      toast.error('Não foi possível enviar a pasta.')
    } finally {
      setConflict(null)
      conflictResolverRef.current = null
    }
  }

  const resolveFolderConflict = (accepted: boolean) => {
    const resolver = conflictResolverRef.current
    conflictResolverRef.current = null
    setConflict(null)
    resolver?.(accepted)
  }

  // Drag-and-drop de pastas (Windows Explorer) na área de documentos
  const handleDragOver = (event: React.DragEvent) => {
    if (currentFolderId == null || uploading || uploadingFolder) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDragging(true)
  }

  const handleDragLeave = (event: React.DragEvent) => {
    if (event.currentTarget.contains(event.relatedTarget as Node)) return
    setDragging(false)
  }

  const handleDrop = async (event: React.DragEvent) => {
    if (currentFolderId == null || uploading || uploadingFolder) return
    event.preventDefault()
    setDragging(false)
    const tree = await scanDroppedItems(event.dataTransfer.items)
    if (tree == null) {
      // Sem pasta entre os itens: fluxo comum de arquivos soltos
      const plain = Array.from(event.dataTransfer.files ?? [])
      if (plain.length > 0) void handleFiles(plain)
      return
    }
    await runFolderTree(tree)
  }

  const onFolderInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const tree = scanDirectoryInput(files)
    if (tree.files.length === 0) {
      toast.info('A pasta escolhida não contém arquivos.')
      return
    }
    void runFolderTree(tree)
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
        await createFolder(user.id, name, nameTarget.parentId)
        toast.success(nameTarget.parentId ? 'Subpasta criada.' : 'Pasta criada.')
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

  const handleMoveDoc = async (folderId: string): Promise<boolean> => {
    if (!moveDocTarget) return false
    try {
      await moveDocument(moveDocTarget.id, folderId)
      toast.success('Arquivo movido.')
      await reload()
      return true
    } catch (error) {
      console.error('Erro ao mover arquivo:', error)
      toast.error('Não foi possível mover o arquivo.')
      return false
    }
  }

  const handleMoveFolder = async (targetParentId: string | null): Promise<string | null> => {
    if (!moveFolderTarget) return 'Nenhuma pasta selecionada.'
    try {
      const errorMessage = await moveFolder(moveFolderTarget.id, targetParentId, folders)
      if (errorMessage) return errorMessage
      toast.success('Pasta movida.')
      // Se a pasta em que se está saiu da subárvore movida, volta para o novo destino
      const insideMovedSubtree =
        currentFolderId != null &&
        getFolderSubtreeIds(folders, moveFolderTarget.id).includes(currentFolderId)
      await reload()
      if (insideMovedSubtree) setCurrentFolderId(targetParentId)
      return null
    } catch (error) {
      console.error('Erro ao mover pasta:', error)
      return 'Não foi possível mover a pasta.'
    }
  }

  const handleDelete = async (): Promise<boolean> => {
    if (!deleteTarget) return false
    try {
      if (deleteTarget.kind === 'folder') {
        if (deleteTarget.folder.id === currentFolderId) setCurrentFolderId(null)
        await deleteFolder(deleteTarget.folder.id)
        toast.success('Pasta excluída com todo o conteúdo.')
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

  const breadcrumb = useMemo(() => {
    if (currentFolder == null) return []
    const path: DocumentFolder[] = []
    let current: DocumentFolder | undefined = currentFolder
    let guard = 0
    while (current && guard < 100) {
      path.unshift(current)
      current = current.parent_folder_id
        ? folders.find((f) => f.id === current?.parent_folder_id)
        : undefined
      guard += 1
    }
    return path
  }, [currentFolder, folders])

  const nameDialogProps = (() => {
    if (!nameTarget) return null
    if (nameTarget.kind === 'create-folder') {
      const parentName = nameTarget.parentId ? folderNames[nameTarget.parentId] : null
      return {
        title: parentName ? `Nova subpasta em "${parentName}"` : 'Nova pasta',
        label: parentName ? 'Nome da subpasta' : 'Nome da pasta',
        submitLabel: parentName ? 'Criar subpasta' : 'Criar pasta',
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

  const deleteDescription = (() => {
    if (!deleteTarget) return ''
    if (deleteTarget.kind === 'document') {
      return `O arquivo "${deleteTarget.doc.name}" será excluído. Esta ação não pode ser desfeita.`
    }
    const { subfolders, documents: docCount } = countFolderContents(
      folders,
      documents,
      deleteTarget.folder.id,
    )
    const parts: string[] = []
    if (subfolders > 0) parts.push(`${subfolders} subpasta(s)`)
    if (docCount > 0) parts.push(`${docCount} documento(s)`)
    const content = parts.length > 0 ? parts.join(' e ') : 'nenhum conteúdo'
    return subfolders > 0 || docCount > 0
      ? `A pasta "${deleteTarget.folder.name}" contém ${content}, que também será excluído. Esta ação não pode ser desfeita.`
      : `A pasta "${deleteTarget.folder.name}" está vazia. Esta ação não pode ser desfeita.`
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
                Organize contratos, notas fiscais e outros arquivos em pastas e subpastas. Vídeos
                não são aceitos.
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
                  placeholder="Nome do arquivo (inclui subpastas)"
                  autoComplete="off"
                />
              </div>
              <FolderListHeader
                currentParentId={currentFolderId}
                folders={folders}
                onBack={() => setCurrentFolderId(currentFolder?.parent_folder_id ?? null)}
                onNewFolder={() =>
                  setNameTarget({ kind: 'create-folder', parentId: currentFolderId })
                }
              />
              {loading ? (
                <p className="text-sm text-slate-500">Carregando...</p>
              ) : (
                <FolderList
                  allFolders={folders}
                  currentParentId={currentFolderId}
                  busyId={null}
                  onOpen={(id) => {
                    setCurrentFolderId(id)
                    setSearch('')
                  }}
                  onCreateSubfolder={(folder) =>
                    setNameTarget({ kind: 'create-folder', parentId: folder.id })
                  }
                  onRename={(folder) => setNameTarget({ kind: 'rename-folder', folder })}
                  onMove={(folder) => setMoveFolderTarget(folder)}
                  onDelete={(folder) => setDeleteTarget({ kind: 'folder', folder })}
                />
              )}
            </aside>

            <section
              className={`flex-1 min-w-0 bg-white p-4 rounded-md shadow-sm border space-y-4 ${dragging ? 'ring-2 ring-blue-500 ring-offset-2' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={(event) => void handleDrop(event)}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-slate-800 break-words min-w-0">
                  {term
                    ? `Resultados para "${search.trim()}"`
                    : currentFolder
                      ? formatFolderPath(folders, currentFolder.id)
                      : 'Todas as pastas'}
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
                  <input
                    ref={folderInputRef}
                    type="file"
                    className="hidden"
                    onChange={onFolderInputChange}
                    {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                    multiple
                    aria-label="Selecionar uma pasta inteira para enviar"
                  />
                  <Button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={currentFolderId == null || uploading || uploadingFolder}
                    title={
                      currentFolderId == null
                        ? 'Entre em uma pasta para enviar arquivos'
                        : undefined
                    }
                  >
                    <Upload className="w-4 h-4 mr-2" aria-hidden="true" />
                    {uploading || uploadingFolder ? 'Enviando...' : 'Enviar arquivos'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => folderInputRef.current?.click()}
                    disabled={currentFolderId == null || uploading || uploadingFolder}
                    title={
                      currentFolderId == null
                        ? 'Entre em uma pasta para enviar uma pasta inteira'
                        : 'Envia a pasta escolhida com todas as subpastas e arquivos'
                    }
                  >
                    <FolderUp className="w-4 h-4 mr-2" aria-hidden="true" />
                    Enviar pasta
                  </Button>
                </div>
              </div>

              {/* Caminho tipo "Contratos › 2026" com navegação por clique e botão voltar */}
              {!term && (
                <nav aria-label="Caminho de pastas" className="flex items-center gap-1 text-sm">
                  <button
                    type="button"
                    onClick={() => setCurrentFolderId(null)}
                    disabled={currentFolderId == null}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${currentFolderId == null ? 'font-semibold text-slate-800' : 'text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                  >
                    <Home className="w-4 h-4" aria-hidden="true" />
                    Início
                  </button>
                  {breadcrumb.map((folder) => (
                    <span key={folder.id} className="flex items-center gap-1">
                      <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={() => setCurrentFolderId(folder.id)}
                        disabled={folder.id === currentFolderId}
                        className={`px-2 py-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${folder.id === currentFolderId ? 'font-semibold text-slate-800' : 'text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                      >
                        {folder.name}
                      </button>
                    </span>
                  ))}
                </nav>
              )}

              <p className="text-xs text-slate-500">
                Formatos aceitos: PDF, Word (.doc, .docx), Excel (.xls, .xlsx), PowerPoint, texto e
                imagens. PDFs e imagens abrem no navegador; Word e Excel são apenas para download.
                Vídeos são bloqueados. Arraste uma pasta do Windows Explorer ou use "Enviar pasta"
                para enviar tudo com as subpastas.
              </p>

              {!loading && folders.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Crie uma pasta para começar a enviar arquivos.
                </p>
              ) : (
                <DocumentTable
                  documents={visibleDocs}
                  folderPaths={folderPaths}
                  showFolder={!!term}
                  busyId={busyId}
                  onView={handleView}
                  onDownload={handleDownload}
                  onRename={(doc) => setNameTarget({ kind: 'rename-document', doc })}
                  onMove={(doc) => setMoveDocTarget(doc)}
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

      {moveDocTarget && (
        <MoveDocumentDialog
          open={!!moveDocTarget}
          onOpenChange={(open) => {
            if (!open) setMoveDocTarget(null)
          }}
          fileName={moveDocTarget.name}
          folders={folders}
          currentFolderId={moveDocTarget.folder_id}
          onSubmit={handleMoveDoc}
        />
      )}

      {moveFolderTarget && (
        <MoveFolderDialog
          open={!!moveFolderTarget}
          onOpenChange={(open) => {
            if (!open) setMoveFolderTarget(null)
          }}
          folder={moveFolderTarget}
          folders={folders}
          onSubmit={handleMoveFolder}
        />
      )}

      <FolderConflictDialog
        open={!!conflict}
        tree={conflict?.tree ?? null}
        existing={conflict?.existing ?? []}
        onResolve={resolveFolderConflict}
      />

      <DeleteConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title={deleteTarget?.kind === 'folder' ? 'Excluir pasta?' : 'Excluir arquivo?'}
        description={deleteDescription}
        onConfirm={handleDelete}
      />
    </div>
  )
}
