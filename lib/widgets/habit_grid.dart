import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../providers/habit_provider.dart';

class HabitHeatMap extends StatelessWidget {
  final String habitId;
  final Color baseColor;
  final bool isYearlyView;
  final DateTime? targetMonth; // For monthly view: specific month to show
  final void Function(DateTime date, int completionValue)? onDayTap;

  const HabitHeatMap({
    super.key,
    required this.habitId,
    required this.baseColor,
    this.isYearlyView = false,
    this.targetMonth,
    this.onDayTap,
  });

  @override
  Widget build(BuildContext context) {
    if (isYearlyView) {
      return _buildYearlyGrid(context);
    }
    return _buildMonthlyCalendar(context);
  }

  // --- Monthly Calendar View (Clean, responsive, overflow-proof) ---
  Widget _buildMonthlyCalendar(BuildContext context) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final monthToShow = targetMonth ?? DateTime(now.year, now.month);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final todayBorderColor = isDark ? Colors.white : Colors.black87;
    final emptyCellBorder = isDark
        ? Colors.white.withValues(alpha: 0.06)
        : Colors.black.withValues(alpha: 0.05);
    final futureCellColor = isDark
        ? Colors.white.withValues(alpha: 0.04)
        : Colors.grey.withValues(alpha: 0.08);
    final labelColor = isDark ? Colors.grey[400] : Colors.grey[600];

    final int daysInMonth =
        DateUtils.getDaysInMonth(monthToShow.year, monthToShow.month);
    final int firstWeekday =
        DateTime(monthToShow.year, monthToShow.month, 1).weekday;
    final int offset = firstWeekday - 1;
    final int totalSlots = offset + daysInMonth;
    final int rowCount = (totalSlots / 7).ceil();

    final provider = Provider.of<HabitProvider>(context);

    return LayoutBuilder(
      builder: (context, constraints) {
        const double horizontalGap = 3.0;
        const double verticalGap = 3.0;
        const double headerHeight = 16.0;

        final double availableWidth = constraints.maxWidth;
        final double availableHeight =
            constraints.maxHeight.isFinite ? constraints.maxHeight : 140.0;

        final double maxCellWidth =
            ((availableWidth - (6 * horizontalGap)) / 7).clamp(8.0, 28.0);
        final double maxCellHeight =
            ((availableHeight - headerHeight - ((rowCount - 1) * verticalGap)) /
                    rowCount)
                .clamp(8.0, 28.0);

        final double cellSize =
            maxCellWidth < maxCellHeight ? maxCellWidth : maxCellHeight;

        return Column(
          mainAxisSize: MainAxisSize.min,
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            SizedBox(
              height: headerHeight,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day) {
                  return SizedBox(
                    width: cellSize,
                    child: Text(
                      day,
                      style: TextStyle(
                        fontSize: 9,
                        fontWeight: FontWeight.w600,
                        color: labelColor,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  );
                }).toList(),
              ),
            ),
            const SizedBox(height: 2),
            ...List.generate(rowCount, (rowIndex) {
              return Padding(
                padding: EdgeInsets.only(
                  bottom: rowIndex == rowCount - 1 ? 0 : verticalGap,
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: List.generate(7, (colIndex) {
                    final int slotIndex = rowIndex * 7 + colIndex;
                    if (slotIndex < offset || slotIndex >= totalSlots) {
                      return SizedBox(width: cellSize, height: cellSize);
                    }

                    final int day = slotIndex - offset + 1;
                    final date =
                        DateTime(monthToShow.year, monthToShow.month, day);
                    final bool isToday = date == today;
                    final bool isFuture = date.isAfter(today);

                    final int val =
                        isFuture ? 0 : provider.getCompletionValue(habitId, date);
                    final double opacity =
                        isFuture ? 0.0 : provider.getOpacity(habitId, date);

                    Color cellColor;
                    if (isFuture) {
                      cellColor = futureCellColor;
                    } else if (opacity > 0) {
                      cellColor = baseColor.withValues(alpha: opacity);
                    } else {
                      cellColor = baseColor.withValues(alpha: isDark ? 0.14 : 0.08);
                    }

                    final VoidCallback? tapHandler;
                    if (onDayTap != null && !isFuture) {
                      tapHandler = () => onDayTap!(date, val);
                    } else if (isToday && !isFuture) {
                      tapHandler = () => provider.incrementProgress(habitId, date);
                    } else {
                      tapHandler = null;
                    }

                    return GestureDetector(
                      onTap: tapHandler,
                      child: Container(
                        width: cellSize,
                        height: cellSize,
                        decoration: BoxDecoration(
                          color: cellColor,
                          borderRadius:
                              BorderRadius.circular(cellSize > 18 ? 4 : 3),
                          border: isToday
                              ? Border.all(color: todayBorderColor, width: 1.5)
                              : (isFuture
                                  ? null
                                  : Border.all(
                                      color: emptyCellBorder,
                                      width: 0.5,
                                    )),
                        ),
                      ),
                    );
                  }),
                ),
              );
            }),
          ],
        );
      },
    );
  }

  // --- Yearly HeatMap View (GitHub style, blazing-fast CustomPaint) ---
  Widget _buildYearlyGrid(BuildContext context) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final provider = Provider.of<HabitProvider>(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final todayBorderColor = isDark ? Colors.white : Colors.black87;
    final labelColor = isDark ? Colors.grey[400] : Colors.grey[600];

    final currentWeekMonday = today.subtract(Duration(days: today.weekday - 1));
    final gridStartDate = currentWeekMonday.subtract(const Duration(days: 51 * 7));

    final List<List<_CellData>> columns = List.generate(52, (colIndex) {
      final weekStart = gridStartDate.add(Duration(days: colIndex * 7));
      return List.generate(7, (rowIndex) {
        final date = weekStart.add(Duration(days: rowIndex));
        final isFuture = date.isAfter(today);
        final isToday = date == today;
        final double opacity =
            isFuture ? 0.0 : provider.getOpacity(habitId, date);
        return _CellData(
          date: date,
          opacity: opacity,
          isToday: isToday,
          isFuture: isFuture,
        );
      });
    });

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      reverse: true,
      physics: const BouncingScrollPhysics(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const SizedBox(width: 30),
              ...List.generate(52, (colIndex) {
                final weekStart =
                    gridStartDate.add(Duration(days: colIndex * 7));
                String monthText = '';
                if (weekStart.day <= 7) {
                  monthText = DateFormat('MMM').format(weekStart);
                }
                return SizedBox(
                  width: 15.0,
                  child: monthText.isNotEmpty
                      ? Text(
                          monthText,
                          style: TextStyle(
                            fontSize: 9,
                            fontWeight: FontWeight.w500,
                            color: labelColor,
                          ),
                          overflow: TextOverflow.visible,
                          softWrap: false,
                        )
                      : null,
                );
              }),
            ],
          ),
          const SizedBox(height: 4),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Column(
                children: [
                  _WeekdayLabel('', color: labelColor),
                  _WeekdayLabel('Tue', color: labelColor),
                  _WeekdayLabel('', color: labelColor),
                  _WeekdayLabel('Thu', color: labelColor),
                  _WeekdayLabel('', color: labelColor),
                  _WeekdayLabel('Sat', color: labelColor),
                  _WeekdayLabel('', color: labelColor),
                ],
              ),
              const SizedBox(width: 4),
              CustomPaint(
                size: const Size(52 * 15.0, 7 * 15.0),
                painter: _YearlyHeatMapPainter(
                  columns: columns,
                  baseColor: baseColor,
                  todayBorderColor: todayBorderColor,
                  isDark: isDark,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _WeekdayLabel extends StatelessWidget {
  final String text;
  final Color? color;
  const _WeekdayLabel(this.text, {this.color});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 15.0,
      width: 26.0,
      child: Align(
        alignment: Alignment.centerLeft,
        child: Text(
          text,
          style: TextStyle(
            fontSize: 9,
            color: color ?? Colors.grey,
            fontWeight: FontWeight.w500,
          ),
        ),
      ),
    );
  }
}

