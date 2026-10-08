import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';

/// Port of the MaintenanceSettings component in AdminDashboard.tsx.
class MaintenanceTab extends StatefulWidget {
  const MaintenanceTab({super.key});

  @override
  State<MaintenanceTab> createState() => _MaintenanceTabState();
}

class _MaintenanceTabState extends State<MaintenanceTab> {
  bool _enabled = false;
  final _messageCtrl = TextEditingController(text: 'System is under maintenance. Please check back shortly.');
  bool _loading = true;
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
      _enabled = data['maintenanceMode'] == true;
      if (data['maintenanceMessage'] != null) _messageCtrl.text = data['maintenanceMessage'].toString();
    } catch (_) {}
    if (mounted) setState(() => _loading = false);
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
    if (_loading) return const SkeletonList(count: 2, itemHeight: 120);
    final theme = Theme.of(context);
    final canToggle = PermissionsService.instance.has(Permissions.systemToggleMaintenance);

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
      children: [
        if (_enabled) ...[
          const WarningBanner(
            title: 'Maintenance mode is ON',
            message: 'Students cannot access the platform until you turn it off.',
          ),
          const SizedBox(height: 12),
        ],
        AppCard(
          padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
          child: SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: _enabled,
            onChanged: canToggle ? (v) => setState(() => _enabled = v) : null,
            activeThumbColor: theme.colorScheme.error,
            title: const Text('Maintenance mode', style: TextStyle(fontWeight: FontWeight.w700)),
            subtitle: const Text('Blocks all student access and shows the message below.'),
          ),
        ),
        const SizedBox(height: 12),
        AppCard(
          child: TextField(
            controller: _messageCtrl,
            enabled: canToggle,
            minLines: 3,
            maxLines: 6,
            decoration: const InputDecoration(
              labelText: 'Message shown to users',
              alignLabelWithHint: true,
              prefixIcon: Padding(padding: EdgeInsets.only(bottom: 48), child: Icon(Icons.campaign_outlined)),
            ),
          ),
        ),
        const SizedBox(height: 20),
        if (canToggle)
          FilledButton.icon(
            onPressed: _saving ? null : _save,
            icon: _saving
                ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                : const Icon(Icons.save_outlined),
            label: const Text('Save Settings'),
          ),
      ],
    );
  }
}
