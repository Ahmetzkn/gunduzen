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

import { AddTaskModal } from '@/components/AddTaskModal';
import { CloseDayModal } from '@/components/CloseDayModal';
import { ReasonSheetModal } from '@/components/ReasonSheetModal';
import { TaskCard } from '@/components/TaskCard';
import { MOOD_OPTIONS, Palette, Radius, Spacing, TAG_COLORS } from '@/constants/theme';
import {
  addReasonTag,
  addTask,
  applyTemplateToDate,
  closeDay,
  computeDayScore,
  deleteTask,
  getCurrentStreak,
  getDailyLog,
  getReasonTags,
  getSuggestedTemplatesForDate,
  getTasksForDate,
  getTemplatesWithItems,
  markTaskCompleted,
  markTaskFailed,
  markTaskPartial,
  postponeTaskToTomorrow,
  reopenDay,
  resetTaskToPending,
  updateTaskDetails,
} from '@/db/repository';
import {
  DailyLog,
  DayMood,
  ReasonTag,
  Task,
  TemplateWithItems,
  TimeSlot,
} from '@/types/models';
import {
  addDays,
  formatTurkishDate,
  getFullWeekday,
  getRelativeDateLabel,
  getTodayStr,
} from '@/utils/date';

export default function TodayScreen() {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayStr());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [dailyLog, setDailyLog] = useState<DailyLog | null>(null);
  const [reasonTags, setReasonTags] = useState<ReasonTag[]>([]);
  const [templates, setTemplates] = useState<TemplateWithItems[]>([]);
  const [suggestedTemplates, setSuggestedTemplates] = useState<TemplateWithItems[]>([]);
  const [streak, setStreak] = useState<{ current: number; best: number }>({
    current: 0,
    best: 0,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Modals state
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [reasonSheet, setReasonSheet] = useState<{
    visible: boolean;
    mode: 'fail' | 'partial';
    task: Task | null;
  }>({ visible: false, mode: 'fail', task: null });
  const [closeDayVisible, setCloseDayVisible] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const loadData = useCallback(async (date: string) => {
    const [taskList, log, tags, tpls, st] = await Promise.all([
      getTasksForDate(date),
      getDailyLog(date),
      getReasonTags(),
      getTemplatesWithItems(),
      getCurrentStreak(),
    ]);
    const suggested = await getSuggestedTemplatesForDate(date, tpls, taskList);
    setTasks(taskList);
    setDailyLog(log);
    setReasonTags(tags);
    setTemplates(tpls);
    setSuggestedTemplates(suggested);
    setStreak(st);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData(selectedDate);
    }, [selectedDate, loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData(selectedDate);
    setRefreshing(false);
  };

  const score = useMemo(() => computeDayScore(tasks), [tasks]);
  const isDayClosed = dailyLog?.is_closed === 1;
  const isToday = selectedDate === getTodayStr();

  const triggerHaptic = (type: 'success' | 'light' | 'warning') => {
    if (type === 'success') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else if (type === 'warning') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  const handleAddOrEditTask = async (data: {
    title: string;
    time_slot: TimeSlot;
    time_label: string | null;
  }) => {
    if (editingTask) {
      await updateTaskDetails(editingTask.id, data);
      setEditingTask(null);
      setAddModalVisible(false);
      showToast('Görev güncellendi');
    } else {
      await addTask({
        title: data.title,
        date: selectedDate,
        time_slot: data.time_slot,
        time_label: data.time_label,
      });
      setAddModalVisible(false);
      triggerHaptic('light');
    }
    await loadData(selectedDate);
  };

  const handleComplete = async (task: Task) => {
    triggerHaptic('success');
    await markTaskCompleted(task.id);
    await loadData(selectedDate);
  };

  const handleOpenPartial = (task: Task) => {
    triggerHaptic('light');
    setReasonSheet({ visible: true, mode: 'partial', task });
  };

  const handleOpenFail = (task: Task) => {
    triggerHaptic('warning');
    setReasonSheet({ visible: true, mode: 'fail', task });
  };

  const handleConfirmFail = async (task: Task, reasonTag: string, note: string) => {
    setReasonSheet({ visible: false, mode: 'fail', task: null });
    await markTaskFailed(task.id, reasonTag, note);
    triggerHaptic('light');
    showToast(`Kaydedildi: ${reasonTag}`);
    await loadData(selectedDate);
  };

  const handleConfirmPartial = async (task: Task, note: string) => {
    setReasonSheet({ visible: false, mode: 'partial', task: null });
    await markTaskPartial(task.id, note);
    triggerHaptic('success');
    showToast('Kısmen tamamlandı (+%50)');
    await loadData(selectedDate);
  };

  const handleQuickAddTag = async (label: string) => {
    const color = TAG_COLORS[reasonTags.length % TAG_COLORS.length];
    await addReasonTag(label, color);
    const updated = await getReasonTags();
    setReasonTags(updated);
  };

  const executePostpone = async (task: Task) => {
    const { newPostponeCount } = await postponeTaskToTomorrow(task.id);
    triggerHaptic('light');
    showToast(
      newPostponeCount >= 3
        ? `Yarına aktarıldı (${newPostponeCount}. erteleme!)`
        : 'Görev yarına aktarıldı →'
    );
    await loadData(selectedDate);
  };

  const handlePostpone = (task: Task) => {
    const nextCount = task.postpone_count + 1;
    if (nextCount >= 3) {
      triggerHaptic('warning');
      Alert.alert(
        `Bu görevi ${nextCount}. kez erteliyorsun`,
        `"${task.title}" sürekli yarına kalıyor. Gerçekten yarın mı yapacaksın, yoksa bugün neden yapamadığını yazıp yüzleşelim mi?`,
        [
          { text: 'Vazgeç', style: 'cancel' },
          {
            text: 'Sebebini Yaz',
            onPress: () => setReasonSheet({ visible: true, mode: 'fail', task }),
          },
          {
            text: 'Yine de Yarına Aktar',
            style: 'destructive',
            onPress: () => executePostpone(task),
          },
        ]
      );
      return;
    }
    executePostpone(task);
  };

  const handleReset = async (task: Task) => {
    await resetTaskToPending(task.id);
    triggerHaptic('light');
    await loadData(selectedDate);
  };

  const handleDelete = (task: Task) => {
    Alert.alert('Görevi Sil', `"${task.title}" silinsin mi?`, [
      { text: 'İptal', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          await deleteTask(task.id);
          await loadData(selectedDate);
        },
      },
    ]);
  };

  const handleApplyTemplate = async (tpl: TemplateWithItems) => {
    const { addedCount, skippedCount } = await applyTemplateToDate(tpl.id, selectedDate);
    triggerHaptic('success');
    if (addedCount > 0) {
      showToast(`"${tpl.name}" aktarıldı (+${addedCount} görev)`);
    } else if (skippedCount > 0) {
      showToast('Bu şablondaki görevler zaten listede.');
    } else {
      showToast('Bu şablonda henüz görev yok.');
    }
    await loadData(selectedDate);
  };

  const handleConfirmCloseDay = async (mood: DayMood, summaryNote: string) => {
    setCloseDayVisible(false);
    await closeDay(selectedDate, mood, summaryNote);
    triggerHaptic('success');
    showToast('Gün mühürlendi 🔒');
    await loadData(selectedDate);
  };

  const handleReopenDay = () => {
    Alert.alert(
      'Gün Kilidini Aç',
      'Mühürlü günde değişiklik yapmak için kilidi açmak istiyor musun?',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Kilidi Aç',
          onPress: async () => {
            await reopenDay(selectedDate);
            await loadData(selectedDate);
          },
        },
      ]
    );
  };

  const moodMeta = dailyLog
    ? MOOD_OPTIONS.find((m) => m.key === dailyLog.mood) ?? MOOD_OPTIONS[1]
    : null;

  const activeCount = score.completed + score.partial + score.failed + score.pending;
  const completedPercent =
    activeCount > 0 ? Math.round((score.completed / activeCount) * 100) : 0;
  const partialPercent =
    activeCount > 0 ? Math.round(((score.partial * 0.5) / activeCount) * 100) : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header & Date Navigator */}
      <View style={styles.headerBar}>
        <View style={styles.dateNav}>
          <Pressable
            onPress={() => setSelectedDate((d) => addDays(d, -1))}
            style={styles.navIconBtn}
            hitSlop={8}>
            <Ionicons name="chevron-back" size={20} color={Palette.text} />
          </Pressable>

          <Pressable
            onPress={() => setSelectedDate(getTodayStr())}
            style={styles.dateTitleWrap}>
            <Text style={styles.dateTitle}>{getRelativeDateLabel(selectedDate)}</Text>
            <Text style={styles.dateSubtitle}>{formatTurkishDate(selectedDate)}</Text>
          </Pressable>

          <Pressable
            onPress={() => setSelectedDate((d) => addDays(d, 1))}
            style={styles.navIconBtn}
            hitSlop={8}>
            <Ionicons name="chevron-forward" size={20} color={Palette.text} />
          </Pressable>
        </View>

        <View style={styles.streakBadge}>
          <Text style={styles.streakFire}>🔥</Text>
          <Text style={styles.streakText}>{streak.current}</Text>
        </View>
      </View>

      {!isToday && (
        <Pressable
          onPress={() => setSelectedDate(getTodayStr())}
          style={styles.backToTodayBanner}>
          <Ionicons name="today-outline" size={14} color={Palette.indigo} />
          <Text style={styles.backToTodayText}>Bugüne dön</Text>
        </Pressable>
      )}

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
        {/* Progress Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.summaryKicker}>GÜNLÜK SKOR</Text>
              <View style={styles.rateRow}>
                <Text
                  style={[
                    styles.rateBig,
                    {
                      color:
                        score.rate >= 70
                          ? Palette.emerald
                          : score.rate >= 40
                            ? Palette.amber
                            : Palette.text,
                    },
                  ]}>
                  %{score.rate}
                </Text>
                {activeCount > 0 && score.rate >= 70 && (
                  <View style={styles.targetHitPill}>
                    <Ionicons name="flame" size={12} color={Palette.emerald} />
                    <Text style={styles.targetHitText}>Seri Hedefi (%70+)</Text>
                  </View>
                )}
              </View>
            </View>

            {isDayClosed ? (
              <Pressable onPress={handleReopenDay} style={styles.sealedPill}>
                <Ionicons name="lock-closed" size={13} color={Palette.violet} />
                <Text style={styles.sealedPillText}>Mühürlü</Text>
              </Pressable>
            ) : (
              tasks.length > 0 && (
                <Pressable
                  onPress={() => setCloseDayVisible(true)}
                  style={({ pressed }) => [
                    styles.closeDayChip,
                    pressed && { opacity: 0.8 },
                  ]}>
                  <Ionicons name="moon-outline" size={14} color={Palette.violet} />
                  <Text style={styles.closeDayChipText}>Günü Kapat</Text>
                </Pressable>
              )
            )}
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFillEmerald, { width: `${completedPercent}%` }]} />
            <View style={[styles.progressFillAmber, { width: `${partialPercent}%` }]} />
            <View style={styles.targetLine} />
          </View>

          <View style={styles.miniStatsRow}>
            <Text style={styles.miniStat}>
              <Text style={{ color: Palette.emerald, fontWeight: '700' }}>
                {score.completed}
              </Text>{' '}
              tam
            </Text>
            <Text style={styles.miniDot}>·</Text>
            <Text style={styles.miniStat}>
              <Text style={{ color: Palette.amber, fontWeight: '700' }}>
                {score.partial}
              </Text>{' '}
              kısmen
            </Text>
            <Text style={styles.miniDot}>·</Text>
            <Text style={styles.miniStat}>
              <Text style={{ color: Palette.coral, fontWeight: '700' }}>
                {score.failed}
              </Text>{' '}
              aksayan
            </Text>
            <Text style={styles.miniDot}>·</Text>
            <Text style={styles.miniStat}>
              <Text style={{ color: Palette.text, fontWeight: '700' }}>
                {score.pending}
              </Text>{' '}
              kalan
            </Text>
          </View>
        </View>

        {/* Smart Weekday Template Suggestion Banner */}
        {!isDayClosed && suggestedTemplates.length > 0 && (
          <View style={styles.suggestCard}>
            <View style={styles.suggestTop}>
              <Ionicons name="sparkles" size={15} color={Palette.emerald} />
              <Text style={styles.suggestKicker}>
                {getFullWeekday(selectedDate).toUpperCase()} İÇİN ÖNERİLEN RUTİN
              </Text>
            </View>
            {suggestedTemplates.map((tpl) => (
              <Pressable
                key={tpl.id}
                onPress={() => handleApplyTemplate(tpl)}
                style={({ pressed }) => [
                  styles.suggestRow,
                  { borderColor: `${tpl.color}55` },
                  pressed && { opacity: 0.8 },
                ]}>
                <View style={[styles.tplColorDot, { backgroundColor: tpl.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.suggestName}>{tpl.name}</Text>
                  <Text style={styles.suggestCount}>
                    {tpl.items.length} görev · Tek dokunuşla yükle
                  </Text>
                </View>
                <View
                  style={[
                    styles.suggestBtn,
                    { backgroundColor: `${tpl.color}28` },
                  ]}>
                  <Text style={[styles.suggestBtnText, { color: tpl.color }]}>
                    Yükle
                  </Text>
                  <Ionicons name="flash" size={13} color={tpl.color} />
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {/* Sealed Day Reflection Banner */}
        {isDayClosed && dailyLog && moodMeta && (
          <View style={styles.sealedCard}>
            <View style={styles.sealedCardHeader}>
              <Text style={styles.sealedEmoji}>{moodMeta.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.sealedTitle}>
                  Gün Mühürlendi · {moodMeta.label}
                </Text>
                {dailyLog.summary_note ? (
                  <Text style={styles.sealedNote}>“{dailyLog.summary_note}”</Text>
                ) : (
                  <Text style={styles.sealedNoteMuted}>Kapanış notu eklenmedi.</Text>
                )}
              </View>
            </View>
          </View>
        )}

        {/* Empty State with Zero-Friction Template Loader */}
        {tasks.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="sparkles-outline" size={26} color={Palette.indigo} />
            </View>
            <Text style={styles.emptyTitle}>Bu gün henüz boş</Text>
            <Text style={styles.emptySubtitle}>
              Tek dokunuşla bir rutin şablonunu aktar ya da hemen ilk hedefini yaz.
            </Text>

            {templates.length > 0 && !isDayClosed && (
              <View style={styles.quickTplWrap}>
                <Text style={styles.quickTplLabel}>TÜM ŞABLONLAR</Text>
                {templates.map((tpl) => (
                  <Pressable
                    key={tpl.id}
                    onPress={() => handleApplyTemplate(tpl)}
                    style={({ pressed }) => [
                      styles.quickTplRow,
                      pressed && { backgroundColor: Palette.surfacePressed },
                    ]}>
                    <View style={[styles.tplColorDot, { backgroundColor: tpl.color }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.quickTplName}>{tpl.name}</Text>
                      <Text style={styles.quickTplCount}>
                        {tpl.items.length} görev
                      </Text>
                    </View>
                    <View style={styles.quickTplAction}>
                      <Text style={styles.quickTplActionText}>Aktar</Text>
                      <Ionicons name="arrow-forward" size={14} color={Palette.indigo} />
                    </View>
                  </Pressable>
                ))}
              </View>
            )}

            {!isDayClosed && (
              <Pressable
                onPress={() => {
                  setEditingTask(null);
                  setAddModalVisible(true);
                }}
                style={styles.emptyAddBtn}>
                <Ionicons name="add" size={18} color={Palette.white} />
                <Text style={styles.emptyAddBtnText}>Tekil Görev Ekle</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.taskList}>
            {tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                isDayClosed={isDayClosed}
                onComplete={handleComplete}
                onPartial={handleOpenPartial}
                onFail={handleOpenFail}
                onPostpone={handlePostpone}
                onReset={handleReset}
                onEdit={(t) => {
                  setEditingTask(t);
                  setAddModalVisible(true);
                }}
                onDelete={handleDelete}
              />
            ))}

            {!isDayClosed && (
              <Pressable
                onPress={() => setCloseDayVisible(true)}
                style={({ pressed }) => [
                  styles.endDayBanner,
                  pressed && { opacity: 0.85 },
                ]}>
                <View style={styles.endDayIcon}>
                  <Ionicons name="lock-closed-outline" size={20} color={Palette.violet} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.endDayTitle}>Günü Kapat & Mühürle</Text>
                  <Text style={styles.endDaySub}>
                    {score.pending > 0
                      ? `Bekleyen ${score.pending} görev var — bitirdiğinde günü mühürle.`
                      : 'Tüm görevler işaretlendi! 10 saniyede günün muhasebesini yap.'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Palette.textMuted} />
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>

      {toast && (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}

      {!isDayClosed && (
        <Pressable
          onPress={() => {
            setEditingTask(null);
            setAddModalVisible(true);
          }}
          style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
          accessibilityLabel="Yeni görev ekle">
          <Ionicons name="add" size={28} color={Palette.white} />
        </Pressable>
      )}

      <AddTaskModal
        visible={addModalVisible}
        heading={editingTask ? 'Görevi Düzenle' : 'Yeni Görev Ekle'}
        submitLabel={editingTask ? 'Değişiklikleri Kaydet' : 'Görevi Ekle'}
        initialTitle={editingTask?.title ?? ''}
        initialSlot={editingTask?.time_slot ?? 'aksam'}
        initialTimeLabel={editingTask?.time_label ?? ''}
        onClose={() => {
          setAddModalVisible(false);
          setEditingTask(null);
        }}
        onSubmit={handleAddOrEditTask}
      />

      <ReasonSheetModal
        visible={reasonSheet.visible}
        mode={reasonSheet.mode}
        task={reasonSheet.task}
        reasonTags={reasonTags}
        onClose={() => setReasonSheet((s) => ({ ...s, visible: false }))}
        onConfirmFail={handleConfirmFail}
        onConfirmPartial={handleConfirmPartial}
        onQuickAddTag={handleQuickAddTag}
      />

      <CloseDayModal
        visible={closeDayVisible}
        dateLabel={formatTurkishDate(selectedDate)}
        score={score}
        onClose={() => setCloseDayVisible(false)}
        onConfirmCloseDay={handleConfirmCloseDay}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  dateNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  navIconBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateTitleWrap: {
    flex: 1,
  },
  dateTitle: {
    color: Palette.text,
    fontSize: 20,
    fontWeight: '800',
  },
  dateSubtitle: {
    color: Palette.textSecondary,
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.amberBorder,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  streakFire: {
    fontSize: 14,
  },
  streakText: {
    color: Palette.amber,
    fontSize: 14,
    fontWeight: '800',
  },
  backToTodayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
    paddingVertical: 7,
    borderRadius: Radius.md,
    backgroundColor: Palette.indigoSoft,
    borderWidth: 1,
    borderColor: Palette.indigoBorder,
  },
  backToTodayText: {
    color: Palette.indigo,
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 110,
    gap: 14,
  },
  summaryCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.lg,
    gap: 12,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  summaryKicker: {
    color: Palette.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  rateBig: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -1,
  },
  targetHitPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Palette.emeraldSoft,
    borderWidth: 1,
    borderColor: Palette.emeraldBorder,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  targetHitText: {
    color: Palette.emerald,
    fontSize: 11,
    fontWeight: '700',
  },
  closeDayChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Palette.violetSoft,
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.35)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  closeDayChipText: {
    color: Palette.violet,
    fontSize: 12,
    fontWeight: '700',
  },
  sealedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Palette.violetSoft,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  sealedPillText: {
    color: Palette.violet,
    fontSize: 12,
    fontWeight: '700',
  },
  progressTrack: {
    height: 10,
    borderRadius: Radius.pill,
    backgroundColor: Palette.bg,
    overflow: 'hidden',
    flexDirection: 'row',
    position: 'relative',
  },
  progressFillEmerald: {
    backgroundColor: Palette.emerald,
    height: '100%',
  },
  progressFillAmber: {
    backgroundColor: Palette.amber,
    height: '100%',
  },
  targetLine: {
    position: 'absolute',
    left: '70%',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  miniStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniStat: {
    color: Palette.textSecondary,
    fontSize: 12,
  },
  miniDot: {
    color: Palette.textMuted,
  },
  suggestCard: {
    backgroundColor: Palette.emeraldSoft,
    borderWidth: 1,
    borderColor: Palette.emeraldBorder,
    borderRadius: Radius.xl,
    padding: Spacing.md,
    gap: 8,
  },
  suggestTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  suggestKicker: {
    color: Palette.emerald,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  suggestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  suggestName: {
    color: Palette.text,
    fontSize: 14,
    fontWeight: '700',
  },
  suggestCount: {
    color: Palette.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  suggestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  suggestBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  sealedCard: {
    backgroundColor: Palette.violetSoft,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.35)',
    padding: Spacing.lg,
  },
  sealedCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  sealedEmoji: {
    fontSize: 26,
  },
  sealedTitle: {
    color: Palette.text,
    fontSize: 15,
    fontWeight: '700',
  },
  sealedNote: {
    color: Palette.textSecondary,
    fontSize: 13,
    fontStyle: 'italic',
    marginTop: 4,
    lineHeight: 19,
  },
  sealedNoteMuted: {
    color: Palette.textMuted,
    fontSize: 12,
    marginTop: 3,
  },
  emptyCard: {
    backgroundColor: Palette.surface,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Palette.border,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: Radius.pill,
    backgroundColor: Palette.indigoSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    color: Palette.text,
    fontSize: 18,
    fontWeight: '700',
  },
  emptySubtitle: {
    color: Palette.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 6,
  },
  quickTplWrap: {
    width: '100%',
    gap: 8,
    marginTop: 4,
  },
  quickTplLabel: {
    color: Palette.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  quickTplRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.surfaceElevated,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  tplColorDot: {
    width: 10,
    height: 10,
    borderRadius: Radius.pill,
  },
  quickTplName: {
    color: Palette.text,
    fontSize: 14,
    fontWeight: '700',
  },
  quickTplCount: {
    color: Palette.textMuted,
    fontSize: 12,
    marginTop: 1,
  },
  quickTplAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  quickTplActionText: {
    color: Palette.indigo,
    fontSize: 13,
    fontWeight: '700',
  },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Palette.indigo,
    width: '100%',
    paddingVertical: 13,
    borderRadius: Radius.md,
    marginTop: 8,
  },
  emptyAddBtnText: {
    color: Palette.white,
    fontSize: 14,
    fontWeight: '700',
  },
  taskList: {
    gap: 11,
  },
  endDayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.35)',
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    marginTop: 6,
  },
  endDayIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Palette.violetSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endDayTitle: {
    color: Palette.text,
    fontSize: 15,
    fontWeight: '700',
  },
  endDaySub: {
    color: Palette.textSecondary,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  toast: {
    position: 'absolute',
    bottom: 88,
    alignSelf: 'center',
    backgroundColor: Palette.surfaceElevated,
    borderWidth: 1,
    borderColor: Palette.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.pill,
  },
  toastText: {
    color: Palette.text,
    fontSize: 13,
    fontWeight: '600',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 58,
    height: 58,
    borderRadius: Radius.pill,
    backgroundColor: Palette.indigo,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  fabPressed: {
    transform: [{ scale: 0.94 }],
    opacity: 0.9,
  },
});
