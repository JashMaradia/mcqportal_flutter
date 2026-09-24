import 'package:flutter/foundation.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import '../config/app_config.dart';
import 'api_client.dart';
import 'auth_service.dart';

/// Port of src/hooks/usePermissions.ts: fetches the signed-in admin's
/// permission list and keeps it live via the 'permissions_updated' socket
/// event. Kept as a singleton (mirroring the module-level `cachedPermissions`
/// in the original) so every tab/page shares one source of truth.
class PermissionsService extends ChangeNotifier {
  PermissionsService._();
  static final PermissionsService instance = PermissionsService._();

  List<String> permissions = [];
  bool loading = true;
  io.Socket? _socket;

  bool has(String permission) => permissions.contains(permission);

  Future<void> load() async {
    try {
      final data = await ApiClient.instance.get('/api/admin/me/permissions');
      final list = (data['data'] as List?) ?? [];
      permissions = list.map((e) => e.toString()).toList();
    } catch (_) {
      // Keep whatever was cached before.
    }
    loading = false;
    notifyListeners();
    _connectSocket();
  }

  void _connectSocket() {
    if (!AppConfig.isConfigured) return;
    _socket?.dispose();
    AuthService.instance.getToken().then((token) {
      _socket = io.io(
        AppConfig.baseUrl,
        io.OptionBuilder()
            .setPath('/socket.io')
            .setTransports(['websocket'])
            .setAuth({'token': token})
            .setExtraHeaders({'ngrok-skip-browser-warning': 'true'})
            .disableAutoConnect()
            .build(),
      );
      _socket!.on('permissions_updated', (data) {
        if (data is List) {
          permissions = data.map((e) => e.toString()).toList();
          notifyListeners();
        }
      });
      _socket!.connect();
    });
  }

  void clear() {
    permissions = [];
    loading = true;
    _socket?.dispose();
    _socket = null;
  }
}
