-- Apply after migrations as the schema owner. Provision these two login roles
-- through the managed database's identity or credential mechanism.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO hub_app,hub_worker;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO hub_app;
GRANT INSERT,UPDATE ON people,departments,programs,enrollments,progress,attempts,publications,settings,jobs,renewal_rules TO hub_app;
GRANT INSERT ON versions,modules,lessons,questions TO hub_app;
GRANT INSERT,DELETE ON grants,sessions,auth_flows TO hub_app;
GRANT INSERT,UPDATE ON limits TO hub_app;
GRANT INSERT ON audit,certificates,acknowledgments,media_assets TO hub_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO hub_app,hub_worker;
GRANT SELECT ON jobs,publications,people,versions,renewal_rules,renewals,enrollments,sessions,auth_flows,limits,worker_state TO hub_worker;
GRANT INSERT ON audit,renewals,enrollments TO hub_worker;
GRANT UPDATE ON jobs,publications,enrollments TO hub_worker;
GRANT DELETE ON sessions,auth_flows,limits TO hub_worker;
GRANT INSERT,UPDATE ON worker_state TO hub_worker;

GRANT SELECT ON trend_baseline,trend_roster,trend_assignments TO hub_app;
GRANT INSERT,UPDATE ON course_drafts,media_archives TO hub_app;
GRANT SELECT ON programs TO hub_worker;
GRANT SELECT,INSERT ON publication_images TO hub_app;
