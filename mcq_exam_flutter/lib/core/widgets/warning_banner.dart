import 'package:flutter/material.dart';
import '../../theme/app_theme.dart';

/// Attention banner: errorContainer background, radius 16, warning icon,
/// text in onErrorContainer. [tone] lets non-error notices (e.g. setup
/// prompts) reuse the same shape.
class WarningBanner extends StatelessWidget {
  final String message;
  final String? title;
  final IconData icon;
  final Tone tone;
  final Widget? action;

  const WarningBanner({
    super.key,
    required this.message,
    this.title,
    this.icon = Icons.warning_amber_rounded,
    this.tone = Tone.danger,
    this.action,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final bg = tone == Tone.danger ? scheme.errorContainer : tone.colors.background;
    final fg = tone == Tone.danger ? scheme.onErrorContainer : tone.colors.foreground;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(AppRadius.banner)),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: fg, size: 22),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (title != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 2),
                    child: Text(title!, style: TextStyle(color: fg, fontWeight: FontWeight.w800)),
                  ),
                Text(message, style: TextStyle(color: fg, fontWeight: FontWeight.w500, height: 1.35)),
              ],
            ),
          ),
          if (action != null) ...[const SizedBox(width: 8), action!],
        ],
      ),
    );
  }
}
