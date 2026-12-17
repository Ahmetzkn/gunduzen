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

import { ENERGY_META, Radius, ThemePalette } from '@/constants/theme';
import { useAppTheme } from '@/context/ThemeContext';
import { Task } from '@/types/models';
import { TIME_SLOT_META } from '@/utils/date';

interface TaskCardProps {
  task: Task;
  isDayClosed: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: (task: Task) => void;
  onMoveDown?: (task: Task) => void;
  onComplete: (task: Task) => void;
  onPartial: (task: Task) => void;
  onFail: (task: Task) => void;
  onPostpone: (task: Task) => void;
  onFocus: (task: Task) => void;
  onReset: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

const SWIPE_THRESHOLD = 82;

export function TaskCard({
  task,
  isDayClosed,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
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
          const clamped = Math.max(-126, Math.min(126, g.dx));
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
      {isPending && !isDayClosed && (
        <View style={styles.swipeUnderlay} pointerEvents="none">
          <Animated.View
            style={[
              styles.swipeCueLeft,
              { opacity: rightHintOpacity, backgroundColor: colors.emeraldSoft },
            ]}>
            <Ionicons name="checkmark-circle" size={20} color={colors.emerald} />
            <Text style={[styles.swipeCueText, { color: colors.emerald }]}>Yaptım</Text>
          </Animated.View>

          <Animated.View
            style={[
              styles.swipeCueRight,
              { opacity: leftHintOpacity, backgroundColor: colors.coralSoft },
            ]}>
            <Text style={[styles.swipeCueText, { color: colors.coral }]}>Yapmadım</Text>
            <Ionicons name="close-circle" size={20} color={colors.coral} />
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
        {/* Compact Top Meta + Reorder & Actions */}
        <View style={styles.topRow}>
          <View style={styles.metaChips}>
            <Text style={styles.metaText}>
              {slotInfo.label}
              {task.time_label ? ` ${task.time_label}` : ''} · {task.duration_min || 30}dk
            </Text>

            {task.energy_level !== 'normal' && (
              <View
                style={[
                  styles.energyPill,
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
                        task.energy_level === 'high' ? colors.amber : colors.emerald,
                    },
                  ]}>
                  {energyInfo.emoji} {energyInfo.short}
                </Text>
              </View>
            )}

            {task.postpone_count > 0 && (
              <Text
                style={[
                  styles.postponeInline,
                  { color: task.postpone_count >= 2 ? colors.coral : colors.amber },
                ]}>
                ↻{task.postpone_count}×
              </Text>
            )}
          </View>

          {!isDayClosed && (
            <View style={styles.topActions}>
              {canMoveUp && onMoveUp && (
                <Pressable
                  onPress={() => onMoveUp(task)}
                  hitSlop={6}
                  style={styles.iconBtn}
                  accessibilityLabel="Yukarı taşı">
                  <Ionicons name="chevron-up" size={15} color={colors.textMuted} />
                </Pressable>
              )}
              {canMoveDown && onMoveDown && (
                <Pressable
                  onPress={() => onMoveDown(task)}
                  hitSlop={6}
                  style={styles.iconBtn}
                  accessibilityLabel="Aşağı taşı">
                  <Ionicons name="chevron-down" size={15} color={colors.textMuted} />
                </Pressable>
              )}
              {!isPending && (
                <Pressable
                  onPress={() => onReset(task)}
                  hitSlop={6}
                  style={styles.iconBtn}
                  accessibilityLabel="Durumu geri al">
                  <Ionicons name="refresh-outline" size={15} color={colors.textSecondary} />
                </Pressable>
              )}
              <Pressable
                onPress={() => onEdit(task)}
                hitSlop={6}
                style={styles.iconBtn}
                accessibilityLabel="Düzenle">
                <Ionicons name="pencil-outline" size={14} color={colors.textMuted} />
              </Pressable>
              <Pressable
                onPress={() => onDelete(task)}
                hitSlop={6}
                style={styles.iconBtn}
                accessibilityLabel="Sil">
                <Ionicons name="trash-outline" size={14} color={colors.textMuted} />
              </Pressable>
            </View>
          )}
        </View>

        {/* Title Row + Compact Zen Play */}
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
              accessibilityLabel="Zen odak sayacını başlat">
              <Ionicons name="play" size={12} color={colors.indigo} />
              <Text style={styles.focusBtnText}>Odak</Text>
            </Pressable>
          )}
        </View>

        {/* Result Strip (Completed / Partial / Failed / Postponed) */}
        {!isPending && (
          <View style={styles.resultSection}>
            <View style={[styles.statusPill, { backgroundColor: statusConfig.bg }]}>
              <Ionicons name={statusConfig.icon} size={13} color={statusConfig.color} />
              <Text style={[styles.statusPillText, { color: statusConfig.color }]}>
                {statusConfig.label}
              </Text>
            </View>

            {task.actual_focus_min > 0 && (
              <View style={styles.focusLoggedPill}>
                <Text style={styles.focusLoggedText}>
                  ⏱ {task.actual_focus_min}dk
                  {task.deep_work_bonus > 0 ? ` (+${task.deep_work_bonus} Akış)` : ''}
                </Text>
              </View>
            )}

            {task.fail_reason_tag && (
              <View style={styles.reasonDisplay}>
                <Text style={styles.reasonTagText}>{task.fail_reason_tag}</Text>
              </View>
            )}

            {task.xp_earned > 0 && (
              <Text style={styles.xpInline}>+{task.xp_earned} XP</Text>
            )}
          </View>
        )}

        {task.fail_reason_note ? (
          <Text style={styles.noteInline} numberOfLines={2}>
            “{task.fail_reason_note}”
          </Text>
        ) : null}

        {/* Sleek Compact 1-Tap Action Strip */}
        {isPending && !isDayClosed && (
          <View style={styles.actionBar}>
            <Pressable
              style={({ pressed }) => [
                styles.actionBtn,
                styles.btnComplete,
                pressed && styles.btnPressed,
              ]}
              onPress={() => onComplete(task)}>
              <Ionicons name="checkmark" size={14} color={colors.emerald} />
              <Text style={[styles.actionBtnText, { color: colors.emerald }]}>Yaptım</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.actionBtn,
                styles.btnPartial,
                pressed && styles.btnPressed,
              ]}
              onPress={() => onPartial(task)}>
              <Ionicons name="contrast-outline" size={13} color={colors.amber} />
              <Text style={[styles.actionBtnText, { color: colors.amber }]}>Kısmen</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.actionBtn,
                styles.btnFail,
                pressed && styles.btnPressed,
              ]}
              onPress={() => onFail(task)}>
              <Ionicons name="close" size={14} color={colors.coral} />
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
              <Ionicons name="arrow-forward" size={14} color={colors.indigo} />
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
      borderRadius: Radius.md,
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
      borderRadius: Radius.md,
    },
    swipeCueLeft: {
      flex: 1,
      height: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      paddingLeft: 16,
      gap: 6,
    },
    swipeCueRight: {
      flex: 1,
      height: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingRight: 16,
      gap: 6,
    },
    swipeCueText: {
      fontSize: 12,
      fontWeight: '800',
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: Radius.md,
      borderWidth: 1,
      paddingHorizontal: 13,
      paddingVertical: 10,
      gap: 7,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
    },
    metaChips: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      flex: 1,
    },
    metaText: {
      color: colors.textMuted,
      fontSize: 11,
      fontWeight: '600',
    },
    energyPill: {
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: Radius.pill,
    },
    energyText: {
      fontSize: 10,
      fontWeight: '700',
    },
    postponeInline: {
      fontSize: 11,
      fontWeight: '800',
    },
    topActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    iconBtn: {
      padding: 3,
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
      fontSize: 15,
      fontWeight: '600',
      lineHeight: 20,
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
      paddingHorizontal: 9,
      paddingVertical: 5,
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
      gap: 6,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: Radius.pill,
    },
    statusPillText: {
      fontSize: 11,
      fontWeight: '700',
    },
    focusLoggedPill: {
      backgroundColor: colors.indigoSoft,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: Radius.pill,
    },
    focusLoggedText: {
      color: colors.indigo,
      fontSize: 10,
      fontWeight: '700',
    },
    reasonDisplay: {
      backgroundColor: colors.surfaceElevated,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: Radius.pill,
      borderWidth: 1,
      borderColor: colors.coralBorder,
    },
    reasonTagText: {
      color: colors.text,
      fontSize: 11,
      fontWeight: '600',
    },
    xpInline: {
      color: colors.violet,
      fontSize: 11,
      fontWeight: '800',
    },
    noteInline: {
      color: colors.textSecondary,
      fontSize: 12,
      fontStyle: 'italic',
      lineHeight: 16,
    },
    actionBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 2,
    },
    actionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingVertical: 7,
      borderRadius: Radius.sm,
      borderWidth: 1,
    },
    actionBtnCompact: {
      width: 34,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 7,
      borderRadius: Radius.sm,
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
      fontSize: 11,
      fontWeight: '700',
    },
  });
