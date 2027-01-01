import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';
import '../../core/widgets/mark_painter.dart';

class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Colors.white,
        body: LayoutBuilder(
          builder: (context, constraints) => Column(
            children: [
              // The photograph takes the room left above the panel.
              const Expanded(
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    Positioned(
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: -30,
                      child: _Photo(),
                    ),
                  ],
                ),
              ),
              ConstrainedBox(
                constraints: BoxConstraints(maxHeight: constraints.maxHeight),
                child: const _Panel(),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Photo extends StatelessWidget {
  const _Photo();

  @override
  Widget build(BuildContext context) {
    return const Stack(
      fit: StackFit.expand,
      children: [
        Image(
          image: AssetImage('assets/images/welcome.webp'),
          fit: BoxFit.cover,
          alignment: Alignment(0.36, 0),
          excludeFromSemantics: true,
        ),
        // Keeps the phone's status icons readable.
        DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [Color(0x73100C09), Color(0x00100C09)],
              stops: [0, 0.18],
            ),
          ),
        ),
      ],
    );
  }
}

/// The white panel with the name, heading and ways in.
class _Panel extends StatelessWidget {
  const _Panel();

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(30)),
      ),
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          20,
          26,
          20,
          12 + MediaQuery.viewPaddingOf(context).bottom,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const _Brand(),
            const SizedBox(height: 14),
            const _Heading(),
            const SizedBox(height: 20),
            // Sign-in and browsing screens are not built yet.
            _SignInButton(
              icon: const Icon(Icons.mail_outline_rounded),
              label: 'Continue with email',
              background: AppColors.orange,
              onPressed: () {},
            ),
            const SizedBox(height: 12),
            _SignInButton(
              icon: const Image(
                image: AssetImage('assets/images/google.png'),
                width: 20,
                height: 20,
                excludeFromSemantics: true,
              ),
              label: 'Continue with Google',
              background: Colors.white,
              border: const BorderSide(color: AppColors.border, width: 1.5),
              onPressed: () {},
            ),
            const SizedBox(height: 12),
            // Wraps onto two lines when large text does not fit on one.
            Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                _Link(label: 'Create account', onPressed: () {}),
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 18),
                  child: CircleAvatar(
                    radius: 2,
                    backgroundColor: AppColors.tick,
                  ),
                ),
                _Link(label: 'Browse', onPressed: () {}),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _Brand extends StatelessWidget {
  const _Brand();

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        CustomPaint(
          size: const Size.square(32),
          painter: MarkPainter(MarkPainter.complete),
        ),
        const SizedBox(width: 9),
        const Text(
          'Solar Lanka',
          style: TextStyle(
            fontFamily: AppFonts.wordmark,
            fontSize: 21,
            fontWeight: FontWeight.w700,
            fontVariations: [FontVariation.weight(700)],
            letterSpacing: -0.5,
            color: AppColors.ink,
          ),
        ),
      ],
    );
  }
}

class _Heading extends StatelessWidget {
  const _Heading();

  @override
  Widget build(BuildContext context) {
    return Semantics(
      header: true,
      child: const Text(
        'Trusted solar installers\nfor your home',
        style: TextStyle(
          fontSize: 32,
          height: 1.12,
          fontWeight: FontWeight.w600,
          fontVariations: [FontVariation.weight(600)],
          letterSpacing: -1.28,
          color: AppColors.ink,
        ),
      ),
    );
  }
}

class _SignInButton extends StatelessWidget {
  const _SignInButton({
    required this.icon,
    required this.label,
    required this.background,
    required this.onPressed,
    this.border,
  });

  final Widget icon;
  final String label;
  final Color background;
  final BorderSide? border;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return FilledButton.icon(
      onPressed: onPressed,
      icon: icon,
      label: Text(label),
      style: FilledButton.styleFrom(
        backgroundColor: background,
        foregroundColor: AppColors.ink,
        iconColor: AppColors.ink,
        iconSize: 20,
        minimumSize: const Size.fromHeight(54),
        side: border,
        shape: const StadiumBorder(),
        textStyle: const TextStyle(
          fontFamily: AppFonts.body,
          fontSize: 16,
          fontWeight: FontWeight.w700,
          fontVariations: [FontVariation.weight(700)],
        ),
      ),
    );
  }
}

class _Link extends StatelessWidget {
  const _Link({required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return TextButton(
      onPressed: onPressed,
      style: TextButton.styleFrom(
        foregroundColor: AppColors.ink,
        padding: EdgeInsets.zero,
        minimumSize: const Size(48, 48),
        textStyle: const TextStyle(
          fontFamily: AppFonts.body,
          fontSize: 14,
          fontWeight: FontWeight.w600,
          fontVariations: [FontVariation.weight(600)],
        ),
      ),
      child: Text(label),
    );
  }
}
