import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../admin_lookup.dart';

/// Port of the 'admins' tab in AdminDashboard.tsx.
class AdminsTab extends StatefulWidget {
  final List<Map<String, dynamic>> admins;
  final List<Map<String, dynamic>> roles;
  final Future<void> Function() onChanged;
  const AdminsTab({super.key, required this.admins, required this.roles, required this.onChanged});

  @override
  State<AdminsTab> createState() => _AdminsTabState();
}

class _AdminsTabState extends State<AdminsTab> {
  final Set<String> _hidden = {};

  String _roleName(dynamic roleId) {
    for (final r in widget.roles) {
      if (idOf(r) == roleId?.toString()) return r['name']?.toString() ?? 'Admin';
    }
    if (roleId == null || roleId == 'admin') return 'Super Admin';
    return roleId.toString();
  }

  Future<void> _addAdmin() async {
    final added = await showDialog<bool>(context: context, builder: (_) => _AdminFormDialog(roles: widget.roles));
    if (added != true) return;
    await widget.onChanged();
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Admin added successfully')));
  }

  Future<void> _changePassword(String adminId) async {
    final ok = await showDialog<bool>(context: context, builder: (_) => _ChangePasswordDialog(adminId: adminId));
    if (ok == true && mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Password updated')));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final perms = PermissionsService.instance;
    final visible = widget.admins.where((a) => !_hidden.contains(idOf(a))).toList();

    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: perms.has(Permissions.adminCreate)
          ? FloatingActionButton.extended(onPressed: _addAdmin, icon: const Icon(Icons.person_add_alt_1), label: const Text('Add Admin'))
          : null,
      body: RefreshIndicator(
        onRefresh: widget.onChanged,
        child: visible.isEmpty
            ? ListView(children: const [EmptyState(icon: Icons.admin_panel_settings_outlined, title: 'No admins found')])
            : ListView.builder(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 96),
                itemCount: visible.length,
                itemBuilder: (context, i) {
                  final a = visible[i];
                  final id = idOf(a);
                  final name = a['name']?.toString() ?? '';
                  final refresh = widget.onChanged;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: SwipeToDelete(
                      itemId: id,
                      enabled: perms.has(Permissions.adminDelete),
                      undoMessage: 'Admin removed',
                      onHide: () => setState(() => _hidden.add(id)),
                      onRestore: () {
                        if (mounted) setState(() => _hidden.remove(id));
                      },
                      onCommit: () async {
                        await AdminService.instance.deleteAdmin(id);
                        await refresh();
                        if (mounted) setState(() => _hidden.remove(id));
                      },
                      child: AppCard(
                        padding: const EdgeInsets.fromLTRB(16, 12, 8, 12),
                        child: Row(
                          children: [
                            CircleAvatar(
                              backgroundColor: theme.colorScheme.primaryContainer,
                              child: Text(
                                name.isEmpty ? '?' : name[0].toUpperCase(),
                                style: TextStyle(color: theme.colorScheme.onPrimaryContainer, fontWeight: FontWeight.w800),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(name, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                                  Text('${a['email'] ?? ''}', maxLines: 1, overflow: TextOverflow.ellipsis,
                                      style: TextStyle(color: theme.colorScheme.onSurfaceVariant, fontSize: 13)),
                                  const SizedBox(height: 6),
                                  StatusChip(_roleName(a['role'])),
                                ],
                              ),
                            ),
                            if (perms.has(Permissions.adminResetPassword))
                              IconButton(tooltip: 'Change password', icon: const Icon(Icons.key_outlined), onPressed: () => _changePassword(id)),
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

class _AdminFormDialog extends StatefulWidget {
  final List<Map<String, dynamic>> roles;
  const _AdminFormDialog({required this.roles});

  @override
  State<_AdminFormDialog> createState() => _AdminFormDialogState();
}

class _AdminFormDialogState extends State<_AdminFormDialog> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  String _role = 'admin';
  bool _obscure = true;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppFormDialog(
      title: 'Add Admin',
      icon: Icons.admin_panel_settings_outlined,
      formKey: _formKey,
      submitLabel: 'Add Admin',
      onSubmit: () => AdminService.instance.saveAdmin({
        'name': _name.text.trim(),
        'email': _email.text.trim(),
        'role': _role,
        'password': _password.text,
      }),
      children: [
        TextFormField(
          controller: _name,
          textCapitalization: TextCapitalization.words,
          decoration: const InputDecoration(labelText: 'Name', prefixIcon: Icon(Icons.person_outline)),
          validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          autocorrect: false,
          decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.alternate_email)),
          validator: (v) => (v == null || !v.contains('@')) ? 'Enter a valid email' : null,
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: _role,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Role', prefixIcon: Icon(Icons.key_outlined)),
          items: [
            const DropdownMenuItem(value: 'admin', child: Text('Super Admin')),
            for (final r in widget.roles)
              if (idOf(r).isNotEmpty && idOf(r) != 'admin')
                DropdownMenuItem(value: idOf(r), child: Text(r['name']?.toString() ?? '')),
          ],
          onChanged: (v) => setState(() => _role = v ?? 'admin'),
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _password,
          obscureText: _obscure,
          decoration: InputDecoration(
            labelText: 'Password',
            prefixIcon: const Icon(Icons.lock_outline),
            suffixIcon: IconButton(
              tooltip: _obscure ? 'Show password' : 'Hide password',
              icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
              onPressed: () => setState(() => _obscure = !_obscure),
            ),
          ),
          validator: (v) => (v == null || v.length < 6) ? 'Minimum 6 characters' : null,
        ),
      ],
    );
  }
}

class _ChangePasswordDialog extends StatefulWidget {
  final String adminId;
  const _ChangePasswordDialog({required this.adminId});

  @override
  State<_ChangePasswordDialog> createState() => _ChangePasswordDialogState();
}

class _ChangePasswordDialogState extends State<_ChangePasswordDialog> {
  final _formKey = GlobalKey<FormState>();
  final _password = TextEditingController();

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppFormDialog(
      title: 'Change Password',
      icon: Icons.key_outlined,
      formKey: _formKey,
      submitLabel: 'Update',
      onSubmit: () => AdminService.instance.changeAdminPassword(widget.adminId, _password.text),
      children: [
        TextFormField(
          controller: _password,
          obscureText: true,
          decoration: const InputDecoration(labelText: 'New password', prefixIcon: Icon(Icons.lock_outline)),
          validator: (v) => (v == null || v.length < 6) ? 'Minimum 6 characters' : null,
        ),
      ],
    );
  }
}
