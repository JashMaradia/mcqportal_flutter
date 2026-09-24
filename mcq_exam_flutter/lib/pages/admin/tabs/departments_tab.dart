import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';
import '../dialogs/schedule_dialog.dart';

/// Port of the 'departments' tab in AdminDashboard.tsx.
class DepartmentsTab extends StatefulWidget {
  final List<Map<String, dynamic>> departments;
  final List<Map<String, dynamic>> students;
  final Future<void> Function() onChanged;
  const DepartmentsTab({super.key, required this.departments, required this.students, required this.onChanged});

  @override
  State<DepartmentsTab> createState() => _DepartmentsTabState();
}

class _DepartmentsTabState extends State<DepartmentsTab> {
  String? _expandedDeptId;

  bool _isActive(Map<String, dynamic> d) => (d['isCurrentlyActive'] ?? d['isActive']) == true;

  Future<void> _toggleDepartment(String id, bool target) async {
    try {
      await AdminService.instance.toggleDepartment(id, target);
      await widget.onChanged();
    } catch (_) {}
  }

  Future<void> _toggleDivision(String deptId, String divisionName, bool target) async {
    try {
      await AdminService.instance.toggleDepartment(deptId, target, divisionName: divisionName);
      await widget.onChanged();
    } catch (_) {}
  }

  Future<void> _openSchedule(Map<String, dynamic> dept) async {
    await showDialog(
      context: context,
      builder: (_) => ScheduleDialog(department: dept, students: widget.students, onSaved: widget.onChanged),
    );
  }

  @override
  Widget build(BuildContext context) {
    final perms = PermissionsService.instance;
    final canToggle = perms.has(Permissions.departmentToggle);
    final canSchedule = perms.has(Permissions.departmentUpdateSchedule);

    if (widget.departments.isEmpty) {
      return const Center(child: Text('No departments found. Departments are auto-detected from student profiles.', style: TextStyle(color: AppColors.slate500)));
    }

    return ListView.builder(
      padding: const EdgeInsets.all(12),
      itemCount: widget.departments.length,
      itemBuilder: (context, i) {
        final dept = widget.departments[i];
        final id = (dept['id'] ?? dept['_id']).toString();
        final divisions = (dept['divisions'] as List?)?.map((e) => Map<String, dynamic>.from(e)).toList() ?? [];
        final isDivWise = dept['scheduleType'] == 'division_wise';
        final active = _isActive(dept);
        final expanded = _expandedDeptId == id;

        return Container(
          margin: const EdgeInsets.only(bottom: 10),
          decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.slate200)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ListTile(
                title: Text(dept['name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.bold)),
                subtitle: Text(isDivWise
                    ? 'Division-Wise • ${divisions.length} division(s)'
                    : (dept['autoEnableTime'] != null ? 'Scheduled window set' : 'Whole Department')),
                trailing: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(color: active ? AppColors.emerald100 : AppColors.rose100, borderRadius: BorderRadius.circular(20)),
                  child: Text(active ? 'ACTIVE' : 'DISABLED', style: TextStyle(color: active ? AppColors.emerald700 : AppColors.rose700, fontWeight: FontWeight.bold, fontSize: 11)),
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                child: Wrap(spacing: 8, runSpacing: 8, children: [
                  if (divisions.isNotEmpty)
                    OutlinedButton.icon(
                      onPressed: () => setState(() => _expandedDeptId = expanded ? null : id),
                      icon: Icon(expanded ? Icons.expand_less : Icons.expand_more, size: 16),
                      label: const Text('Divisions'),
                    ),
                  if (canSchedule)
                    OutlinedButton.icon(onPressed: () => _openSchedule(dept), icon: const Icon(Icons.schedule, size: 16), label: const Text('Schedule')),
                  if (canToggle)
                    ElevatedButton(
                      style: ElevatedButton.styleFrom(backgroundColor: active ? AppColors.slate100 : AppColors.indigo600, foregroundColor: active ? AppColors.slate700 : Colors.white),
                      onPressed: () => _toggleDepartment(id, !active),
                      child: Text(active ? 'Disable Dept' : 'Enable Dept'),
                    ),
                ]),
              ),
              if (expanded)
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                  child: Column(
                    children: divisions.map((div) {
                      final divActive = (div['isCurrentlyActive'] ?? div['isActive']) == true;
                      return Container(
                        margin: const EdgeInsets.only(bottom: 6),
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(color: AppColors.slate50, borderRadius: BorderRadius.circular(10)),
                        child: Row(children: [
                          Text('Div ${div['name']}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
                          const Spacer(),
                          Text(divActive ? 'ACTIVE' : 'DISABLED', style: TextStyle(color: divActive ? AppColors.emerald700 : AppColors.rose700, fontSize: 11, fontWeight: FontWeight.bold)),
                          const SizedBox(width: 8),
                          if (canToggle)
                            TextButton(
                              onPressed: () => _toggleDivision(id, div['name'].toString(), !divActive),
                              child: Text(divActive ? 'Disable' : 'Enable'),
                            ),
                        ]),
                      );
                    }).toList(),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}
