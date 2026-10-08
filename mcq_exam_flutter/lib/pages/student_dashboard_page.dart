import 'dart:async';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../core/widgets/widgets.dart';
import '../models/exam.dart';
import '../models/user.dart';
import '../services/auth_service.dart';
import '../services/public_results_service.dart';
import '../services/socket_service.dart';
import '../services/student_service.dart';
import '../theme/app_theme.dart';
import '../widgets/result_analysis_view.dart';
import 'exam_room_page.dart';
import 'login_page.dart';
import 'public_results_page.dart';

/// Student shell (port of StudentDashboard.tsx): Home / Results / More, with
/// a bottom NavigationBar on phones and a NavigationRail from 800 px up.
/// Data, polling (10 s exams, 20 s maintenance) and the socket refresh live
/// here so they keep running whichever tab is open.
class StudentDashboardPage extends StatefulWidget {
  const StudentDashboardPage({super.key});

  @override
  State<StudentDashboardPage> createState() => _StudentDashboardPageState();
}

class _StudentDashboardPageState extends State<StudentDashboardPage> {
  AppUser? _user;
  List<StudentExam> _exams = [];
  bool _loaded = false;
  String? _loadError;
  String? _maintenanceMessage;
  String? _openingAttemptId;
  int _tab = 0;

