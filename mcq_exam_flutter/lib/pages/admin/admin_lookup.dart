/// Resolve display names on result rows the same way AdminDashboard.tsx's
/// getStudentName / getExamTitle did (prefer fields on the row, then fall
/// back to the loaded students / exams lists).
String resultStudentName(Map<String, dynamic> r, List<Map<String, dynamic>> students) {
  final direct = r['studentName'] ?? r['student_name'];
  if (direct != null && direct != 'Unknown') return direct.toString();
  for (final s in students) {
    final sid = (s['id'] ?? s['_id'])?.toString();
    if ((sid != null && (sid == r['student_id']?.toString() || sid == r['studentId']?.toString())) ||
        (s['enrollment_number'] != null && s['enrollment_number'] == r['enrollment_number'])) {
      return s['name']?.toString() ?? 'Unknown';
    }
  }
  return 'Unknown';
}

String resultExamTitle(Map<String, dynamic> r, List<Map<String, dynamic>> exams) {
  for (final key in const ['examTitle', 'exam_title', 'examName', 'title']) {
    final v = r[key]?.toString();
    if (v != null && v.isNotEmpty && v != 'Unknown' && !v.startsWith('Exam #')) return v;
  }
  final target = (r['exam_id'] ?? r['examId'])?.toString();
  if (target != null) {
    for (final e in exams) {
      if ((e['id'] ?? e['_id'])?.toString() == target) return e['title']?.toString() ?? 'Unknown Exam';
    }
  }
  return 'Unknown Exam';
}

String resultExamId(Map<String, dynamic> r) => (r['exam_id'] ?? r['examId'] ?? '').toString();

String idOf(Map<String, dynamic> m) => (m['id'] ?? m['_id'] ?? '').toString();
