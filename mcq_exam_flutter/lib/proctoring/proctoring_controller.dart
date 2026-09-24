import 'dart:async';
import 'dart:convert';

import 'package:camera/camera.dart';
import 'package:flutter/foundation.dart';
import 'package:google_mlkit_image_labeling/google_mlkit_image_labeling.dart';

import '../services/proctoring_service.dart';
import 'frame_utils.dart';

/// Native equivalent of ProctoringLayer.tsx + useProctoringGate.ts +
/// useObstructionDetection.ts + usePhoneDetection.ts combined.
///
/// Browser-only capabilities don't map 1:1 to a native app, so this is a
/// best-effort port:
///  - camera permission + live preview  -> `camera` package (front camera)
///  - periodic snapshot upload          -> same /api/proctoring/snapshot call
///  - shutter/obstruction freeze-resume -> luminance analysis of camera frames
///  - TensorFlow.js coco-ssd phone spot -> on-device ML Kit image labeling,
///    watching for phone-ish labels sustained over `sustainSec`
///
/// Labels ML Kit's default model can return for a phone in frame (Open
/// Images-derived label set): "Mobile phone", "Telephone", "Portable
/// communications device", "Electronic device", "Gadget".
const _phoneLabels = {
  'mobile phone',
  'telephone',
  'portable communications device',
  'electronic device',
  'gadget',
  'smartphone',
  'cellphone',
};

enum CameraPermissionState { prompt, granted, denied }

class ProctoringController extends ChangeNotifier {
  ProctoringController({required this.examId, required this.enrollmentNumber});

  final String examId;
  final String enrollmentNumber;

  bool loading = true;
  bool proctored = false;
  Map<String, dynamic> config = const {};

  CameraController? cameraController;
  CameraPermissionState permission = CameraPermissionState.prompt;
  bool sessionStarted = false;
  bool isFrozen = false;
  bool disposed = false;

  /// Called once when this student doesn't require proctoring, or once the
  /// camera+session is fully up and running for a proctored student -
  /// mirrors ProctoringLayer's onReady prop, which unblocks the exam UI.
  VoidCallback? onReady;
  void Function(bool frozen)? onFreezeChange;

  /// Fired when a sustained phone detection is confirmed - the caller should
  /// submit the exam and navigate away immediately (matches handleViolation
  /// in ProctoringLayer.tsx for type 'phone_detected').
  VoidCallback? onPhoneViolation;

  ImageLabeler? _labeler;
  Timer? _snapshotTimer;
  bool _busyAnalyzing = false;
  DateTime? _darkSince;
  DateTime? _clearSince;
  DateTime? _phoneDetectSince;
  DateTime? _phoneClearSince;
  bool _phoneViolationFired = false;
  bool _onReadyCalled = false;

  Future<void> init() async {
    final result = await ProctoringService.instance.status(examId, enrollmentNumber);
    proctored = result.$1;
    config = result.$2;
    loading = false;
    notifyListeners();

    if (!proctored) {
      _fireReadyOnce();
      return;
    }

    // Auto-request camera + start the session as soon as gating resolves,
    // matching ProctoringLayer.tsx's auto-start effect.
    final ok = await requestCamera();
    if (ok) {
      await _startSession();
    }
  }

  Future<bool> requestCamera() async {
    if (cameraController != null && cameraController!.value.isInitialized) {
      permission = CameraPermissionState.granted;
      notifyListeners();
      return true;
    }
    try {
      final cameras = await availableCameras();
      final front = cameras.firstWhere(
        (c) => c.lensDirection == CameraLensDirection.front,
        orElse: () => cameras.first,
      );
      final controller = CameraController(
        front,
        ResolutionPreset.low, // ~320x240-ish, matches the 640x480 "ideal" web constraint closely enough for detection
        enableAudio: false,
        imageFormatGroup: ImageFormatGroup.nv21,
      );
      await controller.initialize();
      cameraController = controller;
      permission = CameraPermissionState.granted;
      notifyListeners();
      return true;
    } catch (_) {
      permission = CameraPermissionState.denied;
      notifyListeners();
      return false;
    }
  }

  Future<void> _startSession() async {
    if (sessionStarted) return;
    await ProctoringService.instance.sessionStart(examId);
    sessionStarted = true;
    notifyListeners();
    await _initLabeler();
    _startImageStream();
    _startSnapshotTimer();
    _fireReadyOnce();
  }

  /// Public trigger for the "Enable Camera & Enter Exam" button shown while
  /// sessionStarted is false (camera permission was not pre-granted).
  Future<void> startProctoringManually() async {
    final ok = await requestCamera();
    if (ok) await _startSession();
  }

  void _fireReadyOnce() {
    if (_onReadyCalled) return;
    _onReadyCalled = true;
    onReady?.call();
  }

