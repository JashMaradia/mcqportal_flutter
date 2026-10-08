import 'package:flutter/material.dart';
import '../../theme/app_theme.dart';

/// Small pill: colored text on a tinted background. Optional leading dot
/// (e.g. "Active Now") or icon.
class StatusChip extends StatelessWidget {
  final String label;
  final Tone tone;
  final IconData? icon;
  final bool dot;

  const StatusChip(this.label, {super.key, this.tone = Tone.neutral, this.icon, this.dot = false});

  @override
  Widget build(BuildContext context) {
    final c = tone.colors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: c.background, borderRadius: BorderRadius.circular(999)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (dot) ...[
            Container(width: 6, height: 6, decoration: BoxDecoration(color: c.foreground, shape: BoxShape.circle)),
            const SizedBox(width: 6),
          ] else if (icon != null) ...[
            Icon(icon, size: 14, color: c.foreground),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            maxLines: 1,
            style: TextStyle(color: c.foreground, fontWeight: FontWeight.w700, fontSize: 12),
          ),
        ],
      ),
    );
  }
}
