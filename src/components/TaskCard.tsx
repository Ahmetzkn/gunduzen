import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Palette, Radius, Spacing } from '@/constants/theme';
import { Task } from '@/types/models';
import { TIME_SLOT_META } from '@/utils/date';

interface TaskCardProps {
  task: Task;
  isDayClosed: boolean;
  onComplete: (task: Task) => void;
  onPartial: (task: Task) => void;
  onFail: (task: Task) => void;
  onPostpone: (task: Task) => void;
  onReset: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

export function TaskCard({
  task,
  isDayClosed,
  onComplete,
  onPartial,
  onFail,
  onPostpone,
  onReset,
  onEdit,
  onDelete,
}: TaskCardProps) {
  const slotInfo = TIME_SLOT_META[task.time_slot] ?? TIME_SLOT_META.esnek;
  const isPending = task.status === 'pending';

  const statusConfig = getStatusStyle(task.status);

  return (
    <View
      style={[
        styles.card,
        {
          borderColor: isPending ? Palette.border : statusConfig.border,
          opacity: task.status === 'postponed' ? 0.72 : 1,
        },
      ]}>
      {/* Top Meta Row */}
      <View style={styles.topRow}>
        <View style={styles.metaChips}>
          <View style={styles.slotChip}>
            <Ionicons name="time-outline" size={12} color={Palette.textSecondary} />
            <Text style={styles.slotText}>
              {slotInfo.label}
              {task.time_label ? ` · ${task.time_label}` : ''}
            </Text>
          </View>

          {task.postpone_count > 0 && (
            <View
              style={[
                styles.postponeBadge,
                task.postpone_count >= 2 && styles.postponeBadgeWarn,
              ]}>
              <Ionicons
                name="repeat-outline"
                size={11}
                color={task.postpone_count >= 2 ? Palette.coral : Palette.amber}
              />
              <Text
                style={[
                  styles.postponeBadgeText,
                  task.postpone_count >= 2 && { color: Palette.coral },
                ]}>
                {task.postpone_count}× ertelendi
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
                <Ionicons name="refresh-outline" size={16} color={Palette.textSecondary} />
              </Pressable>
            )}
            <Pressable
              onPress={() => onEdit(task)}
              hitSlop={8}
              style={styles.iconBtn}
              accessibilityLabel="Görevi düzenle">
              <Ionicons name="pencil-outline" size={15} color={Palette.textMuted} />
            </Pressable>
            <Pressable
              onPress={() => onDelete(task)}
              hitSlop={8}
              style={styles.iconBtn}
              accessibilityLabel="Görevi sil">
              <Ionicons name="trash-outline" size={15} color={Palette.textMuted} />
            </Pressable>
          </View>
        )}
      </View>

      {/* Title Row */}
      <View style={styles.titleRow}>
        <Text
          style={[
            styles.title,
            task.status === 'completed' && styles.titleCompleted,
            task.status === 'postponed' && styles.titlePostponed,
          ]}>
          {task.title}
        </Text>
      </View>

      {/* Status Badge & Saved Reason/Note when already marked */}
      {!isPending && (
        <View style={styles.resultSection}>
          <View style={[styles.statusPill, { backgroundColor: statusConfig.bg }]}>
            <Ionicons name={statusConfig.icon} size={14} color={statusConfig.color} />
            <Text style={[styles.statusPillText, { color: statusConfig.color }]}>
              {statusConfig.label}
            </Text>
          </View>

          {task.fail_reason_tag && (
            <View style={styles.reasonDisplay}>
              <Ionicons name="pricetag-outline" size={12} color={Palette.coral} />
              <Text style={styles.reasonTagText}>{task.fail_reason_tag}</Text>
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
            <Ionicons name="checkmark" size={16} color={Palette.emerald} />
            <Text style={[styles.actionBtnText, { color: Palette.emerald }]}>Yaptım</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.actionBtn,
              styles.btnPartial,
              pressed && styles.btnPressed,
            ]}
            onPress={() => onPartial(task)}>
            <Ionicons name="contrast-outline" size={15} color={Palette.amber} />
            <Text style={[styles.actionBtnText, { color: Palette.amber }]}>Kısmen</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.actionBtn,
              styles.btnFail,
              pressed && styles.btnPressed,
            ]}
            onPress={() => onFail(task)}>
            <Ionicons name="close" size={16} color={Palette.coral} />
            <Text style={[styles.actionBtnText, { color: Palette.coral }]}>Yapmadım</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.actionBtnCompact,
              styles.btnPostpone,
              pressed && styles.btnPressed,
            ]}
            onPress={() => onPostpone(task)}
            accessibilityLabel="Yarına aktar">
            <Ionicons name="arrow-forward" size={15} color={Palette.indigo} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

function getStatusStyle(status: Task['status']) {
  switch (status) {
    case 'completed':
      return {
        label: 'Yaptım',
        icon: 'checkmark-circle' as const,
        color: Palette.emerald,
        bg: Palette.emeraldSoft,
        border: Palette.emeraldBorder,
      };
    case 'partial':
      return {
        label: 'Kısmen Yaptım (%50)',
        icon: 'contrast' as const,
        color: Palette.amber,
        bg: Palette.amberSoft,
        border: Palette.amberBorder,
      };
    case 'failed':
      return {
        label: 'Yapmadım',
        icon: 'close-circle' as const,
        color: Palette.coral,
        bg: Palette.coralSoft,
        border: Palette.coralBorder,
      };
    case 'postponed':
      return {
        label: 'Yarına Aktarıldı',
        icon: 'arrow-forward-circle' as const,
        color: Palette.indigo,
        bg: Palette.indigoSoft,
        border: Palette.indigoBorder,
      };
    default:
      return {
        label: 'Bekliyor',
        icon: 'ellipse-outline' as const,
        color: Palette.textSecondary,
        bg: Palette.surfaceElevated,
        border: Palette.border,
      };
  }
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Palette.surface,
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
    backgroundColor: Palette.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  slotText: {
    color: Palette.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  postponeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Palette.amberSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  postponeBadgeWarn: {
    backgroundColor: Palette.coralSoft,
  },
  postponeBadgeText: {
    color: Palette.amber,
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
  },
  title: {
    color: Palette.text,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
  },
  titleCompleted: {
    textDecorationLine: 'line-through',
    color: Palette.textSecondary,
  },
  titlePostponed: {
    color: Palette.textSecondary,
  },
  resultSection: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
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
  reasonDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Palette.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Palette.coralBorder,
  },
  reasonTagText: {
    color: Palette.text,
    fontSize: 12,
    fontWeight: '600',
  },
  noteBox: {
    backgroundColor: Palette.surfaceElevated,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderLeftWidth: 2,
    borderLeftColor: Palette.border,
  },
  noteText: {
    color: Palette.textSecondary,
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
    backgroundColor: Palette.emeraldSoft,
    borderColor: Palette.emeraldBorder,
  },
  btnPartial: {
    backgroundColor: Palette.amberSoft,
    borderColor: Palette.amberBorder,
  },
  btnFail: {
    backgroundColor: Palette.coralSoft,
    borderColor: Palette.coralBorder,
  },
  btnPostpone: {
    backgroundColor: Palette.indigoSoft,
    borderColor: Palette.indigoBorder,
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
