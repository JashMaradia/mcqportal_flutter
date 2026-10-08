import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';

/// Port of the 'blocked' tab in AdminDashboard.tsx. Swipe a row to unblock
/// (with Undo).
class BlockedTab extends StatefulWidget {
  final List<Map<String, dynamic>> blockedStudents;
  final Future<void> Function() onChanged;
  const BlockedTab({super.key, required this.blockedStudents, required this.onChanged});

  @override
  State<BlockedTab> createState() => _BlockedTabState();
}

class _BlockedTabState extends State<BlockedTab> {
  final Set<String> _hidden = {};

  Future<void> _blockStudent() async {
    final blocked = await showDialog<bool>(context: context, builder: (_) => const _BlockStudentDialog());
    if (blocked != true) return;
    await widget.onChanged();
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Student blocked')));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final perms = PermissionsService.instance;
    final canUnblock = perms.has(Permissions.studentUnblock);
    final visible = widget.blockedStudents.where((b) => !_hidden.contains('${b['enrollment_number']}')).toList();

    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: perms.has(Permissions.studentBlock)
          ? FloatingActionButton.extended(onPressed: _blockStudent, icon: const Icon(Icons.block), label: const Text('Block Student'))
          : null,
      body: RefreshIndicator(
        onRefresh: widget.onChanged,
        child: visible.isEmpty
            ? ListView(children: const [
                EmptyState(icon: Icons.verified_user_outlined, title: 'No blocked students', hint: 'Blocked students cannot sign in.'),
              ])
            : ListView.builder(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 96),
                itemCount: visible.length,
                itemBuilder: (context, i) {
                  final b = visible[i];
                  final enr = '${b['enrollment_number']}';
                  final refresh = widget.onChanged;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: SwipeToDelete(
                      itemId: enr,
                      enabled: canUnblock,
                      actionLabel: 'Unblock',
                      undoMessage: '$enr unblocked',
                      onHide: () => setState(() => _hidden.add(enr)),
                      onRestore: () {
                        if (mounted) setState(() => _hidden.remove(enr));
                      },
                      onCommit: () async {
                        await AdminService.instance.unblockStudent(enr);
                        await refresh();
                        if (mounted) setState(() => _hidden.remove(enr));
                      },
                      child: AppCard(
                        child: Row(
                          children: [
                            CircleAvatar(
                              backgroundColor: Tone.danger.colors.background,
                              child: Icon(Icons.block, color: Tone.danger.colors.foreground, size: 20),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(enr, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                                  Text(
                                    (b['reason']?.toString() ?? '').isEmpty ? 'No reason given' : b['reason'].toString(),
                                    style: TextStyle(color: theme.colorScheme.onSurfaceVariant),
                                  ),
                                ],
                              ),
                            ),
                            const StatusChip('Blocked', tone: Tone.danger),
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

class _BlockStudentDialog extends StatefulWidget {
  const _BlockStudentDialog();

  @override
  State<_BlockStudentDialog> createState() => _BlockStudentDialogState();
}

class _BlockStudentDialogState extends State<_BlockStudentDialog> {
  final _formKey = GlobalKey<FormState>();
  final _enrollment = TextEditingController();
  final _reason = TextEditingController();

  @override
  void dispose() {
    _enrollment.dispose();
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppFormDialog(
      title: 'Block Student',
      icon: Icons.block,
      formKey: _formKey,
      submitLabel: 'Block Student',
      submitColor: Theme.of(context).colorScheme.error,
      onSubmit: () => AdminService.instance.blockStudent(_enrollment.text.trim(), _reason.text.trim()),
      children: [
        TextFormField(
          controller: _enrollment,
          decoration: const InputDecoration(labelText: 'Enrollment number', prefixIcon: Icon(Icons.badge_outlined)),
          validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _reason,
          decoration: const InputDecoration(labelText: 'Reason (optional)', prefixIcon: Icon(Icons.notes)),
        ),
      ],
    );
  }
}
