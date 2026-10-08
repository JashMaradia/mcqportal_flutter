import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';
import '../admin_lookup.dart';
import '../dialogs/result_details_dialog.dart';
import '../export_csv.dart';

/// Port of the 'results' tab in AdminDashboard.tsx. Excel/PDF export became
/// one CSV export shared via the OS share sheet.
class ResultsTab extends StatefulWidget {
  final List<Map<String, dynamic>> results;
  final List<Map<String, dynamic>> exams;
  final List<Map<String, dynamic>> students;
  final Future<void> Function() onChanged;

  const ResultsTab({super.key, required this.results, required this.exams, required this.students, required this.onChanged});

  @override
  State<ResultsTab> createState() => _ResultsTabState();
}

class _ResultsTabState extends State<ResultsTab> {
  String _search = '';
  String _examFilter = 'All';
  final Set<String> _selected = {};
  final Set<String> _hidden = {};

  List<Map<String, dynamic>> get _filtered {
    return widget.results.where((r) {
      if (_hidden.contains(idOf(r))) return false;
      if (_examFilter != 'All' && resultExamId(r) != _examFilter) return false;
      if (_search.isNotEmpty && !(r['enrollment_number'] ?? '').toString().toLowerCase().contains(_search.toLowerCase())) return false;
      return true;
    }).toList();
  }

  Future<void> _exportCsv() async {
    final rows = _filtered
        .map((r) => [
              resultStudentName(r, widget.students),
              r['enrollment_number']?.toString() ?? '',
              r['studentDepartment']?.toString() ?? '',
              r['studentDivision']?.toString() ?? '',
              resultExamTitle(r, widget.exams),
              '${r['score'] ?? ''}',
              r['status']?.toString() ?? '',
            ])
        .toList();
    try {
      await exportCsvAndShare(
        filename: 'student_results.csv',
        headers: const ['Student', 'Enrollment No', 'Department', 'Division', 'Exam', 'Score', 'Status'],
        rows: rows,
      );
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Export failed')));
    }
  }

  Future<void> _bulkDelete() async {
    final ok = await confirmDestructive(
      context,
      title: 'Delete ${_selected.length} result(s)?',
      message: 'The selected student attempts will be permanently removed.',
    );
    if (!ok) return;
    try {
      await AdminService.instance.bulkDeleteResults(_selected.toList());
      if (mounted) setState(_selected.clear);
      await widget.onChanged();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Results deleted')));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to delete results')));
    }
  }

  StatusChip _statusChip(String? status) {
    switch (status) {
      case 'submitted':
        return const StatusChip('Submitted', tone: Tone.success);
      case 'auto_submitted':
        return const StatusChip('Auto submitted', tone: Tone.warning);
      case 'exposed':
        return const StatusChip('Exposed', tone: Tone.danger);
      default:
        return StatusChip((status ?? '').replaceAll('_', ' '));
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final canDelete = PermissionsService.instance.has(Permissions.resultDelete);
    final canBulk = PermissionsService.instance.has(Permissions.resultBulkDelete);
    final filtered = _filtered;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  decoration: const InputDecoration(hintText: 'Search enrollment no.', prefixIcon: Icon(Icons.search), isDense: true),
                  onChanged: (v) => setState(() => _search = v),
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filledTonal(tooltip: 'Export CSV', icon: const Icon(Icons.ios_share), onPressed: _exportCsv),
            ],
          ),
        ),
        SizedBox(
          height: 52,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            children: [
              ChoiceChip(label: const Text('All exams'), selected: _examFilter == 'All', onSelected: (_) => setState(() => _examFilter = 'All')),
              for (final e in widget.exams) ...[
                const SizedBox(width: 8),
                ChoiceChip(
                  label: Text(e['title']?.toString() ?? ''),
                  selected: _examFilter == idOf(e),
                  onSelected: (_) => setState(() => _examFilter = idOf(e)),
                ),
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
                    EmptyState(icon: Icons.bar_chart_outlined, title: 'No results', hint: 'Submitted attempts will show up here.'),
                  ])
                : ListView.builder(
                    padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                    itemCount: filtered.length,
                    itemBuilder: (context, i) {
                      final r = filtered[i];
                      final id = idOf(r);
                      final attempted = ((r['correct_count'] as num?) ?? 0) + ((r['wrong_count'] as num?) ?? 0);
                      final refresh = widget.onChanged;
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: SwipeToDelete(
                          itemId: id,
                          enabled: canDelete,
                          undoMessage: 'Result deleted',
                          onHide: () => setState(() {
                            _hidden.add(id);
                            _selected.remove(id);
                          }),
                          onRestore: () {
                            if (mounted) setState(() => _hidden.remove(id));
                          },
                          onCommit: () async {
                            await AdminService.instance.deleteResult(id);
                            await refresh();
                            if (mounted) setState(() => _hidden.remove(id));
                          },
                          child: AppCard(
                            padding: const EdgeInsets.fromLTRB(4, 8, 12, 8),
                            onTap: () => showDialog(
                              context: context,
                              builder: (_) => ResultDetailsDialog(
                                result: r,
                                studentName: resultStudentName(r, widget.students),
                                examTitle: resultExamTitle(r, widget.exams),
                              ),
                            ),
                            child: Row(
                              children: [
                                if (canBulk)
                                  Checkbox(
                                    value: _selected.contains(id),
                                    onChanged: (v) => setState(() => v == true ? _selected.add(id) : _selected.remove(id)),
                                  )
                                else
                                  const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(resultStudentName(r, widget.students), style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                                      Text(
                                        '${r['enrollment_number'] ?? '-'} · ${resultExamTitle(r, widget.exams)}',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(color: theme.colorScheme.onSurfaceVariant, fontSize: 13),
                                      ),
                                      const SizedBox(height: 6),
                                      Wrap(spacing: 6, runSpacing: 4, children: [
                                        _statusChip(r['status']?.toString()),
                                        StatusChip('$attempted attempted · ${r['unattempted_count'] ?? 0} skipped'),
                                      ]),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Column(
                                  children: [
                                    Text('${r['score'] ?? 0}', style: theme.textTheme.titleLarge?.copyWith(color: theme.colorScheme.primary)),
                                    Text('score', style: theme.textTheme.labelSmall),
                                  ],
                                ),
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
    );
  }
}
