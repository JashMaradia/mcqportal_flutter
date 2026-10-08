import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../theme/app_theme.dart';
import '../admin_lookup.dart';

class _DivisionEntry {
  String name;
  bool isActive;
  DateTime? autoEnableTime;
  DateTime? autoDisableTime;
  _DivisionEntry({required this.name, this.isActive = true, this.autoEnableTime, this.autoDisableTime});
}

DateTime? _parseLocal(dynamic v) => DateTime.tryParse('${v ?? ''}')?.toLocal();

/// Port of the Department & Division Access Scheduler modal in
/// AdminDashboard.tsx (whole-department or division-wise windows).
class ScheduleDialog extends StatefulWidget {
  final Map<String, dynamic> department;
  final List<Map<String, dynamic>> students;
  final Future<void> Function() onSaved;
  const ScheduleDialog({super.key, required this.department, required this.students, required this.onSaved});

  @override
  State<ScheduleDialog> createState() => _ScheduleDialogState();
}

class _ScheduleDialogState extends State<ScheduleDialog> {
  static final _fmt = DateFormat('dd MMM yyyy, hh:mm a');

  late String _scheduleType = widget.department['scheduleType']?.toString() ?? 'whole_department';
  late bool _wholeDeptActive = widget.department['isActive'] != false;
  late DateTime? _start = _parseLocal(widget.department['autoEnableTime']);
  late DateTime? _end = _parseLocal(widget.department['autoDisableTime']);
  late final List<_DivisionEntry> _divisions = _initialDivisions();
  final _newDivision = TextEditingController();
  bool _saving = false;
  String? _error;

  List<_DivisionEntry> _initialDivisions() {
    final raw = (widget.department['divisions'] as List?) ?? const [];
    final list = raw.map((d) {
      final m = Map<String, dynamic>.from(d);
      return _DivisionEntry(
        name: m['name'].toString(),
        isActive: m['isActive'] != false,
        autoEnableTime: _parseLocal(m['autoEnableTime']),
        autoDisableTime: _parseLocal(m['autoDisableTime']),
      );
    }).toList();
    if (list.isNotEmpty) return list;

    // Same fallback as the web: infer divisions from this department's students, else A and B.
    final deptName = (widget.department['name'] ?? '').toString().trim().toLowerCase();
    final inferred = widget.students
        .where((s) => (s['department'] ?? '').toString().trim().toLowerCase() == deptName && (s['division'] ?? '').toString().isNotEmpty)
        .map((s) => s['division'].toString().trim().toUpperCase())
        .toSet()
        .toList()
      ..sort();
    return inferred.isNotEmpty
        ? inferred.map((name) => _DivisionEntry(name: name)).toList()
        : [_DivisionEntry(name: 'A'), _DivisionEntry(name: 'B')];
  }

