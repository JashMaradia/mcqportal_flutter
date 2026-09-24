import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';

/// Port of the MaintenanceSettings component in AdminDashboard.tsx.
class MaintenanceTab extends StatefulWidget {
  const MaintenanceTab({super.key});

  @override
  State<MaintenanceTab> createState() => _MaintenanceTabState();
}

class _MaintenanceTabState extends State<MaintenanceTab> {
  bool _enabled = false;
  final _messageCtrl = TextEditingController(text: 'System is under maintenance. Please check back shortly.');
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _messageCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final data = await AdminService.instance.fetchMaintenance();
      if (data['maintenanceMode'] == true) _enabled = true;
      if (data['maintenanceMessage'] != null) _messageCtrl.text = data['maintenanceMessage'].toString();
      if (mounted) setState(() {});
    } catch (_) {}
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await AdminService.instance.saveMaintenance(_enabled, _messageCtrl.text);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Maintenance settings saved')));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to save settings')));
    }
    if (mounted) setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) {
    final canToggle = PermissionsService.instance.has(Permissions.systemToggleMaintenance);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_enabled)
          Container(
            margin: const EdgeInsets.only(bottom: 16),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(color: AppColors.rose50, borderRadius: BorderRadius.circular(10)),
            child: const Text(
              'Maintenance Mode is currently ACTIVE. Students cannot access the platform.',
              style: TextStyle(color: AppColors.rose700, fontWeight: FontWeight.w600),
            ),
          ),
        SwitchListTile(
          value: _enabled,
          onChanged: (v) => setState(() => _enabled = v),
          title: const Text('Enable Maintenance Mode', style: TextStyle(fontWeight: FontWeight.bold)),
          subtitle: const Text('Blocks all student access and displays the maintenance message.'),
          activeThumbColor: AppColors.rose500,
        ),
        const SizedBox(height: 16),
        TextField(
          maxLines: 4,
          controller: _messageCtrl,
          decoration: const InputDecoration(labelText: 'Maintenance Message'),
        ),
        const SizedBox(height: 20),
        if (canToggle)
          ElevatedButton.icon(
            onPressed: _saving ? null : _save,
            icon: const Icon(Icons.save),
            label: Text(_saving ? 'Saving...' : 'Save Settings'),
          ),
      ],
    );
  }
}
