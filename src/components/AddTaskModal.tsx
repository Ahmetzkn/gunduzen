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

import { ENERGY_META, Radius, Spacing, ThemePalette } from '@/constants/theme';
import { useAppTheme } from '@/context/ThemeContext';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { EnergyLevel, TimeSlot } from '@/types/models';
import { TIME_SLOT_LIST, TIME_SLOT_META } from '@/utils/date';

const DURATION_PRESETS = [15, 30, 50, 90];
const ENERGY_LIST: EnergyLevel[] = ['low', 'normal', 'high'];

interface AddTaskModalProps {
  visible: boolean;
  initialTitle?: string;
  initialSlot?: TimeSlot;
  initialTimeLabel?: string | null;
  initialDuration?: number;
  initialEnergy?: EnergyLevel;
  heading?: string;
  submitLabel?: string;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    time_slot: TimeSlot;
    time_label: string | null;
    duration_min: number;
    energy_level: EnergyLevel;
  }) => void;
}

export function AddTaskModal({
  visible,
  initialTitle = '',
  initialSlot = 'aksam',
  initialTimeLabel = '',
  initialDuration = 30,
  initialEnergy = 'normal',
  heading = 'Yeni Görev Ekle',
  submitLabel = 'Görevi Ekle',
  onClose,
  onSubmit,
}: AddTaskModalProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [title, setTitle] = useState(initialTitle);
  const [slot, setSlot] = useState<TimeSlot>(initialSlot);
  const [timeLabel, setTimeLabel] = useState(initialTimeLabel ?? '');
  const [duration, setDuration] = useState(initialDuration);
  const [energy, setEnergy] = useState<EnergyLevel>(initialEnergy);
  const keyboardHeight = useKeyboardHeight(visible);

  useEffect(() => {
    if (visible) {
      setTitle(initialTitle);
      setSlot(initialSlot);
      setTimeLabel(initialTimeLabel ?? '');
      setDuration(initialDuration || 30);
      setEnergy(initialEnergy || 'normal');
    }
  }, [visible, initialTitle, initialSlot, initialTimeLabel, initialDuration, initialEnergy]);

  const handleSave = () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    onSubmit({
      title: trimmed,
      time_slot: slot,
      time_label: timeLabel.trim() || null,
      duration_min: duration,
      energy_level: energy,
    });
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

          <View style={styles.header}>
            <Text style={styles.heading}>{heading}</Text>
            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                onClose();
              }}
              hitSlop={10}
              style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={{ flexGrow: 0 }}>
            <Text style={styles.label}>Görev Adı</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Örn: 50 dk OOP çalış, 30 dk yürüyüş..."
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              autoFocus
              maxLength={100}
              returnKeyType="done"
              onSubmitEditing={handleSave}
            />

            <Text style={styles.label}>Tahmini Süre (Odak Sayacı)</Text>
            <View style={styles.slotGrid}>
              {DURATION_PRESETS.map((mins) => {
                const selected = duration === mins;
                return (
                  <Pressable
                    key={mins}
                    onPress={() => setDuration(mins)}
                    style={[styles.slotPill, selected && styles.slotPillSelected]}>
                    <Text
                      style={[
                        styles.slotPillText,
                        selected && styles.slotPillTextSelected,
                      ]}>
                      {mins} dk
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>Efor Seviyesi</Text>
            <View style={styles.slotGrid}>
              {ENERGY_LIST.map((lvl) => {
                const selected = energy === lvl;
                const meta = ENERGY_META[lvl];
                return (
                  <Pressable
                    key={lvl}
                    onPress={() => setEnergy(lvl)}
                    style={[
                      styles.slotPill,
                      selected && {
                        backgroundColor: `${meta.color}24`,
                        borderColor: meta.color,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.slotPillText,
                        selected && { color: colors.text, fontWeight: '700' },
                      ]}>
                      {meta.emoji} {meta.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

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
              placeholder="Örn: 18:00"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              maxLength={20}
            />
          </ScrollView>

          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              handleSave();
            }}
            disabled={!title.trim()}
            style={({ pressed }) => [
              styles.submitBtn,
              !title.trim() && styles.submitBtnDisabled,
              pressed && { opacity: 0.85 },
            ]}>
            <Ionicons name="checkmark" size={18} color={colors.white} />
            <Text style={styles.submitBtnText}>{submitLabel}</Text>
          </Pressable>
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
      maxHeight: '88%',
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
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    heading: {
      color: colors.text,
      fontSize: 19,
      fontWeight: '700',
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: Radius.pill,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '700',
      marginBottom: 6,
      marginTop: 10,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    input: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      paddingHorizontal: 14,
      paddingVertical: 11,
      color: colors.text,
      fontSize: 15,
      marginBottom: 4,
    },
    slotGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 7,
      marginBottom: 2,
    },
    slotPill: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: Radius.pill,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
    },
    slotPillSelected: {
      backgroundColor: colors.indigoSoft,
      borderColor: colors.indigo,
    },
    slotPillText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    slotPillTextSelected: {
      color: colors.text,
      fontWeight: '700',
    },
    submitBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.indigo,
      paddingVertical: 14,
      borderRadius: Radius.md,
      marginTop: 14,
    },
    submitBtnDisabled: {
      opacity: 0.4,
    },
    submitBtnText: {
      color: colors.white,
      fontSize: 15,
      fontWeight: '700',
    },
  });
