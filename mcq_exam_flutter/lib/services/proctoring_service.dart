import 'api_client.dart';

/// Mirrors src/routes/proctoring.ts's student-facing endpoints, called from
/// useProctoringGate.ts and ProctoringLayer.tsx in the original app.
class ProctoringService {
  ProctoringService._();
  static final ProctoringService instance = ProctoringService._();

  final _api = ApiClient.instance;

  /// Returns (proctored, config)
  Future<(bool, Map<String, dynamic>)> status(String examId, String enrollment) async {
    try {
      final data = await _api.get('/api/proctoring/status/$examId', query: {'enrollment': enrollment});
      final config = Map<String, dynamic>.from(data['config'] ?? {});
      return (data['proctored'] == true, config);
    } catch (_) {
      return (false, <String, dynamic>{'snapshotIntervalSec': 60, 'obstructionThresholdSec': 2});
    }
  }

  Future<void> sessionStart(String examId) async {
    try {
      await _api.post('/api/proctoring/session/start', body: {'examId': examId});
    } catch (_) {}
  }

  Future<void> snapshot(String examId, String imageBase64) async {
    try {
      await _api.post('/api/proctoring/snapshot', body: {'examId': examId, 'imageBase64': imageBase64});
    } catch (_) {}
  }

  Future<void> freeze(String examId) async {
    try {
      await _api.post('/api/proctoring/freeze', body: {'examId': examId});
    } catch (_) {}
  }

  Future<void> resume(String examId) async {
    try {
      await _api.post('/api/proctoring/resume', body: {'examId': examId});
    } catch (_) {}
  }

  /// Returns true if the server confirms the exam was auto-submitted due to the violation.
  Future<bool> violation(String examId, String type, {String? evidenceSnapshot}) async {
    try {
      final data = await _api.post('/api/proctoring/violation', body: {
        'examId': examId,
        'type': type,
        if (evidenceSnapshot != null) 'evidenceSnapshot': evidenceSnapshot,
      });
      return data['success'] == true || data['status'] == 'submitted';
    } catch (_) {
      return true; // Same fail-safe behavior as the web client: treat as submitted.
    }
  }
}
