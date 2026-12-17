import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../models/task_model.dart';
import '../providers/task_provider.dart';
import '../utils/theme.dart';
import '../widgets/mcp_connect_sheet.dart';
import '../widgets/task_detail_sheet.dart';

enum _MatrixQuadrant { q1, q2, q3, q4 }

class PriorityMatrixScreen extends StatelessWidget {
  const PriorityMatrixScreen({super.key});

  bool _isTodayOrEarlier(DateTime d, DateTime todayEnd) {
    return !d.isAfter(todayEnd);
  }

  Future<void> _moveTaskToQuadrant(
    TaskProvider provider,
    Task task,
    _MatrixQuadrant target,
  ) async {
    final now = DateTime.now();
    final todayEnd = DateTime(now.year, now.month, now.day, 23, 59, 59);
    final tomorrowSameTime = DateTime(
      now.year,
      now.month,
      now.day + 1,
      task.date.hour,
      task.date.minute,
    );
    final todaySameTime = DateTime(
      now.year,
      now.month,
      now.day,
      task.date.hour,
      task.date.minute,
    );

    late TaskPriority nextPriority;
    DateTime nextDate = task.date;

    switch (target) {
      case _MatrixQuadrant.q1:
        nextPriority = TaskPriority.high;
        if (task.date.isAfter(todayEnd)) {
          nextDate = todaySameTime;
        }
        break;
      case _MatrixQuadrant.q2:
        nextPriority = TaskPriority.medium;
        if (_isTodayOrEarlier(task.date, todayEnd)) {
          nextDate = tomorrowSameTime;
        }
        break;
      case _MatrixQuadrant.q3:
        nextPriority = TaskPriority.low;
        if (task.date.isAfter(todayEnd)) {
          nextDate = todaySameTime;
        }
        break;
      case _MatrixQuadrant.q4:
        nextPriority = TaskPriority.none;
        if (_isTodayOrEarlier(task.date, todayEnd)) {
          nextDate = tomorrowSameTime;
        }
        break;
    }

    provider.updateTask(
      task.copyWith(priority: nextPriority, date: nextDate),
    );
  }

