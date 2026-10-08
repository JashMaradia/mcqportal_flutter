import 'api_client.dart';
import 'auth_service.dart';

class MaintenanceException implements Exception {
  final String message;
  MaintenanceException(this.message);
}

/// Mirrors the /api/auth/login call in Login.tsx, including the
/// 503 + maintenance-mode handling.
class LoginService {
  LoginService._();
  static final LoginService instance = LoginService._();

  Future<void> login(String identifier, String password, {bool remember = true}) async {
    try {
      final data = await ApiClient.instance.post(
        '/api/auth/login',
        body: {'identifier': identifier, 'password': password},
        auth: false,
      );
      final token = data['token']?.toString();
      final user = data['user'];
      if (token == null || user == null) {
        throw ApiException('Invalid credentials');
      }
      await AuthService.instance.setSession(token, Map<String, dynamic>.from(user), remember: remember);
    } on ApiException catch (e) {
      if (e.statusCode == 503 && e.body?['maintenance'] == true) {
        throw MaintenanceException((e.body?['message'] ?? 'System is under maintenance. Please check back shortly.').toString());
      }
      throw ApiException(e.body?['error']?.toString() ?? 'Invalid credentials');
    }
  }
}
