import 'package:flutter/material.dart';
import '../../theme/app_theme.dart';

/// App mark: white school icon in a primary rounded square.
class AppLogo extends StatelessWidget {
  final double size;
  final double radius;

  const AppLogo({super.key, this.size = 84, this.radius = AppRadius.logo});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: scheme.primary,
        borderRadius: BorderRadius.circular(radius),
        boxShadow: [
          BoxShadow(color: scheme.primary.withValues(alpha: 0.25), blurRadius: size / 4, offset: Offset(0, size / 12)),
        ],
      ),
      child: Icon(Icons.school_rounded, color: scheme.onPrimary, size: size * 0.52),
    );
  }
}
