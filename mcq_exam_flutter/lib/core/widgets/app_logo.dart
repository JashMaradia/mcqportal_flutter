import 'package:flutter/material.dart';
import '../../theme/app_theme.dart';

/// LJ University crest in a white rounded square.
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
      padding: EdgeInsets.all(size * 0.06),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(color: scheme.outlineVariant),
        boxShadow: [
          BoxShadow(color: scheme.primary.withValues(alpha: 0.15), blurRadius: size / 4, offset: Offset(0, size / 12)),
        ],
      ),
      child: Image.asset(
        'assets/images/lj_logo.png',
        fit: BoxFit.contain,
        filterQuality: FilterQuality.medium,
        semanticLabel: 'LJ University logo',
      ),
    );
  }
}
