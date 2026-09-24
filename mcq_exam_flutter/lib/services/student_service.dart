import '../models/exam.dart';
import '../models/attempt_session.dart';
import 'api_client.dart';

/// Mirrors the /api/status, /api/student/*, and /api/exam/:id/enter|submit
/// calls made from StudentDashboard.tsx and ExamRoom.tsx.
class StudentService {
  StudentService._();
  static final StudentService instance = StudentService._();

  final _api = ApiClient.instance;

  Future<Map<String, dynamic>> fetchStatus() async {
    return _api.get('/api/status', auth: false);
  }

  Future<List<StudentExam>> fetchExams() async {
    final data = await _api.get('/api/student/exams');
    final list = (data['data'] as List?) ?? [];
    return list.map((e) => StudentExam(Map<String, dynamic>.from(e))).toList();
  }

  Future<StudentExam> fetchExam(String examId) async {
    final data = await _api.get('/api/student/exams/$examId');
    return StudentExam(data);
  }

  Future<void> enterExam(String examId) async {
    try {
      await _api.post('/api/exam/$examId/enter');
    } catch (_) {
      // Best-effort like the original: fetch(...).catch(() => {})
    }
  }

  Future<void> submitExamEnterFlag(String examId) async {
    try {
      await _api.post('/api/exam/$examId/submit');
    } catch (_) {}
  }

  Future<AttemptSession> startExam(String examId) async {
    final data = await _api.post('/api/student/exams/$examId/start', retries: 3);
    return AttemptSession.fromJson(data);
  }

  Future<void> saveAnswer(String attemptId, String questionId, String selectedOption) async {
    await _api.post('/api/student/attempts/$attemptId/responses', body: {
      'question_id': questionId,
      'selected_option': selectedOption,
    });
  }

  /// Returns (count, autoSubmitted)
  Future<(int, bool)> logViolation(String attemptId, String type) async {
    final data = await _api.post('/api/student/attempts/$attemptId/violation', body: {'type': type}, retries: 2);
    return ((data['count'] as num?)?.toInt() ?? 0, data['auto_submitted'] == true);
  }

  Future<void> submitExam(String attemptId, Map<String, String> answers, {bool isAuto = false}) async {
    await _api.post(
      '/api/student/attempts/$attemptId/submit',
      body: {'answers': answers, 'is_auto_submit': isAuto},
      retries: 5,
    );
  }

  Future<Map<String, dynamic>> updateProfile({
    required String name,
    required String department,
    required String division,
  }) async {
    return _api.put('/api/student/profile', body: {
      'name': name,
      'department': department,
      'division': division,
    });
  }
}
