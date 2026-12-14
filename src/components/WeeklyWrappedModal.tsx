import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ObsidianPalette, Radius, Spacing } from '@/constants/theme';
import { AnalyticsSummary } from '@/types/models';

interface WeeklyWrappedModalProps {
  visible: boolean;
  data: AnalyticsSummary | null;
  onClose: () => void;
}

export function WeeklyWrappedModal({
  visible,
  data,
  onClose,
}: WeeklyWrappedModalProps) {
  const [slide, setSlide] = useState(0);

  if (!data) return null;

  const focusHours = (data.totalFocusMinutes / 60).toFixed(1).replace('.0', '');
  const topReason = data.reasonBreakdown[0];
  const hardestSlot = data.timeSlotFailures[0];

  const slides = [
    {
      kicker: `SON ${data.periodDays} GÜN · ÖZET`,
      accent: ObsidianPalette.emerald,
      emoji: '🏆',
      bigValue: `%${data.overallRate}`,
      title: `${data.totalXp} Toplam XP Kazandın`,
      body: `${data.completedCount} tam, ${data.partialCount} kısmen tamamlanan hedefle ${data.disciplineXp} Disiplin XP + dürüst sebep kayıtlarınla ${data.awarenessXp} Öz-Farkındalık XP topladın.`,
    },
    {
      kicker: 'ODAK & DERİN AKIŞ',
      accent: ObsidianPalette.indigo,
      emoji: '⚡',
      bigValue:
        data.totalFocusMinutes >= 60
          ? `${focusHours} sa`
          : `${data.totalFocusMinutes} dk`,
      title: data.bestTimeSlotLabel
        ? `En Verimli Zamanın: ${data.bestTimeSlotLabel}`
        : 'Odak Süreni Biriktirmeye Başla',
      body:
        data.deepWorkSessions > 0
          ? `Bu dönemde ${data.deepWorkSessions} kez akışa girip +${data.deepWorkMinutes} dk Derin Odak Bonusu çıkardın.`
          : 'Görev kartlarındaki "Odaklan" butonunu kullanarak Zen modunda odak süreni ve Derin Odak bonuslarını ölçebilirsin.',
    },
    {
      kicker: 'EN BÜYÜK DÜŞMANIN',
      accent: ObsidianPalette.amber,
      emoji: '🪞',
      bigValue: topReason ? `%${topReason.percentage}` : '0',
      title: topReason ? topReason.tag : 'Hiç Aksayan Görev Yok!',
      body: topReason
        ? `Yapamadığın görevlerin ${topReason.count} tanesinde "${topReason.tag}" öne çıktı.${
            hardestSlot
              ? ` Özellikle ${hardestSlot.label} saatlerinde programını hafifletmek işe yarayabilir.`
              : ''
          }`
        : 'Bu dönemde hiç görev aksatmadın — mükemmel bir istikrar!',
    },
    {
      kicker: 'AYNA MESAJI',
      accent: ObsidianPalette.violet,
      emoji: '🔥',
      bigValue: `${data.currentStreak} gün`,
      title: `En İyi Serin: ${data.bestStreak} Gün`,
      body: data.mirrorMessage,
    },
  ];

  const current = slides[slide] ?? slides[0];

  const handleShare = async () => {
    const summaryText = [
      `GünDüzen · Son ${data.periodDays} Günlük Ayna Raporum`,
      `• Başarı: %${data.overallRate} (${data.completedCount} tam, ${data.partialCount} kısmen)`,
      `• Seri (%70+): 🔥 ${data.currentStreak} gün (En iyi: ${data.bestStreak})`,
      `• XP: ${data.totalXp} XP (${data.awarenessXp} Öz-Farkındalık)`,
      data.totalFocusMinutes > 0
        ? `• Odak: ${data.totalFocusMinutes} dk${
            data.deepWorkMinutes > 0 ? ` (+${data.deepWorkMinutes} dk Derin Akış)` : ''
          }`
        : null,
      topReason ? `• En sık sebep: ${topReason.tag} (%${topReason.percentage})` : null,
    ]
      .filter(Boolean)
      .join('\n');

    await Share.share({
      title: 'GünDüzen Ayna Raporu',
      message: summaryText,
    }).catch(() => {});
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={() => {
        setSlide(0);
        onClose();
      }}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={styles.root}>
        {/* Story Progress Bars */}
        <View style={styles.barsRow}>
          {slides.map((_, idx) => (
            <View key={idx} style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: idx <= slide ? '100%' : '0%',
                    backgroundColor: current.accent,
                  },
                ]}
              />
            </View>
          ))}
        </View>

        <View style={styles.topActions}>
          <Text style={[styles.kicker, { color: current.accent }]}>
            {current.kicker}
          </Text>
          <Pressable
            onPress={() => {
              setSlide(0);
              onClose();
            }}
            hitSlop={10}
            style={styles.closeBtn}>
            <Ionicons name="close" size={20} color="#CBD5E1" />
          </Pressable>
        </View>

        {/* Main Card */}
        <View style={styles.cardBody}>
          <View
            style={[
              styles.emojiCircle,
              {
                backgroundColor: `${current.accent}22`,
                borderColor: `${current.accent}55`,
              },
            ]}>
            <Text style={styles.emoji}>{current.emoji}</Text>
          </View>

          <Text style={[styles.bigValue, { color: current.accent }]}>
            {current.bigValue}
          </Text>
          <Text style={styles.title}>{current.title}</Text>
          <Text style={styles.body}>{current.body}</Text>
        </View>

        {/* Footer Controls */}
        <View style={styles.footer}>
          {slide > 0 ? (
            <Pressable
              onPress={() => setSlide((s) => Math.max(0, s - 1))}
              style={styles.prevBtn}>
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </Pressable>
          ) : null}

          {slide < slides.length - 1 ? (
            <Pressable
              onPress={() => setSlide((s) => Math.min(slides.length - 1, s + 1))}
              style={[styles.nextBtn, { backgroundColor: current.accent }]}>
              <Text style={styles.nextBtnText}>Sonraki Kart</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </Pressable>
          ) : (
            <View style={{ flex: 1, flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={handleShare} style={styles.shareBtn}>
                <Ionicons name="share-social-outline" size={18} color="#FFFFFF" />
                <Text style={styles.nextBtnText}>Paylaş</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setSlide(0);
                  onClose();
                }}
                style={[styles.nextBtn, { backgroundColor: current.accent }]}>
                <Text style={styles.nextBtnText}>Kapat</Text>
              </Pressable>
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0B0C10',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  barsRow: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: Spacing.md,
  },
  barTrack: {
    flex: 1,
    height: 4,
    borderRadius: Radius.pill,
    backgroundColor: '#222633',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.lg,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.pill,
    backgroundColor: '#171923',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 8,
  },
  emojiCircle: {
    width: 82,
    height: 82,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emoji: {
    fontSize: 38,
  },
  bigValue: {
    fontSize: 56,
    fontWeight: '900',
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  title: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 29,
  },
  body: {
    color: '#9CA6B8',
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 23,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  prevBtn: {
    width: 52,
    height: 52,
    borderRadius: Radius.lg,
    backgroundColor: '#191C26',
    borderWidth: 1,
    borderColor: '#2A2F3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtn: {
    flex: 1,
    height: 52,
    borderRadius: Radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shareBtn: {
    flex: 1,
    height: 52,
    borderRadius: Radius.lg,
    backgroundColor: '#191C26',
    borderWidth: 1,
    borderColor: '#2E3446',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  nextBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