  @override
  Widget build(BuildContext context) {
    final taskProvider = Provider.of<TaskProvider>(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final now = DateTime.now();
    final todayEnd = DateTime(now.year, now.month, now.day, 23, 59, 59);

    final pending = taskProvider.pendingTasks;

    final q1DoFirst = pending
        .where(
          (t) =>
              t.priority == TaskPriority.high ||
              (t.priority == TaskPriority.medium &&
                  _isTodayOrEarlier(t.date, todayEnd)),
        )
        .toList();
    final q2Schedule = pending
        .where(
          (t) =>
              t.priority == TaskPriority.medium && t.date.isAfter(todayEnd),
        )
        .toList();
    final q3Delegate = pending
        .where(
          (t) =>
              (t.priority == TaskPriority.low ||
                  t.priority == TaskPriority.none) &&
              _isTodayOrEarlier(t.date, todayEnd),
        )
        .toList();
    final q4Eliminate = pending
        .where(
          (t) =>
              (t.priority == TaskPriority.low ||
                  t.priority == TaskPriority.none) &&
              t.date.isAfter(todayEnd),
        )
        .toList();

    final quadrants = [
      _QuadrantMeta(
        key: _MatrixQuadrant.q1,
        shortLabel: 'Q1',
        title: 'Q1 Do First',
        subtitle: 'Urgent & high-impact today',
        accent: const Color(0xFFEF5350),
        tasks: q1DoFirst,
      ),
      _QuadrantMeta(
        key: _MatrixQuadrant.q2,
        shortLabel: 'Q2',
        title: 'Q2 Schedule',
        subtitle: 'Important, upcoming focus',
        accent: const Color(0xFFFFA726),
        tasks: q2Schedule,
      ),
      _QuadrantMeta(
        key: _MatrixQuadrant.q3,
        shortLabel: 'Q3',
        title: 'Q3 Delegate',
        subtitle: 'Quick wins / low urgency due now',
        accent: const Color(0xFF26A69A),
        tasks: q3Delegate,
      ),
      _QuadrantMeta(
        key: _MatrixQuadrant.q4,
        shortLabel: 'Q4',
        title: 'Q4 Eliminate',
        subtitle: 'Low-priority backlog for later',
        accent: const Color(0xFF78909C),
        tasks: q4Eliminate,
      ),
    ];

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 96),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1080),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Header Banner Card
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: isDark ? const Color(0xFF1A1A1A) : AppColors.white,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(
                    color: isDark
                        ? Colors.white.withValues(alpha: 0.1)
                        : AppColors.primary.withValues(alpha: 0.12),
                  ),
                ),
                child: Wrap(
                  spacing: 14,
                  runSpacing: 12,
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(12),
                          child: Image.asset(
                            'assist/images/priority_matrix.png',
                            width: 50,
                            height: 50,
                            fit: BoxFit.cover,
                            errorBuilder: (_, _, _) => Container(
                              width: 50,
                              height: 50,
                              color: AppColors.primary.withValues(alpha: 0.12),
                              child: const Icon(
                                Icons.grid_view_rounded,
                                color: AppColors.primary,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 12),
                        ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 520),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Eisenhower Priority Matrix',
                                style: TextStyle(
                                  fontSize: 19,
                                  fontWeight: FontWeight.w800,
                                  color: isDark
                                      ? AppColors.white
                                      : AppColors.primary,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                'Drag tasks between quadrants or tap Q1-Q4 to reprioritize with your MCP agent.',
                                style: TextStyle(
                                  fontSize: 12.5,
                                  color: isDark
                                      ? Colors.white70
                                      : const Color(0xFF5D7679),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    ElevatedButton.icon(
                      onPressed: () =>
                          McpConnectSheet.show(context, initialTab: 1),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.white,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 12,
                        ),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      icon: const Icon(Icons.hub_outlined, size: 17),
                      label: const Text(
                        'Plan with Agent (MCP)',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Responsive 2-column (Desktop/Tablet) or 1-column (Mobile) Quadrant Grid
              LayoutBuilder(
                builder: (context, constraints) {
                  final twoCols = constraints.maxWidth >= 740;
                  if (!twoCols) {
                    return Column(
                      children: [
                        for (int i = 0; i < quadrants.length; i++) ...[
                          _buildQuadrantCard(
                            context,
                            quadrants[i],
                            taskProvider,
                            isDark,
                          ),
                          if (i < quadrants.length - 1)
                            const SizedBox(height: 14),
                        ],
                      ],
                    );
                  }
                  return Column(
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: _buildQuadrantCard(
                              context,
                              quadrants[0],
                              taskProvider,
                              isDark,
                            ),
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: _buildQuadrantCard(
                              context,
                              quadrants[1],
                              taskProvider,
                              isDark,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: _buildQuadrantCard(
                              context,
                              quadrants[2],
                              taskProvider,
                              isDark,
                            ),
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: _buildQuadrantCard(
                              context,
                              quadrants[3],
                              taskProvider,
                              isDark,
                            ),
                          ),
                        ],
                      ),
                    ],
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildQuadrantCard(
    BuildContext context,
    _QuadrantMeta meta,
    TaskProvider taskProvider,
    bool isDark,
  ) {
    return DragTarget<Task>(
      onWillAcceptWithDetails: (details) => details.data.id.isNotEmpty,
      onAcceptWithDetails: (details) {
        _moveTaskToQuadrant(taskProvider, details.data, meta.key);
      },
      builder: (context, candidateData, _) {
        final isHovering = candidateData.isNotEmpty;
        return Container(
          constraints: const BoxConstraints(minHeight: 220),
          decoration: BoxDecoration(
            color: isHovering
                ? meta.accent.withValues(alpha: isDark ? 0.16 : 0.08)
                : (isDark ? const Color(0xFF1A1A1A) : AppColors.white),
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: isHovering
                  ? meta.accent
                  : (isDark
                      ? Colors.white.withValues(alpha: 0.1)
                      : AppColors.primary.withValues(alpha: 0.12)),
              width: isHovering ? 2 : 1,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Accent Top Stripe
              Container(
                height: 4,
                decoration: BoxDecoration(
                  color: meta.accent,
                  borderRadius: const BorderRadius.vertical(
                    top: Radius.circular(17),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                meta.title,
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  color: isDark
                                      ? AppColors.white
                                      : const Color(0xFF081C21),
                                ),
                              ),
                              Text(
                                meta.subtitle,
                                style: TextStyle(
                                  fontSize: 11.5,
                                  color: isDark
                                      ? Colors.white60
                                      : const Color(0xFF6E8486),
                                ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: meta.accent.withValues(alpha: 0.15),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            '${meta.tasks.length}',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                              color: meta.accent,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    if (meta.tasks.isEmpty)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 28),
                        child: Column(
                          children: [
                            Icon(
                              Icons.check_circle_outline_rounded,
                              size: 22,
                              color: meta.accent.withValues(alpha: 0.5),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              'Drop task here or quadrant clear',
                              style: TextStyle(
                                fontSize: 12.5,
                                color: isDark
                                    ? Colors.white54
                                    : const Color(0xFF6E8486),
                              ),
                            ),
                          ],
                        ),
                      )
                    else
                      Column(
                        children: [
                          for (int i = 0; i < meta.tasks.length; i++) ...[
                            _buildDraggableTaskRow(
                              context,
                              meta.tasks[i],
                              meta,
                              taskProvider,
                              isDark,
                            ),
                            if (i < meta.tasks.length - 1)
                              const SizedBox(height: 8),
                          ],
                        ],
                      ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildDraggableTaskRow(
    BuildContext context,
    Task task,
    _QuadrantMeta currentMeta,
    TaskProvider taskProvider,
    bool isDark,
  ) {
    final rowContent = InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: () {
        showModalBottomSheet<void>(
          context: context,
          isScrollControlled: true,
          backgroundColor: Colors.transparent,
          builder: (_) => TaskDetailSheet(task: task),
        );
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF222626) : const Color(0xFFF4F8F8),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: isDark
                ? Colors.white.withValues(alpha: 0.08)
                : AppColors.primary.withValues(alpha: 0.1),
          ),
        ),
        child: Row(
          children: [
            Icon(
              Icons.drag_indicator_rounded,
              size: 16,
              color: isDark ? Colors.white38 : Colors.grey,
            ),
            const SizedBox(width: 6),
            InkWell(
              onTap: () => taskProvider.toggleTaskCompletion(task.id),
              borderRadius: BorderRadius.circular(999),
              child: Container(
                width: 22,
                height: 22,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  border: Border.all(color: currentMeta.accent, width: 2),
                ),
                child: Icon(
                  Icons.check,
                  size: 12,
                  color: currentMeta.accent.withValues(alpha: 0.5),
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    task.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w700,
                      color:
                          isDark ? AppColors.white : const Color(0xFF081C21),
                    ),
                  ),
                  const SizedBox(height: 3),
                  Row(
                    children: [
                      Icon(
                        task.category.icon,
                        size: 12,
                        color: task.category.color,
                      ),
                      const SizedBox(width: 4),
                      Flexible(
                        child: Text(
                          '${task.category.name} • ${DateFormat('yyyy-MM-dd').format(task.date)}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 11,
                            color: isDark
                                ? Colors.white60
                                : const Color(0xFF6E8486),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(width: 6),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: _MatrixQuadrant.values.map((q) {
                final selected = currentMeta.key == q;
                final lbl = 'Q${q.index + 1}';
                return Padding(
                  padding: const EdgeInsets.only(left: 3),
                  child: InkWell(
                    onTap: () => _moveTaskToQuadrant(taskProvider, task, q),
                    borderRadius: BorderRadius.circular(6),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 6,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: selected
                            ? currentMeta.accent
                            : (isDark
                                ? const Color(0xFF1A1A1A)
                                : AppColors.white),
                        borderRadius: BorderRadius.circular(6),
                        border: Border.all(
                          color: selected
                              ? currentMeta.accent
                              : (isDark
                                  ? Colors.white.withValues(alpha: 0.14)
                                  : AppColors.primary.withValues(alpha: 0.14)),
                        ),
                      ),
                      child: Text(
                        lbl,
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: selected
                              ? AppColors.white
                              : (isDark
                                  ? Colors.white70
                                  : const Color(0xFF6E8486)),
                        ),
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ],
        ),
      ),
    );

    return LongPressDraggable<Task>(
      data: task,
      feedback: Material(
        color: Colors.transparent,
        child: SizedBox(
          width: 300,
          child: Opacity(opacity: 0.9, child: rowContent),
        ),
      ),
      childWhenDragging: Opacity(opacity: 0.35, child: rowContent),
      child: rowContent,
    );
  }
}

class _QuadrantMeta {
  final _MatrixQuadrant key;
  final String shortLabel;
  final String title;
  final String subtitle;
  final Color accent;
  final List<Task> tasks;

  const _QuadrantMeta({
    required this.key,
    required this.shortLabel,
    required this.title,
    required this.subtitle,
    required this.accent,
    required this.tasks,
  });
}