  Future<DateTime?> _pick(DateTime? initial) async {
    final now = DateTime.now();
    final seed = initial ?? now;
    // firstDate must not be after initialDate, or the picker asserts on old schedules.
    final yesterday = now.subtract(const Duration(days: 1));
    final first = seed.isBefore(yesterday) ? seed : yesterday;
    final date = await showDatePicker(context: context, initialDate: seed, firstDate: first, lastDate: DateTime(now.year + 2));
    if (date == null || !mounted) return null;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(seed));
    if (time == null) return null;
    return DateTime(date.year, date.month, date.day, time.hour, time.minute);
  }

  String? _validate() {
    if (_scheduleType == 'whole_department') {
      if ((_start == null) != (_end == null)) return 'Set both start and end, or clear both.';
      if (_start != null && !_end!.isAfter(_start!)) return 'End time must be after start time.';
    } else {
      for (final d in _divisions) {
        if ((d.autoEnableTime == null) != (d.autoDisableTime == null)) return 'Division ${d.name}: set both times or clear both.';
        if (d.autoEnableTime != null && !d.autoDisableTime!.isAfter(d.autoEnableTime!)) {
          return 'Division ${d.name}: end must be after start.';
        }
      }
    }
    return null;
  }

  Future<void> _save() async {
    final problem = _validate();
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    final payload = {
      'scheduleType': _scheduleType,
      'isActive': _wholeDeptActive,
      'autoEnableTime': _start?.toUtc().toIso8601String(),
      'autoDisableTime': _end?.toUtc().toIso8601String(),
      'divisions': [
        for (final d in _divisions)
          {
            'name': d.name,
            'isActive': d.isActive,
            'autoEnableTime': d.autoEnableTime?.toUtc().toIso8601String(),
            'autoDisableTime': d.autoDisableTime?.toUtc().toIso8601String(),
          },
      ],
    };
    try {
      await AdminService.instance.saveDepartmentSchedule(idOf(widget.department), payload);
      await widget.onSaved();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Schedule for ${widget.department['name']} updated')));
      Navigator.of(context).pop();
    } catch (_) {
      if (mounted) {
        setState(() {
          _saving = false;
          _error = 'Failed to update schedule';
        });
      }
    }
  }

  @override
  void dispose() {
    _newDivision.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return PopScope(
      canPop: !_saving,
      child: Dialog(
        insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 560),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 22, 12, 4),
                child: Row(
                  children: [
                    Icon(Icons.edit_calendar_outlined, color: theme.colorScheme.primary),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Schedule Access', style: theme.textTheme.titleLarge),
                          Text('${widget.department['name']}', style: theme.textTheme.bodySmall),
                        ],
                      ),
                    ),
                    IconButton(tooltip: 'Close', icon: const Icon(Icons.close), onPressed: _saving ? null : () => Navigator.of(context).pop()),
                  ],
                ),
              ),
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  padding: const EdgeInsets.fromLTRB(24, 12, 24, 8),
                  children: [
                    SegmentedButton<String>(
                      segments: const [
                        ButtonSegment(value: 'whole_department', label: Text('Whole dept'), icon: Icon(Icons.apartment_outlined)),
                        ButtonSegment(value: 'division_wise', label: Text('Division-wise'), icon: Icon(Icons.layers_outlined)),
                      ],
                      selected: {_scheduleType},
                      onSelectionChanged: (s) => setState(() => _scheduleType = s.first),
                    ),
                    const SizedBox(height: 16),
                    if (_scheduleType == 'whole_department') ..._wholeDepartment(theme) else ..._divisionWise(theme),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      WarningBanner(message: _error!, icon: Icons.error_outline),
                    ],
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 12, 24, 20),
                child: FilledButton.icon(
                  onPressed: _saving ? null : _save,
                  icon: _saving
                      ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                      : const Icon(Icons.save_outlined),
                  label: const Text('Save Schedule & Access'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _wholeDepartment(ThemeData theme) {
    return [
      SwitchListTile(
        contentPadding: EdgeInsets.zero,
        value: _wholeDeptActive,
        onChanged: (v) => setState(() => _wholeDeptActive = v),
        title: const Text('Department access'),
        subtitle: Text(_wholeDeptActive ? 'Active when no time window applies' : 'Disabled when no time window applies'),
      ),
      const SizedBox(height: 8),
      _dateField('Auto enable at', _start, Icons.play_circle_outline, (v) => setState(() => _start = v)),
      const SizedBox(height: 12),
      _dateField('Auto disable at', _end, Icons.stop_circle_outlined, (v) => setState(() => _end = v)),
      if (_start != null || _end != null)
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton(
            onPressed: () => setState(() {
              _start = null;
              _end = null;
            }),
            child: const Text('Clear time window (manual status only)'),
          ),
        ),
    ];
  }

  List<Widget> _divisionWise(ThemeData theme) {
    return [
      Row(children: [
        Expanded(
          child: TextField(
            controller: _newDivision,
            textCapitalization: TextCapitalization.characters,
            decoration: const InputDecoration(labelText: 'Add division', hintText: 'e.g. C', prefixIcon: Icon(Icons.tag), isDense: true),
            onSubmitted: (_) => _addDivision(),
          ),
        ),
        const SizedBox(width: 8),
        IconButton.filledTonal(tooltip: 'Add division', icon: const Icon(Icons.add), onPressed: _addDivision),
      ]),
      const SizedBox(height: 8),
      Wrap(spacing: 8, children: [
        ActionChip(label: const Text('Enable all'), onPressed: () => _setAll(true)),
        ActionChip(label: const Text('Disable all'), onPressed: () => _setAll(false)),
      ]),
      const SizedBox(height: 8),
      if (_divisions.isEmpty)
        const EmptyState(icon: Icons.layers_outlined, title: 'No divisions', hint: 'Add a division above.'),
      for (final div in _divisions)
        AppCard(
          margin: const EdgeInsets.only(top: 10),
          padding: const EdgeInsets.fromLTRB(14, 6, 6, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(children: [
                Expanded(child: Text('Division ${div.name}', style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700))),
                StatusChip(div.isActive ? 'Active' : 'Disabled', tone: div.isActive ? Tone.success : Tone.danger),
                Switch(value: div.isActive, onChanged: (v) => setState(() => div.isActive = v)),
                if (_divisions.length > 1)
                  IconButton(
                    tooltip: 'Remove division ${div.name}',
                    icon: const Icon(Icons.delete_outline, size: 20),
                    onPressed: () => setState(() => _divisions.remove(div)),
                  ),
              ]),
              Padding(
                padding: const EdgeInsets.only(right: 8),
                child: Column(children: [
                  _dateField('Enable at', div.autoEnableTime, Icons.play_circle_outline, (v) => setState(() => div.autoEnableTime = v), dense: true),
                  const SizedBox(height: 8),
                  _dateField('Disable at', div.autoDisableTime, Icons.stop_circle_outlined, (v) => setState(() => div.autoDisableTime = v), dense: true),
                ]),
              ),
            ],
          ),
        ),
    ];
  }

  void _setAll(bool active) {
    setState(() {
      for (final d in _divisions) {
        d.isActive = active;
      }
    });
  }

  void _addDivision() {
    final name = _newDivision.text.trim().toUpperCase();
    if (name.isEmpty || _divisions.any((d) => d.name == name)) return;
    setState(() {
      _divisions.add(_DivisionEntry(name: name));
      _newDivision.clear();
    });
  }

  Widget _dateField(String label, DateTime? value, IconData icon, ValueChanged<DateTime?> onChanged, {bool dense = false}) {
    return InkWell(
      borderRadius: BorderRadius.circular(AppRadius.field),
      onTap: () async {
        final picked = await _pick(value);
        if (picked != null) onChanged(picked);
      },
      child: InputDecorator(
        decoration: InputDecoration(
          labelText: label,
          isDense: dense,
          prefixIcon: Icon(icon),
          suffixIcon: value == null
              ? null
              : IconButton(tooltip: 'Clear', icon: const Icon(Icons.close), onPressed: () => onChanged(null)),
        ),
        child: Text(value == null ? 'Not set' : _fmt.format(value)),
      ),
    );
  }
}
