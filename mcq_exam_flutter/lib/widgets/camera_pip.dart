import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// Draggable picture-in-picture camera preview, mirroring the PIP box in
/// ProctoringLayer.tsx (bottom-right corner, draggable, "PROCTOR" badge).
/// Must be placed directly inside a [Stack].
class CameraPip extends StatefulWidget {
  final CameraController controller;
  final bool visible;
  const CameraPip({super.key, required this.controller, required this.visible});

  @override
  State<CameraPip> createState() => _CameraPipState();
}

class _CameraPipState extends State<CameraPip> {
  Offset _offset = Offset.zero;

  @override
  Widget build(BuildContext context) {
    // Positioned must be the Stack's direct child; opacity/pointer handling go inside it.
    return Positioned(
      right: 12 - _offset.dx,
      bottom: 12 - _offset.dy,
      child: IgnorePointer(
        ignoring: !widget.visible,
        child: AnimatedOpacity(
          opacity: widget.visible ? 1 : 0,
          duration: const Duration(milliseconds: 300),
          child: GestureDetector(
            onPanUpdate: (details) => setState(() => _offset += details.delta),
            child: Container(
              width: 100,
              height: 76,
              decoration: BoxDecoration(
                color: Colors.black,
                borderRadius: BorderRadius.circular(AppRadius.banner),
                border: Border.all(color: Colors.white, width: 2),
                boxShadow: const [BoxShadow(color: Colors.black38, blurRadius: 12)],
              ),
              clipBehavior: Clip.antiAlias,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (widget.controller.value.isInitialized)
                    Transform.flip(flipX: true, child: CameraPreview(widget.controller))
                  else
                    const ColoredBox(color: Colors.black),
                  Positioned(
                    bottom: 3,
                    right: 5,
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 6,
                          height: 6,
                          decoration: const BoxDecoration(color: AppColors.emerald500, shape: BoxShape.circle),
                        ),
                        const SizedBox(width: 3),
                        const Text('PROCTOR', style: TextStyle(color: Colors.white70, fontSize: 8, fontWeight: FontWeight.bold)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
