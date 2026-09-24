import 'dart:async';
import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_windowmanager_plus/flutter_windowmanager_plus.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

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
    return showDialog(
      context: context,
      barrierDismissible: false,
      builder: (_) => AlertDialog(
        content: Text(message),
        actions: [TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('OK'))],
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
          child: Text('STARTING SECURELY...',
              style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, letterSpacing: 2, fontSize: 12)),
        ),
      );
    }
    if (!_hasStarted) return _waitingRoom();
    return _examTakingView();
  }

  // ---- Waiting room ----

  Widget _waitingRoom() {
    final exam = _examInfo;
    final isUpcoming = _waitingSecondsLeft > 0;
    final proctored = _proctoring?.proctored ?? false;
    final cameraReady = _proctoring?.cameraController?.value.isInitialized ?? false;

    return Scaffold(
      backgroundColor: AppColors.slate50,
      appBar: AppBar(title: Text(exam?.title ?? 'Exam')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(exam?.description.isNotEmpty == true ? exam!.description : 'Please read the instructions carefully before starting.',
                style: const TextStyle(color: AppColors.slate500)),
            const SizedBox(height: 20),
            if (proctored) _cameraVerificationCard(cameraReady),
            if (proctored) const SizedBox(height: 20),
            const Text('Rules & Regulations', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: AppColors.slate800)),
            const SizedBox(height: 10),
            _rule('The exam will automatically submit when the timer ends. Duration: ${exam?.durationMinutes ?? 0} minutes.'),
            _rule('Do not leave the app or switch to another app during the exam.'),
            _rule('The screen will be locked to prevent screenshots and screen recording.'),
            if ((exam?.negativeMarkingValue ?? 0) > 0)
              _rule('This exam has negative marking. Each incorrect answer deducts ${exam!.negativeMarkingValue} marks.', warn: true),
            const SizedBox(height: 24),
            if (isUpcoming)
              _pillBox('Starts in: ${_formatDuration(_waitingSecondsLeft)}', AppColors.slate100, AppColors.slate700)
            else if (exam?.status == 'active')
              (proctored && !cameraReady)
                  ? ElevatedButton.icon(
                      onPressed: () => _proctoring!.startProctoringManually().then((_) => setState(() {})),
                      icon: const Icon(Icons.camera_alt),
                      label: const Text('Grant Camera Permission to Start Exam'),
                    )
                  : ElevatedButton.icon(
                      onPressed: _initExam,
                      icon: const Icon(Icons.flag),
                      style: ElevatedButton.styleFrom(backgroundColor: AppColors.emerald600),
                      label: Text(exam?.attemptStatus == 'in_progress' ? 'Resume Exam' : 'Start Exam'),
                    )
            else
              _pillBox('Waiting for Admin to start...', AppColors.slate100, AppColors.slate500),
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

  Widget _cameraVerificationCard(bool cameraReady) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: AppColors.indigo50, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.indigo100)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.camera_alt, color: AppColors.indigo600),
              const SizedBox(width: 10),
              const Expanded(
                child: Text('Camera Verification Required', style: TextStyle(fontWeight: FontWeight.bold, color: AppColors.slate900)),
              ),
              cameraReady
                  ? _pillBox('Active', AppColors.emerald100, AppColors.emerald800, small: true)
                  : _pillBox('Action Needed', AppColors.amber100, AppColors.amber800, small: true),
            ],
          ),
          const SizedBox(height: 12),
          if (cameraReady && _proctoring?.cameraController != null)
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: SizedBox(
                height: 140,
                child: Transform.flip(flipX: true, child: CameraPreview(_proctoring!.cameraController!)),
              ),
            )
          else
            ElevatedButton.icon(
              onPressed: () => _proctoring!.requestCamera().then((_) => setState(() {})),
              icon: const Icon(Icons.camera_alt),
              label: const Text('Grant Camera Access & Preview'),
            ),
        ],
      ),
    );
  }

  Widget _rule(String text, {bool warn = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Container(width: 6, height: 6, decoration: BoxDecoration(color: warn ? AppColors.rose500 : AppColors.slate400, shape: BoxShape.circle)),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(text, style: TextStyle(color: warn ? AppColors.rose700 : AppColors.slate600, fontWeight: warn ? FontWeight.bold : FontWeight.normal)),
          ),
        ],
      ),
    );
  }

  Widget _pillBox(String text, Color bg, Color fg, {bool small = false}) {
    return Container(
      width: small ? null : double.infinity,
      padding: EdgeInsets.symmetric(horizontal: small ? 10 : 16, vertical: small ? 5 : 16),
      alignment: Alignment.center,
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(small ? 20 : 12)),
      child: Text(text, style: TextStyle(color: fg, fontWeight: FontWeight.bold, fontSize: small ? 11 : 14)),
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
      backgroundColor: AppColors.slate50,
      endDrawer: _navigatorDrawer(questions, attemptedCount),
      body: SafeArea(
        child: Stack(
          children: [
            Column(
              children: [
                _examHeader(isLowTime),
                Expanded(
                  child: !_isProctorReady
                      ? const Center(child: CircularProgressIndicator(color: AppColors.indigo600))
                      : (currentQ == null
                          ? const Center(child: Text('No questions available for this exam.'))
                          : SingleChildScrollView(
                              padding: const EdgeInsets.all(20),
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

  Widget _examHeader(bool isLowTime) {
    return Container(
      color: AppColors.white,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Exam in Progress', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                if (isLowTime)
                  const Text('Time is running out!', style: TextStyle(color: AppColors.rose600, fontWeight: FontWeight.bold, fontSize: 10)),
              ],
            ),
          ),
          Builder(
            builder: (context) => IconButton(icon: const Icon(Icons.grid_view), onPressed: () => Scaffold.of(context).openEndDrawer()),
          ),
          IconButton(icon: const Icon(Icons.refresh), onPressed: _refreshConnection),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: isLowTime ? AppColors.rose50 : AppColors.slate50,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: isLowTime ? AppColors.rose200 : AppColors.slate200),
            ),
            child: Text(
              _formatDuration(_timeLeft),
              style: TextStyle(fontWeight: FontWeight.bold, fontFamily: 'monospace', color: isLowTime ? AppColors.rose700 : AppColors.slate800),
            ),
          ),
        ],
      ),
    );
  }

  Widget _questionCard(ExamQuestion q, int totalQuestions) {
    final selected = _answers[q.id];
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(18), border: Border.all(color: AppColors.slate200)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('QUESTION ${_currentIdx + 1} OF $totalQuestions',
                  style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppColors.slate400, letterSpacing: 0.5)),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(color: AppColors.slate100, borderRadius: BorderRadius.circular(6)),
                child: Text('${q.marks} Marks', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppColors.slate600)),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Text(q.questionText, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold, color: AppColors.slate900, height: 1.4)),
          const SizedBox(height: 20),
          for (final opt in ['A', 'B', 'C', 'D'])
            if (q.optionFor(opt) != null) _optionButton(q, opt, selected == opt),
          const SizedBox(height: 12),
          _navigationButtons(totalQuestions),
        ],
      ),
    );
  }

  Widget _optionButton(ExamQuestion q, String opt, bool isSelected) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () => _saveAnswer(q.id, opt),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: isSelected ? AppColors.indigo50 : AppColors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: isSelected ? AppColors.indigo600 : AppColors.slate200, width: 2),
          ),
          child: Row(
            children: [
              Container(
                width: 22,
                height: 22,
                alignment: Alignment.center,
                decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: isSelected ? AppColors.indigo600 : AppColors.slate300, width: 2)),
                child: isSelected ? Container(width: 10, height: 10, decoration: const BoxDecoration(color: AppColors.indigo600, shape: BoxShape.circle)) : null,
              ),
              const SizedBox(width: 14),
              Expanded(child: Text(q.optionFor(opt) ?? '', style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.slate700))),
            ],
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
      mainAxisAlignment: MainAxisAlignment.end,
      children: [
        if (hasOtherUnanswered)
          TextButton(
            style: TextButton.styleFrom(backgroundColor: AppColors.amber100, foregroundColor: AppColors.amber700),
            onPressed: () {
              final next = unansweredIndices.firstWhere((i) => i > _currentIdx, orElse: () => unansweredIndices.first);
              _goTo(next);
            },
            child: const Text('SKIP'),
          ),
        const SizedBox(width: 10),
        if (allViewedAndAnswered)
          ElevatedButton(onPressed: () => _showSubmitConfirm(totalQuestions), child: const Text('SUBMIT'))
        else
          OutlinedButton(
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
            child: Text(_currentIdx == totalQuestions - 1 ? 'REVIEW SKIPPED' : 'NEXT'),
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
    final skippedCount = _viewed.where((i) => !_answers.containsKey(questions[i].id) || _answers[questions[i].id]!.isEmpty).length;
    final remainingCount = questions.length - attemptedCount - skippedCount;

    return Drawer(
      child: SafeArea(
        child: Column(
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              color: AppColors.slate50,
              child: const Text('NAVIGATOR', style: TextStyle(fontWeight: FontWeight.bold, letterSpacing: 1, color: AppColors.slate600)),
            ),
            Expanded(
              child: GridView.count(
                padding: const EdgeInsets.all(16),
                crossAxisCount: 4,
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                children: [
                  for (var i = 0; i < questions.length; i++)
                    _navigatorCell(i, questions[i]),
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.all(16),
              color: AppColors.slate50,
              child: Column(
                children: [
                  _legendRow('Attempted', AppColors.indigo600, attemptedCount),
                  _legendRow('Skipped', AppColors.amber400, skippedCount),
                  _legendRow('Remaining', AppColors.white, remainingCount, border: true),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _navigatorCell(int i, ExamQuestion q) {
    final isAnswered = _answers.containsKey(q.id) && _answers[q.id]!.isNotEmpty;
    final isCurrent = i == _currentIdx;
    final locked = i < _currentIdx;

    Color bg = AppColors.white;
    Color border = AppColors.slate200;
    Color fg = AppColors.slate600;
    if (isAnswered) {
      bg = AppColors.indigo600;
      border = AppColors.indigo600;
      fg = Colors.white;
    } else if (_viewed.contains(i)) {
      bg = AppColors.amber400;
      border = AppColors.amber400;
      fg = Colors.white;
    }

    return InkWell(
      onTap: locked
          ? null
          : () {
              _goTo(i);
              Navigator.of(context).pop();
            },
      borderRadius: BorderRadius.circular(10),
      child: Opacity(
        opacity: locked ? 0.5 : 1,
        child: Container(
          decoration: BoxDecoration(
            color: bg,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: isCurrent ? AppColors.indigo500 : border, width: isCurrent ? 2.5 : 1.5),
          ),
          alignment: Alignment.center,
          child: Text('${i + 1}', style: TextStyle(fontWeight: FontWeight.bold, color: fg)),
        ),
      ),
    );
  }

  Widget _legendRow(String label, Color color, int count, {bool border = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            children: [
              Container(
                width: 14,
                height: 14,
                decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(4), border: border ? Border.all(color: AppColors.slate300) : null),
              ),
              const SizedBox(width: 10),
              Text(label, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: AppColors.slate500)),
            ],
          ),
          Text('$count', style: const TextStyle(fontWeight: FontWeight.bold, color: AppColors.slate900)),
        ],
      ),
    );
  }

  void _showSubmitConfirm(int totalQuestions) {
    final answered = _answers.values.where((v) => v.isNotEmpty).length;
    showDialog(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Submit Exam?'),
        content: Text('You are about to submit your exam. You have answered $answered out of $totalQuestions questions. This action cannot be undone.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () {
              Navigator.of(context).pop();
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
