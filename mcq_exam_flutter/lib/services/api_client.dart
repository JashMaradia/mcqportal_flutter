import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import 'auth_service.dart';

class ApiException implements Exception {
  final String message;
  final int? statusCode;
  final Map<String, dynamic>? body;
  ApiException(this.message, {this.statusCode, this.body});
  @override
  String toString() => message;
}

/// Thin wrapper around http calls to the existing Express server (server.ts).
/// Mirrors the `fetch(...)` calls in the original React code, including
/// attaching the JWT as `Authorization: Bearer <token>` the same way.
class ApiClient {
  ApiClient._();
  static final ApiClient instance = ApiClient._();

  /// Long enough for a sleeping Render free-tier server to wake up, short
  /// enough that an unreachable host never leaves a spinner running forever.
  static const defaultTimeout = Duration(seconds: 60);

  Future<http.Response> _send(Future<http.Response> request, Duration? timeout) {
    return request.timeout(timeout ?? defaultTimeout).catchError(
          (Object _) => throw ApiException('The server took too long to respond. Check your connection and try again.'),
          test: (e) => e is TimeoutException,
        );
  }

  Uri _uri(String path, [Map<String, String>? query]) {
    return Uri.parse('${AppConfig.baseUrl}$path').replace(queryParameters: query);
  }

  Future<Map<String, String>> _headers({bool auth = true, bool json = true}) async {
    final headers = <String, String>{
      // Harmless against a real server; needed so ngrok's free-tier
      // browser-warning interstitial doesn't intercept API requests
      // during local tunnel testing.
      'ngrok-skip-browser-warning': 'true',
    };
    if (json) headers['Content-Type'] = 'application/json';
    if (auth) {
      final token = await AuthService.instance.getToken();
      if (token != null) headers['Authorization'] = 'Bearer $token';
    }
    return headers;
  }

  Map<String, dynamic> _decode(http.Response res) {
    if (res.body.isEmpty) return {};
    try {
      final decoded = jsonDecode(res.body);
      if (decoded is Map<String, dynamic>) return decoded;
      return {'data': decoded};
    } catch (_) {
      return {};
    }
  }

  Future<Map<String, dynamic>> get(String path, {Map<String, String>? query, bool auth = true, int retries = 1, Duration? timeout}) async {
    return _withRetry(retries, () async {
      final res = await _send(http.get(_uri(path, query), headers: await _headers(auth: auth, json: false)), timeout);
      return _handle(res);
    });
  }

  Future<Map<String, dynamic>> post(String path, {Map<String, dynamic>? body, bool auth = true, int retries = 1}) async {
    return _withRetry(retries, () async {
      final res = await _send(
        http.post(_uri(path), headers: await _headers(auth: auth), body: jsonEncode(body ?? {})),
        null,
      );
      return _handle(res);
    });
  }

  Future<Map<String, dynamic>> put(String path, {Map<String, dynamic>? body, bool auth = true}) async {
    final res = await _send(http.put(_uri(path), headers: await _headers(auth: auth), body: jsonEncode(body ?? {})), null);
    return _handle(res);
  }

  Future<Map<String, dynamic>> delete(String path, {Map<String, String>? query, Map<String, dynamic>? body, bool auth = true}) async {
    final res = await _send(
      http.delete(
        _uri(path, query),
        headers: await _headers(auth: auth, json: body != null),
        body: body != null ? jsonEncode(body) : null,
      ),
      null,
    );
    return _handle(res);
  }

  Future<Map<String, dynamic>> patch(String path, {Map<String, dynamic>? body, bool auth = true}) async {
    final res = await _send(http.patch(_uri(path), headers: await _headers(auth: auth), body: jsonEncode(body ?? {})), null);
    return _handle(res);
  }

  Map<String, dynamic> _handle(http.Response res) {
    final data = _decode(res);
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw ApiException(
        (data['error'] ?? data['message'] ?? 'Request failed (${res.statusCode})').toString(),
        statusCode: res.statusCode,
        body: data,
      );
    }
    return data;
  }

  Future<Map<String, dynamic>> _withRetry(int retries, Future<Map<String, dynamic>> Function() fn) async {
    ApiException? lastError;
    for (var i = 0; i < retries; i++) {
      try {
        return await fn();
      } on ApiException catch (e) {
        // Don't retry on a definitive server response (4xx/5xx); only retry
        // on network-level failures, matching fetchWithRetry in ExamRoom.tsx.
        if (e.statusCode != null) rethrow;
        lastError = e;
        if (i < retries - 1) await Future.delayed(const Duration(seconds: 1));
      } catch (e) {
        lastError = ApiException(e.toString());
        if (i < retries - 1) await Future.delayed(const Duration(seconds: 1));
      }
    }
    throw lastError ?? ApiException('Network request failed');
  }
}
