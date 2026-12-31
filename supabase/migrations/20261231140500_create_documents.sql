-- Tela Documentos: pastas, metadados de arquivos e bucket privado de Storage.
-- Mesmo padrão de acesso de public.transactions: dono (user_id = auth.uid()) ou super admin.

CREATE TABLE IF NOT EXISTS public.document_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id text,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_document_folders_user_project
  ON public.document_folders (user_id, project_id);

ALTER TABLE public.document_folders ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id text,
  folder_id uuid NOT NULL REFERENCES public.document_folders(id) ON DELETE CASCADE,
  name text NOT NULL,
  storage_path text NOT NULL,
  mime_type text,
  size_bytes bigint,
  uploaded_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_documents_user_project ON public.documents (user_id, project_id);
CREATE INDEX IF NOT EXISTS idx_documents_folder ON public.documents (folder_id);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

-- project_id é preenchido pelo trigger existente (mesmo do transactions)
DROP TRIGGER IF EXISTS set_document_folders_project_id ON public.document_folders;
CREATE TRIGGER set_document_folders_project_id
  BEFORE INSERT ON public.document_folders
  FOR EACH ROW EXECUTE FUNCTION public.set_project_id();

DROP TRIGGER IF EXISTS set_documents_project_id ON public.documents;
CREATE TRIGGER set_documents_project_id
  BEFORE INSERT ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_project_id();

-- Políticas: somente o dono (ou super admin), como nas demais tabelas do sistema
DROP POLICY IF EXISTS "document_folders_select" ON public.document_folders;
CREATE POLICY "document_folders_select" ON public.document_folders
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_super_admin());
DROP POLICY IF EXISTS "document_folders_insert" ON public.document_folders;
CREATE POLICY "document_folders_insert" ON public.document_folders
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR public.is_super_admin());
DROP POLICY IF EXISTS "document_folders_update" ON public.document_folders;
CREATE POLICY "document_folders_update" ON public.document_folders
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_super_admin());
DROP POLICY IF EXISTS "document_folders_delete" ON public.document_folders;
CREATE POLICY "document_folders_delete" ON public.document_folders
  FOR DELETE TO authenticated USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "documents_select" ON public.documents;
CREATE POLICY "documents_select" ON public.documents
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_super_admin());
DROP POLICY IF EXISTS "documents_insert" ON public.documents;
CREATE POLICY "documents_insert" ON public.documents
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR public.is_super_admin());
DROP POLICY IF EXISTS "documents_update" ON public.documents;
CREATE POLICY "documents_update" ON public.documents
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_super_admin());
DROP POLICY IF EXISTS "documents_delete" ON public.documents;
CREATE POLICY "documents_delete" ON public.documents
  FOR DELETE TO authenticated USING (user_id = auth.uid() OR public.is_super_admin());

-- Bucket privado de Storage (limite 25 MB por arquivo)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('documentos', 'documentos', false, 26214400)
ON CONFLICT (id) DO NOTHING;

-- Arquivos ficam em <user_id>/<arquivo>: só o dono acessa a própria pasta no bucket
DROP POLICY IF EXISTS "documentos_owner_select" ON storage.objects;
CREATE POLICY "documentos_owner_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'documentos'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_super_admin())
  );

DROP POLICY IF EXISTS "documentos_owner_insert" ON storage.objects;
CREATE POLICY "documentos_owner_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'documentos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "documentos_owner_delete" ON storage.objects;
CREATE POLICY "documentos_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'documentos'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_super_admin())
  );
