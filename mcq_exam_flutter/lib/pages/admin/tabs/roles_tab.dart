import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';
import '../admin_lookup.dart';

/// Port of the 'roles' tab in AdminDashboard.tsx. Tap a role to edit it,
/// swipe to delete (SuperAdmin is protected).
class RolesTab extends StatefulWidget {
  final List<Map<String, dynamic>> roles;
  final Future<void> Function() onChanged;
  const RolesTab({super.key, required this.roles, required this.onChanged});

  @override
  State<RolesTab> createState() => _RolesTabState();
}

class _RolesTabState extends State<RolesTab> {
  final Set<String> _hidden = {};

  Future<void> _openEditor({Map<String, dynamic>? existing}) async {
    final saved = await showDialog<bool>(context: context, builder: (_) => _RoleFormDialog(existing: existing));
    if (saved != true) return;
    await widget.onChanged();
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(existing != null ? 'Role updated' : 'Role created')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final perms = PermissionsService.instance;
    final visible = widget.roles.where((r) => !_hidden.contains(idOf(r))).toList();

    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: perms.has(Permissions.roleCreate)
          ? FloatingActionButton.extended(onPressed: () => _openEditor(), icon: const Icon(Icons.add), label: const Text('Add Role'))
          : null,
      body: RefreshIndicator(
        onRefresh: widget.onChanged,
        child: visible.isEmpty
            ? ListView(children: const [
                EmptyState(icon: Icons.key_outlined, title: 'No roles yet', hint: 'Create roles with tailored permission sets.'),
              ])
            : ListView.builder(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 96),
                itemCount: visible.length,
                itemBuilder: (context, i) {
                  final role = visible[i];
                  final id = idOf(role);
                  final isSuper = role['name'] == 'SuperAdmin';
                  final permsList = (role['permissions'] as List?)?.map((e) => e.toString()).toList() ?? const <String>[];
                  final refresh = widget.onChanged;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: SwipeToDelete(
                      itemId: id,
                      enabled: !isSuper && perms.has(Permissions.roleDelete),
                      undoMessage: 'Role deleted',
                      onHide: () => setState(() => _hidden.add(id)),
                      onRestore: () {
                        if (mounted) setState(() => _hidden.remove(id));
                      },
                      onCommit: () async {
                        await AdminService.instance.deleteRole(id);
                        await refresh();
                        if (mounted) setState(() => _hidden.remove(id));
                      },
                      child: AppCard(
                        onTap: perms.has(Permissions.roleUpdate) ? () => _openEditor(existing: role) : null,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(children: [
                              Expanded(child: Text(role['name']?.toString() ?? '', style: theme.textTheme.titleMedium)),
                              if (isSuper) const StatusChip('System', tone: Tone.warning, icon: Icons.lock_outline),
                              if (!isSuper) StatusChip('${permsList.length} permissions', tone: Tone.primary),
                            ]),
                            const SizedBox(height: 10),
                            if (isSuper)
                              const StatusChip('All permissions (full access)', tone: Tone.success)
                            else if (permsList.isEmpty)
                              Text('No permissions assigned', style: TextStyle(color: theme.colorScheme.onSurfaceVariant))
                            else
                              Wrap(spacing: 6, runSpacing: 6, children: [
                                for (final p in permsList.take(6)) StatusChip(p),
                                if (permsList.length > 6) StatusChip('+${permsList.length - 6} more', tone: Tone.primary),
                              ]),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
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
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.existing?['name']?.toString() ?? '');
  late final Set<String> _selected = ((widget.existing?['permissions'] as List?)?.map((e) => e.toString()) ?? const []).toSet();

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  /// Groups permissions by their "area:" prefix for a readable checklist.
  Map<String, List<String>> get _groups {
    final groups = <String, List<String>>{};
    for (final p in Permissions.all) {
      groups.putIfAbsent(p.split(':').first, () => []).add(p);
    }
    return groups;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isEdit = widget.existing != null;
    return AppFormDialog(
      title: isEdit ? 'Edit Role' : 'Create Role',
      icon: Icons.key_outlined,
      formKey: _formKey,
      submitLabel: isEdit ? 'Save Changes' : 'Create Role',
      onSubmit: () => AdminService.instance.saveRole(
        {'name': _name.text.trim(), 'permissions': _selected.toList()},
        editingRoleId: isEdit ? idOf(widget.existing!) : null,
      ),
      children: [
        TextFormField(
          controller: _name,
          decoration: const InputDecoration(labelText: 'Role name', hintText: 'e.g. Sub-Admin', prefixIcon: Icon(Icons.badge_outlined)),
          validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
        ),
        const SizedBox(height: 12),
        for (final entry in _groups.entries) ...[
          Padding(
            padding: const EdgeInsets.only(top: 8, bottom: 2),
            child: Text(entry.key.toUpperCase(), style: theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.primary)),
          ),
          for (final p in entry.value)
            CheckboxListTile(
              dense: true,
              contentPadding: EdgeInsets.zero,
              controlAffinity: ListTileControlAffinity.leading,
              value: _selected.contains(p),
              title: Text(p.split(':').last.replaceAll('_', ' ')),
              onChanged: (v) => setState(() => v == true ? _selected.add(p) : _selected.remove(p)),
            ),
        ],
      ],
    );
  }
}
