/// Base URL of the Express API (server.ts) deployed on Render.
///
/// The app never talks to MongoDB Atlas directly - it calls the same REST
/// endpoints the React app used, so no database credentials ship inside
/// the APK. To point a build at a different server, change this value.
class AppConfig {
  AppConfig._();

  static const String baseUrl = 'https://mcqportal-flutter.onrender.com';
}
