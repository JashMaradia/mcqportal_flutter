/// Thin wrapper around the raw exam JSON returned by `/api/student/exams`
/// and `/api/student/exams/:id`. Kept loosely typed (like the original
/// React code, which just used `any`) since the backend schema is free-form.
class StudentExam {
  final Map<String, dynamic> raw;

  StudentExam(this.raw);

  String get id => (raw['id'] ?? raw['_id'] ?? '').toString();
  String get title => (raw['title'] ?? '').toString();
  String get subject => (raw['subject'] ?? '').toString();
  String get description => (raw['description'] ?? '').toString();
  int get durationMinutes => (raw['duration_minutes'] as num?)?.toInt() ?? 60;
  num get negativeMarkingValue => (raw['negative_marking_value'] as num?) ?? 0;
  String get status => (raw['status'] ?? 'scheduled').toString();
  DateTime? get startTime => _parseDate(raw['start_time']);
  DateTime? get endTime => _parseDate(raw['end_time']);
  String? get attemptStatus => raw['attempt_status']?.toString();
  String? get attemptId => raw['attempt_id']?.toString();
  bool get resultsPublished => raw['results_published'] == true;
  bool get departmentActive => raw['department_active'] != false;
  String? get departmentMessage => raw['department_message']?.toString();

  bool get isSubmitted => attemptStatus == 'submitted' || attemptStatus == 'auto_submitted';
  bool get isAdminStarted => status == 'active';

  static DateTime? _parseDate(dynamic v) {
    if (v == null) return null;
    return DateTime.tryParse(v.toString());
  }
}
