import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useRef } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ENERGY_META, Radius, Spacing, ThemePalette } from '@/constants/theme';
import { useAppTheme } from '@/context/ThemeContext';
import { Task } from '@/types/models';
import { TIME_SLOT_META } from '@/utils/date';

interface TaskCardProps {
  task: Task;
  isDayClosed: boolean;
  onComplete: (task: Task) => void;
  onPartial: (task: Task) => void;
  onFail: (task: Task) => void;
  onPostpone: (task: Task) => void;
  onFocus: (task: Task) => void;
  onReset: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

const SWIPE_THRESHOLD = 84;

export function TaskCard({
  task,
  isDayClosed,
  onComplete,
  onPartial,
  onFail,
  onPostpone,
  onFocus,
  onReset,
  onEdit,
  onDelete,
}: TaskCardProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const slotInfo = TIME_SLOT_META[task.time_slot] ?? TIME_SLOT_META.esnek;
  const energyInfo = ENERGY_META[task.energy_level ?? 'normal'] ?? ENERGY_META.normal;
  const isPending = task.status === 'pending';
  const statusConfig = getStatusStyle(task.status, colors);

  const translateX = useRef(new Animated.Value(0)).current;
  const thresholdCrossed = useRef(false);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          isPending &&
          !isDayClosed &&
          Math.abs(g.dx) > 14 &&
          Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
        onPanResponderMove: (_, g) => {
          const clamped = Math.max(-130, Math.min(130, g.dx));
          translateX.setValue(clamped);
          if (Math.abs(clamped) >= SWIPE_THRESHOLD && !thresholdCrossed.current) {
            thresholdCrossed.current = true;
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          } else if (Math.abs(clamped) < SWIPE_THRESHOLD && thresholdCrossed.current) {
            thresholdCrossed.current = false;
          }
        },
        onPanResponderRelease: (_, g) => {
          thresholdCrossed.current = false;
          if (g.dx >= SWIPE_THRESHOLD) {
            Animated.spring(translateX, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 6,
            }).start();
            onComplete(task);
          } else if (g.dx <= -SWIPE_THRESHOLD) {
            Animated.spring(translateX, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 6,
            }).start();
            onFail(task);
          } else {
            Animated.spring(translateX, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 8,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          thresholdCrossed.current = false;
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        },
      }),
    [isPending, isDayClosed, onComplete, onFail, task, translateX]
  );

  const rightHintOpacity = translateX.interpolate({
    inputRange: [12, SWIPE_THRESHOLD],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const leftHintOpacity = translateX.interpolate({
    inputRange: [-SWIPE_THRESHOLD, -12],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.swipeContainer}>
      {/* Background Swipe Cues */}
      {isPending && !isDayClosed && (
        <View style={styles.swipeUnderlay} pointerEvents="none">
          <Animated.View
            style={[
              styles.swipeCueLeft,
              { opacity: rightHintOpacity, backgroundColor: colors.emeraldSoft },
            ]}>
            <Ionicons name="checkmark-circle" size={22} color={colors.emerald} />
            <Text style={[styles.swipeCueText, { color: colors.emerald }]}>Yaptım</Text>
          </Animated.View>

          <Animated.View
            style={[
              styles.swipeCueRight,
              { opacity: leftHintOpacity, backgroundColor: colors.coralSoft },
            ]}>
            <Text style={[styles.swipeCueText, { color: colors.coral }]}>Yapmadım</Text>
            <Ionicons name="close-circle" size={22} color={colors.coral} />
          </Animated.View>
        </View>
      )}

      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.card,
          {
            borderColor: isPending ? colors.border : statusConfig.border,
            opacity: task.status === 'postponed' ? 0.72 : 1,
            transform: [{ translateX }],
          },
        ]}>
        {/* Top Meta Row */}
        <View style={styles.topRow}>
          <View style={styles.metaChips}>
            <View style={styles.slotChip}>
              <Ionicons name="time-outline" size={11} color={colors.textSecondary} />
              <Text style={styles.slotText}>
                {slotInfo.label}
                {task.time_label ? ` · ${task.time_label}` : ''}
              </Text>
            </View>

            <View style={styles.slotChip}>
              <Text style={styles.slotText}>⏱ {task.duration_min || 30} dk</Text>
            </View>

            {task.energy_level !== 'normal' && (
              <View
                style={[
                  styles.energyChip,
                  {
                    backgroundColor:
                      task.energy_level === 'high'
                        ? colors.amberSoft
                        : colors.emeraldSoft,
                  },
                ]}>
                <Text
                  style={[
                    styles.energyText,
                    {
                      color:
                        task.energy_level === 'high'
                          ? colors.amber
                          : colors.emerald,
                    },
                  ]}>
                  {energyInfo.emoji} {energyInfo.short}
                </Text>
              </View>
            )}

            {task.postpone_count > 0 && (
              <View
                style={[
                  styles.postponeBadge,
                  task.postpone_count >= 2 && { backgroundColor: colors.coralSoft },
                ]}>
                <Ionicons
                  name="repeat-outline"
                  size={11}
                  color={task.postpone_count >= 2 ? colors.coral : colors.amber}
                />
                <Text
                  style={[
                    styles.postponeBadgeText,
                    { color: task.postpone_count >= 2 ? colors.coral : colors.amber },
                  ]}>
                  {task.postpone_count}×
                </Text>
              </View>
            )}
          </View>

          {!isDayClosed && (
            <View style={styles.topActions}>
              {!isPending && (
                <Pressable
                  onPress={() => onReset(task)}
                  hitSlop={8}
                  style={styles.iconBtn}
                  accessibilityLabel="Durumu geri al">
                  <Ionicons name="refresh-outline" size={16} color={colors.textSecondary} />
                </Pressable>
              )}
              <Pressable
                onPress={() => onEdit(task)}
                hitSlop={8}
                style={styles.iconBtn}
                accessibilityLabel="Görevi düzenle">
                <Ionicons name="pencil-outline" size={15} color={colors.textMuted} />
              </Pressable>
              <Pressable
                onPress={() => onDelete(task)}
                hitSlop={8}
                style={styles.iconBtn}
                accessibilityLabel="Görevi sil">
                <Ionicons name="trash-outline" size={15} color={colors.textMuted} />
              </Pressable>
            </View>
          )}
        </View>

        {/* Title Row + Quick Zen Focus Play Button */}
        <View style={styles.titleRow}>
          <Text
            style={[
              styles.title,
              task.status === 'completed' && styles.titleCompleted,
              task.status === 'postponed' && styles.titlePostponed,
            ]}>
            {task.title}
          </Text>

          {isPending && !isDayClosed && (
            <Pressable
              onPress={() => onFocus(task)}
              style={({ pressed }) => [
                styles.focusBtn,
                pressed && { opacity: 0.78, transform: [{ scale: 0.96 }] },
              ]}
              accessibilityLabel="Odak sayacını başlat">
              <Ionicons name="play" size={13} color={colors.indigo} />
              <Text style={styles.focusBtnText}>Odaklan</Text>
            </Pressable>
          )}
        </View>

        {/* Result Pills (Status + Deep Work Bonus + Reason + XP) */}
        {!isPending && (
          <View style={styles.resultSection}>
            <View style={[styles.statusPill, { backgroundColor: statusConfig.bg }]}>
              <Ionicons name={statusConfig.icon} size={14} color={statusConfig.color} />
              <Text style={[styles.statusPillText, { color: statusConfig.color }]}>
                {statusConfig.label}
              </Text>
            </View>

            {task.actual_focus_min > 0 && (
              <View style={styles.focusLoggedPill}>
                <Ionicons name="timer-outline" size={12} color={colors.indigo} />
                <Text style={styles.focusLoggedText}>
                  {task.actual_focus_min} dk
                  {task.deep_work_bonus > 0 ? ` (+${task.deep_work_bonus} Akış)` : ''}
                </Text>
              </View>
            )}

            {task.fail_reason_tag && (
              <View style={styles.reasonDisplay}>
                <Ionicons name="pricetag-outline" size={12} color={colors.coral} />
                <Text style={styles.reasonTagText}>{task.fail_reason_tag}</Text>
              </View>
            )}

            {task.xp_earned > 0 && (
              <View style={styles.xpBadge}>
                <Text style={styles.xpBadgeText}>+{task.xp_earned} XP</Text>
              </View>
            )}
          </View>
        )}

        {task.fail_reason_note ? (
          <View style={styles.noteBox}>
            <Text style={styles.noteText}>“{task.fail_reason_note}”</Text>
          </View>
        ) : null}

        {/* Zero-Friction 1-Tap Action Bar for Pending Tasks */}
        {isPending && !isDayClosed && (
          <View style={styles.actionBar}>
            <Pressable
              style={({ pressed }) => [
                styles.actionBtn,
                styles.btnComplete,
                pressed && styles.btnPressed,
              ]}
              onPress={() => onComplete(task)}>
              <Ionicons name="checkmark" size={16} color={colors.emerald} />
              <Text style={[styles.actionBtnText, { color: colors.emerald }]}>Yaptım</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.actionBtn,
                styles.btnPartial,
                pressed && styles.btnPressed,
              ]}
              onPress={() => onPartial(task)}>
              <Ionicons name="contrast-outline" size={15} color={colors.amber} />
              <Text style={[styles.actionBtnText, { color: colors.amber }]}>Kısmen</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.actionBtn,
                styles.btnFail,
                pressed && styles.btnPressed,
              ]}
              onPress={() => onFail(task)}>
              <Ionicons name="close" size={16} color={colors.coral} />
              <Text style={[styles.actionBtnText, { color: colors.coral }]}>Yapmadım</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.actionBtnCompact,
                styles.btnPostpone,
                pressed && styles.btnPressed,
              ]}
              onPress={() => onPostpone(task)}
              accessibilityLabel="Yarına aktar">
              <Ionicons name="arrow-forward" size={15} color={colors.indigo} />
            </Pressable>
          </View>
        )}
      </Animated.View>
    </View>
  );
}

