import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/user.dart';

/// Mirrors src/utils.ts's setAuthToken/getAuthToken/setAuthUser/getAuthUser,
/// but backed by SharedPreferences instead of localStorage.
///
/// "Remember me" off keeps the session in memory only, so it ends when the
/// app process is killed.
class AuthService {
  AuthService._();
  static final AuthService instance = AuthService._();

  static const _tokenKey = 'token';
  static const _userKey = 'user';

  String? _cachedToken;
  AppUser? _cachedUser;
  bool _persist = true;

  Future<String?> getToken() async {
    if (_cachedToken != null) return _cachedToken;
    final prefs = await SharedPreferences.getInstance();
    _cachedToken = prefs.getString(_tokenKey);
    return _cachedToken;
  }

  Future<AppUser?> getUser() async {
    if (_cachedUser != null) return _cachedUser;
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_userKey);
    if (raw == null) return null;
    try {
      _cachedUser = AppUser.fromJson(Map<String, dynamic>.from(jsonDecode(raw)));
    } catch (_) {
      _cachedUser = null;
    }
    return _cachedUser;
  }

  Future<void> setSession(String token, Map<String, dynamic> userJson, {bool remember = true}) async {
    _persist = remember;
    _cachedToken = token;
    _cachedUser = AppUser.fromJson(userJson);
    final prefs = await SharedPreferences.getInstance();
    if (remember) {
      await prefs.setString(_tokenKey, token);
      await prefs.setString(_userKey, jsonEncode(userJson));
    } else {
      await prefs.remove(_tokenKey);
      await prefs.remove(_userKey);
    }
  }

  Future<void> setUser(Map<String, dynamic> userJson) async {
    _cachedUser = AppUser.fromJson(userJson);
    if (!_persist) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_userKey, jsonEncode(userJson));
  }

  Future<void> clear() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
    await prefs.remove(_userKey);
    _cachedToken = null;
    _cachedUser = null;
    _persist = true;
  }

  Future<bool> isLoggedIn() async => (await getToken()) != null;
}
