CREATE TABLE media_assets (asset text PRIMARY KEY, title text NOT NULL, seconds integer NOT NULL CHECK(seconds>0), sha256 text NOT NULL, uploader uuid NOT NULL REFERENCES people, created timestamptz NOT NULL DEFAULT now());
CREATE TABLE renewal_rules (version uuid PRIMARY KEY REFERENCES versions, due_days integer NOT NULL CHECK(due_days BETWEEN 1 AND 365));
CREATE TABLE renewals (previous uuid PRIMARY KEY REFERENCES enrollments, next uuid UNIQUE NOT NULL REFERENCES enrollments);
CREATE TABLE worker_state (name text PRIMARY KEY, last_success timestamptz NOT NULL);
CREATE INDEX completion_dates ON enrollments(completed) WHERE completed IS NOT NULL;
