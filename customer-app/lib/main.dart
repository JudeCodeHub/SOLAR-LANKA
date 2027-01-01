import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  runApp(const ProviderScope(child: SolarLankaApp()));
}

class SolarLankaApp extends StatelessWidget {
  const SolarLankaApp({super.key});

  @override
  Widget build(BuildContext context) {
    return const MaterialApp(title: 'Solar Lanka', home: Scaffold());
  }
}
