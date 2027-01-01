import 'package:material_ui/material_ui.dart';

abstract final class AppColors {
  static const orange = Color(0xFFFF6A1A);
  static const photoShade = Color(0xFF100C09);
  static const border = Color(0xFFEBDDD2);
  static const ink = Color(0xFF1A0E08);
  static const muted = Color(0xFF6F6158);
  static const quiet = Color(0xFF86766B);
  static const ringTrack = Color(0xFFF6D9C6);
  static const tick = Color(0xFFC9A68E);
}

abstract final class AppFonts {
  static const body = 'RethinkSans';
  static const wordmark = 'Figtree';
}

final appTheme = ThemeData(
  fontFamily: AppFonts.body,
  colorScheme: ColorScheme.fromSeed(
    seedColor: AppColors.orange,
    primary: AppColors.orange,
    onPrimary: AppColors.ink,
  ),
);
