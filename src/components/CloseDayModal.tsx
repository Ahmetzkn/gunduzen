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

import { MOOD_OPTIONS, Radius, Spacing, ThemePalette } from '@/constants/theme';
import { useAppTheme } from '@/context/ThemeContext';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { DayMood, DayScoreSummary } from '@/types/models';

interface CloseDayModalProps {
  visible: boolean;
  dateLabel: string;
  score: DayScoreSummary;
  onClose: () => void;
  onConfirmCloseDay: (mood: DayMood, summaryNote: string) => void;
}

export function CloseDayModal({
  visible,
  dateLabel,
  score,
  onClose,
  onConfirmCloseDay,
}: CloseDayModalProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [mood, setMood] = useState<DayMood>('verimli');
  const [summaryNote, setSummaryNote] = useState('');
  const keyboardHeight = useKeyboardHeight(visible);

  useEffect(() => {
    if (visible) {
      if (score.rate >= 85) setMood('harika');
      else if (score.rate >= 65) setMood('verimli');
      else if (score.rate >= 35) setMood('idare');
      else setMood('dagildim');
      setSummaryNote('');
    }
  }, [visible, score.rate]);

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
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>GÜN SONU MUHASEBESİ</Text>
              <Text style={styles.title}>Günü Mühürle</Text>
              <Text style={styles.subtitle}>{dateLabel}</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}>
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={[styles.statNum, { color: colors.emerald }]}>
                  %{score.rate}
                </Text>
                <Text style={styles.statLbl}>Başarı</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statNum}>{score.completed}</Text>
                <Text style={styles.statLbl}>Tam</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statNum, { color: colors.indigo }]}>
                  {score.totalFocusMin}dk
                </Text>
                <Text style={styles.statLbl}>Odak</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statNum, { color: colors.violet }]}>
                  +{score.dayXp}
                </Text>
                <Text style={styles.statLbl}>XP</Text>
              </View>
            </View>

            {score.pending > 0 && (
              <View style={styles.pendingWarn}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.amber} />
                <Text style={styles.pendingWarnText}>
                  Hâlâ işaretlenmemiş {score.pending} görev var. İstersen önce onları
                  işaretle, istersen bu haliyle günü mühürle.
                </Text>
              </View>
            )}

            <Text style={styles.label}>Bugün Genel Olarak Nasıldı?</Text>
            <View style={styles.moodGrid}>
              {MOOD_OPTIONS.map((opt) => {
                const selected = mood === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => setMood(opt.key)}
                    style={[
                      styles.moodCard,
                      selected && {
                        borderColor: opt.color,
                        backgroundColor: `${opt.color}1F`,
                      },
                    ]}>
                    <Text style={styles.moodEmoji}>{opt.emoji}</Text>
                    <Text style={styles.moodLabel}>{opt.label}</Text>
                    <Text style={styles.moodHint} numberOfLines={1}>
                      {opt.hint}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>Güne Tek Cümlelik Not (İsteğe bağlı)</Text>
            <TextInput
              value={summaryNote}
              onChangeText={setSummaryNote}
              placeholder="Örn: Akşam yorgunluğuna rağmen OOP bloğunu çıkardım."
              placeholderTextColor={colors.textMuted}
              style={styles.noteInput}
              multiline
              maxLength={180}
            />
          </ScrollView>

          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              onConfirmCloseDay(mood, summaryNote.trim());
            }}
            style={({ pressed }) => [styles.sealBtn, pressed && { opacity: 0.85 }]}>
            <Ionicons name="lock-closed" size={18} color={colors.white} />
            <Text style={styles.sealBtnText}>Günü Mühürle</Text>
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
      alignItems: 'flex-start',
      marginBottom: 14,
    },
    kicker: {
      color: colors.violet,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
      marginBottom: 4,
    },
    title: {
      color: colors.text,
      fontSize: 21,
      fontWeight: '700',
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: 13,
      marginTop: 2,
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
    statsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    statBox: {
      flex: 1,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      borderRadius: Radius.md,
      paddingVertical: 10,
      alignItems: 'center',
    },
    statNum: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '800',
    },
    statLbl: {
      color: colors.textMuted,
      fontSize: 11,
      fontWeight: '600',
      marginTop: 2,
    },
    pendingWarn: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: colors.amberSoft,
      borderWidth: 1,
      borderColor: colors.amberBorder,
      borderRadius: Radius.md,
      padding: 11,
    },
    pendingWarnText: {
      flex: 1,
      color: colors.text,
      fontSize: 12,
      lineHeight: 17,
    },
    label: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginTop: 2,
    },
    moodGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    moodCard: {
      width: '48.5%',
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      padding: 12,
      gap: 3,
    },
    moodEmoji: {
      fontSize: 20,
    },
    moodLabel: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
      marginTop: 2,
    },
    moodHint: {
      color: colors.textMuted,
      fontSize: 11,
    },
    noteInput: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: colors.text,
      fontSize: 14,
      minHeight: 68,
      textAlignVertical: 'top',
    },
    sealBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.violet,
      paddingVertical: 15,
      borderRadius: Radius.md,
      marginTop: 6,
    },
    sealBtnText: {
      color: colors.white,
      fontSize: 15,
      fontWeight: '700',
    },
  });
