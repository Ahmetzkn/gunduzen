import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WeeklyWrappedModal } from '@/components/WeeklyWrappedModal';
import { MOOD_OPTIONS, Radius, Spacing, ThemePalette } from '@/constants/theme';
import { useAppTheme } from '@/context/ThemeContext';
import { getAnalytics, useStreakFreeze } from '@/db/repository';
import { AnalyticsSummary, DailyTrendPoint } from '@/types/models';
import { formatShortDate } from '@/utils/date';

function getHeatmapColor(pt: DailyTrendPoint, colors: ThemePalette): string {
  if (pt.isFrozen) return colors.cyan;
  if (pt.total === 0) return colors.bg;
  if (pt.rate >= 90) return colors.emerald;
  if (pt.rate >= 70) return 'rgba(16, 185, 129, 0.56)';
  if (pt.rate >= 40) return 'rgba(245, 158, 11, 0.55)';
  return 'rgba(239, 68, 68, 0.55)';
}

export default function AnalyticsScreen() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [period, setPeriod] = useState<7 | 30>(7);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [selectedHeatDay, setSelectedHeatDay] = useState<DailyTrendPoint | null>(null);
  const [wrappedVisible, setWrappedVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadAnalytics = useCallback(async (days: 7 | 30) => {
    const summary = await getAnalytics(days);
    setData(summary);
    setSelectedHeatDay((prev) => {
      if (!prev) return summary.heatmap30[summary.heatmap30.length - 1] ?? null;
      return summary.heatmap30.find((p) => p.date === prev.date) ?? null;
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAnalytics(period);
    }, [period, loadAnalytics])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAnalytics(period);
    setRefreshing(false);
  };

  const handleFreezeYesterday = async () => {
    if (!data?.freezeStatus.canFreezeYesterday) return;
    try {
      await useStreakFreeze(data.freezeStatus.yesterdayDate);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      await loadAnalytics(period);
      Alert.alert('Seri Korundu 🧊', 'Dün için haftalık dondurma hakkın kullanıldı!');
    } catch (err) {
      Alert.alert(
        'Dondurma Kullanılamadı',
        err instanceof Error ? err.message : 'Haftalık hakkın dolmuş.'
      );
    }
  };

  const trendBars = data
    ? period === 7
      ? data.dailyTrend
      : data.dailyTrend.slice(-14)
    : [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header + Period Switcher */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Karne & Analiz</Text>
          <Text style={styles.subtitle}>Kendine dürüst bir ayna</Text>
        </View>

        <View style={styles.segment}>
          <Pressable
            onPress={() => setPeriod(7)}
            style={[styles.segBtn, period === 7 && styles.segBtnActive]}>
            <Text style={[styles.segText, period === 7 && styles.segTextActive]}>
              7 Gün
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setPeriod(30)}
            style={[styles.segBtn, period === 30 && styles.segBtnActive]}>
            <Text style={[styles.segText, period === 30 && styles.segTextActive]}>
              30 Gün
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.indigo}
          />
        }>
        {data && (
          <>
            {/* Spotify-Wrapped Style Weekly Mirror Story Banner */}
            <Pressable
              onPress={() => setWrappedVisible(true)}
              style={({ pressed }) => [styles.wrappedBanner, pressed && { opacity: 0.85 }]}>
              <View style={styles.wrappedIcon}>
                <Ionicons name="sparkles" size={20} color={colors.white} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.wrappedTitle}>
                  {period} Günlük Ayna Hikayeni Aç
                </Text>
                <Text style={styles.wrappedSub}>
                  En verimli saatin, XP puanın ve en sık bahanen kaydırılabilir kartlarda
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.indigo} />
            </Pressable>

            {/* Mirror Reflection Card */}
            <View style={styles.mirrorCard}>
              <View style={styles.mirrorHeader}>
                <Ionicons name="sparkles" size={16} color={colors.indigo} />
                <Text style={styles.mirrorKicker}>AYNA ÖZETİ</Text>
              </View>
              <Text style={styles.mirrorText}>{data.mirrorMessage}</Text>
            </View>

            {/* KPI Grid (Row 1: Success & Streak) */}
            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>GENEL BAŞARI</Text>
                <Text
                  style={[
                    styles.kpiValue,
                    {
                      color:
                        data.overallRate >= 70
                          ? colors.emerald
                          : data.overallRate >= 45
                            ? colors.amber
                            : colors.coral,
                    },
                  ]}>
                  %{data.overallRate}
                </Text>
                <Text style={styles.kpiHint}>
                  {data.completedCount} tam · {data.partialCount} kısmen
                </Text>
              </View>

              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>GERÇEKÇİ SERİ (%70+)</Text>
                <View style={styles.streakLine}>
                  <Text style={styles.kpiValue}>🔥 {data.currentStreak}</Text>
                  <Text style={styles.kpiUnit}>gün</Text>
                </View>
                <Text style={styles.kpiHint}>En iyi seri: {data.bestStreak} gün</Text>
              </View>
            </View>

            {/* KPI Grid (Row 2: XP & Focus Hours) */}
            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>TOPLAM XP</Text>
                <Text style={[styles.kpiValue, { color: colors.violet }]}>
                  {data.totalXp}
                </Text>
                <Text style={styles.kpiHint}>
                  {data.disciplineXp} disiplin · {data.awarenessXp} farkındalık
                </Text>
              </View>

              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>ODAK & AKIŞ</Text>
                <Text style={[styles.kpiValue, { color: colors.indigo }]}>
                  {data.totalFocusMinutes >= 60
                    ? `${(data.totalFocusMinutes / 60).toFixed(1).replace('.0', '')} sa`
                    : `${data.totalFocusMinutes} dk`}
                </Text>
                <Text style={styles.kpiHint}>
                  {data.deepWorkSessions > 0
                    ? `+${data.deepWorkMinutes} dk Derin Akış`
                    : data.bestTimeSlotLabel
                      ? `En iyi: ${data.bestTimeSlotLabel}`
                      : 'Zen sayacıyla ölç'}
                </Text>
              </View>
            </View>

            {/* Weekly Streak Freeze Shield Card */}
            <View style={styles.freezeCard}>
              <View style={styles.freezeHeader}>
                <Text style={styles.freezeEmoji}>🧊</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>Haftalık Zincir Dondurma</Text>
                  <Text style={styles.heatmapSub}>
                    {data.freezeStatus.usedThisWeek
                      ? `Bu haftaki hakkın kullanıldı (${formatShortDate(
                          data.freezeStatus.frozenDateThisWeek!
                        )})`
                      : 'Bu hafta 1 koruma hakkın var — hasta veya yoğun günde serini korur.'}
                  </Text>
                </View>
              </View>
              {data.freezeStatus.canFreezeYesterday && (
                <Pressable onPress={handleFreezeYesterday} style={styles.freezeActionBtn}>
                  <Text style={styles.freezeActionText}>
                    Dünü Dondur ({formatShortDate(data.freezeStatus.yesterdayDate)})
                  </Text>
                </Pressable>
              )}
            </View>

            {/* 30-Day Habit Heatmap */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>30 Günlük Isı Haritası</Text>
                  <Text style={styles.heatmapSub}>
                    Son 30 günde {data.heatmapHitDays} gün seri hedefine ulaştın
                  </Text>
                </View>
                <Ionicons name="grid-outline" size={16} color={colors.emerald} />
              </View>

              <View style={styles.heatmapGrid}>
                {data.heatmap30.map((pt) => {
                  const isSelected = selectedHeatDay?.date === pt.date;
                  return (
                    <Pressable
                      key={pt.date}
                      onPress={() => setSelectedHeatDay(pt)}
                      style={[
                        styles.heatCell,
                        { backgroundColor: getHeatmapColor(pt, colors) },
                        isSelected && styles.heatCellSelected,
                      ]}>
                      <Text
                        style={[
                          styles.heatCellNum,
                          (pt.total > 0 || pt.isFrozen) && { color: colors.white },
                        ]}>
                        {pt.isFrozen ? '🧊' : pt.date.slice(8)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {selectedHeatDay && (
                <View style={styles.heatDetailBar}>
                  <Text style={styles.heatDetailDate}>
                    {formatShortDate(selectedHeatDay.date)} ({selectedHeatDay.shortLabel})
                  </Text>
                  <Text style={styles.heatDetailStat}>
                    {selectedHeatDay.isFrozen
                      ? 'Zincir Donduruldu 🧊'
                      : selectedHeatDay.total === 0
                        ? 'Görev girilmedi'
                        : `%${selectedHeatDay.rate} · ${selectedHeatDay.total} hedef${
                            selectedHeatDay.hitTarget ? ' · Seri ✓' : ''
                          }`}
                  </Text>
                </View>
              )}

              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.bg }]} />
                  <Text style={styles.legendText}>Boş</Text>
                </View>
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: 'rgba(239, 68, 68, 0.55)' },
                    ]}
                  />
                  <Text style={styles.legendText}>&lt;%40</Text>
                </View>
                <View style={styles.legendItem}>
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: 'rgba(245, 158, 11, 0.55)' },
                    ]}
                  />
                  <Text style={styles.legendText}>%40–69</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.emerald }]} />
                  <Text style={styles.legendText}>%70+</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.cyan }]} />
                  <Text style={styles.legendText}>Donmuş</Text>
                </View>
              </View>
            </View>

            {/* Daily Completion Bar Chart */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                  {period === 7 ? 'Son 7 Günlük Performans' : 'Son 14 Günlük Trend'}
                </Text>
                <Text style={styles.targetBadge}>Hedef %70</Text>
              </View>

              <View style={styles.chartWrap}>
                <View style={styles.chartTargetLine} />

                <View style={styles.barsRow}>
                  {trendBars.map((pt) => {
                    const barHeight = Math.max(
                      pt.total > 0 ? 6 : 3,
                      Math.round(pt.rate * 1.1)
                    );
                    const barColor = pt.isFrozen
                      ? colors.cyan
                      : pt.total === 0
                        ? colors.surfaceElevated
                        : pt.hitTarget
                          ? colors.emerald
                          : pt.rate >= 40
                            ? colors.amber
                            : colors.coral;

                    return (
                      <View key={pt.date} style={styles.barCol}>
                        <Text style={styles.barPctText}>
                          {pt.isFrozen ? '🧊' : pt.total > 0 ? `${pt.rate}` : ''}
                        </Text>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                height: pt.isFrozen ? 77 : barHeight,
                                backgroundColor: barColor,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.barDayLabel}>
                          {period === 7 ? pt.shortLabel : pt.date.slice(8)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Reason / Excuse Breakdown */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Bahane / Sebep Analizi</Text>
                <Text style={styles.sectionMeta}>{data.failedCount} aksayan görev</Text>
              </View>

              {data.reasonBreakdown.length === 0 ? (
                <Text style={styles.emptySectionText}>
                  Bu dönemde kaydedilmiş bir “Yapmadım” sebebi yok.
                </Text>
              ) : (
                <View style={styles.reasonList}>
                  {data.reasonBreakdown.map((item) => (
                    <View key={item.tag} style={styles.reasonRow}>
                      <View style={styles.reasonTopLine}>
                        <View style={styles.reasonNameWrap}>
                          <View style={[styles.dot, { backgroundColor: item.color }]} />
                          <Text style={styles.reasonName}>{item.tag}</Text>
                        </View>
                        <Text style={styles.reasonCount}>
                          {item.count} kez (%{item.percentage})
                        </Text>
                      </View>
                      <View style={styles.hBarTrack}>
                        <View
                          style={[
                            styles.hBarFill,
                            {
                              width: `${Math.max(8, item.percentage)}%`,
                              backgroundColor: item.color,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              )}

              {data.timeSlotFailures.length > 0 && (
                <View style={styles.slotFailureBox}>
                  <Text style={styles.subLabel}>EN ÇOK AKSAYAN ZAMAN DİLİMLERİ</Text>
                  <View style={styles.slotPillsRow}>
                    {data.timeSlotFailures.map((sf) => (
                      <View key={sf.slot} style={styles.slotFailPill}>
                        <Text style={styles.slotFailName}>{sf.label}</Text>
                        <Text style={styles.slotFailCount}>
                          {sf.failedCount}/{sf.totalCount}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>

            {/* Chronic Postponed Tasks */}
            {data.chronicPostponed.length > 0 && (
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Sık Ertelenen Görevler</Text>
                  <Ionicons name="repeat" size={16} color={colors.amber} />
                </View>
                <Text style={styles.emptySectionText}>
                  Üst üste 2+ kez ertelenen görevler genelde fazla büyük veya yanlış saate
                  konmuştur:
                </Text>
                <View style={{ gap: 8, marginTop: 4 }}>
                  {data.chronicPostponed.map((item) => (
                    <View key={item.title} style={styles.postponedRow}>
                      <Text style={styles.postponedTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <View style={styles.postponedCountBadge}>
                        <Text style={styles.postponedCountText}>
                          {item.maxPostponeCount}× ertelendi
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Recent Sealed Days */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Son Mühürlenen Günler</Text>
                <Ionicons name="lock-closed-outline" size={16} color={colors.violet} />
              </View>

              {data.recentLogs.length === 0 ? (
                <Text style={styles.emptySectionText}>
                  Henüz mühürlenmiş bir gün yok. Akşamları Bugün ekranından “Günü Kapat”
                  diyerek günlük kaydını oluşturabilirsin.
                </Text>
              ) : (
                <View style={{ gap: 10 }}>
                  {data.recentLogs.map((log) => {
                    const mood =
                      MOOD_OPTIONS.find((m) => m.key === log.mood) ?? MOOD_OPTIONS[1];
                    return (
                      <View key={log.date} style={styles.logItem}>
                        <View style={styles.logHeader}>
                          <Text style={styles.logMood}>
                            {mood.emoji} {formatShortDate(log.date)} · {mood.label}
                          </Text>
                          <Text
                            style={[
                              styles.logRate,
                              {
                                color:
                                  log.completion_rate >= 70
                                    ? colors.emerald
                                    : colors.amber,
                              },
                            ]}>
                            %{log.completion_rate}
                          </Text>
                        </View>
                        {log.summary_note ? (
                          <Text style={styles.logNote}>“{log.summary_note}”</Text>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <WeeklyWrappedModal
        visible={wrappedVisible}
        data={data}
        onClose={() => setWrappedVisible(false)}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors: ThemePalette) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.sm,
      paddingBottom: Spacing.md,
    },
    title: {
      color: colors.text,
      fontSize: 23,
      fontWeight: '800',
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      padding: 3,
    },
    segBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: Radius.sm,
    },
    segBtnActive: {
      backgroundColor: colors.indigo,
    },
    segText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },
    segTextActive: {
      color: colors.white,
    },
    scrollContent: {
      paddingHorizontal: Spacing.lg,
      paddingBottom: 40,
      gap: 14,
    },
    wrappedBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.indigoBorder,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
    },
    wrappedIcon: {
      width: 42,
      height: 42,
      borderRadius: Radius.md,
      backgroundColor: colors.indigo,
      alignItems: 'center',
      justifyContent: 'center',
    },
    wrappedTitle: {
      color: colors.text,
      fontSize: 15,
      fontWeight: '800',
    },
    wrappedSub: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 2,
      lineHeight: 17,
    },
    mirrorCard: {
      backgroundColor: colors.indigoSoft,
      borderWidth: 1,
      borderColor: colors.indigoBorder,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
      gap: 8,
    },
    mirrorHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    mirrorKicker: {
      color: colors.indigo,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1,
    },
    mirrorText: {
      color: colors.text,
      fontSize: 14,
      lineHeight: 21,
      fontWeight: '500',
    },
    kpiRow: {
      flexDirection: 'row',
      gap: 10,
    },
    kpiCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
      gap: 4,
    },
    kpiLabel: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
    },
    kpiValue: {
      color: colors.text,
      fontSize: 27,
      fontWeight: '900',
      fontVariant: ['tabular-nums'],
    },
    streakLine: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 5,
    },
    kpiUnit: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: '700',
    },
    kpiHint: {
      color: colors.textSecondary,
      fontSize: 11,
      marginTop: 2,
    },
    freezeCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.cyanBorder,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
      gap: 10,
    },
    freezeHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    freezeEmoji: {
      fontSize: 26,
    },
    freezeActionBtn: {
      backgroundColor: colors.cyan,
      paddingVertical: 10,
      borderRadius: Radius.md,
      alignItems: 'center',
    },
    freezeActionText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: '800',
    },
    sectionCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
      gap: 12,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    sectionTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '700',
    },
    heatmapSub: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
    heatmapGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    heatCell: {
      width: '12.6%',
      aspectRatio: 1,
      borderRadius: Radius.sm,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heatCellSelected: {
      borderColor: colors.text,
      borderWidth: 2,
    },
    heatCellNum: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: '700',
    },
    heatDetailBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    heatDetailDate: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    heatDetailStat: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    legendRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 2,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    legendDot: {
      width: 10,
      height: 10,
      borderRadius: 3,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
    },
    legendText: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: '600',
    },
    sectionMeta: {
      color: colors.textMuted,
      fontSize: 12,
      fontWeight: '600',
    },
    targetBadge: {
      color: colors.emerald,
      backgroundColor: colors.emeraldSoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: Radius.pill,
      fontSize: 11,
      fontWeight: '700',
    },
    chartWrap: {
      height: 155,
      justifyContent: 'flex-end',
      position: 'relative',
      paddingTop: 18,
    },
    chartTargetLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 24 + 77,
      borderTopWidth: 1,
      borderStyle: 'dashed',
      borderColor: 'rgba(16, 185, 129, 0.4)',
    },
    barsRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: 4,
    },
    barCol: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
    },
    barPctText: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: '700',
      height: 14,
    },
    barTrack: {
      width: '100%',
      maxWidth: 26,
      height: 110,
      justifyContent: 'flex-end',
      alignItems: 'center',
      backgroundColor: colors.bg,
      borderRadius: Radius.sm,
      overflow: 'hidden',
    },
    barFill: {
      width: '100%',
      borderRadius: Radius.sm,
    },
    barDayLabel: {
      color: colors.textSecondary,
      fontSize: 10,
      fontWeight: '600',
    },
    emptySectionText: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 19,
    },
    reasonList: {
      gap: 12,
    },
    reasonRow: {
      gap: 6,
    },
    reasonTopLine: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    reasonNameWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      flex: 1,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: Radius.pill,
    },
    reasonName: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
    },
    reasonCount: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },
    hBarTrack: {
      height: 8,
      borderRadius: Radius.pill,
      backgroundColor: colors.bg,
      overflow: 'hidden',
    },
    hBarFill: {
      height: '100%',
      borderRadius: Radius.pill,
    },
    slotFailureBox: {
      borderTopWidth: 1,
      borderTopColor: colors.borderSubtle,
      paddingTop: 12,
      gap: 8,
    },
    subLabel: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
    },
    slotPillsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    slotFailPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.coralSoft,
      borderWidth: 1,
      borderColor: colors.coralBorder,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: Radius.pill,
    },
    slotFailName: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    slotFailCount: {
      color: colors.coral,
      fontSize: 12,
      fontWeight: '800',
    },
    postponedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    postponedTitle: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
      flex: 1,
    },
    postponedCountBadge: {
      backgroundColor: colors.amberSoft,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: Radius.pill,
    },
    postponedCountText: {
      color: colors.amber,
      fontSize: 11,
      fontWeight: '800',
    },
    logItem: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      borderRadius: Radius.md,
      padding: 12,
      gap: 5,
    },
    logHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    logMood: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '700',
    },
    logRate: {
      fontSize: 13,
      fontWeight: '800',
    },
    logNote: {
      color: colors.textSecondary,
      fontSize: 12,
      fontStyle: 'italic',
      lineHeight: 18,
    },
  });
