import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mcq_exam_flutter/core/widgets/widgets.dart';
import 'package:mcq_exam_flutter/main.dart';
import 'package:mcq_exam_flutter/theme/app_theme.dart';

Widget _wrap(Widget child) => MaterialApp(theme: AppTheme.theme, home: Scaffold(body: child));

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('Splash routes a logged-out user to the login screen', (tester) async {
    await tester.pumpWidget(const ExamPortalApp());
    expect(find.text('LJ University'), findsOneWidget);

    await tester.pump(const Duration(milliseconds: 2600));
    await tester.pumpAndSettle();

    expect(find.text('Login'), findsOneWidget);
    expect(find.text('Remember me'), findsOneWidget);
    expect(find.text('Enrollment Number'), findsOneWidget);
  });

  testWidgets('Login toggle switches the identifier field to admin email', (tester) async {
    await tester.pumpWidget(const ExamPortalApp());
    await tester.pump(const Duration(milliseconds: 2600));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Admin'));
    await tester.pumpAndSettle();
    expect(find.text('Admin Email'), findsOneWidget);
  });

  testWidgets('StatusChip sits in a Row without layout errors', (tester) async {
    await tester.pumpWidget(_wrap(const Row(children: [Expanded(child: Text('Title')), StatusChip('Active Now', dot: true)])));
    expect(tester.takeException(), isNull);
  });

  testWidgets('Charts render empty and all-zero data without errors', (tester) async {
    await tester.pumpWidget(_wrap(const SingleChildScrollView(
      child: Column(children: [
        RingChart(value: double.nan),
        PieChart(segments: [ChartSegment('A', 0, Colors.red)]),
        BarChart(data: [ChartPoint('x', 0), ChartPoint('y', 0)]),
        LineChart(data: []),
        LineChart(data: [ChartPoint('only', 3)]),
      ]),
    )));
    expect(tester.takeException(), isNull);
  });

  testWidgets('SkeletonList works nested inside another list', (tester) async {
    await tester.pumpWidget(_wrap(ListView(children: const [Text('Header'), SkeletonList(count: 3)])));
    await tester.pump(const Duration(milliseconds: 500));
    expect(tester.takeException(), isNull);
  });

  testWidgets('Undo restores a swiped item and skips the delete', (tester) async {
    var hidden = false;
    var committed = false;
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.theme,
      home: Scaffold(
        body: StatefulBuilder(
          builder: (context, setState) => ListView(children: [
            if (!hidden)
              SwipeToDelete(
                itemId: 'row1',
                enabled: true,
                undoMessage: 'Deleted',
                onHide: () => setState(() => hidden = true),
                onRestore: () => setState(() => hidden = false),
                onCommit: () async => committed = true,
                child: const SizedBox(height: 60, child: Text('Row 1')),
              ),
          ]),
        ),
      ),
    ));

    await tester.drag(find.text('Row 1'), const Offset(-600, 0));
    await tester.pumpAndSettle();
    expect(find.text('Row 1'), findsNothing);
    expect(find.text('Undo'), findsOneWidget);

    await tester.tap(find.text('Undo'));
    await tester.pumpAndSettle();
    expect(find.text('Row 1'), findsOneWidget);
    expect(committed, isFalse);
  });

  testWidgets('Delete commits once the Undo snackbar times out', (tester) async {
    var hidden = false;
    var committed = false;
    await tester.pumpWidget(MaterialApp(
      theme: AppTheme.theme,
      home: Scaffold(
        body: StatefulBuilder(
          builder: (context, setState) => ListView(children: [
            if (!hidden)
              SwipeToDelete(
                itemId: 'row1',
                enabled: true,
                undoMessage: 'Deleted',
                onHide: () => setState(() => hidden = true),
                onRestore: () => setState(() => hidden = false),
                onCommit: () async => committed = true,
                child: const SizedBox(height: 60, child: Text('Row 1')),
              ),
          ]),
        ),
      ),
    ));

    await tester.drag(find.text('Row 1'), const Offset(-600, 0));
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    expect(committed, isTrue);
  });
}
