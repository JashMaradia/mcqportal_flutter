/// Wraps the payload returned by `/api/student/exams/:id/start`
/// (and the refresh via the same endpoint): { attempt, questions, responses, exam }
class AttemptSession {
  final Map<String, dynamic> attempt;
  final List<ExamQuestion> questions;
  final Map<String, String> answers; // question_id -> selected option (A/B/C/D)
  final Map<String, dynamic> exam;

  AttemptSession({
    required this.attempt,
    required this.questions,
    required this.answers,
    required this.exam,
  });

  factory AttemptSession.fromJson(Map<String, dynamic> json) {
    final questions = ((json['questions'] as List?) ?? [])
        .map((q) => ExamQuestion.fromJson(Map<String, dynamic>.from(q)))
        .toList();
    final answers = <String, String>{};
    for (final r in (json['responses'] as List? ?? [])) {
      final map = Map<String, dynamic>.from(r);
      final sel = map['selected_option'];
      if (sel != null && sel.toString().isNotEmpty) {
        answers[(map['question_id'] ?? '').toString()] = sel.toString();
      }
    }
    return AttemptSession(
      attempt: Map<String, dynamic>.from(json['attempt'] ?? {}),
      questions: questions,
      answers: answers,
      exam: Map<String, dynamic>.from(json['exam'] ?? {}),
    );
  }

  String get attemptId => (attempt['id'] ?? attempt['_id'] ?? '').toString();
  DateTime? get startedAt => DateTime.tryParse((attempt['started_at'] ?? '').toString());
  int get deadlineExtensionMs => (attempt['deadlineExtensionMs'] as num?)?.toInt() ?? 0;
  int get durationMinutes => (exam['duration_minutes'] as num?)?.toInt() ?? 60;
}

class ExamQuestion {
  final Map<String, dynamic> raw;
  ExamQuestion(this.raw);

  factory ExamQuestion.fromJson(Map<String, dynamic> json) => ExamQuestion(json);

  String get id => (raw['id'] ?? raw['_id'] ?? '').toString();
  String get questionText => (raw['question_text'] ?? '').toString();
  num get marks => (raw['marks'] as num?) ?? 0;
  String? optionFor(String key) => raw['option_${key.toLowerCase()}']?.toString();
}
