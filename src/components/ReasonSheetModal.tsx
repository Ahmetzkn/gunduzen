import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Palette, Radius, Spacing } from '@/constants/theme';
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
  const [note, setNote] = useState('');
  const [addingTag, setAddingTag] = useState(false);
  const [newTagText, setNewTagText] = useState('');

  useEffect(() => {
    if (visible) {
      setNote(task?.fail_reason_note ?? '');
      setAddingTag(false);
      setNewTagText('');
    }
  }, [visible, task]);

  if (!task) return null;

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
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.dismissArea} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>
                {mode === 'fail' ? 'HESAP VEREBİLİRLİK' : 'KISMİ TAMAMLAMA (%50)'}
              </Text>
              <Text style={styles.title} numberOfLines={2}>
                {mode === 'fail' ? 'Neden yapamadın?' : 'Ne kadarını yapabildin?'}
              </Text>
              <Text style={styles.taskPreview} numberOfLines={1}>
                {task.title}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={Palette.textSecondary} />
            </Pressable>
          </View>

          {mode === 'fail' ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}>
              {/* Optional short note first so 1-tap chip immediately saves with it */}
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="İsteğe bağlı kısa not (örn: yurda geç döndüm)..."
                placeholderTextColor={Palette.textMuted}
                style={styles.input}
                maxLength={140}
              />

              <Text style={styles.helperText}>
                Tek dokunuşla sebep seç — seçtiğin an kaydedilir:
              </Text>

              <View style={styles.chipGrid}>
                {reasonTags.map((tag) => (
                  <Pressable
                    key={tag.id}
                    onPress={() => handleSelectChip(tag.label)}
                    style={({ pressed }) => [
                      styles.chip,
                      { borderColor: `${tag.color}66` },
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
                    <Ionicons name="add" size={16} color={Palette.indigo} />
                    <Text style={[styles.chipText, { color: Palette.indigo }]}>
                      Yeni Sebep
                    </Text>
                  </Pressable>
                )}
              </View>

              {addingTag && (
                <View style={styles.newTagRow}>
                  <TextInput
                    value={newTagText}
                    onChangeText={setNewTagText}
                    placeholder="Örn: Başım ağrıyordu"
                    placeholderTextColor={Palette.textMuted}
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
                Zincirin kırılmadı! Yarım da olsa emek verdiğin için %50 puan sayılacak.
              </Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="İsteğe bağlı kısa not (örn: 50 dk yerine 25 dk çalıştım)"
                placeholderTextColor={Palette.textMuted}
                style={styles.input}
                maxLength={140}
              />
              <Pressable
                onPress={() => onConfirmPartial(task, note.trim())}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: Palette.amber },
                  pressed && { opacity: 0.85 },
                ]}>
                <Ionicons name="contrast" size={18} color={Palette.black} />
                <Text style={[styles.primaryBtnText, { color: Palette.black }]}>
                  Kısmen Yaptım Olarak Kaydet
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Palette.overlay,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    backgroundColor: Palette.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderTopWidth: 1,
    borderColor: Palette.border,
    paddingHorizontal: Spacing.xl,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '82%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: Radius.pill,
    backgroundColor: Palette.border,
    alignSelf: 'center',
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  kicker: {
    color: Palette.coral,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
  },
  title: {
    color: Palette.text,
    fontSize: 20,
    fontWeight: '700',
  },
  taskPreview: {
    color: Palette.textSecondary,
    fontSize: 13,
    marginTop: 4,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    gap: 12,
    paddingBottom: 6,
  },
  helperText: {
    color: Palette.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  input: {
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: Palette.text,
    fontSize: 14,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Palette.surfaceElevated,
    borderWidth: 1,
    borderColor: Palette.border,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: Radius.md,
  },
  chipPressed: {
    backgroundColor: Palette.surfacePressed,
    transform: [{ scale: 0.97 }],
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.pill,
  },
  chipText: {
    color: Palette.text,
    fontSize: 13,
    fontWeight: '600',
  },
  addChip: {
    borderStyle: 'dashed',
    borderColor: Palette.indigoBorder,
    backgroundColor: Palette.indigoSoft,
  },
  newTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  newTagSaveBtn: {
    backgroundColor: Palette.indigo,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: Radius.md,
  },
  newTagSaveText: {
    color: Palette.white,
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
