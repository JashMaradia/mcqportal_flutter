import 'package:flutter/material.dart';
import '../../../services/admin_service.dart';
import '../../../theme/app_theme.dart';

class _DivisionEntry {
  String name;
  bool isActive;
  DateTime? autoEnableTime;
  DateTime? autoDisableTime;
  _DivisionEntry({required this.name, this.isActive = true, this.autoEnableTime, this.autoDisableTime});
}

/// Port of the Department & Division Access Scheduler modal in AdminDashboard.tsx.
class ScheduleDialog extends StatefulWidget {
  final Map<String, dynamic> department;
  final List<Map<String, dynamic>> students;
  final Future<void> Function() onSaved;
  const ScheduleDialog({super.key, required this.department, required this.students, required this.onSaved});

  @override
  State<ScheduleDialog> createState() => _ScheduleDialogState();
}

class _ScheduleDialogState extends State<ScheduleDialog> {
  late String _scheduleType = widget.department['scheduleType']?.toString() ?? 'whole_department';
  late bool _wholeDeptActive = widget.department['isActive'] != false;
  DateTime? _start;
  DateTime? _end;
  late List<_DivisionEntry> _divisions;
  final _newDivision = TextEditingController();

  @override
  void initState() {
    super.initState();
    _start = DateTime.tryParse(widget.department['autoEnableTime']?.toString() ?? '');
    _end = DateTime.tryParse(widget.department['autoDisableTime']?.toString() ?? '');

    final rawDivs = (widget.department['divisions'] as List?) ?? [];
    _divisions = rawDivs.map((d) {
      final m = Map<String, dynamic>.from(d);
      return _DivisionEntry(
        name: m['name'].toString(),
        isActive: m['isActive'] != false,
        autoEnableTime: DateTime.tryParse(m['autoEnableTime']?.toString() ?? ''),
        autoDisableTime: DateTime.tryParse(m['autoDisableTime']?.toString() ?? ''),
      );
    }).toList();

    if (_divisions.isEmpty) {
      final deptName = (widget.department['name'] ?? '').toString().trim().toLowerCase();
      final inferred = widget.students
          .where((s) => (s['department'] ?? '').toString().trim().toLowerCase() == deptName && (s['division'] ?? '').toString().isNotEmpty)
          .map((s) => s['division'].toString().trim().toUpperCase())
          .toSet();
      if (inferred.isNotEmpty) {
        _divisions = inferred.map((name) => _DivisionEntry(name: name)).toList();
      } else {
        _divisions = [_DivisionEntry(name: 'A'), _DivisionEntry(name: 'B')];
      }
    }
  }

