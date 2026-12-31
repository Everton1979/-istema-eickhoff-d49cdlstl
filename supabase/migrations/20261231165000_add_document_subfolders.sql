-- Tela Documentos: suporte a subpastas + correção de segurança na política de INSERT.
-- NÃO edita a migração original (20261231140500_create_documents.sql): apenas acrescenta.

-- 1) Coluna da pasta-mãe (null = pasta raiz). Exclusão de pasta-mãe arrasta as subpastas.
ALTER TABLE public.document_folders
  ADD COLUMN IF NOT EXISTS parent_folder_id uuid REFERENCES public.document_folders(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_document_folders_parent
  ON public.document_folders (parent_folder_id);

-- 2) Defesa no banco contra ciclos e pasta-mãe de outro usuário:
--    uma pasta não pode apontar para si mesma nem para uma descendente.
CREATE OR REPLACE FUNCTION public.validate_document_folder_parent()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  ancestor_id uuid;
BEGIN
  IF NEW.parent_folder_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.parent_folder_id = NEW.id THEN
    RAISE EXCEPTION 'Uma pasta não pode ser subpasta dela mesma';
  END IF;

  -- A pasta-mãe precisa existir e pertencer ao mesmo usuário
  SELECT id INTO ancestor_id
  FROM public.document_folders
  WHERE id = NEW.parent_folder_id AND user_id = NEW.user_id;
  IF ancestor_id IS NULL THEN
    RAISE EXCEPTION 'Pasta-mãe inválida ou pertencente a outro usuário';
  END IF;

  -- Sobe a cadeia de ancestrais: se reencontrar a própria pasta, é ciclo
  ancestor_id := NEW.parent_folder_id;
  LOOP
    SELECT parent_folder_id INTO ancestor_id
    FROM public.document_folders
    WHERE id = ancestor_id;
    EXIT WHEN ancestor_id IS NULL;
    IF ancestor_id = NEW.id THEN
      RAISE EXCEPTION 'Movimento criaria um ciclo de subpastas';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_document_folder_parent ON public.document_folders;
CREATE TRIGGER validate_document_folder_parent
  BEFORE INSERT OR UPDATE OF parent_folder_id ON public.document_folders
  FOR EACH ROW EXECUTE FUNCTION public.validate_document_folder_parent();

-- 3) Correção de segurança: a política de INSERT aceitava criar pasta com user_id de
--    outro usuário (bastava ser super admin). Agora exige user_id = auth.uid().
--    O trigger set_project_id já rejeitava divergência; a policy fica igualmente estrita.
DROP POLICY IF EXISTS "document_folders_insert" ON public.document_folders;
CREATE POLICY "document_folders_insert" ON public.document_folders
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
