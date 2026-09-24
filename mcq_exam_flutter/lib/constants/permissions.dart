/// Direct port of src/constants/permissions.ts.
class Permissions {
  Permissions._();

  static const studentView = 'student:view';
  static const studentCreate = 'student:create';
  static const studentDelete = 'student:delete';
  static const studentBulkDelete = 'student:bulk_delete';
  static const studentViewBlocked = 'student:view_blocked';
  static const studentBlock = 'student:block';
  static const studentUnblock = 'student:unblock';

  static const examView = 'exam:view';
  static const examCreate = 'exam:create';
  static const examViewDetails = 'exam:view_details';
  static const examUpdateStatus = 'exam:update_status';
  static const examDelete = 'exam:delete';
  static const examAssignStudents = 'exam:assign_students';

  static const questionCreate = 'question:create';
  static const questionDelete = 'question:delete';

  static const proctoringViewConfig = 'proctoring:view_config';
  static const proctoringUpdateConfig = 'proctoring:update_config';
  static const proctoringViewSession = 'proctoring:view_session';
  static const proctoringRestoreSession = 'proctoring:restore_session';

  static const resultView = 'result:view';
  static const resultViewDetails = 'result:view_details';
  static const resultDelete = 'result:delete';
  static const resultBulkDelete = 'result:bulk_delete';

  static const adminView = 'admin:view';
  static const adminCreate = 'admin:create';
  static const adminResetPassword = 'admin:reset_password';
  static const adminDelete = 'admin:delete';

  static const roleView = 'role:view';
  static const roleCreate = 'role:create';
  static const roleUpdate = 'role:update';
  static const roleDelete = 'role:delete';

  static const departmentView = 'department:view';
  static const departmentToggle = 'department:toggle';
  static const departmentUpdateSchedule = 'department:update_schedule';

  static const systemViewMetrics = 'system:view_metrics';
  static const systemViewMaintenance = 'system:view_maintenance';
  static const systemToggleMaintenance = 'system:toggle_maintenance';

  /// Same list used by the Role editor's permission checkboxes in AdminDashboard.tsx.
  static const all = [
    studentView, studentCreate, studentDelete, studentBulkDelete, studentViewBlocked, studentBlock, studentUnblock,
    examView, examCreate, examViewDetails, examUpdateStatus, examDelete, examAssignStudents,
    questionCreate, questionDelete,
    resultView, resultViewDetails, resultDelete, resultBulkDelete,
    adminView, adminCreate, adminResetPassword, adminDelete,
    roleView, roleCreate, roleUpdate, roleDelete,
    departmentView, departmentToggle, departmentUpdateSchedule,
    systemViewMetrics, systemViewMaintenance, systemToggleMaintenance,
  ];
}
