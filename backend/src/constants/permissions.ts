export const PERMISSIONS = {
  // Student
  STUDENT_VIEW: 'student:view',
  STUDENT_CREATE: 'student:create',
  STUDENT_DELETE: 'student:delete',
  STUDENT_BULK_DELETE: 'student:bulk_delete',
  STUDENT_VIEW_BLOCKED: 'student:view_blocked',
  STUDENT_BLOCK: 'student:block',
  STUDENT_UNBLOCK: 'student:unblock',

  // Exam
  EXAM_VIEW: 'exam:view',
  EXAM_CREATE: 'exam:create',
  EXAM_VIEW_DETAILS: 'exam:view_details',
  EXAM_UPDATE_STATUS: 'exam:update_status',
  EXAM_DELETE: 'exam:delete',
  EXAM_ASSIGN_STUDENTS: 'exam:assign_students',

  // Question
  QUESTION_CREATE: 'question:create',
  QUESTION_DELETE: 'question:delete',

  // Proctoring / live sessions
  PROCTORING_VIEW_CONFIG: 'proctoring:view_config',
  PROCTORING_UPDATE_CONFIG: 'proctoring:update_config',
  PROCTORING_VIEW_SESSION: 'proctoring:view_session',
  PROCTORING_RESTORE_SESSION: 'proctoring:restore_session',

  // Result
  RESULT_VIEW: 'result:view',
  RESULT_VIEW_DETAILS: 'result:view_details',
  RESULT_DELETE: 'result:delete',
  RESULT_BULK_DELETE: 'result:bulk_delete',

  // Admin management
  ADMIN_VIEW: 'admin:view',
  ADMIN_CREATE: 'admin:create',
  ADMIN_RESET_PASSWORD: 'admin:reset_password',
  ADMIN_DELETE: 'admin:delete',

  // Role management
  ROLE_VIEW: 'role:view',
  ROLE_CREATE: 'role:create',
  ROLE_UPDATE: 'role:update',
  ROLE_DELETE: 'role:delete',

  // Department
  DEPARTMENT_VIEW: 'department:view',
  DEPARTMENT_TOGGLE: 'department:toggle',
  DEPARTMENT_UPDATE_SCHEDULE: 'department:update_schedule',

  // System
  SYSTEM_VIEW_METRICS: 'system:view_metrics',
  SYSTEM_VIEW_MAINTENANCE: 'system:view_maintenance',
  SYSTEM_TOGGLE_MAINTENANCE: 'system:toggle_maintenance',
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];
