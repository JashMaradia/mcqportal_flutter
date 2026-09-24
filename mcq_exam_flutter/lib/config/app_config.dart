import 'package:shared_preferences/shared_preferences.dart';

/// Holds the base URL of the existing Node/Express API (server.ts).
///
/// The Flutter app never talks to MongoDB Atlas directly - it calls the same
/// REST endpoints the React app used, so no database credentials ever ship
/// inside the Android app. Point this at wherever `npm run start` /
/// your deployed server.ts is reachable, e.g. https://your-app.onrender.com
/// or a local-network URL like http://192.168.1.20:3000 for development.
class AppConfig {
  AppConfig._();

  static const _prefsKey = 'api_base_url';

  /// Change this default once you know where the backend is deployed so the
  /// app works out of the box without needing the in-app settings screen.
  static const String defaultBaseUrl = '';

  static String _cached = defaultBaseUrl;

  static String get baseUrl => _cached;

  static Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    _cached = prefs.getString(_prefsKey) ?? defaultBaseUrl;
  }

  static Future<void> setBaseUrl(String url) async {
    var cleaned = url.trim();
    if (cleaned.endsWith('/')) {
      cleaned = cleaned.substring(0, cleaned.length - 1);
    }
    _cached = cleaned;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefsKey, cleaned);
  }

  static bool get isConfigured => _cached.trim().isNotEmpty;
}
