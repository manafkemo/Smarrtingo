import React from 'react';
import {
  Activity,
  AlarmClock,
  Award,
  Bike,
  BookOpen,
  Brain,
  Briefcase,
  Brush,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Code2,
  Coffee,
  Compass,
  DollarSign,
  Droplets,
  Dumbbell,
  Flag,
  Flame,
  Flower2,
  Folder,
  Gamepad2,
  Globe,
  GraduationCap,
  Heart,
  Home,
  Lightbulb,
  MapPin,
  Moon,
  Music,
  Plane,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Sun,
  Target,
  User,
  Users,
  Utensils,
} from 'lucide-react';

export interface IconOption {
  codePoint: number;
  label: string;
  render: (size?: number, color?: string) => React.ReactNode;
}

const ICON_ENTRIES: IconOption[] = [
  // TaskCategory defaults (matching Flutter TaskCategory)
  { codePoint: 0xe491, label: 'Personal', render: (s = 18, c) => <User size={s} color={c} /> },
  { codePoint: 0xe6f4, label: 'Work', render: (s = 18, c) => <Briefcase size={s} color={c} /> },
  { codePoint: 0xe59c, label: 'Shopping', render: (s = 18, c) => <ShoppingCart size={s} color={c} /> },
  { codePoint: 0xe227, label: 'Finance', render: (s = 18, c) => <DollarSign size={s} color={c} /> },
  { codePoint: 0xf068, label: 'Family', render: (s = 18, c) => <Users size={s} color={c} /> },
  { codePoint: 0xe559, label: 'Education', render: (s = 18, c) => <GraduationCap size={s} color={c} /> },
  { codePoint: 0xe293, label: 'Goals', render: (s = 18, c) => <Flag size={s} color={c} /> },
  { codePoint: 0xe0b0, label: 'Projects', render: (s = 18, c) => <ClipboardList size={s} color={c} /> },
  { codePoint: 0xe25b, label: 'Health', render: (s = 18, c) => <Heart size={s} color={c} /> },
  { codePoint: 0xe62a, label: 'Hobbies', render: (s = 18, c) => <Gamepad2 size={s} color={c} /> },
  { codePoint: 0xe123, label: 'Today', render: (s = 18, c) => <Calendar size={s} color={c} /> },
  { codePoint: 0xe5ca, label: 'Completed', render: (s = 18, c) => <Check size={s} color={c} /> },

  // Habit & Extra Category Icons
  { codePoint: 0xe86c, label: 'Check', render: (s = 18, c) => <CheckCircle2 size={s} color={c} /> },
  { codePoint: 0xe798, label: 'Hydration', render: (s = 18, c) => <Droplets size={s} color={c} /> },
  { codePoint: 0xeb43, label: 'Fitness', render: (s = 18, c) => <Dumbbell size={s} color={c} /> },
  { codePoint: 0xe0e0, label: 'Reading', render: (s = 18, c) => <BookOpen size={s} color={c} /> },
  { codePoint: 0xef5e, label: 'Focus', render: (s = 18, c) => <Brain size={s} color={c} /> },
  { codePoint: 0xe3ae, label: 'Art', render: (s = 18, c) => <Brush size={s} color={c} /> },
  { codePoint: 0xe86f, label: 'Code', render: (s = 18, c) => <Code2 size={s} color={c} /> },
  { codePoint: 0xe3a9, label: 'Night', render: (s = 18, c) => <Moon size={s} color={c} /> },
  { codePoint: 0xe81a, label: 'Morning', render: (s = 18, c) => <Sun size={s} color={c} /> },
  { codePoint: 0xe838, label: 'Star', render: (s = 18, c) => <Star size={s} color={c} /> },
  { codePoint: 0xe545, label: 'Nature', render: (s = 18, c) => <Flower2 size={s} color={c} /> },
  { codePoint: 0xe52f, label: 'Cycling', render: (s = 18, c) => <Bike size={s} color={c} /> },
  { codePoint: 0xe566, label: 'Activity', render: (s = 18, c) => <Activity size={s} color={c} /> },
  { codePoint: 0xeb4c, label: 'Sparkles', render: (s = 18, c) => <Sparkles size={s} color={c} /> },
  { codePoint: 0xe88a, label: 'Home', render: (s = 18, c) => <Home size={s} color={c} /> },
  { codePoint: 0xe405, label: 'Music', render: (s = 18, c) => <Music size={s} color={c} /> },
  { codePoint: 0xe412, label: 'Camera', render: (s = 18, c) => <Camera size={s} color={c} /> },
  { codePoint: 0xe539, label: 'Travel', render: (s = 18, c) => <Plane size={s} color={c} /> },
  { codePoint: 0xe541, label: 'Coffee', render: (s = 18, c) => <Coffee size={s} color={c} /> },
  { codePoint: 0xe56c, label: 'Dining', render: (s = 18, c) => <Utensils size={s} color={c} /> },
  { codePoint: 0xe55b, label: 'Location', render: (s = 18, c) => <MapPin size={s} color={c} /> },
  { codePoint: 0xe84e, label: 'Target', render: (s = 18, c) => <Target size={s} color={c} /> },
  { codePoint: 0xe148, label: 'Folder', render: (s = 18, c) => <Folder size={s} color={c} /> },
  { codePoint: 0xe80d, label: 'Globe', render: (s = 18, c) => <Globe size={s} color={c} /> },
  { codePoint: 0xe3e3, label: 'Idea', render: (s = 18, c) => <Lightbulb size={s} color={c} /> },
  { codePoint: 0xe8f6, label: 'Streak', render: (s = 18, c) => <Flame size={s} color={c} /> },
  { codePoint: 0xe855, label: 'Alarm', render: (s = 18, c) => <AlarmClock size={s} color={c} /> },
  { codePoint: 0xe87a, label: 'Explore', render: (s = 18, c) => <Compass size={s} color={c} /> },
  { codePoint: 0xe8cc, label: 'Bag', render: (s = 18, c) => <ShoppingBag size={s} color={c} /> },
  { codePoint: 0xe8f9, label: 'Award', render: (s = 18, c) => <Award size={s} color={c} /> },
];

