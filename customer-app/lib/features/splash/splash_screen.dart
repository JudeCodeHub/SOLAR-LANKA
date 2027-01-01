import 'dart:async';

import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/router.dart';
import '../../core/theme.dart';
import 'loading_mark.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> {
  late final Timer _timer;

  @override
  void initState() {
    super.initState();
    // Long enough for the logo ring to finish drawing once.
    _timer = Timer(const Duration(milliseconds: 1800), () {
      context.go(Routes.welcome);
    });
  }

  @override
  void dispose() {
    _timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return const AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        body: DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                Color(0xFFFFE3CC),
                Color(0xFFFFF2E7),
                Color(0xFFFFFAF6),
                Color(0xFFFFFFFF),
              ],
              stops: [0, 0.3, 0.6, 1],
            ),
          ),
          child: Stack(
            fit: StackFit.expand,
            children: [
              _Glow(),
              Center(child: _Brand()),
              SafeArea(child: _Footer()),
            ],
          ),
        ),
      ),
    );
  }
}

class _Glow extends StatelessWidget {
  const _Glow();

  @override
  Widget build(BuildContext context) {
    return const OverflowBox(
      minWidth: 0,
      minHeight: 0,
      maxWidth: 540,
      maxHeight: 540,
      child: SizedBox.square(
        dimension: 540,
        child: DecoratedBox(
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(
              colors: [Color(0x57FFA05A), Color(0x00FFA05A)],
              stops: [0, 0.96],
            ),
          ),
        ),
      ),
    );
  }
}

class _Brand extends StatelessWidget {
  const _Brand();

  @override
  Widget build(BuildContext context) {
    return const Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        LoadingMark(),
        SizedBox(height: 14),
        Text(
          'Solar Lanka',
          textAlign: TextAlign.center,
          style: TextStyle(
            fontFamily: AppFonts.wordmark,
            fontSize: 36,
            fontWeight: FontWeight.w700,
            fontVariations: [FontVariation.weight(700)],
            letterSpacing: -1,
            color: AppColors.ink,
          ),
        ),
        SizedBox(height: 6),
        Text(
          'Powering Sri Lankan homes',
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w500,
            fontVariations: [FontVariation.weight(500)],
            letterSpacing: 0,
            color: AppColors.muted,
          ),
        ),
      ],
    );
  }
}

class _Footer extends StatelessWidget {
  const _Footer();

  @override
  Widget build(BuildContext context) {
    return const Padding(
      padding: EdgeInsets.fromLTRB(24, 0, 24, 20),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.end,
        children: [
          Text(
            '\u00A9 2027 Solar Lanka. All rights reserved.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w500,
              fontVariations: [FontVariation.weight(500)],
              letterSpacing: 0,
              color: AppColors.quiet,
            ),
          ),
        ],
      ),
    );
  }
}
