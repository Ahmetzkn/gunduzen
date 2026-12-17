import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  Radius,
  Spacing,
  ThemePalette,
  VISUAL_EXCUSE_MATRIX,
} from '@/constants/theme';
import { useAppTheme } from '@/context/ThemeContext';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { ReasonTag, Task } from '@/types/models';

interface ReasonSheetModalProps {
  visible: boolean;
  mode: 'fail' | 'partial';
  task: Task | null;
  reasonTags: ReasonTag[];
  onClose: () => void;
  onConfirmFail: (task: Task, reasonTag: string, note: string) => void;
  onConfirmPartial: (task: Task, note: string) => void;
  onQuickAddTag?: (label: string) => Promise<void>;
}

export function ReasonSheetModal({
  visible,
  mode,
  task,
  reasonTags,
  onClose,
  onConfirmFail,
  onConfirmPartial,
  onQuickAddTag,
}: ReasonSheetModalProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [note, setNote] = useState('');
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [newTagText, setNewTagText] = useState('');
  const keyboardHeight = useKeyboardHeight(visible);

  useEffect(() => {
    if (visible) {
      setNote(task?.fail_reason_note ?? '');
      setShowNoteInput(Boolean(task?.fail_reason_note));
      setAddingTag(false);
      setNewTagText('');
    }
  }, [visible, task]);

  if (!task) return null;

  const matrixLabels = new Set(VISUAL_EXCUSE_MATRIX.map((m) => m.tag.toLowerCase()));
  const extraTags = reasonTags.filter((t) => !matrixLabels.has(t.label.toLowerCase()));

  const handleSelectChip = (label: string) => {
    onConfirmFail(task, label, note.trim());
  };

  const handleCreateAndSelectTag = async () => {
    const trimmed = newTagText.trim();
    if (!trimmed) return;
    if (onQuickAddTag) {
      await onQuickAddTag(trimmed);
    }
    onConfirmFail(task, trimmed, note.trim());
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <Pressable
          style={styles.dismissArea}
          onPress={() => {
            Keyboard.dismiss();
            onClose();
          }}
        />

        <View style={styles.sheet}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <View style={styles.kickerRow}>
                <Text
                  style={[
                    styles.kicker,
                    { color: mode === 'fail' ? colors.amber : colors.amber },
                  ]}>
                  {mode === 'fail' ? 'ÖZ-FARKINDALIK AYNASI' : 'KISMİ TAMAMLAMA (%50)'}
                </Text>
                <View style={styles.xpPill}>
                  <Text style={styles.xpPillText}>+10 XP</Text>
                </View>
              </View>
              <Text style={styles.title} numberOfLines={2}>
                {mode === 'fail' ? 'Seni ne durdurdu?' : 'Ne kadarını yapabildin?'}
              </Text>
              <Text style={styles.taskPreview} numberOfLines={1}>
                {task.title}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          {mode === 'fail' ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}>
              {/* 4-Icon Visual Excuse Matrix (2x2 Zero-Typing Grid) */}
              <View style={styles.matrixGrid}>
                {VISUAL_EXCUSE_MATRIX.map((card) => (
                  <Pressable
                    key={card.tag}
                    onPress={() => handleSelectChip(card.tag)}
                    style={({ pressed }) => [
                      styles.matrixCard,
                      { borderColor: `${card.color}55` },
                      pressed && styles.matrixCardPressed,
                    ]}>
                    <Text style={styles.matrixEmoji}>{card.emoji}</Text>
                    <Text style={styles.matrixTitle}>{card.tag}</Text>
                    <Text style={styles.matrixSub} numberOfLines={1}>
                      {card.subtitle}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Optional note toggle (keeps keyboard hidden by default!) */}
              {!showNoteInput ? (
                <Pressable
                  onPress={() => setShowNoteInput(true)}
                  style={styles.noteToggleBtn}>
                  <Ionicons name="create-outline" size={15} color={colors.textSecondary} />
                  <Text style={styles.noteToggleText}>
                    İstersen kısa not ekle (önce yaz, sonra ikona dokun)
                  </Text>
                </Pressable>
              ) : (
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Kısa not (örn: yurda geç döndüm)..."
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                  autoFocus
                  maxLength={140}
                />
              )}

              {/* Extra / Custom Tags */}
              {(extraTags.length > 0 || onQuickAddTag) && (
                <View style={styles.extraSection}>
                  <Text style={styles.extraLabel}>DİĞER ETİKETLERİN</Text>
                  <View style={styles.chipGrid}>
                    {extraTags.map((tag) => (
                      <Pressable
                        key={tag.id}
                        onPress={() => handleSelectChip(tag.label)}
                        style={({ pressed }) => [
                          styles.chip,
                          { borderColor: `${tag.color}55` },
                          pressed && styles.chipPressed,
                        ]}>
                        <View style={[styles.chipDot, { backgroundColor: tag.color }]} />
                        <Text style={styles.chipText}>{tag.label}</Text>
                      </Pressable>
                    ))}

                    {!addingTag && onQuickAddTag && (
                      <Pressable
                        onPress={() => setAddingTag(true)}
                        style={[styles.chip, styles.addChip]}>
                        <Ionicons name="add" size={15} color={colors.indigo} />
                        <Text style={[styles.chipText, { color: colors.indigo }]}>
                          Yeni Sebep
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              )}

              {addingTag && (
                <View style={styles.newTagRow}>
                  <TextInput
                    value={newTagText}
                    onChangeText={setNewTagText}
                    placeholder="Örn: Başım ağrıyordu"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    autoFocus
                    maxLength={40}
                    onSubmitEditing={handleCreateAndSelectTag}
                  />
                  <Pressable
                    onPress={handleCreateAndSelectTag}
                    style={styles.newTagSaveBtn}>
                    <Text style={styles.newTagSaveText}>Ekle & Seç</Text>
                  </Pressable>
                </View>
              )}
            </ScrollView>
          ) : (
            <View style={styles.content}>
              <Text style={styles.helperText}>
                Zincirin kırılmadı! Yarım da olsa emek verdiğin için %50 puan ve +10 XP
                kazanacaksın.
              </Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="İsteğe bağlı kısa not (örn: 50 dk yerine 25 dk çalıştım)"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                maxLength={140}
              />
              <Pressable
                onPress={() => onConfirmPartial(task, note.trim())}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: colors.amber },
                  pressed && { opacity: 0.85 },
                ]}>
                <Ionicons name="contrast" size={18} color={colors.black} />
                <Text style={[styles.primaryBtnText, { color: colors.black }]}>
                  Kısmen Yaptım Olarak Kaydet
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: ThemePalette) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    dismissArea: {
      flex: 1,
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: Radius.xl,
      borderTopRightRadius: Radius.xl,
      borderTopWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: Spacing.xl,
      paddingTop: 10,
      paddingBottom: 28,
      maxHeight: '86%',
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: Radius.pill,
      backgroundColor: colors.border,
      alignSelf: 'center',
      marginBottom: 14,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      marginBottom: 14,
    },
    kickerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 4,
    },
    kicker: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
    },
    xpPill: {
      backgroundColor: colors.violetSoft,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: Radius.pill,
    },
    xpPillText: {
      color: colors.violet,
      fontSize: 10,
      fontWeight: '800',
    },
    title: {
      color: colors.text,
      fontSize: 20,
      fontWeight: '800',
    },
    taskPreview: {
      color: colors.textSecondary,
      fontSize: 13,
      marginTop: 3,
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: Radius.pill,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      gap: 12,
      paddingBottom: 6,
    },
    matrixGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    matrixCard: {
      width: '48.2%',
      backgroundColor: colors.bg,
      borderWidth: 1.5,
      borderRadius: Radius.lg,
      paddingVertical: 14,
      paddingHorizontal: 12,
      gap: 4,
    },
    matrixCardPressed: {
      backgroundColor: colors.surfacePressed,
      transform: [{ scale: 0.97 }],
    },
    matrixEmoji: {
      fontSize: 24,
      marginBottom: 2,
    },
    matrixTitle: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '800',
    },
    matrixSub: {
      color: colors.textMuted,
      fontSize: 11,
    },
    noteToggleBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: Radius.md,
      backgroundColor: colors.surfaceElevated,
    },
    noteToggleText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    helperText: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
    },
    input: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: colors.text,
      fontSize: 14,
    },
    extraSection: {
      gap: 8,
      marginTop: 2,
    },
    extraLabel: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
    },
    chipGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: Radius.pill,
    },
    chipPressed: {
      backgroundColor: colors.surfacePressed,
      transform: [{ scale: 0.97 }],
    },
    chipDot: {
      width: 7,
      height: 7,
      borderRadius: Radius.pill,
    },
    chipText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '600',
    },
    addChip: {
      borderStyle: 'dashed',
      borderColor: colors.indigoBorder,
      backgroundColor: colors.indigoSoft,
    },
    newTagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 2,
    },
    newTagSaveBtn: {
      backgroundColor: colors.indigo,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: Radius.md,
    },
    newTagSaveText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: '700',
    },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 14,
      borderRadius: Radius.md,
      marginTop: 4,
    },
    primaryBtnText: {
      fontSize: 15,
      fontWeight: '700',
    },
  });
