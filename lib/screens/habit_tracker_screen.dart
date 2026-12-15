import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../models/habit_model.dart';
import '../providers/habit_provider.dart';
import '../utils/theme.dart';
import '../widgets/add_habit_dialog.dart';
import '../widgets/habit_detail_sheet.dart';
import '../widgets/monthly_habit_card.dart';
import '../widgets/yearly_habit_row.dart';

class HabitTrackerScreen extends StatefulWidget {
  const HabitTrackerScreen({super.key});

  @override
  State<HabitTrackerScreen> createState() => _HabitTrackerScreenState();
}

class _HabitTrackerScreenState extends State<HabitTrackerScreen> {
  bool _isGridView = true;
  bool _scheduledTodayOnly = false;
  String? _selectedCategoryName;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final scaffoldBg = Theme.of(context).scaffoldBackgroundColor;
    final surfaceColor = Theme.of(context).colorScheme.surface;
    final onSurface = Theme.of(context).colorScheme.onSurface;
    final subText = isDark ? Colors.grey[400]! : Colors.grey[600]!;

    return Scaffold(
      resizeToAvoidBottomInset: false,
      backgroundColor: scaffoldBg,
      appBar: AppBar(
        title: Text(
          'Habit Tracker',
          style: TextStyle(fontWeight: FontWeight.bold, color: onSurface),
        ),
        backgroundColor: Colors.transparent,
        elevation: 0,
        centerTitle: false,
        actions: [
          IconButton(
            tooltip: 'Add Habit',
            onPressed: () {
              showDialog(
                context: context,
                builder: (context) => const AddHabitDialog(),
              );
            },
            icon: Icon(Icons.add_rounded, color: onSurface),
          ),
        ],
      ),
      body: Consumer<HabitProvider>(
        builder: (context, provider, child) {
          if (provider.habits.isEmpty) {
            return _buildEmptyState(context, onSurface, subText);
          }

          final now = DateTime.now();
          final scheduledHabits = provider.habits
              .where((h) => provider.isScheduledOn(h, now))
              .toList();
          final summaryPool =
              scheduledHabits.isNotEmpty ? scheduledHabits : provider.habits;
          final doneTodayCount = summaryPool
              .where((h) => provider.isHabitCompletedToday(h.id))
              .length;

          // Clear stale category filter if that category was deleted.
          final hasSelectedCat = _selectedCategoryName == null ||
              provider.habits.any((h) => h.category == _selectedCategoryName);
          final activeCategoryFilter =
              hasSelectedCat ? _selectedCategoryName : null;

          final filteredHabits = provider.habits.where((h) {
            if (_scheduledTodayOnly && !provider.isScheduledOn(h, now)) {
              return false;
            }
            if (activeCategoryFilter != null &&
                h.category != activeCategoryFilter) {
              return false;
            }
            return true;
          }).toList();

          return Column(
            children: [
              // Today's Progress Summary Card
              _buildTodaySummaryBanner(
                doneCount: doneTodayCount,
                totalCount: summaryPool.length,
                isDark: isDark,
                surfaceColor: surfaceColor,
                onSurface: onSurface,
                subText: subText,
              ),

              // Filter Chips Bar (Today + Categories)
              SizedBox(
                height: 52,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: FilterChip(
                        label: const Text('All'),
                        selected:
                            activeCategoryFilter == null && !_scheduledTodayOnly,
                        onSelected: (_) => setState(() {
                          _selectedCategoryName = null;
                          _scheduledTodayOnly = false;
                        }),
                        selectedColor: AppColors.primary,
                        labelStyle: TextStyle(
                          color: (activeCategoryFilter == null &&
                                  !_scheduledTodayOnly)
                              ? Colors.white
                              : onSurface,
                        ),
                        checkmarkColor: Colors.white,
                      ),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: FilterChip(
                        avatar: Icon(
                          Icons.today_rounded,
                          size: 16,
                          color: _scheduledTodayOnly
                              ? Colors.white
                              : AppColors.primary,
                        ),
                        label: const Text('Today'),
                        selected: _scheduledTodayOnly,
                        onSelected: (val) =>
                            setState(() => _scheduledTodayOnly = val),
                        selectedColor: AppColors.primary,
                        labelStyle: TextStyle(
                          color: _scheduledTodayOnly ? Colors.white : onSurface,
                        ),
                        checkmarkColor: Colors.white,
                      ),
                    ),
                    ...provider.categories
                        .where((cat) =>
                            provider.habits.any((h) => h.category == cat.name))
                        .map((cat) {
                      final isSelected = activeCategoryFilter == cat.name;
                      return Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: GestureDetector(
                          onLongPress: () => _showCategoryParams(context, cat),
                          child: FilterChip(
                            label: Text(cat.name),
                            avatar: isSelected
                                ? null
                                : Icon(cat.icon, size: 16, color: subText),
                            selected: isSelected,
                            onSelected: (val) {
                              setState(() {
                                _selectedCategoryName = val ? cat.name : null;
                              });
                            },
                            selectedColor: AppColors.primary,
                            labelStyle: TextStyle(
                              color: isSelected ? Colors.white : onSurface,
                            ),
                            checkmarkColor: Colors.white,
                          ),
                        ),
                      );
                    }),
                  ],
                ),
              ),

              // Content
              Expanded(
                child: filteredHabits.isEmpty
                    ? _buildFilteredEmptyState(subText)
                    : AnimatedSwitcher(
                        duration: const Duration(milliseconds: 220),
                        child: _isGridView
                            ? GridView.builder(
                                key: const ValueKey<String>('grid_view'),
                                padding:
                                    const EdgeInsets.fromLTRB(16, 10, 16, 92),
                                gridDelegate:
                                    const SliverGridDelegateWithMaxCrossAxisExtent(
                                  maxCrossAxisExtent: 250,
                                  crossAxisSpacing: 12,
                                  mainAxisSpacing: 12,
                                  childAspectRatio: 0.78,
                                ),
                                itemCount: filteredHabits.length,
                                itemBuilder: (context, index) {
                                  final habit = filteredHabits[index];
                                  return MonthlyHabitCard(
                                    habit: habit,
                                    onTap: () =>
                                        HabitDetailSheet.show(context, habit),
                                  );
                                },
                              )
                            : ListView.builder(
                                key: const ValueKey<String>('list_view'),
                                padding:
                                    const EdgeInsets.fromLTRB(16, 10, 16, 92),
                                itemCount: filteredHabits.length,
                                itemBuilder: (context, index) {
                                  final habit = filteredHabits[index];
                                  return YearlyHabitRow(
                                    habit: habit,
                                    onTap: () =>
                                        HabitDetailSheet.show(context, habit),
                                  );
                                },
                              ),
                      ),
              ),
            ],
          );
        },
      ),
      floatingActionButtonLocation: FloatingActionButtonLocation.centerFloat,
      floatingActionButton: Container(
        padding: const EdgeInsets.all(6),
        decoration: BoxDecoration(
          color: surfaceColor,
          borderRadius: BorderRadius.circular(30),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: isDark ? 0.35 : 0.1),
              blurRadius: 12,
              offset: const Offset(0, 4),
            ),
          ],
          border: Border.all(
            color: isDark
                ? Colors.white.withValues(alpha: 0.1)
                : Colors.grey.shade200,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            _buildToggleButton(
              icon: Icons.grid_view_rounded,
              label: 'Month',
              isSelected: _isGridView,
              onTap: () => setState(() => _isGridView = true),
            ),
            const SizedBox(width: 6),
            _buildToggleButton(
              icon: Icons.calendar_view_week_rounded,
              label: 'Year',
              isSelected: !_isGridView,
              onTap: () => setState(() => _isGridView = false),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTodaySummaryBanner({
    required int doneCount,
    required int totalCount,
    required bool isDark,
    required Color surfaceColor,
    required Color onSurface,
    required Color subText,
  }) {
    final double ratio = totalCount == 0 ? 0.0 : doneCount / totalCount;
    final int pct = (ratio * 100).round();
    final bool allDone = totalCount > 0 && doneCount == totalCount;

    return Container(
      margin: const EdgeInsets.fromLTRB(16, 4, 16, 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: surfaceColor,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: allDone
              ? AppColors.primary.withValues(alpha: 0.45)
              : (isDark
                  ? Colors.white.withValues(alpha: 0.08)
                  : Colors.grey.withValues(alpha: 0.16)),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      allDone ? 'All habits done today! 🎉' : "Today's Habits",
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.bold,
                        color: onSurface,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '$doneCount of $totalCount completed • Tap check icon to log, card for stats',
                      style: TextStyle(fontSize: 11.5, color: subText),
                    ),
                  ],
                ),
              ),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  '$pct%',
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                    color: AppColors.primary,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          ClipRRect(
            borderRadius: BorderRadius.circular(6),
            child: LinearProgressIndicator(
              value: ratio,
              minHeight: 7,
              backgroundColor: isDark
                  ? Colors.white.withValues(alpha: 0.08)
                  : AppColors.primary.withValues(alpha: 0.12),
              valueColor: const AlwaysStoppedAnimation<Color>(AppColors.primary),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildToggleButton({
    required IconData icon,
    required String label,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(24),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.primary : Colors.transparent,
          borderRadius: BorderRadius.circular(24),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              color: isSelected ? Colors.white : Colors.grey,
              size: 20,
            ),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: isSelected ? Colors.white : Colors.grey,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFilteredEmptyState(Color subText) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(Icons.filter_list_off_rounded, size: 54, color: subText),
          const SizedBox(height: 12),
          Text(
            'No habits match the current filter',
            style: TextStyle(fontSize: 15, color: subText),
          ),
          const SizedBox(height: 10),
          TextButton(
            onPressed: () {
              setState(() {
                _selectedCategoryName = null;
                _scheduledTodayOnly = false;
              });
            },
            child: const Text('Show All Habits'),
          ),
        ],
      ),
    );
  }

  Widget _buildEmptyState(
      BuildContext context, Color onSurface, Color subText) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.all(24),
              decoration: BoxDecoration(
                color: AppColors.primary.withValues(alpha: 0.1),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.grid_view_rounded,
                size: 64,
                color: AppColors.primary,
              ),
            ),
            const SizedBox(height: 20),
            Text(
              'Build lasting habits',
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.bold,
                color: onSurface,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Track daily routines with monthly calendars, 52-week heatmaps, and automatic streak tracking.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 14, color: subText),
            ),
            const SizedBox(height: 20),
            ElevatedButton.icon(
              onPressed: () {
                showDialog(
                  context: context,
                  builder: (context) => const AddHabitDialog(),
                );
              },
              icon: const Icon(Icons.add_rounded),
              label: const Text('Add Your First Habit'),
            ),
          ],
        ),
      ),
    );
  }

  void _showCategoryParams(BuildContext context, HabitCategory category) {
    showDialog(
      context: context,
      builder: (context) => SimpleDialog(
        title: Text('Manage ${category.name}'),
        children: [
          SimpleDialogOption(
            onPressed: () {
              Navigator.pop(context);
              _showEditCategoryDialog(context, category);
            },
            child: const Text('Edit'),
          ),
          SimpleDialogOption(
            onPressed: () {
              Navigator.pop(context);
              _confirmDeleteCategory(context, category);
            },
            child: const Text('Delete', style: TextStyle(color: Colors.red)),
          ),
        ],
      ),
    );
  }

  void _showEditCategoryDialog(BuildContext context, HabitCategory category) {
    final nameController = TextEditingController(text: category.name);
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Edit Category'),
        content: TextField(
          controller: nameController,
          decoration: const InputDecoration(labelText: 'Name'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              if (nameController.text.trim().isNotEmpty) {
                Provider.of<HabitProvider>(context, listen: false)
                    .updateCategory(category.id, nameController.text.trim());
                Navigator.pop(ctx);
              }
            },
            child: const Text('Save'),
          ),
        ],
      ),
    ).then((_) => nameController.dispose());
  }

  void _confirmDeleteCategory(BuildContext context, HabitCategory category) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete Category'),
        content: const Text(
          'Are you sure? This will remove the category from all associated habits.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: Colors.red),
            onPressed: () {
              Provider.of<HabitProvider>(context, listen: false)
                  .deleteCategory(category.id);
              if (_selectedCategoryName == category.name) {
                setState(() => _selectedCategoryName = null);
              }
              Navigator.pop(ctx);
            },
            child: const Text('Delete'),
          ),
        ],
      ),
    );
  }
}
