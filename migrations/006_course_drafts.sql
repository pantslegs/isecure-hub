ALTER TABLE programs ADD COLUMN archived boolean NOT NULL DEFAULT false;
ALTER TABLE lessons ADD COLUMN description text NOT NULL DEFAULT '';
CREATE TABLE course_drafts (id uuid PRIMARY KEY, definition jsonb NOT NULL CHECK(jsonb_typeof(definition)='object'), revision integer NOT NULL DEFAULT 1 CHECK(revision>0), status text NOT NULL DEFAULT 'Draft' CHECK(status IN ('Draft','Archived','Published')), updated_by uuid NOT NULL REFERENCES people, updated_at timestamptz NOT NULL DEFAULT now(), published_version uuid UNIQUE REFERENCES versions, CHECK((status='Published')=(published_version IS NOT NULL)));
CREATE INDEX course_draft_updates ON course_drafts(updated_at DESC);
CREATE TABLE media_archives (asset text PRIMARY KEY, archived boolean NOT NULL DEFAULT true, changed_by uuid NOT NULL REFERENCES people, changed_at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION require_active_program() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$ BEGIN PERFORM p.id FROM public.programs p JOIN public.versions v ON v.program=p.id WHERE v.id=NEW.version AND NOT p.archived FOR SHARE OF p; IF NOT FOUND THEN RAISE EXCEPTION 'Program unavailable for assignment'; END IF; RETURN NEW; END $$;
CREATE TRIGGER enrollment_active_program BEFORE INSERT ON enrollments FOR EACH ROW EXECUTE FUNCTION require_active_program();