  Future<void> _initLabeler() async {
    try {
      _labeler = ImageLabeler(options: ImageLabelerOptions(confidenceThreshold: 0.5));
    } catch (_) {
      _labeler = null;
    }
  }

  void _startImageStream() {
    final controller = cameraController;
    if (controller == null) return;
    controller.startImageStream(_onFrame);
  }

  void _startSnapshotTimer() {
    final intervalSec = (config['snapshotIntervalSec'] as num?)?.toInt() ?? 60;
    _snapshotTimer?.cancel();
    _snapshotTimer = Timer.periodic(Duration(seconds: intervalSec), (_) => _takeSnapshot());
  }

  Future<void> _takeSnapshot() async {
    final controller = cameraController;
    if (controller == null || !controller.value.isInitialized) return;
    try {
      final file = await controller.takePicture();
      final bytes = await file.readAsBytes();
      final base64Str = 'data:image/jpeg;base64,${base64Encode(bytes)}';
      await ProctoringService.instance.snapshot(examId, base64Str);
    } catch (_) {
      // Best-effort, same as the web client (snapshot failure shouldn't interrupt the student).
    }
  }

  void _onFrame(CameraImage image) {
    if (_busyAnalyzing || disposed) return;
    _busyAnalyzing = true;
    _analyzeFrame(image).whenComplete(() => _busyAnalyzing = false);
  }

  DateTime _lastAnalysisAt = DateTime.fromMillisecondsSinceEpoch(0);

  Future<void> _analyzeFrame(CameraImage image) async {
    final now = DateTime.now();
    // Throttle to ~2fps, matching the 500ms intervals in the original hooks.
    if (now.difference(_lastAnalysisAt) < const Duration(milliseconds: 500)) return;
    _lastAnalysisAt = now;

    _checkObstruction(image, now);
    await _checkPhoneDetection(image, now);
  }

  void _checkObstruction(CameraImage image, DateTime now) {
    final thresholdSec = ((config['obstructionThresholdSec'] as num?)?.toDouble() ?? 1).clamp(0.1, 60.0);
    final stats = analyzeLuma(image);
    if (stats == null) return;

    if (stats.obstructed) {
      _clearSince = null;
      _darkSince ??= now;
      final darkForSec = now.difference(_darkSince!).inMilliseconds / 1000;
      if (darkForSec >= thresholdSec && !isFrozen) {
        isFrozen = true;
        notifyListeners();
        onFreezeChange?.call(true);
        ProctoringService.instance.freeze(examId);
      }
    } else {
      _clearSince ??= now;
      final clearForSec = now.difference(_clearSince!).inMilliseconds / 1000;
      if (clearForSec >= 0.5) {
        _darkSince = null;
        if (isFrozen) {
          isFrozen = false;
          notifyListeners();
          onFreezeChange?.call(false);
          ProctoringService.instance.resume(examId);
        }
      }
    }
  }

  Future<void> _checkPhoneDetection(CameraImage image, DateTime now) async {
    if (_phoneViolationFired || _labeler == null || cameraController == null) return;
    final inputImage = inputImageFromCameraImage(image, cameraController!.description);
    if (inputImage == null) return;

    List<ImageLabel> labels;
    try {
      labels = await _labeler!.processImage(inputImage);
    } catch (_) {
      return;
    }

    const sustainSec = 0.5; // matches ProctoringLayer's usePhoneDetection({ sustainSec: 0.5 })
    final match = labels.where((l) => _phoneLabels.contains(l.label.toLowerCase())).toList()
      ..sort((a, b) => b.confidence.compareTo(a.confidence));

    if (match.isNotEmpty) {
      _phoneClearSince = null;
      _phoneDetectSince ??= now;
      final heldFor = now.difference(_phoneDetectSince!).inMilliseconds / 1000;
      if (heldFor >= sustainSec && !_phoneViolationFired) {
        _phoneViolationFired = true;
        Uint8List? evidenceBytes;
        try {
          final file = await cameraController!.takePicture();
          evidenceBytes = await file.readAsBytes();
        } catch (_) {}
        final evidence = evidenceBytes != null ? 'data:image/jpeg;base64,${base64Encode(evidenceBytes)}' : null;
        unawaited(ProctoringService.instance.violation(examId, 'phone_detected', evidenceSnapshot: evidence));
        onPhoneViolation?.call();
      }
    } else {
      _phoneClearSince ??= now;
      final clearFor = now.difference(_phoneClearSince!).inMilliseconds / 1000;
      if (clearFor >= 0.5) {
        _phoneDetectSince = null;
      }
    }
  }

  @override
  void dispose() {
    disposed = true;
    _snapshotTimer?.cancel();
    _labeler?.close();
    final controller = cameraController;
    if (controller != null) {
      if (controller.value.isStreamingImages) {
        controller.stopImageStream().catchError((_) {});
      }
      controller.dispose();
    }
    super.dispose();
  }
}
