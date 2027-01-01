export const ALL_PERMISSIONS = [
  'admin',
  'reset_activity',
  'view_audit_logs',
  'manage_apikeys',
  'manage_features',
  'workspace_customisation',

  'view_wall',
  'post_on_wall',
  'post_wall_comments',
  'add_wall_photos',
  'delete_wall_posts',
  'edit_sticky_post',

  'sessions_shift_see',
  'sessions_shift_assign',
  'sessions_shift_claim',
  'sessions_shift_host',
  'sessions_shift_unscheduled',
  'sessions_shift_scheduled',
  'sessions_shift_manage',
  'sessions_shift_notes',
  'sessions_shift_cancel',

  'sessions_training_see',
  'sessions_training_assign',
  'sessions_training_claim',
  'sessions_training_host',
  'sessions_training_unscheduled',
  'sessions_training_scheduled',
  'sessions_training_manage',
  'sessions_training_notes',
  'sessions_training_cancel',

  'sessions_event_see',
  'sessions_event_assign',
  'sessions_event_claim',
  'sessions_event_host',
  'sessions_event_unscheduled',
  'sessions_event_scheduled',
  'sessions_event_manage',
  'sessions_event_notes',
  'sessions_event_cancel',

  'sessions_other_see',
  'sessions_other_assign',
  'sessions_other_claim',
  'sessions_other_host',
  'sessions_other_unscheduled',
  'sessions_other_scheduled',
  'sessions_other_manage',
  'sessions_other_notes',
  'sessions_other_cancel',

  'view_members',
  'use_views',
  'create_views',
  'edit_views',
  'delete_views',

  'create_docs',
  'edit_docs',
  'delete_docs',

  'create_policies',
  'edit_policies',
  'delete_policies',
  'manage_policies',
  'acknowledge_policies',
  'assign_policies',
  'view_compliance',

  'create_notices',
  'approve_notices',
  'manage_notices',
  'record_notices',

  'submit_resignation',
  'approve_resignations',
  'manage_resignations',

  'create_quotas',
  'delete_quotas',
  'view_quotas',
  'manage_quotas',
  'review_quota_requests',

  'view_member_profiles',
  'edit_member_details',
  'manage_members',
  'assign_department_members',
  'view_entire_groups_activity',
  'manage_activity',
  'activity_adjustments',
  'rank_users',
  'recommend_promotions',
  'manage_recommendations',
  'suspend_users',

  'view_logbook',
  'logbook_redact',
  'logbook_delete',
  'logbook_note',
  'logbook_warning',
  'logbook_promotion',
  'logbook_demotion',
  'logbook_termination',
  'logbook_admin',

  'create_entitlements',
  'manage_entitlements',
  'create_inactivity_notices',
  'manage_inactivity_notices',

  'view_staff_config',
  'create_staff_config',
  'edit_staff_config',
  'manage_sessions',

  'create_alliances',
  'delete_alliances',
  'represent_alliance',
  'manage_alliances',
  'edit_alliance_details',
  'add_alliance_notes',
  'edit_alliance_notes',
  'delete_alliance_notes',
  'add_alliance_visits',
  'edit_alliance_visits',
  'delete_alliance_visits',

  'use_mail',

  'moderate_user_documents',
  'moderate_documents',
  'post_on_behalf',

  'applications.view',
  'applications.review',
  'applications.manage',

  'leaderboard_view',
  'leaderboard_manage',
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

export const ALL_PERMISSIONS_SET: ReadonlySet<string> = new Set<string>(ALL_PERMISSIONS);

export function findUnknownPermissions(permissions: readonly string[]): string[] {
  return permissions.filter((permission) => !ALL_PERMISSIONS_SET.has(permission));
}