function getStatusStyle(status: Task['status'], colors: ThemePalette) {
  switch (status) {
    case 'completed':
      return {
        label: 'Yaptım',
        icon: 'checkmark-circle' as const,
        color: colors.emerald,
        bg: colors.emeraldSoft,
        border: colors.emeraldBorder,
      };
    case 'partial':
      return {
        label: 'Kısmen (%50)',
        icon: 'contrast' as const,
        color: colors.amber,
        bg: colors.amberSoft,
        border: colors.amberBorder,
      };
    case 'failed':
      return {
        label: 'Yapmadım',
        icon: 'close-circle' as const,
        color: colors.coral,
        bg: colors.coralSoft,
        border: colors.coralBorder,
      };
    case 'postponed':
      return {
        label: 'Yarına Aktarıldı',
        icon: 'arrow-forward-circle' as const,
        color: colors.indigo,
        bg: colors.indigoSoft,
        border: colors.indigoBorder,
      };
    default:
      return {
        label: 'Bekliyor',
        icon: 'ellipse-outline' as const,
        color: colors.textSecondary,
        bg: colors.surfaceElevated,
        border: colors.border,
      };
  }
}

const makeStyles = (colors: ThemePalette) =>
  StyleSheet.create({
    swipeContainer: {
      position: 'relative',
      borderRadius: Radius.lg,
      overflow: 'hidden',
    },
    swipeUnderlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderRadius: Radius.lg,
    },
    swipeCueLeft: {
      flex: 1,
      height: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: 18,
      gap: 6,
    },
    swipeCueRight: {
      flex: 1,
      height: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingRight: 18,
      gap: 6,
    },
    swipeCueText: {
      fontSize: 13,
      fontWeight: '800',
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: Radius.lg,
      borderWidth: 1,
      padding: Spacing.lg,
      gap: 10,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    metaChips: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      flex: 1,
    },
    slotChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceElevated,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: Radius.pill,
    },
    slotText: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    energyChip: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: Radius.pill,
    },
    energyText: {
      fontSize: 11,
      fontWeight: '700',
    },
    postponeBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: colors.amberSoft,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: Radius.pill,
    },
    postponeBadgeText: {
      fontSize: 11,
      fontWeight: '700',
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    iconBtn: {
      padding: 4,
      borderRadius: Radius.sm,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    title: {
      flex: 1,
      color: colors.text,
      fontSize: 16,
      fontWeight: '600',
      lineHeight: 22,
    },
    titleCompleted: {
      textDecorationLine: 'line-through',
      color: colors.textSecondary,
    },
    titlePostponed: {
      color: colors.textSecondary,
    },
    focusBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.indigoSoft,
      borderWidth: 1,
      borderColor: colors.indigoBorder,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: Radius.pill,
    },
    focusBtnText: {
      color: colors.indigo,
      fontSize: 11,
      fontWeight: '800',
    },
    resultSection: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 7,
      marginTop: 2,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: Radius.pill,
    },
    statusPillText: {
      fontSize: 12,
      fontWeight: '700',
    },
    focusLoggedPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.indigoSoft,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: Radius.pill,
    },
    focusLoggedText: {
      color: colors.indigo,
      fontSize: 11,
      fontWeight: '700',
    },
    reasonDisplay: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.surfaceElevated,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: Radius.pill,
      borderWidth: 1,
      borderColor: colors.coralBorder,
    },
    reasonTagText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '600',
    },
    xpBadge: {
      backgroundColor: colors.violetSoft,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: Radius.pill,
    },
    xpBadgeText: {
      color: colors.violet,
      fontSize: 11,
      fontWeight: '800',
    },
    noteBox: {
      backgroundColor: colors.surfaceElevated,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: Radius.md,
      borderLeftWidth: 2,
      borderLeftColor: colors.border,
    },
    noteText: {
      color: colors.textSecondary,
      fontSize: 13,
      fontStyle: 'italic',
      lineHeight: 18,
    },
    actionBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      marginTop: 4,
    },
    actionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingVertical: 9,
      borderRadius: Radius.md,
      borderWidth: 1,
    },
    actionBtnCompact: {
      width: 40,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 9,
      borderRadius: Radius.md,
      borderWidth: 1,
    },
    btnComplete: {
      backgroundColor: colors.emeraldSoft,
      borderColor: colors.emeraldBorder,
    },
    btnPartial: {
      backgroundColor: colors.amberSoft,
      borderColor: colors.amberBorder,
    },
    btnFail: {
      backgroundColor: colors.coralSoft,
      borderColor: colors.coralBorder,
    },
    btnPostpone: {
      backgroundColor: colors.indigoSoft,
      borderColor: colors.indigoBorder,
    },
    btnPressed: {
      opacity: 0.72,
      transform: [{ scale: 0.98 }],
    },
    actionBtnText: {
      fontSize: 12,
      fontWeight: '700',
    },
  });
