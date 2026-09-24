import 'api_client.dart';

/// All /api/admin/* and /api/proctoring/admin/* calls used by
/// AdminDashboard.tsx, ExamBuilder.tsx and LiveTracking.tsx.
class AdminService {
  AdminService._();
  static final AdminService instance = AdminService._();

  final _api = ApiClient.instance;

  Future<List<Map<String, dynamic>>> _list(String path, {Map<String, String>? query}) async {
    final data = await _api.get(path, query: query);
    final list = (data['data'] as List?) ?? [];
    return list.map((e) => Map<String, dynamic>.from(e)).toList();
  }

  // ---- Exams ----
  Future<List<Map<String, dynamic>>> fetchExams() => _list('/api/admin/exams');

  Future<Map<String, dynamic>> fetchExamDetails(String examId) => _api.get('/api/admin/exams/$examId');

  Future<void> createExam(Map<String, dynamic> body) => _api.post('/api/admin/exams', body: body);

  Future<void> setExamStatus(String examId, String status, {String? endTime}) => _api.put(
        '/api/admin/exams/$examId/status',
        body: {'status': status, if (endTime != null) 'end_time': endTime},
      );

  Future<void> togglePublishResults(String examId, bool published) =>
      _api.put('/api/admin/exams/$examId/publish-results', body: {'results_published': published});

  Future<void> deleteExam(String examId) => _api.delete('/api/admin/exams/$examId');

  // ---- Questions ----
  Future<Map<String, dynamic>> addQuestion(Map<String, dynamic> body) => _api.post('/api/admin/questions', body: body);

  Future<void> deleteQuestion(String questionId) => _api.delete('/api/admin/questions/$questionId');

  // ---- Students ----
  Future<List<Map<String, dynamic>>> fetchStudents() => _list('/api/admin/students');

  Future<void> addStudent(Map<String, dynamic> body) => _api.post('/api/admin/students', body: body);

  Future<void> deleteStudent(String id) => _api.delete('/api/admin/students/$id');

  Future<void> bulkDeleteStudents(List<String> ids) => _api.delete('/api/admin/students/bulk', body: {'ids': ids});

  // ---- Blocked students ----
  Future<List<Map<String, dynamic>>> fetchBlockedStudents() => _list('/api/admin/blocked-students');

  Future<void> blockStudent(String enrollmentNumber, String reason) => _api.post('/api/admin/blocked-students', body: {
        'enrollment_number': enrollmentNumber,
        'reason': reason,
      });

  Future<void> unblockStudent(String enrollmentNumber) =>
      _api.delete('/api/admin/blocked-students/$enrollmentNumber');

  // ---- Admins & Roles ----
  Future<List<Map<String, dynamic>>> fetchAdmins() => _list('/api/admin/admins');

  Future<List<Map<String, dynamic>>> fetchRoles() => _list('/api/admin/roles');

  Future<void> saveAdmin(Map<String, dynamic> body, {bool isEdit = false}) {
    if (isEdit) return _api.put('/api/admin/admins/${body['id']}', body: body);
    return _api.post('/api/admin/admins', body: body);
  }

  Future<void> deleteAdmin(String id) => _api.delete('/api/admin/admins/$id');

  Future<void> changeAdminPassword(String id, String newPassword) =>
      _api.put('/api/admin/admins/$id/password', body: {'newPassword': newPassword});

  Future<void> saveRole(Map<String, dynamic> body, {String? editingRoleId}) {
    if (editingRoleId != null) return _api.put('/api/admin/roles/$editingRoleId', body: body);
    return _api.post('/api/admin/roles', body: body);
  }

  Future<void> deleteRole(String id) => _api.delete('/api/admin/roles/$id');

  // ---- Results ----
  Future<List<Map<String, dynamic>>> fetchResults() => _list('/api/admin/results');

  Future<void> deleteResult(String id) => _api.delete('/api/admin/results/$id');

  Future<void> bulkDeleteResults(List<String> ids) => _api.delete('/api/admin/results/bulk', body: {'ids': ids});

  // ---- Departments ----
  Future<List<Map<String, dynamic>>> fetchDepartments() => _list('/api/admin/departments');

  Future<Map<String, dynamic>> toggleDepartment(String id, bool targetState, {String? divisionName}) => _api.patch(
        '/api/admin/departments/$id/toggle',
        body: {'targetState': targetState, if (divisionName != null) 'divisionName': divisionName},
      );

  Future<Map<String, dynamic>> saveDepartmentSchedule(String id, Map<String, dynamic> body) =>
      _api.put('/api/admin/departments/$id/schedule', body: body);

  // ---- Maintenance ----
  Future<Map<String, dynamic>> fetchMaintenance() => _api.get('/api/admin/maintenance');

  Future<void> saveMaintenance(bool enabled, String message) =>
      _api.post('/api/admin/maintenance', body: {'enabled': enabled, 'message': message});

  // ---- Proctoring config (per exam) ----
  Future<Map<String, dynamic>> fetchProctoringConfig(String examId) =>
      _api.get('/api/proctoring/admin/config/$examId');

  Future<void> saveProctoringConfig(Map<String, dynamic> body) =>
      _api.post('/api/proctoring/admin/config', body: body);

  Future<Map<String, dynamic>> fetchProctoringSession(String examId, String studentId) =>
      _api.get('/api/proctoring/admin/session/$examId/$studentId');

  Future<void> restoreProctoringSession(String sessionId) =>
      _api.post('/api/proctoring/admin/restore/$sessionId');

  // ---- Live tracking ----
  Future<List<Map<String, dynamic>>> fetchExamStats(String examId) => _list('/api/exam/$examId/stats');

  Future<void> deleteExamStat(String examId, {String? studentId}) =>
      _api.delete('/api/exam/$examId/stats', query: studentId != null ? {'studentId': studentId} : null);
}