  Future<DateTime?> _pick(DateTime? initial) async {
    final now = DateTime.now();
    final date = await showDatePicker(context: context, initialDate: initial ?? now, firstDate: now.subtract(const Duration(days: 1)), lastDate: DateTime(now.year + 2));
    if (date == null || !mounted) return null;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(initial ?? now));
    if (time == null) return null;
    return DateTime(date.year, date.month, date.day, time.hour, time.minute);
  }

  Future<void> _save() async {
    final id = (widget.department['id'] ?? widget.department['_id']).toString();
    final payload = {
      'scheduleType': _scheduleType,
      'isActive': _wholeDeptActive,
      'autoEnableTime': _start?.toIso8601String(),
      'autoDisableTime': _end?.toIso8601String(),
      'divisions': _divisions
          .map((d) => {
                'name': d.name,
                'isActive': d.isActive,
                'autoEnableTime': d.autoEnableTime?.toIso8601String(),
                'autoDisableTime': d.autoDisableTime?.toIso8601String(),
              })
          .toList(),
    };
    try {
      await AdminService.instance.saveDepartmentSchedule(id, payload);
      await widget.onSaved();
      if (mounted) Navigator.of(context).pop();
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to update schedule')));
    }
  }

  @override
  void dispose() {
    _newDivision.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 520, maxHeight: 680),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text('Schedule Access · ${widget.department['name']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
            ),
            const Divider(height: 1),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  SegmentedButton<String>(
                    segments: const [
                      ButtonSegment(value: 'whole_department', label: Text('Whole Department'), icon: Icon(Icons.apartment)),
                      ButtonSegment(value: 'division_wise', label: Text('Division-Wise'), icon: Icon(Icons.layers)),
                    ],
                    selected: {_scheduleType},
                    onSelectionChanged: (s) => setState(() => _scheduleType = s.first),
                  ),
                  const SizedBox(height: 16),
                  if (_scheduleType == 'whole_department') _wholeDepartmentSection() else _divisionWiseSection(),
                ],
              ),
            ),
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Row(children: [
                Expanded(child: TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel'))),
                const SizedBox(width: 8),
                Expanded(child: ElevatedButton.icon(onPressed: _save, icon: const Icon(Icons.save), label: const Text('Save'))),
              ]),
            ),
          ],
        ),
      ),
    );
  }

  Widget _wholeDepartmentSection() {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: AppColors.slate50, borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            const Expanded(child: Text('Department Access Status', style: TextStyle(fontWeight: FontWeight.bold))),
            TextButton(
              style: TextButton.styleFrom(backgroundColor: _wholeDeptActive ? AppColors.emerald600 : AppColors.rose600, foregroundColor: Colors.white),
              onPressed: () => setState(() => _wholeDeptActive = !_wholeDeptActive),
              child: Text(_wholeDeptActive ? 'STATUS: ACTIVE' : 'STATUS: DISABLED'),
            ),
          ]),
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Auto Enable Start'),
            subtitle: Text(_start?.toString() ?? 'Not set'),
            trailing: const Icon(Icons.calendar_today, size: 16),
            onTap: () async {
              final v = await _pick(_start);
              if (v != null) setState(() => _start = v);
            },
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Auto Disable End'),
            subtitle: Text(_end?.toString() ?? 'Not set'),
            trailing: const Icon(Icons.calendar_today, size: 16),
            onTap: () async {
              final v = await _pick(_end);
              if (v != null) setState(() => _end = v);
            },
          ),
          TextButton(
            onPressed: () => setState(() {
              _start = null;
              _end = null;
            }),
            child: const Text('Clear Timing Window (Revert to Manual Toggle)'),
          ),
        ],
      ),
    );
  }

  Widget _divisionWiseSection() {
    return Column(
      children: [
        Row(children: [
          Expanded(
            child: TextField(controller: _newDivision, decoration: const InputDecoration(hintText: 'Add division (e.g. C, D)', isDense: true)),
          ),
          const SizedBox(width: 8),
          ElevatedButton(
            onPressed: () {
              final name = _newDivision.text.trim().toUpperCase();
              if (name.isNotEmpty && !_divisions.any((d) => d.name == name)) {
                setState(() {
                  _divisions.add(_DivisionEntry(name: name));
                  _newDivision.clear();
                });
              }
            },
            child: const Text('Add'),
          ),
        ]),
        const SizedBox(height: 12),
        ..._divisions.map((div) => Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: AppColors.white, border: Border.all(color: AppColors.slate200), borderRadius: BorderRadius.circular(10)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    Text('Division ${div.name}', style: const TextStyle(fontWeight: FontWeight.bold)),
                    const Spacer(),
                    TextButton(
                      style: TextButton.styleFrom(backgroundColor: div.isActive ? AppColors.emerald100 : AppColors.rose100, foregroundColor: div.isActive ? AppColors.emerald700 : AppColors.rose700),
                      onPressed: () => setState(() => div.isActive = !div.isActive),
                      child: Text(div.isActive ? 'ACTIVE' : 'DISABLED'),
                    ),
                    IconButton(icon: const Icon(Icons.close, size: 16), onPressed: () => setState(() => _divisions.remove(div))),
                  ]),
                  Row(children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () async {
                          final v = await _pick(div.autoEnableTime);
                          if (v != null) setState(() => div.autoEnableTime = v);
                        },
                        child: Text(div.autoEnableTime == null ? 'Set Enable Time' : 'Enable: ${div.autoEnableTime}', style: const TextStyle(fontSize: 11)),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () async {
                          final v = await _pick(div.autoDisableTime);
                          if (v != null) setState(() => div.autoDisableTime = v);
                        },
                        child: Text(div.autoDisableTime == null ? 'Set Disable Time' : 'Disable: ${div.autoDisableTime}', style: const TextStyle(fontSize: 11)),
                      ),
                    ),
                  ]),
                ],
              ),
            )),
      ],
    );
  }
}