  Timer? _pollTimer;
  Timer? _maintenanceTimer;
  final _socket = SocketService();

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    _user = await AuthService.instance.getUser();
    if (mounted) setState(() {});
    await _fetchExams();
    if (!mounted) return;
    _pollTimer = Timer.periodic(const Duration(seconds: 10), (_) => _fetchExams());
    _maintenanceTimer = Timer.periodic(const Duration(seconds: 20), (_) => _checkMaintenance());
    _checkMaintenance();
    _socket.connectStudentDashboard(onRefresh: _fetchExams);
    if (_profileIncomplete) _openProfileSheet(forced: true);
  }

  bool get _profileIncomplete =>
      _user != null && (_user!.name == 'Demo Student' || (_user!.department ?? '').isEmpty || (_user!.division ?? '').isEmpty);

  Future<void> _checkMaintenance() async {
    try {
      final data = await StudentService.instance.fetchStatus();
      if (data['maintenanceMode'] == true && mounted) {
        setState(() => _maintenanceMessage = data['message']?.toString());
      }
    } catch (_) {}
  }

  Future<void> _fetchExams() async {
    try {
      final exams = await StudentService.instance.fetchExams();
      if (!mounted) return;
      setState(() {
        _exams = exams;
        _loaded = true;
        _loadError = null;
      });
      for (final ex in exams) {
        if (ex.status == 'active' && ex.attemptStatus != 'submitted') {
          StudentService.instance.enterExam(ex.id);
        }
      }
    } catch (_) {
      // Background polls fail quietly (like the web client); only the very
      // first load surfaces an error screen.
      if (mounted && !_loaded) setState(() => _loadError = 'Could not load your exams.\nCheck your connection and try again.');
    }
  }

  Future<void> _retryFirstLoad() async {
    setState(() => _loadError = null);
    await _fetchExams();
  }

  Future<void> _handleLogout() async {
    await AuthService.instance.clear();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(MaterialPageRoute(builder: (_) => const LoginPage()), (r) => false);
  }

  Future<void> _handleEnterExam(String examId) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ExamRoomPage(examId: examId)));
    _fetchExams();
  }

  Future<void> _handleViewResults(String? attemptId) async {
    if (attemptId == null || _openingAttemptId != null) return;
    setState(() => _openingAttemptId = attemptId);
    try {
      final data = await PublicResultsService.instance.details(attemptId, _user?.enrollmentNumber ?? '');
      if (mounted) {
        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ResultDetailPage(data: data)));
      }
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not load results')));
    }
    if (mounted) setState(() => _openingAttemptId = null);
  }

  Future<void> _openProfileSheet({bool forced = false}) async {
    final updated = await showModalBottomSheet<AppUser>(
      context: context,
      isScrollControlled: true,
      isDismissible: !forced,
      enableDrag: !forced,
      showDragHandle: !forced,
      builder: (_) => _ProfileSheet(user: _user, forced: forced),
    );
    if (updated == null || !mounted) return;
    setState(() => _user = updated);
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Profile updated successfully')));
    _fetchExams();
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _maintenanceTimer?.cancel();
    _socket.disconnect();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_maintenanceMessage != null) return _maintenanceView();

    final pages = [_homeTab(), _resultsTab(), _moreTab()];
    const destinations = [
      (Icons.home_outlined, Icons.home_rounded, 'Home'),
      (Icons.assignment_outlined, Icons.assignment_rounded, 'Results'),
      (Icons.more_horiz, Icons.more_horiz, 'More'),
    ];

    return LayoutBuilder(builder: (context, constraints) {
      final wide = constraints.maxWidth >= 800;
      final body = SafeArea(child: IndexedStack(index: _tab, children: pages));
      if (wide) {
        return Scaffold(
          body: Row(
            children: [
              SafeArea(
                child: NavigationRail(
                  selectedIndex: _tab,
                  onDestinationSelected: (i) => setState(() => _tab = i),
                  leading: const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: AppLogo(size: 44, radius: 14)),
                  destinations: [
                    for (final d in destinations)
                      NavigationRailDestination(icon: Icon(d.$1), selectedIcon: Icon(d.$2), label: Text(d.$3)),
                  ],
                ),
              ),
              const VerticalDivider(width: 1),
              Expanded(child: body),
            ],
          ),
        );
      }
      return Scaffold(
        body: body,
        bottomNavigationBar: NavigationBar(
          selectedIndex: _tab,
          onDestinationSelected: (i) => setState(() => _tab = i),
          destinations: [
            for (final d in destinations) NavigationDestination(icon: Icon(d.$1), selectedIcon: Icon(d.$2), label: d.$3),
          ],
        ),
      );
    });
  }

  // ---------------- Home ----------------

  Widget _homeTab() {
    if (!_loaded && _loadError != null) {
      return Center(child: ErrorView(message: _loadError!, onRetry: _retryFirstLoad));
    }
    if (!_loaded) return const SkeletonList();

    final completed = _exams.where((e) => e.isSubmitted).toList();
    final active = _exams.where((e) => !e.isSubmitted && e.isAdminStarted).toList();
    final ended = _exams.where((e) => !e.isSubmitted && !e.isAdminStarted && e.status == 'completed').toList();
    final upcoming = _exams.where((e) => !e.isSubmitted && !e.isAdminStarted && e.status != 'completed').toList();
    StudentExam? blocked;
    for (final e in _exams) {
      if (!e.departmentActive) {
        blocked = e;
        break;
      }
    }

    return RefreshIndicator(
      onRefresh: _fetchExams,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        children: [
          _heroBanner(),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: _statTile('Active', active.length, Icons.play_circle_outline, Tone.success)),
            const SizedBox(width: 10),
            Expanded(child: _statTile('Upcoming', upcoming.length, Icons.event_outlined, Tone.warning)),
            const SizedBox(width: 10),
            Expanded(child: _statTile('Completed', completed.length, Icons.task_alt, Tone.primary)),
          ]),
          if (_profileIncomplete) ...[
            const SizedBox(height: 12),
            WarningBanner(
              tone: Tone.warning,
              icon: Icons.person_outline,
              title: 'Complete your profile',
              message: 'Add your name, department and division before taking an exam.',
              action: TextButton(onPressed: () => _openProfileSheet(forced: true), child: const Text('Update')),
            ),
          ],
          if (blocked != null) ...[
            const SizedBox(height: 12),
            WarningBanner(title: 'Access disabled', message: blocked.departmentMessage ?? 'Access Disabled by Admin'),
          ],
          if (_exams.isEmpty)
            const EmptyState(
              icon: Icons.assignment_outlined,
              title: 'No exams yet',
              hint: 'Exams assigned to you will show up here.',
            ),
          if (active.isNotEmpty) ...[const SizedBox(height: 8), const SectionHeader('Active now'), ...active.map(_examCard)],
          if (upcoming.isNotEmpty) ...[const SizedBox(height: 8), const SectionHeader('Upcoming'), ...upcoming.map(_examCard)],
          if (completed.isNotEmpty) ...[
            const SizedBox(height: 8),
            SectionHeader('Completed', actionLabel: 'View all', onAction: () => setState(() => _tab = 1)),
            ...completed.take(3).map(_examCard),
          ],
          if (ended.isNotEmpty) ...[const SizedBox(height: 8), const SectionHeader('Closed'), ...ended.map(_examCard)],
        ],
      ),
    );
  }

  Widget _heroBanner() {
    final hour = DateTime.now().hour;
    final greeting = hour < 12 ? 'Good morning' : (hour < 17 ? 'Good afternoon' : 'Good evening');
    final name = (_user?.name ?? '').isEmpty ? 'Student' : _user!.name;
    final details = [
      _user?.enrollmentNumber,
      if ((_user?.department ?? '').isNotEmpty) _user!.department,
      if ((_user?.division ?? '').isNotEmpty) 'Div ${_user!.division}',
    ].whereType<String>().where((s) => s.isNotEmpty).join(' · ');

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(AppRadius.card),
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.indigo600, AppColors.indigo700],
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(greeting, style: TextStyle(color: Colors.white.withValues(alpha: 0.8), fontWeight: FontWeight.w600)),
                const SizedBox(height: 4),
                Text(name, style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
                if (details.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(details, style: TextStyle(color: Colors.white.withValues(alpha: 0.85))),
                ],
              ],
            ),
          ),
          Container(
            width: 52,
            height: 52,
            decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.18), borderRadius: BorderRadius.circular(16)),
            child: const Icon(Icons.menu_book_rounded, color: Colors.white, size: 28),
          ),
        ],
      ),
    );
  }

  Widget _statTile(String label, int value, IconData icon, Tone tone) {
    final c = tone.colors;
    final theme = Theme.of(context);
    return AppCard(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(color: c.background, borderRadius: BorderRadius.circular(10)),
            child: Icon(icon, size: 18, color: c.foreground),
          ),
          const SizedBox(height: 8),
          Text('$value', style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
          Text(label, style: theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
        ],
      ),
    );
  }

  StatusChip _statusChip(StudentExam exam) {
    if (exam.isSubmitted) return const StatusChip('Completed', tone: Tone.primary, icon: Icons.check);
    if (exam.isAdminStarted) return const StatusChip('Active Now', tone: Tone.success, dot: true);
    if (exam.status == 'completed') return const StatusChip('Ended');
    return const StatusChip('Scheduled', tone: Tone.warning);
  }

  Widget _examCard(StudentExam exam) {
    final theme = Theme.of(context);
    final muted = theme.colorScheme.onSurfaceVariant;
    return AppCard(
      margin: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(exam.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.titleMedium),
                    if (exam.subject.isNotEmpty)
                      Text(exam.subject, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: muted)),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              _statusChip(exam),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 16,
            runSpacing: 6,
            children: [
              _meta(Icons.timer_outlined, '${exam.durationMinutes} mins'),
              if (exam.startTime != null)
                _meta(Icons.event_outlined, DateFormat('dd MMM yyyy, hh:mm a').format(exam.startTime!.toLocal())),
            ],
          ),
          const SizedBox(height: 14),
          SizedBox(width: double.infinity, child: _actionButton(exam)),
        ],
      ),
    );
  }

  Widget _meta(IconData icon, String text) {
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: muted),
        const SizedBox(width: 6),
        Text(text, style: TextStyle(color: muted, fontWeight: FontWeight.w600, fontSize: 13)),
      ],
    );
  }

  /// Same decision tree as the web card's action area.
  Widget _actionButton(StudentExam exam) {
    if (exam.isSubmitted) {
      if (exam.resultsPublished) {
        final loading = _openingAttemptId == exam.attemptId;
        return OutlinedButton.icon(
          onPressed: loading ? null : () => _handleViewResults(exam.attemptId),
          icon: loading
              ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2))
              : const Icon(Icons.bar_chart_rounded),
          label: const Text('View Results'),
        );
      }
      return const _InfoStrip(text: 'Exam completed · results not published yet', tone: Tone.success);
    }
    if (!exam.departmentActive) {
      return _InfoStrip(text: exam.departmentMessage ?? 'Access Disabled by Admin', tone: Tone.danger);
    }
    if (exam.isAdminStarted) {
      return FilledButton.icon(
        onPressed: () => _handleEnterExam(exam.id),
        icon: const Icon(Icons.play_arrow_rounded),
        label: Text(exam.attemptStatus == 'in_progress' ? 'Resume Exam' : 'Start Exam'),
      );
    }
    if (exam.status == 'completed') return const _InfoStrip(text: 'Exam closed', tone: Tone.neutral);
    return OutlinedButton.icon(
      onPressed: () => _handleEnterExam(exam.id),
      icon: const Icon(Icons.hourglass_top_rounded),
      label: const Text('Enter Waiting Room'),
    );
  }

  // ---------------- Results ----------------

  Widget _resultsTab() {
    final theme = Theme.of(context);
    final submitted = _exams.where((e) => e.isSubmitted).toList();
    return RefreshIndicator(
      onRefresh: _fetchExams,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        children: [
          Text('My Results', style: theme.textTheme.headlineSmall),
          const SizedBox(height: 4),
          Text('Exams you have submitted.', style: TextStyle(color: theme.colorScheme.onSurfaceVariant)),
          const SizedBox(height: 16),
          if (!_loaded)
            const SkeletonList(count: 3, padding: EdgeInsets.zero)
          else if (submitted.isEmpty)
            const EmptyState(
              icon: Icons.assignment_turned_in_outlined,
              title: 'No results yet',
              hint: 'Submitted exams and their results appear here.',
            )
          else
            for (final exam in submitted)
              AppCard(
                margin: const EdgeInsets.only(bottom: 12),
                onTap: exam.resultsPublished ? () => _handleViewResults(exam.attemptId) : null,
                child: Row(
                  children: [
                    Container(
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(
                        color: theme.colorScheme.primaryContainer,
                        borderRadius: BorderRadius.circular(AppRadius.field),
                      ),
                      child: Icon(Icons.description_outlined, color: theme.colorScheme.onPrimaryContainer),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(exam.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                          const SizedBox(height: 4),
                          exam.resultsPublished
                              ? const StatusChip('Published', tone: Tone.success)
                              : const StatusChip('Awaiting results', tone: Tone.warning),
                        ],
                      ),
                    ),
                    if (exam.resultsPublished)
                      _openingAttemptId == exam.attemptId
                          ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
                          : Icon(Icons.chevron_right, color: theme.colorScheme.outline),
                  ],
                ),
              ),
        ],
      ),
    );
  }

  // ---------------- More ----------------

  Widget _moreTab() {
    final theme = Theme.of(context);
    final name = (_user?.name ?? '').isEmpty ? 'Student' : _user!.name;
    final initials = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).take(2).map((p) => p[0].toUpperCase()).join();

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
      children: [
        Text('More', style: theme.textTheme.headlineSmall),
        const SizedBox(height: 16),
        AppCard(
          child: Row(
            children: [
              CircleAvatar(
                radius: 28,
                backgroundColor: theme.colorScheme.primaryContainer,
                child: Text(initials, style: TextStyle(color: theme.colorScheme.onPrimaryContainer, fontWeight: FontWeight.w800, fontSize: 18)),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, style: theme.textTheme.titleMedium),
                    if ((_user?.enrollmentNumber ?? '').isNotEmpty)
                      Text(_user!.enrollmentNumber!, style: TextStyle(color: theme.colorScheme.onSurfaceVariant)),
                    if ((_user?.department ?? '').isNotEmpty)
                      Text(
                        '${_user!.department}${(_user?.division ?? '').isNotEmpty ? ' · Div ${_user!.division}' : ''}',
                        style: TextStyle(color: theme.colorScheme.onSurfaceVariant),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        AppCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.edit_outlined),
                title: const Text('Edit profile'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => _openProfileSheet(),
              ),
              const Divider(indent: 16, endIndent: 16),
              ListTile(
                leading: const Icon(Icons.travel_explore_outlined),
                title: const Text('Look up results by enrollment'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const PublicResultsPage())),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(foregroundColor: theme.colorScheme.error),
          onPressed: _handleLogout,
          icon: const Icon(Icons.logout),
          label: const Text('Sign out'),
        ),
      ],
    );
  }

  Widget _maintenanceView() {
    final theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: AppCard(
              padding: const EdgeInsets.all(28),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.construction_rounded, color: AppColors.amber500, size: 52),
                  const SizedBox(height: 16),
                  Text('System Maintenance', style: theme.textTheme.titleLarge),
                  const SizedBox(height: 8),
                  Text(_maintenanceMessage!, textAlign: TextAlign.center, style: TextStyle(color: theme.colorScheme.onSurfaceVariant)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Non-interactive status strip used in place of an action button.
class _InfoStrip extends StatelessWidget {
  final String text;
  final Tone tone;
  const _InfoStrip({required this.text, required this.tone});

  @override
  Widget build(BuildContext context) {
    final c = tone.colors;
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 13, horizontal: 12),
      decoration: BoxDecoration(color: c.background, borderRadius: BorderRadius.circular(AppRadius.button)),
      child: Text(text, textAlign: TextAlign.center, style: TextStyle(color: c.foreground, fontWeight: FontWeight.w700)),
    );
  }
}

