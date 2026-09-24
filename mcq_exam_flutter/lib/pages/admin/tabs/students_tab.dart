import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';

/// Port of the 'students' tab in AdminDashboard.tsx.
class StudentsTab extends StatefulWidget {
  final List<Map<String, dynamic>> students;
  final Future<void> Function() onChanged;
  const StudentsTab({super.key, required this.students, required this.onChanged});

  @override
  State<StudentsTab> createState() => _StudentsTabState();
}

class _StudentsTabState extends State<StudentsTab> {
  String _search = '';
  String _deptFilter = 'All';
  final Set<String> _selected = {};

  List<String> get _departments => widget.students.map((s) => s['department']?.toString() ?? '').where((d) => d.isNotEmpty).toSet().toList();

  List<Map<String, dynamic>> get _filtered {
    return widget.students.where((s) {
      if (_deptFilter != 'All' && s['department'] != _deptFilter) return false;
      if (_search.isNotEmpty && !(s['enrollment_number'] ?? '').toString().toLowerCase().contains(_search.toLowerCase())) return false;
      return true;
    }).toList();
  }

  Future<void> _addStudent() async {
    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => const _AddStudentDialog(),
    );
    if (result == null) return;
    try {
      await AdminService.instance.addStudent(result);
      await widget.onChanged();
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to add student')));
    }
  }

  Future<void> _deleteStudent(String id) async {
    try {
      await AdminService.instance.deleteStudent(id);
      await widget.onChanged();
    } catch (_) {}
  }

  Future<void> _bulkDelete() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Delete Students'),
        content: Text('Delete ${_selected.length} student(s)? This cannot be undone.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancel')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose600),
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await AdminService.instance.bulkDeleteStudents(_selected.toList());
      setState(() => _selected.clear());
      await widget.onChanged();
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final perms = PermissionsService.instance;
    final filtered = _filtered;
    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: perms.has(Permissions.studentCreate)
          ? FloatingActionButton.extended(onPressed: _addStudent, icon: const Icon(Icons.add), label: const Text('Add Student'))
          : null,
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Column(children: [
              TextField(
                decoration: const InputDecoration(hintText: 'Search enrollment no.', isDense: true),
                onChanged: (v) => setState(() => _search = v),
              ),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                child: DropdownButtonFormField<String>(
                  initialValue: _deptFilter,
                  isExpanded: true,
                  decoration: const InputDecoration(isDense: true, labelText: 'Department'),
                  items: [
                    const DropdownMenuItem(value: 'All', child: Text('All Departments')),
                    ..._departments.map((d) => DropdownMenuItem(value: d, child: Text(d))),
                  ],
                  onChanged: (v) => setState(() => _deptFilter = v ?? 'All'),
                ),
              ),
            ]),
          ),
          if (_selected.isNotEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Align(
                alignment: Alignment.centerRight,
                child: ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose600),
                  onPressed: _bulkDelete,
                  icon: const Icon(Icons.delete),
                  label: Text('Delete Selected (${_selected.length})'),
                ),
              ),
            ),
          Expanded(
            child: filtered.isEmpty
                ? const Center(child: Text('No students available.', style: TextStyle(color: AppColors.slate500)))
                : ListView.builder(
                    padding: const EdgeInsets.fromLTRB(12, 8, 12, 96),
                    itemCount: filtered.length,
                    itemBuilder: (context, i) {
                      final s = filtered[i];
                      final id = (s['id'] ?? s['_id']).toString();
                      return Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.slate200)),
                        child: CheckboxListTile(
                          value: _selected.contains(id),
                          onChanged: (v) => setState(() => v == true ? _selected.add(id) : _selected.remove(id)),
                          controlAffinity: ListTileControlAffinity.leading,
                          title: Text(s['name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.bold)),
                          subtitle: Text('${s['enrollment_number'] ?? ''} • ${s['department'] ?? '-'} ${s['division'] ?? ''}'),
                          secondary: perms.has(Permissions.studentDelete)
                              ? IconButton(icon: const Icon(Icons.delete_outline, color: AppColors.rose500), onPressed: () => _deleteStudent(id))
                              : null,
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}

class _AddStudentDialog extends StatefulWidget {
  const _AddStudentDialog();

  @override
  State<_AddStudentDialog> createState() => _AddStudentDialogState();
}

class _AddStudentDialogState extends State<_AddStudentDialog> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _enrollment = TextEditingController();
  final _department = TextEditingController();
  final _division = TextEditingController();

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Add Student'),
      content: Form(
        key: _formKey,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextFormField(controller: _name, decoration: const InputDecoration(labelText: 'Name'), validator: (v) => v!.isEmpty ? 'Required' : null),
            TextFormField(
              controller: _enrollment,
              decoration: const InputDecoration(labelText: 'Enrollment Number (14 digits)'),
              validator: (v) => (v == null || !RegExp(r'^\d{14}$').hasMatch(v)) ? 'Must be exactly 14 digits' : null,
            ),
            TextFormField(controller: _department, decoration: const InputDecoration(labelText: 'Department'), validator: (v) => v!.isEmpty ? 'Required' : null),
            TextFormField(controller: _division, decoration: const InputDecoration(labelText: 'Division'), validator: (v) => v!.isEmpty ? 'Required' : null),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
        ElevatedButton(
          onPressed: () {
            if (!_formKey.currentState!.validate()) return;
            Navigator.of(context).pop({
              'name': _name.text.trim(),
              'enrollment_number': _enrollment.text.trim(),
              'department': _department.text.trim(),
              'division': _division.text.trim(),
            });
          },
          child: const Text('Add'),
        ),
      ],
    );
  }
}