const BY_CODE = new Map<number, IconOption>(ICON_ENTRIES.map((e) => [e.codePoint, e]));

export const CATEGORY_ICON_OPTIONS: IconOption[] = ICON_ENTRIES.slice(0, 28);
export const HABIT_ICON_OPTIONS: IconOption[] = ICON_ENTRIES.slice(12, 33);

export function renderSmarttingoIcon(
  codePoint?: number,
  fallbackIdOrName?: string | null,
  size = 18,
  color?: string,
): React.ReactNode {
  if (codePoint !== undefined) {
    const found = BY_CODE.get(codePoint);
    if (found) return found.render(size, color);
  }
  const key = (fallbackIdOrName ?? '').toLowerCase();
  if (key.includes('work') || key.includes('brief')) return <Briefcase size={size} color={color} />;
  if (key.includes('shop')) return <ShoppingCart size={size} color={color} />;
  if (key.includes('fin') || key.includes('money')) return <DollarSign size={size} color={color} />;
  if (key.includes('fam')) return <Users size={size} color={color} />;
  if (key.includes('edu') || key.includes('study')) return <GraduationCap size={size} color={color} />;
  if (key.includes('goal')) return <Flag size={size} color={color} />;
  if (key.includes('proj')) return <ClipboardList size={size} color={color} />;
  if (key.includes('health')) return <Heart size={size} color={color} />;
  if (key.includes('hob') || key.includes('fun')) return <Gamepad2 size={size} color={color} />;
  if (key.includes('water') || key.includes('hydra')) return <Droplets size={size} color={color} />;
  if (key.includes('deep') || key.includes('focus')) return <Brain size={size} color={color} />;
  if (key.includes('today')) return <Calendar size={size} color={color} />;
  if (key.includes('comp')) return <Check size={size} color={color} />;
  return <User size={size} color={color} />;
}

export const CATEGORY_COLOR_SWATCHES = [
  '#5C6BC0',
  '#EF5350',
  '#AB47BC',
  '#43A047',
  '#EC407A',
  '#FFA726',
  '#0F5257',
  '#78909C',
  '#26A69A',
  '#8D6E63',
  '#039BE5',
  '#D32F2F',
  '#7B1FA2',
  '#1976D2',
  '#0097A7',
  '#689F38',
];
