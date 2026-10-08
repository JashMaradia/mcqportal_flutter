import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../admin_lookup.dart';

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
  final Set<String> _hidden = {};

  List<String> get _departments =>
      widget.students.map((s) => s['department']?.toString() ?? '').where((d) => d.isNotEmpty).toSet().toList()..sort();

  List<Map<String, dynamic>> get _filtered {
    return widget.students.where((s) {
      if (_hidden.contains(idOf(s))) return false;
      if (_deptFilter != 'All' && s['department'] != _deptFilter) return false;
      if (_search.isNotEmpty) {
        final q = _search.toLowerCase();
        final enr = (s['enrollment_number'] ?? '').toString().toLowerCase();
        final name = (s['name'] ?? '').toString().toLowerCase();
        if (!enr.contains(q) && !name.contains(q)) return false;
      }
      return true;
    }).toList();
  }

  Future<void> _addStudent() async {
    final added = await showDialog<bool>(context: context, builder: (_) => const _AddStudentDialog());
    if (added != true) return;
    await widget.onChanged();
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Student added successfully')));
  }

  Future<void> _bulkDelete() async {
    final ok = await confirmDestructive(
      context,
      title: 'Delete ${_selected.length} student(s)?',
      message: 'The selected student accounts will be permanently removed.',
    );
    if (!ok) return;
    try {
      await AdminService.instance.bulkDeleteStudents(_selected.toList());
      if (mounted) setState(_selected.clear);
      await widget.onChanged();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Students deleted')));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to delete students')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final perms = PermissionsService.instance;
    final canDelete = perms.has(Permissions.studentDelete);
    final canBulk = perms.has(Permissions.studentBulkDelete);
    final filtered = _filtered;
    final departments = _departments;

    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: perms.has(Permissions.studentCreate)
          ? FloatingActionButton.extended(onPressed: _addStudent, icon: const Icon(Icons.person_add_alt_1), label: const Text('Add Student'))
          : null,
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: TextField(
              decoration: const InputDecoration(hintText: 'Search name or enrollment no.', prefixIcon: Icon(Icons.search), isDense: true),
              onChanged: (v) => setState(() => _search = v),
            ),
          ),
          if (departments.isNotEmpty)
            SizedBox(
              height: 52,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                children: [
                  ChoiceChip(label: const Text('All'), selected: _deptFilter == 'All', onSelected: (_) => setState(() => _deptFilter = 'All')),
                  for (final d in departments) ...[
                    const SizedBox(width: 8),
                    ChoiceChip(label: Text(d), selected: _deptFilter == d, onSelected: (_) => setState(() => _deptFilter = d)),
                  ],
                ],
              ),
            ),
          if (_selected.isNotEmpty && canBulk)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: Row(
                children: [
                  Expanded(child: Text('${_selected.length} selected', style: theme.textTheme.labelLarge)),
                  TextButton(onPressed: () => setState(_selected.clear), child: const Text('Clear')),
                  FilledButton.icon(
                    style: FilledButton.styleFrom(backgroundColor: theme.colorScheme.error),
                    onPressed: _bulkDelete,
                    icon: const Icon(Icons.delete_outline),
                    label: const Text('Delete'),
                  ),
                ],
              ),
            ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: widget.onChanged,
              child: filtered.isEmpty
                  ? ListView(children: const [
                      EmptyState(icon: Icons.school_outlined, title: 'No students', hint: 'Try a different search or filter.'),
                    ])
                  : ListView.builder(
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
                      itemCount: filtered.length,
                      itemBuilder: (context, i) {
                        final s = filtered[i];
                        final id = idOf(s);
                        final name = s['name']?.toString() ?? '';
                        final refresh = widget.onChanged;
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: SwipeToDelete(
                            itemId: id,
                            enabled: canDelete,
                            undoMessage: 'Student deleted',
                            onHide: () => setState(() {
                              _hidden.add(id);
                              _selected.remove(id);
                            }),
                            onRestore: () {
                              if (mounted) setState(() => _hidden.remove(id));
                            },
                            onCommit: () async {
                              await AdminService.instance.deleteStudent(id);
                              await refresh();
                              if (mounted) setState(() => _hidden.remove(id));
                            },
                            child: AppCard(
                              padding: const EdgeInsets.fromLTRB(4, 8, 12, 8),
                              child: Row(
                                children: [
                                  if (canBulk)
                                    Checkbox(
                                      value: _selected.contains(id),
                                      onChanged: (v) => setState(() => v == true ? _selected.add(id) : _selected.remove(id)),
                                    )
                                  else
                                    const SizedBox(width: 12),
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
                                        Text(
                                          '${s['enrollment_number'] ?? ''}',
                                          style: TextStyle(color: theme.colorScheme.onSurfaceVariant, fontSize: 13),
                                        ),
                                      ],
                                    ),
                                  ),
                                  if ((s['department']?.toString() ?? '').isNotEmpty)
                                    StatusChip('${s['department']}${(s['division']?.toString() ?? '').isNotEmpty ? ' · ${s['division']}' : ''}'),
                                ],
                              ),
                            ),
                          ),
                        );
                      },
                    ),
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
  void dispose() {
    for (final c in [_name, _enrollment, _department, _division]) {
      c.dispose();
    }
    super.dispose();
  }

  String? _required(String? v) => (v == null || v.trim().isEmpty) ? 'Required' : null;

  @override
  Widget build(BuildContext context) {
    return AppFormDialog(
      title: 'Add Student',
      icon: Icons.person_add_alt_1,
      formKey: _formKey,
      submitLabel: 'Add Student',
      onSubmit: () => AdminService.instance.addStudent({
        'name': _name.text.trim(),
        'enrollment_number': _enrollment.text.trim(),
        'department': _department.text.trim(),
        'division': _division.text.trim(),
      }),
      children: [
        TextFormField(
          controller: _name,
          textCapitalization: TextCapitalization.words,
          decoration: const InputDecoration(labelText: 'Name', prefixIcon: Icon(Icons.person_outline)),
          validator: _required,
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _enrollment,
          keyboardType: TextInputType.number,
          maxLength: 14,
          decoration: const InputDecoration(labelText: 'Enrollment number', prefixIcon: Icon(Icons.badge_outlined), counterText: ''),
          validator: (v) => (v == null || !RegExp(r'^\d{14}$').hasMatch(v.trim())) ? 'Must be exactly 14 digits' : null,
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _department,
          decoration: const InputDecoration(labelText: 'Department', prefixIcon: Icon(Icons.apartment_outlined)),
          validator: _required,
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _division,
          textCapitalization: TextCapitalization.characters,
          decoration: const InputDecoration(labelText: 'Division', prefixIcon: Icon(Icons.tag)),
          validator: _required,
        ),
      ],
    );
  }
}
