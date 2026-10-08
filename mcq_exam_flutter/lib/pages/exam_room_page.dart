import 'dart:async';
import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_windowmanager_plus/flutter_windowmanager_plus.dart';
import 'package:intl/intl.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../core/widgets/widgets.dart';
import '../models/attempt_session.dart';
import '../models/exam.dart';
import '../models/user.dart';
import '../proctoring/proctoring_controller.dart';
import '../services/auth_service.dart';
import '../services/student_service.dart';
import '../theme/app_theme.dart';
import '../widgets/camera_pip.dart';
import '../widgets/freeze_overlay.dart';

/// Direct port of ExamRoom.tsx: waiting room -> proctoring gate -> timed
/// question flow -> submit. See proctoring/proctoring_controller.dart for
/// how the browser-only anti-cheat layer maps onto native Android.
class ExamRoomPage extends StatefulWidget {
  final String examId;
  const ExamRoomPage({super.key, required this.examId});

  @override
  State<ExamRoomPage> createState() => _ExamRoomPageState();
}

class _ExamRoomPageState extends State<ExamRoomPage> with WidgetsBindingObserver {
  bool _loading = true;
  StudentExam? _examInfo;
  Timer? _waitingPollTimer;
  Timer? _waitingTickTimer;
  int _waitingSecondsLeft = 0;

  AppUser? _user;
  ProctoringController? _proctoring;

  bool _hasStarted = false;
  AttemptSession? _session;
  final Map<String, String> _answers = {};
  int _currentIdx = 0;
  final Set<int> _viewed = {0};
  int _timeLeft = 0;
  DateTime? _examEndsAt;
  Timer? _examTimer;
  bool _submitting = false;
  bool _hasAutoSubmitted = false;
  bool _isProctorReady = false;
  bool _isFrozen = false;
  bool _focusLost = false;
  DateTime? _startedClientTime;

  bool get _duringGracePeriod =>
      _startedClientTime == null || DateTime.now().difference(_startedClientTime!) < const Duration(seconds: 10);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    _user = await AuthService.instance.getUser();
    final enrollment = _user?.enrollmentNumber ?? _user?.id ?? '';
    _proctoring = ProctoringController(examId: widget.examId, enrollmentNumber: enrollment)
      ..onReady = () {
        if (mounted) setState(() => _isProctorReady = true);
      }
      ..onFreezeChange = (frozen) {
        if (mounted) setState(() => _isFrozen = frozen);
      }
      ..onPhoneViolation = _handlePhoneViolation;
    unawaited(_proctoring!.init());

