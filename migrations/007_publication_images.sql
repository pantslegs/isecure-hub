CREATE TABLE publication_images (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bytes bytea NOT NULL CHECK(octet_length(bytes)<=2097152), uploaded_by uuid NOT NULL REFERENCES people, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE publications ADD COLUMN image uuid REFERENCES publication_images;
UPDATE settings SET value=jsonb_set(value::jsonb,'{review}','"single-admin"')::text WHERE key='defaults';