/// "Complete Your Profile" form. Pops with the updated [AppUser] on success.
class _ProfileSheet extends StatefulWidget {
  final AppUser? user;
  final bool forced;
  const _ProfileSheet({required this.user, required this.forced});

  @override
  State<_ProfileSheet> createState() => _ProfileSheetState();
}

class _ProfileSheetState extends State<_ProfileSheet> {
  static const _departments = ['MSC-IT Noon', 'MCA', 'IMCA', 'MSc-IT intigrated'];
  static const _divisions = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

  final _formKey = GlobalKey<FormState>();
  late final _nameCtrl = TextEditingController(text: widget.user?.name == 'Demo Student' ? '' : (widget.user?.name ?? ''));
  // Only pre-select values the dropdowns actually offer (an unknown value would assert).
  late String? _dept = _departments.contains(widget.user?.department) ? widget.user?.department : null;
  late String? _div = _divisions.contains(widget.user?.division) ? widget.user?.division : null;
  bool _saving = false;
  String? _error;

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final updated = await StudentService.instance.updateProfile(name: _nameCtrl.text.trim(), department: _dept!, division: _div!);
      await AuthService.instance.setUser(updated);
      final user = await AuthService.instance.getUser();
      if (mounted) Navigator.of(context).pop(user);
    } catch (_) {
      if (mounted) setState(() => _error = 'Failed to update profile');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return PopScope(
      canPop: !widget.forced,
      child: Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(20, widget.forced ? 24 : 0, 20, 24),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(widget.forced ? 'Complete Your Profile' : 'Edit Profile', style: theme.textTheme.titleLarge),
                const SizedBox(height: 4),
                Text('Please provide your details before taking an exam.', style: TextStyle(color: theme.colorScheme.onSurfaceVariant)),
                const SizedBox(height: 20),
                TextFormField(
                  controller: _nameCtrl,
                  textCapitalization: TextCapitalization.words,
                  decoration: const InputDecoration(labelText: 'Full Name', prefixIcon: Icon(Icons.person_outline)),
                  validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
                ),
                const SizedBox(height: 14),
                DropdownButtonFormField<String>(
                  initialValue: _dept,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Department', prefixIcon: Icon(Icons.apartment_outlined)),
                  items: _departments.map((d) => DropdownMenuItem(value: d, child: Text(d))).toList(),
                  onChanged: (v) => setState(() => _dept = v),
                  validator: (v) => v == null ? 'Required' : null,
                ),
                const SizedBox(height: 14),
                DropdownButtonFormField<String>(
                  initialValue: _div,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Division', prefixIcon: Icon(Icons.tag)),
                  items: _divisions.map((d) => DropdownMenuItem(value: d, child: Text(d))).toList(),
                  onChanged: (v) => setState(() => _div = v),
                  validator: (v) => v == null ? 'Required' : null,
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  WarningBanner(message: _error!, icon: Icons.error_outline),
                ],
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: _saving ? null : _save,
                  child: _saving
                      ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                      : const Text('Save Profile'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
