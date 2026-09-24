import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';

/// Port of the 'roles' tab in AdminDashboard.tsx.
class RolesTab extends StatelessWidget {
  final List<Map<String, dynamic>> roles;
  final Future<void> Function() onChanged;
  const RolesTab({super.key, required this.roles, required this.onChanged});

  Future<void> _addOrEdit(BuildContext context, {Map<String, dynamic>? existing}) async {
    final result = await showDialog<Map<String, dynamic>>(context: context, builder: (_) => _RoleFormDialog(existing: existing));
    if (result == null) return;
    try {
      final id = existing != null ? (existing['id'] ?? existing['_id']).toString() : null;
      await AdminService.instance.saveRole(result, editingRoleId: id);
      await onChanged();
    } catch (_) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to save role')));
    }
  }

  Future<void> _delete(BuildContext context, String id) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Delete Role'),
        content: const Text('Delete this role? This cannot be undone.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancel')),
          ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose600), onPressed: () => Navigator.of(context).pop(true), child: const Text('Delete')),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await AdminService.instance.deleteRole(id);
      await onChanged();
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final perms = PermissionsService.instance;
    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: perms.has(Permissions.roleCreate)
          ? FloatingActionButton.extended(onPressed: () => _addOrEdit(context), icon: const Icon(Icons.add), label: const Text('Add Role'))
          : null,
      body: roles.isEmpty
          ? const Center(child: Text('No roles found.', style: TextStyle(color: AppColors.slate500)))
          : ListView.builder(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 96),
              itemCount: roles.length,
              itemBuilder: (context, i) {
                final role = roles[i];
                final id = (role['id'] ?? role['_id']).toString();
                final isSuper = role['name'] == 'SuperAdmin';
                final permsList = (role['permissions'] as List?)?.map((e) => e.toString()).toList() ?? [];
                return Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.slate200)),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(children: [
                        Expanded(child: Text(role['name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15))),
                        if (perms.has(Permissions.roleUpdate))
                          IconButton(icon: const Icon(Icons.edit_outlined, size: 18), onPressed: () => _addOrEdit(context, existing: role)),
                        if (!isSuper && perms.has(Permissions.roleDelete))
                          IconButton(icon: const Icon(Icons.delete_outline, size: 18, color: AppColors.rose500), onPressed: () => _delete(context, id)),
                      ]),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: isSuper
                            ? [const Chip(label: Text('All Permissions (Full Access)'))]
                            : permsList.isEmpty
                                ? [const Text('No permissions assigned', style: TextStyle(color: AppColors.slate400, fontStyle: FontStyle.italic))]
                                : permsList.map((p) => Chip(label: Text(p, style: const TextStyle(fontSize: 11)), visualDensity: VisualDensity.compact)).toList(),
                      ),
                    ],
                  ),
                );
              },
            ),
    );
  }
}

class _RoleFormDialog extends StatefulWidget {
  final Map<String, dynamic>? existing;
  const _RoleFormDialog({this.existing});

  @override
  State<_RoleFormDialog> createState() => _RoleFormDialogState();
}

class _RoleFormDialogState extends State<_RoleFormDialog> {
  late final _name = TextEditingController(text: widget.existing?['name']?.toString() ?? '');
  late final Set<String> _selected = ((widget.existing?['permissions'] as List?)?.map((e) => e.toString()) ?? const []).toSet();

  @override
  Widget build(BuildContext context) {
    return Dialog(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 480, maxHeight: 640),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(widget.existing != null ? 'Edit Role' : 'Create Role', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold)),
            ),
            const Divider(height: 1),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  TextField(controller: _name, decoration: const InputDecoration(labelText: 'Role Name', hintText: 'e.g. Sub-Admin')),
                  const SizedBox(height: 12),
                  const Text('Permissions', style: TextStyle(fontWeight: FontWeight.w600)),
                  ...Permissions.all.map((p) => CheckboxListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        controlAffinity: ListTileControlAffinity.leading,
                        value: _selected.contains(p),
                        title: Text(p, style: const TextStyle(fontSize: 13)),
                        onChanged: (v) => setState(() => v == true ? _selected.add(p) : _selected.remove(p)),
                      )),
                ],
              ),
            ),
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Row(children: [
                Expanded(child: TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel'))),
                const SizedBox(width: 8),
                Expanded(
                  child: ElevatedButton(
                    onPressed: () {
                      if (_name.text.trim().isEmpty) return;
                      Navigator.of(context).pop({'name': _name.text.trim(), 'permissions': _selected.toList()});
                    },
                    child: Text(widget.existing != null ? 'Save Changes' : 'Create Role'),
                  ),
                ),
              ]),
            ),
          ],
        ),
      ),
    );
  }
}
