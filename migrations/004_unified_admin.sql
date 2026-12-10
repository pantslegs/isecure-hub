ALTER TABLE grants DROP CONSTRAINT grants_role_check;
INSERT INTO audit(actor,action,target) SELECT NULL,'migration.unify_admin',person::text||' previous roles '||string_agg(role,',' ORDER BY role) FROM grants WHERE role IN ('editor','trainer','system','compliance') GROUP BY person;
INSERT INTO grants(person,role) SELECT DISTINCT person,'admin' FROM grants WHERE role IN ('editor','trainer','system','compliance') ON CONFLICT DO NOTHING;
DELETE FROM sessions WHERE person IN (SELECT person FROM grants WHERE role='admin');
DELETE FROM grants WHERE role IN ('editor','trainer','system','compliance');
ALTER TABLE grants ADD CONSTRAINT grants_role_check CHECK(role IN ('admin','auditor'));
ALTER TABLE publications ADD edit_version integer NOT NULL DEFAULT 1, ADD saved_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE people ADD corporate_email text;
