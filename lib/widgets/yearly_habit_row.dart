import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/habit_model.dart';
import '../providers/habit_provider.dart';
import 'add_habit_dialog.dart';
import 'habit_action_button.dart';
import 'habit_grid.dart';

class YearlyHabitRow extends StatelessWidget {
  final Habit habit;
  final VoidCallback? onTap;

  const YearlyHabitRow({
    super.key,
    required this.habit,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final provider = Provider.of<HabitProvider>(context);
    final streak = provider.getCurrentStreak(habit.id);
    final totalDays = provider.getTotalCompletedDays(habit.id);
    final isCompletedToday = provider.isHabitCompletedToday(habit.id);
    final baseColor = Color(habit.colorValue);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surfaceColor = Theme.of(context).colorScheme.surface;
    final textColor = Theme.of(context).colorScheme.onSurface;
    final subTextColor = isDark ? Colors.grey[400] : Colors.grey[600];

    return Card(
      elevation: 0,
      color: surfaceColor,
      margin: const EdgeInsets.only(bottom: 14),
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(
          color: isCompletedToday
              ? baseColor.withValues(alpha: 0.45)
              : (isDark
                  ? Colors.white.withValues(alpha: 0.08)
                  : Colors.grey.withValues(alpha: 0.16)),
        ),
      ),
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  HabitActionButton(habit: habit, size: 36),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          habit.name,
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 15,
                            color: textColor,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                        const SizedBox(height: 2),
                        Text(
                          [
                            if (streak > 0) '🔥 ${streak}d streak',
                            '$totalDays total days',
                            if (habit.category != null &&
                                habit.category!.isNotEmpty)
                              habit.category!,
                          ].join(' • '),
                          style: TextStyle(fontSize: 12, color: subTextColor),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                  PopupMenuButton<String>(
                    icon: Icon(Icons.more_horiz, color: subTextColor),
                    onSelected: (value) {
                      if (value == 'details' && onTap != null) {
                        onTap!();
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
                    itemBuilder: (BuildContext context) => <PopupMenuEntry<String>>[
                      if (onTap != null)
                        const PopupMenuItem<String>(
                          value: 'details',
                          child: Text('View Details'),
                        ),
                      const PopupMenuItem<String>(
                        value: 'edit',
                        child: Text('Edit'),
                      ),
                      const PopupMenuItem<String>(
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
              const SizedBox(height: 12),
              HabitHeatMap(
                habitId: habit.id,
                baseColor: baseColor,
                isYearlyView: true,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
