import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../../constants/permissions.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';
import '../admin_lookup.dart';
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
  final Set<String> _expanded = {};
  String? _busyKey;

  bool _isActive(Map<String, dynamic> d) => (d['isCurrentlyActive'] ?? d['isActive']) == true;

  Future<void> _toggle(String deptId, bool target, {String? division}) async {
    final key = '$deptId/${division ?? ''}';
    setState(() => _busyKey = key);
    try {
      await AdminService.instance.toggleDepartment(deptId, target, divisionName: division);
      await widget.onChanged();
      if (mounted) {
        final what = division != null ? 'Division $division' : 'Department';
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$what ${target ? 'enabled' : 'disabled'}')));
      }
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to update access')));
    }
    if (mounted) setState(() => _busyKey = null);
  }

  String _window(dynamic start, dynamic end) {
    final s = DateTime.tryParse('${start ?? ''}');
    final e = DateTime.tryParse('${end ?? ''}');
    if (s == null || e == null) return '';
    final f = DateFormat('dd MMM, hh:mm a');
    return '${f.format(s.toLocal())} → ${f.format(e.toLocal())}';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final perms = PermissionsService.instance;
    final canToggle = perms.has(Permissions.departmentToggle);
    final canSchedule = perms.has(Permissions.departmentUpdateSchedule);
    final activeCount = widget.departments.where(_isActive).length;

    return RefreshIndicator(
      onRefresh: widget.onChanged,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        children: [
          if (widget.departments.isNotEmpty)
            Wrap(spacing: 8, runSpacing: 8, children: [
              StatusChip('$activeCount active', tone: Tone.success, dot: true),
              StatusChip('${widget.departments.length - activeCount} disabled', tone: Tone.danger),
              StatusChip('${widget.departments.where((d) => d['scheduleType'] == 'division_wise').length} division-wise', tone: Tone.primary),
            ]),
          const SizedBox(height: 12),
          if (widget.departments.isEmpty)
            const EmptyState(
              icon: Icons.apartment_outlined,
              title: 'No departments found',
              hint: 'Departments are detected automatically from student profiles.',
            ),
          for (final dept in widget.departments) _deptCard(theme, dept, canToggle, canSchedule),
        ],
      ),
    );
  }

  Widget _deptCard(ThemeData theme, Map<String, dynamic> dept, bool canToggle, bool canSchedule) {
    final id = idOf(dept);
    final divisions = (dept['divisions'] as List?)?.map((e) => Map<String, dynamic>.from(e)).toList() ?? const [];
    final isDivWise = dept['scheduleType'] == 'division_wise';
    final active = _isActive(dept);
    final expanded = _expanded.contains(id);
    final window = _window(dept['autoEnableTime'], dept['autoDisableTime']);
    final busy = _busyKey == '$id/';

    return AppCard(
      margin: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(color: theme.colorScheme.primaryContainer, borderRadius: BorderRadius.circular(AppRadius.field)),
                child: Icon(Icons.apartment, color: theme.colorScheme.onPrimaryContainer, size: 20),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(dept['name']?.toString() ?? '', style: theme.textTheme.titleMedium),
                    Text(
                      divisions.isEmpty ? 'All department students' : '${divisions.length} division(s): ${divisions.map((d) => d['name']).join(', ')}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              StatusChip(active ? 'Active' : 'Disabled', tone: active ? Tone.success : Tone.danger, dot: true),
            ],
          ),
          const SizedBox(height: 10),
          Wrap(spacing: 6, runSpacing: 6, children: [
            StatusChip(isDivWise ? 'Division-wise' : 'Whole department', icon: isDivWise ? Icons.layers_outlined : Icons.apartment_outlined),
            if (!isDivWise && window.isNotEmpty) StatusChip(window, icon: Icons.schedule),
            if (!isDivWise && window.isEmpty) const StatusChip('Manual status', icon: Icons.touch_app_outlined),
          ]),
          const SizedBox(height: 12),
          Row(
            children: [
              if (canSchedule)
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => showDialog(
                      context: context,
                      builder: (_) => ScheduleDialog(department: dept, students: widget.students, onSaved: widget.onChanged),
                    ),
                    icon: const Icon(Icons.edit_calendar_outlined, size: 18),
                    label: const Text('Schedule'),
                  ),
                ),
              if (canSchedule && canToggle) const SizedBox(width: 10),
              if (canToggle)
                Expanded(
                  child: active
                      ? OutlinedButton(
                          style: OutlinedButton.styleFrom(foregroundColor: theme.colorScheme.error),
                          onPressed: busy ? null : () => _toggle(id, false),
                          child: const Text('Disable'),
                        )
                      : FilledButton(onPressed: busy ? null : () => _toggle(id, true), child: const Text('Enable')),
                ),
            ],
          ),
          if (divisions.isNotEmpty) ...[
            const SizedBox(height: 4),
            TextButton.icon(
              onPressed: () => setState(() => expanded ? _expanded.remove(id) : _expanded.add(id)),
              icon: Icon(expanded ? Icons.expand_less : Icons.expand_more),
              label: Text(expanded ? 'Hide divisions' : 'Show divisions'),
            ),
            if (expanded)
              for (final div in divisions) _divisionRow(theme, id, div, canToggle),
          ],
        ],
      ),
    );
  }

  Widget _divisionRow(ThemeData theme, String deptId, Map<String, dynamic> div, bool canToggle) {
    final name = div['name'].toString();
    final active = (div['isCurrentlyActive'] ?? div['isActive']) == true;
    final window = _window(div['autoEnableTime'], div['autoDisableTime']);
    final busy = _busyKey == '$deptId/$name';
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
      decoration: BoxDecoration(color: theme.colorScheme.surfaceContainerLow, borderRadius: BorderRadius.circular(AppRadius.field)),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Division $name', style: const TextStyle(fontWeight: FontWeight.w700)),
                Text(window.isEmpty ? 'Manual status' : window, style: theme.textTheme.bodySmall),
              ],
            ),
          ),
          StatusChip(active ? 'On' : 'Off', tone: active ? Tone.success : Tone.danger),
          if (canToggle)
            Switch(value: active, onChanged: busy ? null : (v) => _toggle(deptId, v, division: name)),
        ],
      ),
    );
  }
}
