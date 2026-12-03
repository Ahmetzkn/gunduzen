import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Palette, Radius, Spacing } from '@/constants/theme';
import { TimeSlot } from '@/types/models';
import { TIME_SLOT_LIST, TIME_SLOT_META } from '@/utils/date';

interface AddTaskModalProps {
  visible: boolean;
  initialTitle?: string;
  initialSlot?: TimeSlot;
  initialTimeLabel?: string | null;
  heading?: string;
  submitLabel?: string;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    time_slot: TimeSlot;
    time_label: string | null;
  }) => void;
}

export function AddTaskModal({
  visible,
  initialTitle = '',
  initialSlot = 'aksam',
  initialTimeLabel = '',
  heading = 'Yeni Görev Ekle',
  submitLabel = 'Görevi Ekle',
  onClose,
  onSubmit,
}: AddTaskModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [slot, setSlot] = useState<TimeSlot>(initialSlot);
  const [timeLabel, setTimeLabel] = useState(initialTimeLabel ?? '');

  useEffect(() => {
    if (visible) {
      setTitle(initialTitle);
      setSlot(initialSlot);
      setTimeLabel(initialTimeLabel ?? '');
    }
  }, [visible, initialTitle, initialSlot, initialTimeLabel]);

  const handleSave = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    onSubmit({
      title: trimmed,
      time_slot: slot,
      time_label: timeLabel.trim() || null,
    });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.dismissArea} onPress={onClose} />

        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <Text style={styles.heading}>{heading}</Text>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={Palette.textSecondary} />
            </Pressable>
          </View>

          <Text style={styles.label}>Görev Adı</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Örn: 50 dk OOP çalış, 30 dk yürüyüş..."
            placeholderTextColor={Palette.textMuted}
            style={styles.input}
            autoFocus
            maxLength={100}
            returnKeyType="done"
            onSubmitEditing={handleSave}
          />

          <Text style={styles.label}>Zaman Dilimi</Text>
          <View style={styles.slotGrid}>
            {TIME_SLOT_LIST.map((s) => {
              const selected = slot === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => setSlot(s)}
                  style={[styles.slotPill, selected && styles.slotPillSelected]}>
                  <Text
                    style={[
                      styles.slotPillText,
                      selected && styles.slotPillTextSelected,
                    ]}>
                    {TIME_SLOT_META[s].label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Saat Etiketi (İsteğe bağlı)</Text>
          <TextInput
            value={timeLabel}
            onChangeText={setTimeLabel}
            placeholder="Örn: 18:00 veya 20:30 - 21:30"
            placeholderTextColor={Palette.textMuted}
            style={styles.input}
            maxLength={20}
          />

          <Pressable
            onPress={handleSave}
            disabled={!title.trim()}
            style={({ pressed }) => [
              styles.submitBtn,
              !title.trim() && styles.submitBtnDisabled,
              pressed && { opacity: 0.85 },
            ]}>
            <Ionicons name="checkmark" size={18} color={Palette.white} />
            <Text style={styles.submitBtnText}>{submitLabel}</Text>
          </Pressable>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  heading: {
    color: Palette.text,
    fontSize: 19,
    fontWeight: '700',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: Palette.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  input: {
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: Palette.text,
    fontSize: 15,
    marginBottom: 6,
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  slotPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceElevated,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  slotPillSelected: {
    backgroundColor: Palette.indigoSoft,
    borderColor: Palette.indigo,
  },
  slotPillText: {
    color: Palette.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  slotPillTextSelected: {
    color: Palette.text,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Palette.indigo,
    paddingVertical: 14,
    borderRadius: Radius.md,
    marginTop: 14,
  },
  submitBtnDisabled: {
    opacity: 0.4,
  },
  submitBtnText: {
    color: Palette.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
