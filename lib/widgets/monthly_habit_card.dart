import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/habit_model.dart';
import '../providers/habit_provider.dart';
import 'add_habit_dialog.dart';
import 'habit_action_button.dart';
import 'habit_grid.dart';

class MonthlyHabitCard extends StatelessWidget {
  final Habit habit;
  final VoidCallback onTap;

  const MonthlyHabitCard({
    super.key,
    required this.habit,
    required this.onTap,
  });

  String _subtitleText(HabitProvider provider, DateTime now) {
    final currentVal = provider.getCompletionValue(habit.id, now);
    final streak = provider.getCurrentStreak(habit.id);
    final scheduledToday = provider.isScheduledOn(habit, now);

    final parts = <String>[];
    if (streak > 0) {
      parts.add('🔥 ${streak}d');
    }
    if (!scheduledToday && currentVal == 0) {
      parts.add('Rest day');
    } else if (habit.dailyTarget > 1) {
      parts.add('$currentVal/${habit.dailyTarget} today');
    } else if (currentVal >= habit.dailyTarget) {
      parts.add('Done today');
    } else {
      parts.add(habit.frequency == HabitFrequency.daily ? 'Daily' : 'Scheduled');
    }
    return parts.join(' • ');
  }

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final provider = Provider.of<HabitProvider>(context);
    final isCompletedToday = provider.isHabitCompletedToday(habit.id);
    final Color baseColor = Color(habit.colorValue);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surfaceColor = Theme.of(context).colorScheme.surface;
    final textColor = Theme.of(context).colorScheme.onSurface;
    final subTextColor = isDark ? Colors.grey[400] : Colors.grey[700];
    final Color tintColor = baseColor.withValues(alpha: isDark ? 0.18 : 0.10);

    return Card(
      elevation: 0,
      color: surfaceColor,
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(
          color: isCompletedToday
              ? baseColor.withValues(alpha: 0.45)
              : (isDark
                  ? Colors.white.withValues(alpha: 0.08)
                  : Colors.grey.withValues(alpha: 0.16)),
          width: isCompletedToday ? 1.4 : 1.0,
        ),
      ),
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header with tint + dedicated check-in button
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              color: tintColor,
              child: Row(
                children: [
                  HabitActionButton(habit: habit, size: 32),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          habit.name,
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 13,
                            color: textColor,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        Text(
                          _subtitleText(provider, now),
                          style: TextStyle(
                            fontSize: 10.5,
                            color: subTextColor,
                            fontWeight: FontWeight.w500,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                  PopupMenuButton<String>(
                    icon: Icon(
                      Icons.more_horiz,
                      color: subTextColor,
                      size: 18,
                    ),
                    padding: EdgeInsets.zero,
                    constraints: const BoxConstraints(),
                    onSelected: (value) {
                      if (value == 'details') {
                        onTap();
                      } else if (value == 'edit') {
                        showDialog(
                          context: context,
                          builder: (context) =>
                              AddHabitDialog(habitToEdit: habit),
                        );
                      } else if (value == 'delete') {
                        provider.deleteHabit(habit.id);
                      }
                    },
                    itemBuilder: (BuildContext context) =>
                        const <PopupMenuEntry<String>>[
                      PopupMenuItem<String>(
                        value: 'details',
                        child: Text('View Details'),
                      ),
                      PopupMenuItem<String>(
                        value: 'edit',
                        child: Text('Edit'),
                      ),
                      PopupMenuItem<String>(
                        value: 'delete',
                        child: Text(
                          'Delete',
                          style: TextStyle(color: Colors.red),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            // Monthly HeatMap
            Expanded(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(8, 6, 8, 6),
                child: Center(
                  child: HabitHeatMap(
                    habitId: habit.id,
                    baseColor: baseColor,
                    isYearlyView: false,
                    targetMonth: now,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