class _CellData {
  final DateTime date;
  final double opacity;
  final bool isToday;
  final bool isFuture;

  const _CellData({
    required this.date,
    required this.opacity,
    required this.isToday,
    required this.isFuture,
  });
}

class _YearlyHeatMapPainter extends CustomPainter {
  final List<List<_CellData>> columns;
  final Color baseColor;
  final Color todayBorderColor;
  final bool isDark;

  _YearlyHeatMapPainter({
    required this.columns,
    required this.baseColor,
    required this.todayBorderColor,
    required this.isDark,
  });

  @override
  void paint(Canvas canvas, Size size) {
    const double cellSize = 12.0;
    const double cellGap = 3.0;
    const double radius = 2.5;

    final Paint fillPaint = Paint()..style = PaintingStyle.fill;
    final Paint borderPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2
      ..color = todayBorderColor;

    for (int col = 0; col < columns.length; col++) {
      final double x = col * (cellSize + cellGap);
      final colData = columns[col];

      for (int row = 0; row < colData.length; row++) {
        final double y = row * (cellSize + cellGap);
        final cell = colData[row];

        final RRect rrect = RRect.fromRectAndRadius(
          Rect.fromLTWH(x, y, cellSize, cellSize),
          const Radius.circular(radius),
        );

        if (cell.isFuture) {
          fillPaint.color = isDark
              ? Colors.white.withValues(alpha: 0.04)
              : Colors.grey.withValues(alpha: 0.08);
        } else if (cell.opacity > 0) {
          fillPaint.color = baseColor.withValues(alpha: cell.opacity);
        } else {
          fillPaint.color = baseColor.withValues(alpha: isDark ? 0.14 : 0.08);
        }

        canvas.drawRRect(rrect, fillPaint);

        if (cell.isToday) {
          canvas.drawRRect(rrect, borderPaint);
        }
      }
    }
  }

  @override
  bool shouldRepaint(covariant _YearlyHeatMapPainter oldDelegate) => true;
}