    await _fetchExamInfo();
    _waitingPollTimer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (!_hasStarted) _fetchExamInfo();
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Closest native equivalent of the web app's visibilitychange/blur
    // tab-switch detection.
    if (!_hasStarted || _submitting || _duringGracePeriod) return;
    if (state == AppLifecycleState.paused || state == AppLifecycleState.inactive) {
      if (!_focusLost) {
        _focusLost = true;
        _logViolation('tab_switch', 'Switched app or minimized');
      }
    } else if (state == AppLifecycleState.resumed) {
      _focusLost = false;
    }
  }

  Future<void> _fetchExamInfo() async {
    try {
      final exam = await StudentService.instance.fetchExam(widget.examId);
      unawaited(StudentService.instance.enterExam(widget.examId));
      if (!mounted) return;
      setState(() {
        _examInfo = exam;
        if (!_hasStarted) _loading = false;
      });
      _updateWaitingCountdown();
    } catch (_) {
      if (mounted) Navigator.of(context).pop();
    }
  }

  void _updateWaitingCountdown() {
    final start = _examInfo?.startTime;
    _waitingTickTimer?.cancel();
    if (_hasStarted || start == null) return;
    void tick() {
      final diff = start.difference(DateTime.now()).inSeconds;
      if (mounted) setState(() => _waitingSecondsLeft = diff > 0 ? diff : 0);
    }
    tick();
    _waitingTickTimer = Timer.periodic(const Duration(seconds: 1), (_) => tick());
  }

  Future<void> _initExam() async {
    if (_proctoring!.loading) return;
    if (_proctoring!.proctored) {
      final live = _proctoring!.cameraController?.value.isInitialized ?? false;
      if (!live) {
        final ok = await _proctoring!.requestCamera();
        if (!ok) {
          _showAlert('Camera verification is mandatory for this proctored exam. Please allow camera permissions to proceed.');
          return;
        }
      }
    }

    setState(() => _loading = true);
    try {
      final session = await StudentService.instance.startExam(widget.examId);
      _session = session;
      _answers
        ..clear()
        ..addAll(session.answers);

      final started = session.startedAt ?? DateTime.now();
      _examEndsAt = started
          .add(Duration(minutes: session.durationMinutes))
          .add(Duration(milliseconds: session.deadlineExtensionMs));
      final remaining = _examEndsAt!.difference(DateTime.now()).inSeconds;

      await WakelockPlus.enable();
      await FlutterWindowManagerPlus.setSecure(true);

      setState(() {
        _timeLeft = remaining > 0 ? remaining : 0;
        _hasStarted = true;
        _loading = false;
        _currentIdx = 0;
        _viewed
          ..clear()
          ..add(0);
      });
      _startedClientTime = DateTime.now();
      _waitingPollTimer?.cancel();
      _waitingTickTimer?.cancel();
      _startExamTimer();
    } catch (e) {
      _showAlert('Failed to start exam: ${e.toString().replaceFirst('ApiException: ', '')}');
      setState(() => _loading = false);
    }
  }

  Future<void> _refreshConnection() async {
    setState(() => _loading = true);
    try {
      final session = await StudentService.instance.startExam(widget.examId);
      _session = session;
      _answers
        ..clear()
        ..addAll(session.answers);
      final started = session.startedAt ?? DateTime.now();
      _examEndsAt = started
          .add(Duration(minutes: session.durationMinutes))
          .add(Duration(milliseconds: session.deadlineExtensionMs));
      final remaining = _examEndsAt!.difference(DateTime.now()).inSeconds;
      setState(() => _timeLeft = remaining > 0 ? remaining : 0);
    } catch (_) {}
    if (mounted) setState(() => _loading = false);
  }

  void _startExamTimer() {
    _examTimer?.cancel();
    _examTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (_isFrozen || !_isProctorReady) return;
      final remaining = _examEndsAt!.difference(DateTime.now()).inSeconds;
      if (remaining <= 0) {
        setState(() => _timeLeft = 0);
        _examTimer?.cancel();
        _autoSubmitOnTimeout();
      } else {
        setState(() => _timeLeft = remaining);
      }
    });
  }

  void _autoSubmitOnTimeout() {
    if (_hasAutoSubmitted || _submitting) return;
    _hasAutoSubmitted = true;
    _submitExam(isAuto: true);
  }

  Future<void> _saveAnswer(String questionId, String option) async {
    setState(() => _answers[questionId] = option);
    try {
      await StudentService.instance.saveAnswer(_session!.attemptId, questionId, option);
    } catch (_) {
      // Kept locally even if the sync fails, matching the web client.
    }
  }

  Future<void> _logViolation(String type, String reason) async {
    if (_submitting || !_hasStarted) return;
    try {
      final (_, autoSubmitted) = await StudentService.instance.logViolation(_session!.attemptId, type);
      if (autoSubmitted) {
        _showAlert('CRITICAL: $reason. You have violated the exam rules. Your exam has been automatically submitted.')
            .then((_) => _exitToDashboard());
      } else {
        _showAlert('WARNING: $reason. You have violated exam rules.');
      }
    } catch (_) {}
  }

  void _handlePhoneViolation() {
    if (!mounted) return;
    _showAlert('MALPRACTICE DETECTED: Mobile phone detected in camera view! Your exam has been automatically submitted.')
        .then((_) => _exitToDashboard());
  }

  Future<void> _submitExam({bool isAuto = false}) async {
    if (_session == null || _submitting) return;
    setState(() => _submitting = true);
    try {
      await StudentService.instance.submitExam(_session!.attemptId, _answers, isAuto: isAuto);
      unawaited(StudentService.instance.submitExamEnterFlag(widget.examId));
      _exitToDashboard();
    } catch (_) {
      if (isAuto) {
        await _showAlert('CRITICAL: Rule violation detected. Your exam has been locked. Please reconnect to network to sync the final state.');
        _exitToDashboard();
      } else {
        await _showAlert('Failed to submit exam. Please check your network and try again.');
        if (mounted) setState(() => _submitting = false);
      }
    }
  }

  void _exitToDashboard() {
    if (!mounted) return;
    Navigator.of(context).popUntil((r) => r.isFirst);
  }

  Future<void> _showAlert(String message) {
    final critical = message.startsWith('CRITICAL') || message.startsWith('MALPRACTICE');
    return showDialog(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => AlertDialog(
        icon: Icon(
          critical ? Icons.gpp_bad_outlined : Icons.warning_amber_rounded,
          color: critical ? Theme.of(dialogContext).colorScheme.error : AppColors.amber500,
          size: 40,
        ),
        content: Text(message, textAlign: TextAlign.center),
        actions: [FilledButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('OK'))],
      ),
    );
  }

  Future<void> _handleBackAttempt() async {
    if (_hasStarted && !_submitting) {
      _logViolation('navigation_attempt', 'Attempted to go back');
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    SystemChrome.setPreferredOrientations(DeviceOrientation.values);
    _waitingPollTimer?.cancel();
    _waitingTickTimer?.cancel();
    _examTimer?.cancel();
    _proctoring?.dispose();
    WakelockPlus.disable();
    FlutterWindowManagerPlus.setSecure(false);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_hasStarted || _submitting,
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop) _handleBackAttempt();
      },
      child: _buildBody(),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const Scaffold(
        backgroundColor: AppColors.slate900,
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              AppLogo(size: 64, radius: 18),
              SizedBox(height: 24),
              SizedBox(width: 28, height: 28, child: CircularProgressIndicator(strokeWidth: 3, color: Colors.white)),
              SizedBox(height: 16),
              Text('STARTING SECURELY...',
                  style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, letterSpacing: 2, fontSize: 12)),
            ],
          ),
        ),
      );
    }
    if (!_hasStarted) return _waitingRoom();
    return _examTakingView();
  }

  // ---- Waiting room ----

  Widget _waitingRoom() {
    final theme = Theme.of(context);
    final exam = _examInfo;
    final isUpcoming = _waitingSecondsLeft > 0;
    final proctored = _proctoring?.proctored ?? false;
    final cameraReady = _proctoring?.cameraController?.value.isInitialized ?? false;

    return Scaffold(
      appBar: AppBar(title: const Text('Waiting Room')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
          children: [
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(exam?.title ?? 'Exam', style: theme.textTheme.titleLarge),
                  const SizedBox(height: 6),
                  Text(
                    exam?.description.isNotEmpty == true ? exam!.description : 'Please read the instructions carefully before starting.',
                    style: TextStyle(color: theme.colorScheme.onSurfaceVariant),
                  ),
                  const SizedBox(height: 12),
                  Wrap(spacing: 8, runSpacing: 8, children: [
                    StatusChip('${exam?.durationMinutes ?? 0} mins', tone: Tone.primary, icon: Icons.timer_outlined),
                    if (exam?.startTime != null)
                      StatusChip(DateFormat('dd MMM, hh:mm a').format(exam!.startTime!.toLocal()), icon: Icons.event_outlined),
                    if (proctored) const StatusChip('Proctored', tone: Tone.warning, icon: Icons.videocam_outlined),
                  ]),
                ],
              ),
            ),
            if (proctored) ...[const SizedBox(height: 12), _cameraVerificationCard(cameraReady)],
            const SizedBox(height: 12),
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Rules & Regulations', style: theme.textTheme.titleMedium),
                  const SizedBox(height: 12),
                  _rule(Icons.timer_outlined, 'The exam will automatically submit when the timer ends. Duration: ${exam?.durationMinutes ?? 0} minutes.'),
                  _rule(Icons.phonelink_lock_outlined, 'Do not leave the app or switch to another app during the exam.'),
                  _rule(Icons.screenshot_monitor_outlined, 'The screen will be locked to prevent screenshots and screen recording.'),
                  if ((exam?.negativeMarkingValue ?? 0) > 0)
                    _rule(Icons.remove_circle_outline,
                        'This exam has negative marking. Each incorrect answer deducts ${exam!.negativeMarkingValue} marks.',
                        warn: true),
                ],
              ),
            ),
            const SizedBox(height: 20),
            if (isUpcoming)
              _countdownPill()
            else if (exam?.status == 'active')
              (proctored && !cameraReady)
                  ? FilledButton.icon(
                      onPressed: () => _proctoring!.startProctoringManually().then((_) {
                        if (mounted) setState(() {});
                      }),
                      icon: const Icon(Icons.camera_alt_outlined),
                      label: const Text('Grant Camera Permission to Start'),
                    )
                  : FilledButton.icon(
                      onPressed: _initExam,
                      style: FilledButton.styleFrom(backgroundColor: AppColors.emerald600),
                      icon: const Icon(Icons.flag_outlined),
                      label: Text(exam?.attemptStatus == 'in_progress' ? 'Resume Exam' : 'Start Exam'),
                    )
            else
              const WarningBanner(
                tone: Tone.neutral,
                icon: Icons.hourglass_empty_rounded,
                message: 'Waiting for the admin to start this exam...',
              ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: () => Navigator.of(context).pop(),
              icon: const Icon(Icons.logout),
              label: const Text('Leave Waiting Room'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _countdownPill() {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 12),
      decoration: BoxDecoration(color: scheme.primaryContainer, borderRadius: BorderRadius.circular(AppRadius.button)),
      child: Column(
        children: [
          Text('Starts in', style: TextStyle(color: scheme.onPrimaryContainer, fontWeight: FontWeight.w600)),
          const SizedBox(height: 4),
          Text(
            _formatDuration(_waitingSecondsLeft),
            style: TextStyle(
              color: scheme.onPrimaryContainer,
              fontSize: 28,
              fontWeight: FontWeight.w800,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
  }

  Widget _cameraVerificationCard(bool cameraReady) {
    final theme = Theme.of(context);
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.videocam_outlined, color: theme.colorScheme.primary),
              const SizedBox(width: 10),
              Expanded(child: Text('Camera Verification', style: theme.textTheme.titleMedium)),
              cameraReady
                  ? const StatusChip('Active', tone: Tone.success, dot: true)
                  : const StatusChip('Action Needed', tone: Tone.warning),
            ],
          ),
          const SizedBox(height: 12),
          if (cameraReady && _proctoring?.cameraController != null)
            ClipRRect(
              borderRadius: BorderRadius.circular(AppRadius.banner),
              child: SizedBox(
                height: 160,
                width: double.infinity,
                child: Transform.flip(flipX: true, child: CameraPreview(_proctoring!.cameraController!)),
              ),
            )
          else ...[
            Text(
              'This exam is proctored. Allow camera access and check your preview before you start.',
              style: TextStyle(color: theme.colorScheme.onSurfaceVariant),
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: () => _proctoring!.requestCamera().then((_) {
                  if (mounted) setState(() {});
                }),
                icon: const Icon(Icons.camera_alt_outlined),
                label: const Text('Grant Camera Access & Preview'),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _rule(IconData icon, String text, {bool warn = false}) {
    final theme = Theme.of(context);
    final color = warn ? theme.colorScheme.error : theme.colorScheme.onSurfaceVariant;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: color),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: TextStyle(
                color: warn ? theme.colorScheme.error : theme.colorScheme.onSurface,
                fontWeight: warn ? FontWeight.w700 : FontWeight.normal,
                height: 1.35,
              ),
            ),
          ),
        ],
      ),
    );
  }

  String _formatDuration(int secs) {
    final h = secs ~/ 3600;
    final m = (secs % 3600) ~/ 60;
    final s = secs % 60;
    if (h > 0) return '${h.toString().padLeft(2, '0')}:${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
    return '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
  }

  // ---- Exam taking ----

  Widget _examTakingView() {
    final questions = _session?.questions ?? [];
    final currentQ = _currentIdx < questions.length ? questions[_currentIdx] : null;
    final attemptedCount = _answers.values.where((v) => v.isNotEmpty).length;
    final isLowTime = _timeLeft > 0 && _timeLeft <= 300;

    return Scaffold(
      endDrawer: _navigatorDrawer(questions, attemptedCount),
      body: SafeArea(
        child: Stack(
          children: [
            Column(
              children: [
                _examHeader(isLowTime, attemptedCount, questions.length),
                Expanded(
                  child: !_isProctorReady
                      ? const Center(child: CircularProgressIndicator())
                      : (currentQ == null
                          ? const Center(
                              child: EmptyState(
                                icon: Icons.quiz_outlined,
                                title: 'No questions available',
                                hint: 'The admin has not added questions to this exam yet.',
                              ),
                            )
                          : SingleChildScrollView(
                              padding: const EdgeInsets.fromLTRB(16, 16, 16, 120),
                              child: _questionCard(currentQ, questions.length),
                            )),
                ),
              ],
            ),
            if (_proctoring?.cameraController != null)
              CameraPip(controller: _proctoring!.cameraController!, visible: _proctoring!.sessionStarted),
            FreezeOverlay(visible: _isFrozen),
            if (_focusLost)
              Positioned.fill(
                child: GestureDetector(
                  onTap: () => setState(() => _focusLost = false),
                  child: Container(
                    color: Colors.black,
                    alignment: Alignment.center,
                    padding: const EdgeInsets.all(24),
                    child: const Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(Icons.warning_amber_rounded, color: AppColors.rose500, size: 56),
                        SizedBox(height: 16),
                        Text('Focus Lost', style: TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.bold)),
                        SizedBox(height: 8),
                        Text('Tap here to return to your exam. Leaving the app is a violation.',
                            textAlign: TextAlign.center, style: TextStyle(color: Colors.white70)),
                      ],
                    ),
                  ),
                ),
              ),
            if (_submitting) _submittingOverlay(),
          ],
        ),
      ),
    );
  }

  Widget _examHeader(bool isLowTime, int attempted, int total) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final timerColors = isLowTime ? Tone.danger.colors : const ToneColors(AppColors.indigo50, AppColors.indigo700);
    return Material(
      color: scheme.surface,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 8, 10),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _examInfo?.title ?? 'Exam in Progress',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleMedium,
                      ),
                      Text(
                        isLowTime ? 'Time is running out!' : '$attempted of $total answered',
                        style: TextStyle(
                          color: isLowTime ? scheme.error : scheme.onSurfaceVariant,
                          fontWeight: isLowTime ? FontWeight.w700 : FontWeight.w500,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(color: timerColors.background, borderRadius: BorderRadius.circular(AppRadius.field)),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.timer_outlined, size: 18, color: timerColors.foreground),
                      const SizedBox(width: 6),
                      Text(
                        _formatDuration(_timeLeft),
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          color: timerColors.foreground,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(tooltip: 'Refresh connection', icon: const Icon(Icons.refresh), onPressed: _refreshConnection),
                Builder(
                  builder: (context) => IconButton(
                    tooltip: 'Question navigator',
                    icon: const Icon(Icons.grid_view_rounded),
                    onPressed: () => Scaffold.of(context).openEndDrawer(),
                  ),
                ),
              ],
            ),
          ),
          LinearProgressIndicator(
            value: total == 0 ? 0 : attempted / total,
            minHeight: 3,
            backgroundColor: scheme.surfaceContainerHighest,
          ),
        ],
      ),
    );
  }

  Widget _questionCard(ExamQuestion q, int totalQuestions) {
    final theme = Theme.of(context);
    final selected = _answers[q.id];
    return AppCard(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Question ${_currentIdx + 1} of $totalQuestions',
                  style: theme.textTheme.labelLarge?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                ),
              ),
              StatusChip('${q.marks} ${q.marks == 1 ? 'Mark' : 'Marks'}', tone: Tone.primary),
            ],
          ),
          const SizedBox(height: 14),
          Text(q.questionText, style: theme.textTheme.titleMedium?.copyWith(fontSize: 18, height: 1.45)),
          const SizedBox(height: 18),
          for (final opt in const ['A', 'B', 'C', 'D'])
            if (q.optionFor(opt) != null) _optionButton(q, opt, selected == opt),
          const SizedBox(height: 8),
          _navigationButtons(totalQuestions),
        ],
      ),
    );
  }

  Widget _optionButton(ExamQuestion q, String opt, bool isSelected) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: isSelected ? scheme.primaryContainer : scheme.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.banner),
          side: BorderSide(color: isSelected ? scheme.primary : scheme.outlineVariant, width: isSelected ? 2 : 1),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => _saveAnswer(q.id, opt),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                Container(
                  width: 32,
                  height: 32,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: isSelected ? scheme.primary : scheme.surfaceContainer,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    opt,
                    style: TextStyle(fontWeight: FontWeight.w800, color: isSelected ? scheme.onPrimary : scheme.onSurfaceVariant),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Text(
                    q.optionFor(opt) ?? '',
                    style: TextStyle(
                      fontWeight: FontWeight.w600,
                      color: isSelected ? scheme.onPrimaryContainer : scheme.onSurface,
                    ),
                  ),
                ),
                if (isSelected) Icon(Icons.check_circle, color: scheme.primary),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _navigationButtons(int totalQuestions) {
    final unansweredIndices = <int>[
      for (var i = 0; i < totalQuestions; i++)
        if (!_answers.containsKey(_session!.questions[i].id) || _answers[_session!.questions[i].id]!.isEmpty) i
    ];
    final hasOtherUnanswered = unansweredIndices.any((i) => i != _currentIdx);
    final allViewedAndAnswered = _viewed.contains(totalQuestions - 1) && unansweredIndices.isEmpty;

    return Row(
      children: [
        if (hasOtherUnanswered)
          Expanded(
            child: OutlinedButton(
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.amber800,
                side: const BorderSide(color: AppColors.amber200),
                backgroundColor: AppColors.amber100,
              ),
              onPressed: () {
                final next = unansweredIndices.firstWhere((i) => i > _currentIdx, orElse: () => unansweredIndices.first);
                _goTo(next);
              },
              child: const Text('Skip'),
            ),
          ),
        if (hasOtherUnanswered) const SizedBox(width: 10),
        Expanded(
          child: allViewedAndAnswered
              ? FilledButton.icon(
                  onPressed: () => _showSubmitConfirm(totalQuestions),
                  icon: const Icon(Icons.send_rounded),
                  label: const Text('Submit'),
                )
              : FilledButton.tonalIcon(
                  onPressed: () {
                    if (_currentIdx == totalQuestions - 1) {
                      _goTo(unansweredIndices.isNotEmpty ? unansweredIndices.first : _currentIdx);
                    } else if (_viewed.contains(totalQuestions - 1)) {
                      final next = unansweredIndices.firstWhere((i) => i > _currentIdx, orElse: () => _currentIdx + 1);
                      _goTo(next.clamp(0, totalQuestions - 1));
                    } else {
                      _goTo(_currentIdx + 1);
                    }
                  },
                  iconAlignment: IconAlignment.end,
                  icon: const Icon(Icons.arrow_forward_rounded),
                  label: Text(_currentIdx == totalQuestions - 1 ? 'Review Skipped' : 'Next'),
                ),
        ),
      ],
    );
  }

  void _goTo(int index) {
    setState(() {
      _currentIdx = index;
      _viewed.add(index);
    });
  }

  Widget _navigatorDrawer(List<ExamQuestion> questions, int attemptedCount) {
    final theme = Theme.of(context);
    final skippedCount = _viewed.where((i) => i < questions.length && (!_answers.containsKey(questions[i].id) || _answers[questions[i].id]!.isEmpty)).length;
    final remainingCount = questions.length - attemptedCount - skippedCount;

    return Drawer(
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 8, 8),
              child: Row(
                children: [
                  Expanded(child: Text('Question Navigator', style: theme.textTheme.titleMedium)),
                  IconButton(tooltip: 'Close', icon: const Icon(Icons.close), onPressed: () => Navigator.of(context).pop()),
                ],
              ),
            ),
            Expanded(
              child: GridView.count(
                padding: const EdgeInsets.all(16),
                crossAxisCount: 4,
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                children: [
                  for (var i = 0; i < questions.length; i++) _navigatorCell(i, questions[i]),
                ],
              ),
            ),
            const Divider(),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  _legendRow('Attempted', theme.colorScheme.primary, attemptedCount),
                  _legendRow('Skipped', AppColors.amber400, skippedCount),
                  _legendRow('Remaining', theme.colorScheme.surface, remainingCount, border: true),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _navigatorCell(int i, ExamQuestion q) {
    final scheme = Theme.of(context).colorScheme;
    final isAnswered = _answers.containsKey(q.id) && _answers[q.id]!.isNotEmpty;
    final isCurrent = i == _currentIdx;
    final locked = i < _currentIdx;

    Color bg = scheme.surface;
    Color border = scheme.outlineVariant;
    Color fg = scheme.onSurfaceVariant;
    if (isAnswered) {
      bg = scheme.primary;
      border = scheme.primary;
      fg = scheme.onPrimary;
    } else if (_viewed.contains(i)) {
      bg = AppColors.amber400;
      border = AppColors.amber400;
      fg = Colors.white;
    }

    return Opacity(
      opacity: locked ? 0.5 : 1,
      child: Material(
        color: bg,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.field),
          side: BorderSide(color: isCurrent ? AppColors.indigo900 : border, width: isCurrent ? 2.5 : 1),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(AppRadius.field),
          onTap: locked
              ? null
              : () {
                  _goTo(i);
                  Navigator.of(context).pop();
                },
          child: Center(child: Text('${i + 1}', style: TextStyle(fontWeight: FontWeight.w800, color: fg))),
        ),
      ),
    );
  }

  Widget _legendRow(String label, Color color, int count, {bool border = false}) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Container(
            width: 14,
            height: 14,
            decoration: BoxDecoration(
              color: color,
              borderRadius: BorderRadius.circular(4),
              border: border ? Border.all(color: theme.colorScheme.outline) : null,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(child: Text(label, style: TextStyle(color: theme.colorScheme.onSurfaceVariant, fontWeight: FontWeight.w600))),
          Text('$count', style: const TextStyle(fontWeight: FontWeight.w800)),
        ],
      ),
    );
  }

  void _showSubmitConfirm(int totalQuestions) {
    final answered = _answers.values.where((v) => v.isNotEmpty).length;
    showDialog(
      context: context,
      builder: (dialogContext) => AlertDialog(
        icon: Icon(Icons.send_rounded, color: Theme.of(dialogContext).colorScheme.primary, size: 36),
        title: const Text('Submit Exam?'),
        content: Text(
          'You have answered $answered out of $totalQuestions questions. This action cannot be undone.',
          textAlign: TextAlign.center,
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('Cancel')),
          FilledButton(
            onPressed: () {
              Navigator.of(dialogContext).pop();
              _submitExam();
            },
            child: const Text('Yes, Submit'),
          ),
        ],
      ),
    );
  }

  Widget _submittingOverlay() {
    return Positioned.fill(
      child: Container(
        color: AppColors.slate900.withValues(alpha: 0.85),
        alignment: Alignment.center,
        padding: const EdgeInsets.all(24),
        child: const Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircularProgressIndicator(color: Colors.white),
            SizedBox(height: 20),
            Text('Submitting Exam...', style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.bold)),
            SizedBox(height: 8),
            Text('Please don\'t leave this screen while your exam is being submitted.',
                textAlign: TextAlign.center, style: TextStyle(color: Colors.white70)),
          ],
        ),
      ),
    );
  }
}
