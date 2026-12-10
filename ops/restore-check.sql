-- Run with a read-only operator account against an isolated restored database.
SELECT version();
SELECT name,applied FROM schema_history ORDER BY name;
SELECT count(*) AS roster_members FROM people;
SELECT count(*) AS assignments FROM enrollments;
SELECT count(*) AS certificates FROM certificates;
SELECT count(*) AS invalid_certificates FROM certificates c JOIN enrollments e ON e.id=c.enrollment WHERE e.completed IS NULL OR NOT EXISTS (SELECT 1 FROM attempts a WHERE a.enrollment=e.id AND a.scope='final' AND a.passed);
SELECT count(*) AS invalid_acknowledgments FROM acknowledgments a JOIN publications p ON p.id=a.publication WHERE p.kind<>'policy';
SELECT min(at) AS earliest_event,max(at) AS latest_event,count(*) AS events FROM audit;
