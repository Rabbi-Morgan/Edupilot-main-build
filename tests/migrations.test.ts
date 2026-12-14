import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createTestDatabase, type TestDatabase } from "./helpers/test-database";

describe("migrations", () => {
  let testDb: TestDatabase;

  beforeAll(async () => {
    testDb = await createTestDatabase({ runMigrations: false });
  });

  afterAll(async () => {
    await testDb?.drop();
  });

  it("apply cleanly to an empty database", async () => {
    const before = await testDb.sql`
      select table_name from information_schema.tables where table_schema = 'public'`;
    expect(before).toHaveLength(0);

    await migrate(testDb.db, { migrationsFolder: "drizzle" });

    const tables = await testDb.sql<{ table_name: string }[]>`
      select table_name from information_schema.tables
      where table_schema = 'public' order by table_name`;
    expect(tables.map((t) => t.table_name)).toEqual([
      "academic_sessions",
      "account_links",
      "app_errors",
      "applications",
      "arm_class_teachers",
      "attendance_corrections",
      "attendance_marks",
      "audit_log",
      "broadcasts",
      "bus_crew",
      "calendar_events",
      "class_approvals",
      "class_arms",
      "class_registers",
      "classes",
      "families",
      "fee_block_overrides",
      "fee_items",
      "grade_bands",
      "group_permissions",
      "groups",
      "guardians",
      "history_results",
      "id_cards",
      "import_batches",
      "instalment_plans",
      "invoice_lines",
      "invoices",
      "job_runs",
      "messages",
      "messaging_channels",
      "mock_results",
      "notification_settings",
      "onboarding_files",
      "open_days",
      "pay_records",
      "payments",
      "payroll_lines",
      "payroll_runs",
      "platform_alerts",
      "platform_audit",
      "platform_backup_runs",
      "platform_erasures",
      "platform_exports",
      "platform_hosting_bills",
      "platform_licence_invoices",
      "platform_licences",
      "platform_old_addresses",
      "platform_owners",
      "platform_releases",
      "platform_sessions",
      "platform_settings",
      "platform_tokens",
      "practice_accounts",
      "practice_answers",
      "practice_attempt_answers",
      "practice_attempts",
      "practice_code_batches",
      "practice_codes",
      "practice_formats",
      "practice_imports",
      "practice_mocks",
      "practice_passages",
      "practice_questions",
      "practice_reports",
      "practice_school_links",
      "practice_sessions",
      "practice_tokens",
      "promotion_arm_reviews",
      "promotion_pupils",
      "promotion_rules",
      "promotion_runs",
      "promotion_steps",
      "pupil_comments",
      "pupil_subjects",
      "pupils",
      "rate_limit_hits",
      "report_layouts",
      "report_schemes",
      "result_history",
      "result_link_events",
      "result_links",
      "result_sheets",
      "route_stops",
      "routes",
      "rubric_levels",
      "school_notes",
      "school_profiles",
      "schools",
      "sessions",
      "signatures",
      "staff",
      "subject_results",
      "subject_teachers",
      "subjects",
      "support_grants",
      "support_views",
      "term_schemes",
      "terms",
      "transport_assignments",
      "transport_changes",
      "transport_zones",
      "user_groups",
      "user_passwords",
      "users",
      "vehicles",
    ]);
  });

  it("seed Wakefield International School", async () => {
    const rows = await testDb.sql`select name, slug from schools`;
    expect(rows).toEqual([{ name: "Wakefield International School", slug: "wakefield" }]);
  });

  it("turn on row-level security for tenant tables", async () => {
    const rows = await testDb.sql<{ relname: string; relrowsecurity: boolean }[]>`
      select relname, relrowsecurity from pg_class
      where relname in ('schools', 'school_notes', 'users', 'groups', 'user_groups',
        'group_permissions', 'sessions', 'account_links', 'audit_log',
        'school_profiles', 'academic_sessions', 'terms', 'classes', 'class_arms', 'subjects',
        'grade_bands', 'rubric_levels', 'notification_settings', 'families', 'guardians',
        'pupils', 'pupil_subjects', 'staff', 'arm_class_teachers', 'subject_teachers',
        'applications', 'calendar_events', 'open_days', 'attendance_marks', 'class_registers',
        'attendance_corrections', 'report_schemes', 'term_schemes', 'subject_results', 'result_sheets',
        'class_approvals', 'pupil_comments', 'result_history', 'report_layouts', 'fee_items', 'invoices',
        'invoice_lines', 'payments', 'instalment_plans', 'fee_block_overrides', 'messages', 'broadcasts',
        'messaging_channels', 'result_links', 'result_link_events', 'vehicles', 'bus_crew', 'transport_zones', 'routes',
        'route_stops', 'transport_assignments', 'transport_changes', 'mock_results', 'promotion_rules',
        'promotion_steps', 'promotion_runs', 'promotion_pupils', 'promotion_arm_reviews', 'import_batches',
        'history_results', 'id_cards', 'signatures', 'pay_records', 'payroll_runs', 'payroll_lines', 'support_grants', 'support_views') order by relname`;
    expect(rows).toHaveLength(72);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
  });

  it("keep password hashes out of the app's reach: RLS on and no grant on user_passwords", async () => {
    const [row] = await testDb.sql<{ relrowsecurity: boolean }[]>`select relrowsecurity from pg_class where relname = 'user_passwords'`;
    expect(row.relrowsecurity).toBe(true);
    const grants = await testDb.sql`
      select privilege_type from information_schema.role_table_grants
      where grantee = 'edupilot_app' and table_name = 'user_passwords'`;
    expect(grants).toHaveLength(0);
  });

  it("turn on row-level security, with no grant, for the central operations tables (S17)", async () => {
    const rows = await testDb.sql<{ relname: string; relrowsecurity: boolean }[]>`
      select relname, relrowsecurity from pg_class where relname in ('rate_limit_hits', 'app_errors', 'job_runs')`;
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
    const grants = await testDb.sql`
      select table_name from information_schema.role_table_grants
      where grantee = 'edupilot_app' and table_name in ('rate_limit_hits', 'app_errors', 'job_runs')`;
    expect(grants).toHaveLength(0);
  });

  it("turn on row-level security, with no grant, for the central practice tables (S15, S16)", async () => {
    const rows = await testDb.sql<{ relname: string; relrowsecurity: boolean }[]>`
      select relname, relrowsecurity from pg_class where relname like 'practice_%' and relkind = 'r'`;
    expect(rows).toHaveLength(15);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
    const grants = await testDb.sql`
      select table_name from information_schema.role_table_grants
      where grantee = 'edupilot_app' and table_name like 'practice_%'`;
    expect(grants).toHaveLength(0);
  });

  it("turn on row-level security, with no grant, for the Platform Console tables", async () => {
    const rows = await testDb.sql<{ relname: string; relrowsecurity: boolean }[]>`
      select relname, relrowsecurity from pg_class where relname like 'platform_%' and relkind = 'r'`;
    expect(rows).toHaveLength(14);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
    const grants = await testDb.sql`
      select table_name from information_schema.role_table_grants
      where grantee = 'edupilot_app' and table_name like 'platform_%'`;
    expect(grants).toHaveLength(0);
  });

  it("make the platform audit read-only (S25): no update or delete, the owner included", async () => {
    const [trigger] = await testDb.sql`select tgname from pg_trigger where tgname = 'platform_audit_read_only'`;
    expect(trigger).toBeTruthy();
  });

  it("are safe to run twice", async () => {
    await expect(migrate(testDb.db, { migrationsFolder: "drizzle" })).resolves.not.toThrow();
  });
});
