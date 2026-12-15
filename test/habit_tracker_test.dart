import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:Smarttingo/models/habit_model.dart';
import 'package:Smarttingo/providers/habit_provider.dart';
import 'package:Smarttingo/screens/habit_tracker_screen.dart';
import 'package:Smarttingo/utils/theme.dart';
import 'package:Smarttingo/widgets/habit_action_button.dart';
import 'package:Smarttingo/widgets/monthly_habit_card.dart';
import 'package:Smarttingo/widgets/yearly_habit_row.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('HabitProvider streaks and scheduling', () {
    test('multi-target completion, setCompletionValue undo, and streaks', () async {
      final provider = HabitProvider();
      await Future<void>.delayed(const Duration(milliseconds: 20));

      provider.addHabit(
        'Drink Water',
        'Health',
        3,
        HabitFrequency.daily,
        [1, 2, 3, 4, 5, 6, 7],
        0xFF0F5257,
        Icons.water_drop_outlined.codePoint,
      );

      final habit = provider.habits.first;
      final today = DateTime.now();

      expect(provider.getCurrentStreak(habit.id), 0);
      expect(provider.isHabitCompletedToday(habit.id), isFalse);

      // Increment 1 -> 2 -> 3
      provider.incrementProgress(habit.id, today);
      expect(provider.getCompletionValue(habit.id, today), 1);
      expect(provider.isHabitCompletedToday(habit.id), isFalse);

      provider.incrementProgress(habit.id, today);
      expect(provider.getCompletionValue(habit.id, today), 2);

      provider.incrementProgress(habit.id, today);
      expect(provider.getCompletionValue(habit.id, today), 3);
      expect(provider.isHabitCompletedToday(habit.id), isTrue);
      expect(provider.getCurrentStreak(habit.id), 1);
      expect(provider.getBestStreak(habit.id), 1);
      expect(provider.getTotalCompletedDays(habit.id), 1);

      // Tapping again resets to 0, then Undo restores to 3
      provider.incrementProgress(habit.id, today);
      expect(provider.getCompletionValue(habit.id, today), 0);
      expect(provider.getCurrentStreak(habit.id), 0);

      provider.setCompletionValue(habit.id, today, 3);
      expect(provider.getCompletionValue(habit.id, today), 3);
      expect(provider.getCurrentStreak(habit.id), 1);
      expect(provider.getMonthlyCompletionRate(habit.id, today), greaterThan(0.0));
    });

    test('weekly schedule respects selectedDays', () async {
      final provider = HabitProvider();
      await Future<void>.delayed(const Duration(milliseconds: 20));

      provider.addHabit(
        'Gym',
        'Fitness',
        1,
        HabitFrequency.weekly,
        [DateTime.monday, DateTime.wednesday, DateTime.friday],
        0xFF43A047,
        Icons.fitness_center.codePoint,
      );

      final habit = provider.habits.first;
      // 2026-12-07 is Monday (weekday 1), 2026-12-08 is Tuesday (weekday 2)
      expect(provider.isScheduledOn(habit, DateTime(2026, 12, 7)), isTrue);
      expect(provider.isScheduledOn(habit, DateTime(2026, 12, 8)), isFalse);
      expect(provider.isScheduledOn(habit, DateTime(2026, 12, 9)), isTrue);
    });
  });

  group('HabitTrackerScreen UI & Interactions', () {
    Widget wrapWithApp(HabitProvider provider, {ThemeData? theme}) {
      return ChangeNotifierProvider<HabitProvider>.value(
        value: provider,
        child: MaterialApp(
          theme: theme ?? AppTheme.lightTheme,
          home: const HabitTrackerScreen(),
        ),
      );
    }

    testWidgets('empty state -> add habit -> check-in -> undo -> yearly -> detail sheet',
        (WidgetTester tester) async {
      final provider = HabitProvider();
      await tester.pumpWidget(wrapWithApp(provider));
      await tester.pumpAndSettle();

      // Empty state rendered
      expect(find.text('Build lasting habits'), findsOneWidget);
      expect(find.text('Add Your First Habit'), findsOneWidget);

      // Add a multi-target habit
      provider.addHabit(
        'Read 20 Pages',
        'Learning',
        2,
        HabitFrequency.daily,
        [1, 2, 3, 4, 5, 6, 7],
        0xFF0F5257,
        Icons.menu_book_outlined.codePoint,
      );
      await tester.pumpAndSettle();

      expect(find.byType(MonthlyHabitCard), findsOneWidget);
      expect(find.text("Today's Habits"), findsOneWidget);
      expect(find.text('0%'), findsOneWidget);

      // Tap the check-in button twice (1/2 -> 2/2)
      await tester.tap(find.byType(HabitActionButton).first);
      await tester.pumpAndSettle();
      expect(find.text('1/2'), findsOneWidget);

      await tester.tap(find.byType(HabitActionButton).first);
      await tester.pumpAndSettle();
      expect(find.text('All habits done today! 🎉'), findsOneWidget);
      expect(find.text('100%'), findsOneWidget);

      // Tap again to reset -> SnackBar Undo restores completion
      await tester.tap(find.byType(HabitActionButton).first);
      await tester.pumpAndSettle();
      expect(find.text('0%'), findsOneWidget);
      expect(find.text('Undo'), findsOneWidget);

      await tester.tap(find.text('Undo'));
      await tester.pumpAndSettle();
      expect(find.text('100%'), findsOneWidget);

      // Tap card body -> opens HabitDetailSheet without resetting progress
      await tester.tap(find.text('Read 20 Pages'));
      await tester.pumpAndSettle();
      expect(find.text('52-Week Consistency'), findsNothing);
      expect(find.text('Streak'), findsOneWidget);
      expect(find.text('Best'), findsOneWidget);
      expect(find.text('This Month'), findsOneWidget);

      // Dismiss bottom sheet by dragging down or popping
      Navigator.of(tester.element(find.text('Streak'))).pop();
      await tester.pumpAndSettle();

      // Switch to Yearly view -> YearlyHabitRow renders with HabitActionButton
      await tester.tap(find.text('Year'));
      await tester.pumpAndSettle();
      expect(find.byType(YearlyHabitRow), findsOneWidget);
      expect(find.byType(HabitActionButton), findsOneWidget);
    });

    testWidgets('renders cleanly in dark mode', (WidgetTester tester) async {
      final provider = HabitProvider();
      provider.addHabit(
        'Meditate',
        'Mindfulness',
        1,
        HabitFrequency.daily,
        [1, 2, 3, 4, 5, 6, 7],
        0xFF26A69A,
        Icons.self_improvement.codePoint,
      );

      await tester.pumpWidget(wrapWithApp(provider, theme: AppTheme.darkTheme));
      await tester.pumpAndSettle();

      expect(find.text('Habit Tracker'), findsOneWidget);
      expect(find.byType(MonthlyHabitCard), findsOneWidget);
    });

    testWidgets('narrow 360px mobile viewport renders without overflow and Today filter works',
        (WidgetTester tester) async {
      tester.view.physicalSize = const Size(360, 740);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.reset);

      final provider = HabitProvider();
      final otherWeekday = DateTime.now().weekday == DateTime.monday
          ? DateTime.tuesday
          : DateTime.monday;

      provider.addHabit(
        'Daily Stretch',
        'Health',
        1,
        HabitFrequency.daily,
        [1, 2, 3, 4, 5, 6, 7],
        0xFF0F5257,
        Icons.accessibility_new.codePoint,
      );
      provider.addHabit(
        'Off-Day Habit',
        'Fitness',
        1,
        HabitFrequency.weekly,
        [otherWeekday],
        0xFFEF5350,
        Icons.fitness_center.codePoint,
      );

      await tester.pumpWidget(wrapWithApp(provider));
      await tester.pumpAndSettle();

      expect(find.text('Daily Stretch'), findsOneWidget);
      expect(find.text('Off-Day Habit'), findsOneWidget);

      await tester.tap(find.text('Today'));
      await tester.pumpAndSettle();

      expect(find.text('Daily Stretch'), findsOneWidget);
      expect(find.text('Off-Day Habit'), findsNothing);
    });
  });
}
