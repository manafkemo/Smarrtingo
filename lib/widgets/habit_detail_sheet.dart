import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../models/habit_model.dart';
import '../providers/habit_provider.dart';
import 'add_habit_dialog.dart';
import 'habit_action_button.dart';
import 'habit_grid.dart';

class HabitDetailSheet extends StatefulWidget {
  final String habitId;

  const HabitDetailSheet({super.key, required this.habitId});

  static Future<void> show(BuildContext context, Habit habit) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => HabitDetailSheet(habitId: habit.id),
    );
  }

  @override
  State<HabitDetailSheet> createState() => _HabitDetailSheetState();
}

class _HabitDetailSheetState extends State<HabitDetailSheet> {
  bool _showYearly = false;
  String? _selectedDayInfo;

  @override
  Widget build(BuildContext context) {
    final provider = Provider.of<HabitProvider>(context);
    final habitIndex =
        provider.habits.indexWhere((h) => h.id == widget.habitId);
    if (habitIndex == -1) {
      return const SizedBox.shrink();
    }

    final habit = provider.habits[habitIndex];
    final now = DateTime.now();
    final baseColor = Color(habit.colorValue);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surface = Theme.of(context).colorScheme.surface;
    final onSurface = Theme.of(context).colorScheme.onSurface;
    final subText = isDark ? Colors.grey[400]! : Colors.grey[600]!;

    final currentStreak = provider.getCurrentStreak(habit.id);
    final bestStreak = provider.getBestStreak(habit.id);
    final totalDays = provider.getTotalCompletedDays(habit.id);
    final monthRate = provider.getMonthlyCompletionRate(habit.id, now);
    final todayVal = provider.getCompletionValue(habit.id, now);

    return DraggableScrollableSheet(
      initialChildSize: 0.72,
      minChildSize: 0.45,
      maxChildSize: 0.92,
      expand: false,
      builder: (context, scrollController) {
        return Container(
          decoration: BoxDecoration(
            color: surface,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
          ),
          child: SingleChildScrollView(
            controller: scrollController,
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: Colors.grey.withValues(alpha: 0.35),
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
                const SizedBox(height: 16),

                // Header
                Row(
                  children: [
                    HabitActionButton(habit: habit, size: 46),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            habit.name,
                            style: TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.bold,
                              color: onSurface,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Wrap(
                            spacing: 8,
                            runSpacing: 4,
                            children: [
                              if (habit.category != null &&
                                  habit.category!.isNotEmpty)
                                _badge(
                                  habit.category!,
                                  baseColor.withValues(alpha: 0.14),
                                  baseColor,
                                ),
                              _badge(
                                habit.dailyTarget > 1
                                    ? 'Today: $todayVal/${habit.dailyTarget}'
                                    : (todayVal >= 1
                                        ? 'Done today'
                                        : 'Pending today'),
                                isDark
                                    ? Colors.white.withValues(alpha: 0.08)
                                    : Colors.grey.withValues(alpha: 0.12),
                                subText,
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      icon: Icon(Icons.edit_outlined, color: subText),
                      tooltip: 'Edit Habit',
                      onPressed: () {
                        showDialog(
                          context: context,
                          builder: (_) => AddHabitDialog(habitToEdit: habit),
                        );
                      },
                    ),
                    IconButton(
                      icon: const Icon(Icons.delete_outline, color: Colors.red),
                      tooltip: 'Delete Habit',
                      onPressed: () {
                        Navigator.pop(context);
                        provider.deleteHabit(habit.id);
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 20),

                // Metrics Row
                Row(
                  children: [
                    Expanded(
                      child: _statTile(
                        label: 'Streak',
                        value: '${currentStreak}d',
                        icon: Icons.local_fire_department_rounded,
                        color: Colors.deepOrange,
                        isDark: isDark,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _statTile(
                        label: 'Best',
                        value: '${bestStreak}d',
                        icon: Icons.emoji_events_rounded,
                        color: Colors.amber[700]!,
                        isDark: isDark,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _statTile(
                        label: 'This Month',
                        value: '${(monthRate * 100).round()}%',
                        icon: Icons.insights_rounded,
                        color: baseColor,
                        isDark: isDark,
                        sublabel: '$totalDays total',
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 18),

                // Schedule Chips
                _buildScheduleStrip(habit, baseColor, isDark, subText),
                const SizedBox(height: 20),

                // Heatmap Switcher Header
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      _showYearly
                          ? '52-Week Consistency'
                          : DateFormat('MMMM yyyy').format(now),
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.bold,
                        color: onSurface,
                      ),
                    ),
                    SegmentedButton<bool>(
                      segments: const [
                        ButtonSegment<bool>(
                          value: false,
                          label: Text('Month'),
                        ),
                        ButtonSegment<bool>(
                          value: true,
                          label: Text('Year'),
                        ),
                      ],
                      selected: {_showYearly},
                      onSelectionChanged: (sel) {
                        setState(() {
                          _showYearly = sel.first;
                        });
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 14),

                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: isDark
                        ? Colors.white.withValues(alpha: 0.04)
                        : Colors.grey.withValues(alpha: 0.05),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: isDark
                          ? Colors.white.withValues(alpha: 0.08)
                          : Colors.grey.withValues(alpha: 0.14),
                    ),
                  ),
                  child: Column(
                    children: [
                      HabitHeatMap(
                        habitId: habit.id,
                        baseColor: baseColor,
                        isYearlyView: _showYearly,
                        targetMonth: now,
                        onDayTap: (date, val) {
                          final formatted = DateFormat('MMM d, yyyy').format(date);
                          setState(() {
                            _selectedDayInfo = val >= habit.dailyTarget
                                ? '$formatted — Completed ($val/${habit.dailyTarget})'
                                : (val > 0
                                    ? '$formatted — Partial ($val/${habit.dailyTarget})'
                                    : '$formatted — No completion logged');
                          });
                        },
                      ),
                      if (!_showYearly) ...[
                        const SizedBox(height: 10),
                        Text(
                          _selectedDayInfo ?? 'Tap any past day to inspect progress',
                          style: TextStyle(fontSize: 12, color: subText),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _badge(String text, Color bg, Color fg) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Text(
        text,
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: fg),
      ),
    );
  }

  Widget _statTile({
    required String label,
    required String value,
    required IconData icon,
    required Color color,
    required bool isDark,
    String? sublabel,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
      decoration: BoxDecoration(
        color: isDark
            ? Colors.white.withValues(alpha: 0.05)
            : Colors.grey.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        children: [
          Icon(icon, color: color, size: 20),
          const SizedBox(height: 6),
          Text(
            value,
            style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold),
          ),
          Text(
            label,
            style: TextStyle(
              fontSize: 11,
              color: isDark ? Colors.grey[400] : Colors.grey[600],
            ),
          ),
          if (sublabel != null) ...[
            const SizedBox(height: 2),
            Text(
              sublabel,
              style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w500,
                color: isDark ? Colors.grey[500] : Colors.grey[500],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildScheduleStrip(
    Habit habit,
    Color baseColor,
    bool isDark,
    Color subText,
  ) {
    const dayLetters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    final activeDays = habit.frequency == HabitFrequency.daily
        ? const [1, 2, 3, 4, 5, 6, 7]
        : habit.selectedDays;

    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          habit.frequency == HabitFrequency.daily ? 'Daily' : 'Weekly Schedule',
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: subText,
          ),
        ),
        Row(
          children: List.generate(7, (idx) {
            final weekday = idx + 1;
            final active = activeDays.contains(weekday);
            return Container(
              width: 24,
              height: 24,
              margin: const EdgeInsets.only(left: 4),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: active
                    ? baseColor.withValues(alpha: 0.16)
                    : (isDark
                        ? Colors.white.withValues(alpha: 0.05)
                        : Colors.grey.withValues(alpha: 0.1)),
              ),
              child: Center(
                child: Text(
                  dayLetters[idx],
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w700,
                    color: active ? baseColor : subText.withValues(alpha: 0.6),
                  ),
                ),
              ),
            );
          }),
        ),
      ],
    );
  }
}
