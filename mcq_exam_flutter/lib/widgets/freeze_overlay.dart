import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// Direct port of FreezeOverlay.tsx.
class FreezeOverlay extends StatelessWidget {
  final bool visible;
  const FreezeOverlay({super.key, required this.visible});

  @override
  Widget build(BuildContext context) {
    if (!visible) return const SizedBox.shrink();
    return Positioned.fill(
      child: Container(
        color: AppColors.slate900.withValues(alpha: 0.9),
        padding: const EdgeInsets.all(16),
        alignment: Alignment.center,
        child: Container(
          constraints: const BoxConstraints(maxWidth: 420),
          padding: const EdgeInsets.all(32),
          decoration: BoxDecoration(
            color: AppColors.white,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppColors.rose100),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 80,
                height: 80,
                decoration: const BoxDecoration(color: AppColors.rose100, shape: BoxShape.circle),
                child: const Icon(Icons.warning_amber_rounded, color: AppColors.rose600, size: 40),
              ),
              const SizedBox(height: 24),
              const Text(
                'Exam Paused',
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: AppColors.slate800),
              ),
              const SizedBox(height: 12),
              const Text(
                'Your camera view appears to be blocked.',
                textAlign: TextAlign.center,
                style: TextStyle(fontWeight: FontWeight.w600, color: AppColors.slate600),
              ),
              const SizedBox(height: 4),
              const Text(
                'Please uncover your camera and ensure your face is clearly visible. The exam timer has been paused and will automatically resume once the view is clear.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 13, color: AppColors.slate500),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
