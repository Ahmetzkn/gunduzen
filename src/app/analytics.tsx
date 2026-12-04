import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MOOD_OPTIONS, Palette, Radius, Spacing } from '@/constants/theme';
import { getAnalytics } from '@/db/repository';
import { AnalyticsSummary, DailyTrendPoint } from '@/types/models';
import { formatShortDate } from '@/utils/date';

function getHeatmapColor(pt: DailyTrendPoint): string {
  if (pt.total === 0) return Palette.bg;
  if (pt.rate >= 90) return '#10B981';
  if (pt.rate >= 70) return 'rgba(16, 185, 129, 0.58)';
  if (pt.rate >= 40) return 'rgba(245, 158, 11, 0.55)';
  return 'rgba(239, 68, 68, 0.55)';
}

export default function AnalyticsScreen() {
  const [period, setPeriod] = useState<7 | 30>(7);
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [selectedHeatDay, setSelectedHeatDay] = useState<DailyTrendPoint | null>(null);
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
            tintColor={Palette.indigo}
          />
        }>
        {data && (
          <>
            {/* Mirror Reflection Card */}
            <View style={styles.mirrorCard}>
              <View style={styles.mirrorHeader}>
                <Ionicons name="sparkles" size={16} color={Palette.indigo} />
                <Text style={styles.mirrorKicker}>AYNA ÖZETİ</Text>
              </View>
              <Text style={styles.mirrorText}>{data.mirrorMessage}</Text>
            </View>

            {/* KPI Grid */}
            <View style={styles.kpiRow}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>GENEL BAŞARI</Text>
                <Text
                  style={[
                    styles.kpiValue,
                    {
                      color:
                        data.overallRate >= 70
                          ? Palette.emerald
                          : data.overallRate >= 45
                            ? Palette.amber
                            : Palette.coral,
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

            {/* 30-Day Habit Heatmap */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>30 Günlük Isı Haritası</Text>
                  <Text style={styles.heatmapSub}>
                    Son 30 günde {data.heatmapHitDays} gün %70+ hedefine ulaştın
                  </Text>
                </View>
                <Ionicons name="grid-outline" size={16} color={Palette.emerald} />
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
                        { backgroundColor: getHeatmapColor(pt) },
                        isSelected && styles.heatCellSelected,
                      ]}>
                      <Text
                        style={[
                          styles.heatCellNum,
                          pt.total > 0 && { color: Palette.white },
                        ]}>
                        {pt.date.slice(8)}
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
                    {selectedHeatDay.total === 0
                      ? 'Görev girilmedi'
                      : `%${selectedHeatDay.rate} · ${selectedHeatDay.total} hedef${
                          selectedHeatDay.hitTarget ? ' · Seri günü ✓' : ''
                        }`}
                  </Text>
                </View>
              )}

              {/* Legend */}
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: Palette.bg }]} />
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
                  <View
                    style={[
                      styles.legendDot,
                      { backgroundColor: 'rgba(16, 185, 129, 0.58)' },
                    ]}
                  />
                  <Text style={styles.legendText}>%70+</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
                  <Text style={styles.legendText}>%90+</Text>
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
                    const barColor =
                      pt.total === 0
                        ? Palette.surfaceElevated
                        : pt.hitTarget
                          ? Palette.emerald
                          : pt.rate >= 40
                            ? Palette.amber
                            : Palette.coral;

                    return (
                      <View key={pt.date} style={styles.barCol}>
                        <Text style={styles.barPctText}>
                          {pt.total > 0 ? `${pt.rate}` : ''}
                        </Text>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              { height: barHeight, backgroundColor: barColor },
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
                  <Ionicons name="repeat" size={16} color={Palette.amber} />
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
                <Ionicons name="lock-closed-outline" size={16} color={Palette.violet} />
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
                                    ? Palette.emerald
                                    : Palette.amber,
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Palette.bg,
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
    color: Palette.text,
    fontSize: 23,
    fontWeight: '800',
  },
  subtitle: {
    color: Palette.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    padding: 3,
  },
  segBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.sm,
  },
  segBtnActive: {
    backgroundColor: Palette.indigo,
  },
  segText: {
    color: Palette.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  segTextActive: {
    color: Palette.white,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 40,
    gap: 14,
  },
  mirrorCard: {
    backgroundColor: Palette.indigoSoft,
    borderWidth: 1,
    borderColor: Palette.indigoBorder,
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
    color: Palette.indigo,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  mirrorText: {
    color: Palette.text,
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
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: 4,
  },
  kpiLabel: {
    color: Palette.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  kpiValue: {
    color: Palette.text,
    fontSize: 28,
    fontWeight: '900',
  },
  streakLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  kpiUnit: {
    color: Palette.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  kpiHint: {
    color: Palette.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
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
    color: Palette.text,
    fontSize: 16,
    fontWeight: '700',
  },
  heatmapSub: {
    color: Palette.textSecondary,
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
    borderColor: Palette.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heatCellSelected: {
    borderColor: Palette.white,
    borderWidth: 2,
  },
  heatCellNum: {
    color: Palette.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  heatDetailBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  heatDetailDate: {
    color: Palette.text,
    fontSize: 12,
    fontWeight: '700',
  },
  heatDetailStat: {
    color: Palette.textSecondary,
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
    borderColor: Palette.borderSubtle,
  },
  legendText: {
    color: Palette.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  sectionMeta: {
    color: Palette.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  targetBadge: {
    color: Palette.emerald,
    backgroundColor: Palette.emeraldSoft,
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
    color: Palette.textMuted,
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
    backgroundColor: Palette.bg,
    borderRadius: Radius.sm,
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: Radius.sm,
  },
  barDayLabel: {
    color: Palette.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  emptySectionText: {
    color: Palette.textSecondary,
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
    color: Palette.text,
    fontSize: 13,
    fontWeight: '600',
  },
  reasonCount: {
    color: Palette.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  hBarTrack: {
    height: 8,
    borderRadius: Radius.pill,
    backgroundColor: Palette.bg,
    overflow: 'hidden',
  },
  hBarFill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
  slotFailureBox: {
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
    paddingTop: 12,
    gap: 8,
  },
  subLabel: {
    color: Palette.textMuted,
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
    backgroundColor: Palette.coralSoft,
    borderWidth: 1,
    borderColor: Palette.coralBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  slotFailName: {
    color: Palette.text,
    fontSize: 12,
    fontWeight: '700',
  },
  slotFailCount: {
    color: Palette.coral,
    fontSize: 12,
    fontWeight: '800',
  },
  postponedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  postponedTitle: {
    color: Palette.text,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  postponedCountBadge: {
    backgroundColor: Palette.amberSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  postponedCountText: {
    color: Palette.amber,
    fontSize: 11,
    fontWeight: '800',
  },
  logItem: {
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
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
    color: Palette.text,
    fontSize: 13,
    fontWeight: '700',
  },
  logRate: {
    fontSize: 13,
    fontWeight: '800',
  },
  logNote: {
    color: Palette.textSecondary,
    fontSize: 12,
    fontStyle: 'italic',
    lineHeight: 18,
  },
});
