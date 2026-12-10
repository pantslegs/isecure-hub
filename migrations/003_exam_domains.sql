ALTER TABLE questions ADD COLUMN final_module uuid REFERENCES modules;
UPDATE questions q SET final_module=(SELECT m.id FROM modules m WHERE m.version=q.version AND m.title=q.domain ORDER BY m.position LIMIT 1) WHERE q.module IS NULL;
