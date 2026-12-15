import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/habit_model.dart';
import '../providers/habit_provider.dart';

/// Circular check-in button shared by Grid, Yearly, and Detail habit views.
/// Shows progress toward [Habit.dailyTarget] and offers an Undo SnackBar when
/// tapping a completed habit resets today's progress.
class HabitActionButton extends StatelessWidget {
  final Habit habit;
  final double size;

  const HabitActionButton({
    super.key,
    required this.habit,
    this.size = 34,
  });

  @override
  Widget build(BuildContext context) {
    final provider = Provider.of<HabitProvider>(context);
    final today = DateTime.now();
    final currentValue = provider.getCompletionValue(habit.id, today);
    final isCompleted = currentValue >= habit.dailyTarget;
    final baseColor = Color(habit.colorValue);
    final progress = (currentValue / habit.dailyTarget).clamp(0.0, 1.0);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Tooltip(
      message: isCompleted
          ? 'Completed today (tap to reset)'
          : (habit.dailyTarget > 1
              ? 'Log progress ($currentValue/${habit.dailyTarget})'
              : 'Mark complete for today'),
      child: InkWell(
        onTap: () {
          final previousVal = currentValue;
          provider.incrementProgress(habit.id, today);
          if (previousVal >= habit.dailyTarget) {
            final messenger = ScaffoldMessenger.maybeOf(context);
            messenger?.hideCurrentSnackBar();
            messenger?.showSnackBar(
              SnackBar(
                content: Text('Reset today\'s progress for "${habit.name}"'),
                behavior: SnackBarBehavior.floating,
                duration: const Duration(seconds: 3),
                action: SnackBarAction(
                  label: 'Undo',
                  onPressed: () {
                    provider.setCompletionValue(habit.id, today, previousVal);
                  },
                ),
              ),
            );
          }
        },
        customBorder: const CircleBorder(),
        child: SizedBox(
          width: size,
          height: size,
          child: Stack(
            alignment: Alignment.center,
            children: [
              if (!isCompleted && habit.dailyTarget > 1)
                SizedBox(
                  width: size,
                  height: size,
                  child: CircularProgressIndicator(
                    value: progress,
                    strokeWidth: 2.5,
                    backgroundColor: baseColor.withValues(alpha: 0.18),
                    valueColor: AlwaysStoppedAnimation<Color>(baseColor),
                  ),
                ),
              AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                width: (!isCompleted && habit.dailyTarget > 1) ? size - 6 : size,
                height:
                    (!isCompleted && habit.dailyTarget > 1) ? size - 6 : size,
                decoration: BoxDecoration(
                  color: isCompleted
                      ? baseColor
                      : (isDark ? const Color(0xFF252525) : Colors.white),
                  shape: BoxShape.circle,
                  border: (isCompleted || habit.dailyTarget > 1)
                      ? null
                      : Border.all(
                          color: baseColor.withValues(alpha: 0.55),
                          width: 1.6,
                        ),
                ),
                child: Center(
                  child: isCompleted
                      ? Icon(
                          Icons.check_rounded,
                          color: Colors.white,
                          size: size * 0.56,
                        )
                      : (currentValue > 0 && habit.dailyTarget > 1
                          ? Text(
                              '$currentValue/${habit.dailyTarget}',
                              style: TextStyle(
                                fontSize: size * 0.27,
                                fontWeight: FontWeight.w700,
                                color: baseColor,
                              ),
                            )
                          : Icon(
                              habit.icon,
                              color: baseColor,
                              size: size * 0.52,
                            )),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
