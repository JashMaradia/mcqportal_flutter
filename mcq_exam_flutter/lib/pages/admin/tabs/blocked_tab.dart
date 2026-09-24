import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';

/// Port of the 'blocked' tab in AdminDashboard.tsx.
class BlockedTab extends StatelessWidget {
  final List<Map<String, dynamic>> blockedStudents;
  final Future<void> Function() onChanged;
  const BlockedTab({super.key, required this.blockedStudents, required this.onChanged});

  Future<void> _blockStudent(BuildContext context) async {
    final result = await showDialog<Map<String, String>>(context: context, builder: (_) => const _BlockStudentDialog());
    if (result == null) return;
    try {
      await AdminService.instance.blockStudent(result['enrollment_number']!, result['reason'] ?? '');
      await onChanged();
    } catch (_) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to block student')));
    }
  }

  Future<void> _unblock(BuildContext context, String enrollmentNumber) async {
    try {
      await AdminService.instance.unblockStudent(enrollmentNumber);
      await onChanged();
    } catch (_) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to unblock student')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final canBlock = PermissionsService.instance.has(Permissions.studentBlock);
    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: canBlock
          ? FloatingActionButton.extended(onPressed: () => _blockStudent(context), icon: const Icon(Icons.block), label: const Text('Block Student'))
          : null,
      body: blockedStudents.isEmpty
          ? const Center(child: Text('No blocked students found.', style: TextStyle(color: AppColors.slate500)))
          : ListView.builder(
              padding: const EdgeInsets.fromLTRB(12, 12, 12, 96),
              itemCount: blockedStudents.length,
              itemBuilder: (context, i) {
                final b = blockedStudents[i];
                final enr = b['enrollment_number']?.toString() ?? '';
                return Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.slate200)),
                  child: ListTile(
                    title: Text(enr, style: const TextStyle(fontWeight: FontWeight.bold)),
                    subtitle: Text(b['reason']?.toString() ?? '-'),
                    trailing: TextButton(
                      style: TextButton.styleFrom(backgroundColor: AppColors.rose50, foregroundColor: AppColors.rose600),
                      onPressed: () => _unblock(context, enr),
                      child: const Text('Unblock'),
                    ),
                  ),
                );
              },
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
  final _enrollment = TextEditingController();
  final _reason = TextEditingController();

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Block Student'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextField(controller: _enrollment, decoration: const InputDecoration(labelText: 'Enrollment Number *')),
          TextField(controller: _reason, decoration: const InputDecoration(labelText: 'Reason (Optional)')),
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
        ElevatedButton(
          style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose600),
          onPressed: () {
            if (_enrollment.text.trim().isEmpty) return;
            Navigator.of(context).pop({'enrollment_number': _enrollment.text.trim(), 'reason': _reason.text.trim()});
          },
          child: const Text('Block Student'),
        ),
      ],
    );
  }
}
