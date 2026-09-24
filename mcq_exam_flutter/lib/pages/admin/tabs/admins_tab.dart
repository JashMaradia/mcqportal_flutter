import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';

/// Port of the 'admins' tab in AdminDashboard.tsx.
class AdminsTab extends StatelessWidget {
  final List<Map<String, dynamic>> admins;
  final List<Map<String, dynamic>> roles;
  final Future<void> Function() onChanged;
  const AdminsTab({super.key, required this.admins, required this.roles, required this.onChanged});

  String _roleName(dynamic roleId) {
    final match = roles.firstWhere((r) => (r['id'] ?? r['_id']) == roleId, orElse: () => const {});
    return match['name']?.toString() ?? roleId?.toString() ?? 'Admin';
  }

  Future<void> _addOrEditAdmin(BuildContext context, {Map<String, dynamic>? existing}) async {
    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => _AdminFormDialog(roles: roles, existing: existing),
    );
    if (result == null) return;
    try {
      await AdminService.instance.saveAdmin(result, isEdit: existing != null);
      await onChanged();
    } catch (_) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to save admin')));
    }
  }

  Future<void> _changePassword(BuildContext context, String adminId) async {
    final newPassword = await showDialog<String>(context: context, builder: (_) => const _ChangePasswordDialog());
    if (newPassword == null) return;
    try {
      await AdminService.instance.changeAdminPassword(adminId, newPassword);
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Password updated')));
    } catch (_) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to update password')));
    }
  }

  Future<void> _deleteAdmin(BuildContext context, String id) async {
    try {
      await AdminService.instance.deleteAdmin(id);
      await onChanged();
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final perms = PermissionsService.instance;
    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: perms.has(Permissions.adminCreate)
          ? FloatingActionButton.extended(onPressed: () => _addOrEditAdmin(context), icon: const Icon(Icons.add), label: const Text('Add Admin'))
          : null,
      body: admins.isEmpty
          ? const Center(child: Text('No admins found.', style: TextStyle(color: AppColors.slate500)))
          : ListView.builder(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 96),
              itemCount: admins.length,
              itemBuilder: (context, i) {
                final a = admins[i];
                final id = (a['id'] ?? a['_id']).toString();
                return Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.slate200)),
                  child: ListTile(
                    title: Text(a['name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.bold)),
                    subtitle: Text('${a['email'] ?? ''} • ${_roleName(a['role'])}'),
                    trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                      if (perms.has(Permissions.adminResetPassword))
                        IconButton(icon: const Icon(Icons.key, size: 20), onPressed: () => _changePassword(context, id)),
                      if (perms.has(Permissions.adminDelete))
                        IconButton(icon: const Icon(Icons.delete_outline, size: 20, color: AppColors.rose500), onPressed: () => _deleteAdmin(context, id)),
                    ]),
                  ),
                );
              },
            ),
    );
  }
}

class _AdminFormDialog extends StatefulWidget {
  final List<Map<String, dynamic>> roles;
  final Map<String, dynamic>? existing;
  const _AdminFormDialog({required this.roles, this.existing});

  @override
  State<_AdminFormDialog> createState() => _AdminFormDialogState();
}

class _AdminFormDialogState extends State<_AdminFormDialog> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.existing?['name']?.toString() ?? '');
  late final _email = TextEditingController(text: widget.existing?['email']?.toString() ?? '');
  final _password = TextEditingController();
  late String _role = widget.existing?['role']?.toString() ?? 'admin';

  bool get _isEdit => widget.existing != null;

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: Text(_isEdit ? 'Edit Admin' : 'Add Admin'),
      content: Form(
        key: _formKey,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextFormField(controller: _name, decoration: const InputDecoration(labelText: 'Name'), validator: (v) => v!.isEmpty ? 'Required' : null),
            TextFormField(controller: _email, decoration: const InputDecoration(labelText: 'Email'), validator: (v) => v!.isEmpty ? 'Required' : null),
            DropdownButtonFormField<String>(
              initialValue: _role,
              decoration: const InputDecoration(labelText: 'Role'),
              items: [
                const DropdownMenuItem(value: 'admin', child: Text('Super Admin')),
                ...widget.roles.map((r) => DropdownMenuItem(value: (r['id'] ?? r['_id']).toString(), child: Text(r['name']?.toString() ?? ''))),
              ],
              onChanged: (v) => setState(() => _role = v ?? 'admin'),
            ),
            TextFormField(
              controller: _password,
              obscureText: true,
              decoration: InputDecoration(labelText: 'Password', hintText: _isEdit ? 'Leave blank to keep current' : null),
              validator: (v) => (!_isEdit && (v == null || v.length < 6)) ? 'Minimum 6 characters' : null,
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
        ElevatedButton(
          onPressed: () {
            if (!_formKey.currentState!.validate()) return;
            Navigator.of(context).pop({
              if (_isEdit) 'id': widget.existing!['id'] ?? widget.existing!['_id'],
              'name': _name.text.trim(),
              'email': _email.text.trim(),
              'role': _role,
              'password': _password.text,
            });
          },
          child: Text(_isEdit ? 'Save' : 'Add'),
        ),
      ],
    );
  }
}

class _ChangePasswordDialog extends StatefulWidget {
  const _ChangePasswordDialog();

  @override
  State<_ChangePasswordDialog> createState() => _ChangePasswordDialogState();
}

class _ChangePasswordDialogState extends State<_ChangePasswordDialog> {
  final _password = TextEditingController();

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Change Password'),
      content: TextField(controller: _password, obscureText: true, decoration: const InputDecoration(labelText: 'New Password')),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
        ElevatedButton(
          onPressed: () => _password.text.length >= 6 ? Navigator.of(context).pop(_password.text) : null,
          child: const Text('Update'),
        ),
      ],
    );
  }
}
