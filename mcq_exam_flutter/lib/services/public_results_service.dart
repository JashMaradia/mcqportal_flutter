import 'api_client.dart';

/// Mirrors the /api/public/results endpoints used by PublicResults.tsx
/// and the "View Results" flow on StudentDashboard.tsx.
class PublicResultsService {
  PublicResultsService._();
  static final PublicResultsService instance = PublicResultsService._();

  Future<List<Map<String, dynamic>>> search(String enrollmentNumber) async {
    final data = await ApiClient.instance.post(
      '/api/public/results',
      body: {'enrollment_number': enrollmentNumber},
      auth: false,
    );
    final list = (data['data'] as List?) ?? [];
    return list.map((e) => Map<String, dynamic>.from(e)).toList();
  }

  Future<Map<String, dynamic>> details(String attemptId, String enrollmentNumber) async {
    return ApiClient.instance.post(
      '/api/public/results/$attemptId',
      body: {'enrollment_number': enrollmentNumber},
      auth: false,
    );
  }
}
