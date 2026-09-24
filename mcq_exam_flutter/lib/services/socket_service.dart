import 'package:socket_io_client/socket_io_client.dart' as io;
import '../config/app_config.dart';

/// Mirrors the `io({ path: '/socket.io' })` usage in StudentDashboard.tsx,
/// which just listens for a server-pushed 'refresh_student_dashboard' event.
class SocketService {
  io.Socket? _socket;

  void connectStudentDashboard({required void Function() onRefresh}) {
    if (!AppConfig.isConfigured) return;
    disconnect();
    try {
      _socket = io.io(
        AppConfig.baseUrl,
        io.OptionBuilder()
            .setPath('/socket.io')
            .setTransports(['websocket'])
            .setExtraHeaders({'ngrok-skip-browser-warning': 'true'})
            .disableAutoConnect()
            .build(),
      );
      _socket!.onConnect((_) {});
      _socket!.on('refresh_student_dashboard', (_) => onRefresh());
      _socket!.connect();
    } catch (_) {
      // Non-critical: dashboard still polls every 10s as a fallback.
    }
  }

  void disconnect() {
    _socket?.dispose();
    _socket = null;
  }
}
