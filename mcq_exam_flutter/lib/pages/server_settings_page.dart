import 'package:flutter/material.dart';
import '../config/app_config.dart';
import '../theme/app_theme.dart';

/// Not part of the original React app (which always talked to its own
/// origin). Since the Flutter app is a separate binary, it needs to be told
/// where your Express server (server.ts) is reachable - e.g. your Render/
/// Railway/VPS URL, or a local-network URL like http://192.168.1.20:3000
/// while developing locally.
/// The app never stores or uses a MongoDB connection string directly.
class ServerSettingsPage extends StatefulWidget {
  const ServerSettingsPage({super.key});

  @override
  State<ServerSettingsPage> createState() => _ServerSettingsPageState();
}

class _ServerSettingsPageState extends State<ServerSettingsPage> {
  late final TextEditingController _ctrl;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _ctrl = TextEditingController(text: AppConfig.baseUrl);
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    await AppConfig.setBaseUrl(_ctrl.text);
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.slate50,
      appBar: AppBar(title: const Text('Server Settings')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            const Text(
              'Backend URL',
              style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15, color: AppColors.slate800),
            ),
            const SizedBox(height: 6),
            const Text(
              'This app calls your existing Express/Mongoose API (server.ts) '
              'over HTTPS - exactly like the web app did - so it can reach the '
              'same MongoDB Atlas data without ever storing a database '
              'connection string on the phone.',
              style: TextStyle(color: AppColors.slate500, fontSize: 13),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _ctrl,
              keyboardType: TextInputType.url,
              decoration: const InputDecoration(
                hintText: 'https://your-app.onrender.com',
                labelText: 'API base URL',
              ),
            ),
            const SizedBox(height: 8),
            const Text(
              'Local dev tip: on an Android emulator, your PC\'s localhost is '
              'reachable at http://10.0.2.2:<port>. On a real device, use your '
              'PC\'s LAN IP (e.g. http://192.168.1.20:3000) or a tunnel like ngrok.',
              style: TextStyle(color: AppColors.slate400, fontSize: 12),
            ),
            const SizedBox(height: 24),
            ElevatedButton(
              onPressed: _saving ? null : _save,
              child: _saving
                  ? const SizedBox(
                      height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Text('Save'),
            ),
          ],
        ),
      ),
    );
  }
}
