import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:solar_lanka/main.dart';

void main() {
  testWidgets('Splash shows the name and tagline', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: SolarLankaApp()));
    await tester.pump(const Duration(seconds: 1));

    expect(find.text('Solar Lanka'), findsOneWidget);
    expect(find.text('Powering Sri Lankan homes'), findsOneWidget);
    expect(find.textContaining('All rights reserved.'), findsOneWidget);

    // Lets the splash finish so that no timer is left running.
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
  });
}
