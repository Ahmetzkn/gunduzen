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
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddTaskModal } from '@/components/AddTaskModal';
import { CloseDayModal } from '@/components/CloseDayModal';
import { ReasonSheetModal } from '@/components/ReasonSheetModal';
import { TaskCard } from '@/components/TaskCard';
import { ZenFocusModal } from '@/components/ZenFocusModal';
import {
  ENERGY_META,
  MOOD_OPTIONS,
  Radius,
  Spacing,
  TAG_COLORS,
  ThemePalette,
} from '@/constants/theme';
import { useAppTheme } from '@/context/ThemeContext';
import {
  addReasonTag,
  addTask,
  applyTemplateToDate,
  closeDay,
  computeDayScore,
  deleteTask,
  getCurrentStreak,
  getDailyFocusQuota,
  getDailyLog,
  getQuickChips,
  getReasonTags,
  getSuggestedTemplatesForDate,
  getTasksForDate,
  getTemplatesWithItems,
  getWeeklyFreezeStatus,
  markTaskCompleted,
  markTaskFailed,
  markTaskPartial,
  postponeTaskToTomorrow,
  reopenDay,
  resetTaskToPending,
  updateTaskDetails,
  useStreakFreeze,
} from '@/db/repository';
import {
  DailyLog,
  DayMood,
  EnergyLevel,
  QuickChip,
  ReasonTag,
  Task,
  TemplateWithItems,
  TimeSlot,
  WeeklyFreezeStatus,
} from '@/types/models';
import {
  addDays,
  formatTurkishDate,
  getFullWeekday,
  getRelativeDateLabel,
  getTodayStr,
  TIME_SLOT_META,
} from '@/utils/date';
import { parseQuickTaskInput } from '@/utils/parser';

type EnergyFilter = 'all' | 'low' | 'high';

export default function TodayScreen() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [selectedDate, setSelectedDate] = useState<string>(getTodayStr());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [dailyLog, setDailyLog] = useState<DailyLog | null>(null);
  const [reasonTags, setReasonTags] = useState<ReasonTag[]>([]);
  const [templates, setTemplates] = useState<TemplateWithItems[]>([]);
  const [suggestedTemplates, setSuggestedTemplates] = useState<TemplateWithItems[]>([]);
  const [quickChips, setQuickChips] = useState<QuickChip[]>([]);
  const [focusQuotaMin, setFocusQuotaMin] = useState<number>(120);
  const [freezeStatus, setFreezeStatus] = useState<WeeklyFreezeStatus | null>(null);
  const [streak, setStreak] = useState<{ current: number; best: number }>({
    current: 0,
    best: 0,
  });
  const [energyFilter, setEnergyFilter] = useState<EnergyFilter>('all');
  const [quickInput, setQuickInput] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Modals state
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [focusTask, setFocusTask] = useState<Task | null>(null);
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
    }, 2800);
  }, []);

  const loadData = useCallback(async (date: string) => {
    const [taskList, log, tags, tpls, st, chips, quota, freeze] = await Promise.all([
      getTasksForDate(date),
      getDailyLog(date),
      getReasonTags(),
      getTemplatesWithItems(),
      getCurrentStreak(),
      getQuickChips(),
      getDailyFocusQuota(),
      getWeeklyFreezeStatus(),
    ]);
    const suggested = await getSuggestedTemplatesForDate(date, tpls, taskList);
    setTasks(taskList);
    setDailyLog(log);
    setReasonTags(tags);
    setTemplates(tpls);
    setSuggestedTemplates(suggested);
    setStreak(st);
    setQuickChips(chips);
    setFocusQuotaMin(quota);
    setFreezeStatus(freeze);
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

  const parsedPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    return parseQuickTaskInput(quickInput, selectedDate);
  }, [quickInput, selectedDate]);

  const filteredTasks = useMemo(() => {
    if (energyFilter === 'all') return tasks;
    return tasks.filter((t) => t.energy_level === energyFilter);
  }, [tasks, energyFilter]);

  const triggerHaptic = (type: 'success' | 'light' | 'warning') => {
    if (type === 'success') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else if (type === 'warning') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  // --- Zero-Typing Quick Add ---
  const handleQuickAddSubmit = async () => {
    if (!parsedPreview || !parsedPreview.title.trim()) return;
    await addTask({
      title: parsedPreview.title,
      date: parsedPreview.date,
      time_slot: parsedPreview.time_slot,
      time_label: parsedPreview.time_label,
      duration_min: parsedPreview.duration_min,
      energy_level: parsedPreview.energy_level,
    });
    const targetMsg =
      parsedPreview.date !== selectedDate
        ? `"${parsedPreview.title}" (${parsedPreview.dateTag ?? parsedPreview.date}) eklendi`
        : `"${parsedPreview.title}" eklendi (${parsedPreview.duration_min} dk)`;
    setQuickInput('');
    triggerHaptic('success');
    showToast(targetMsg);
    await loadData(selectedDate);
  };

  const handleTapQuickChip = async (chip: QuickChip) => {
    if (isDayClosed) return;
    await addTask({
      title: chip.title,
      date: selectedDate,
      time_slot: chip.time_slot,
      duration_min: chip.duration_min,
      energy_level: chip.energy_level,
    });
    triggerHaptic('light');
    showToast(`+ ${chip.title} eklendi`);
    await loadData(selectedDate);
  };

  const handleUseYesterdayFreeze = async () => {
    if (!freezeStatus?.canFreezeYesterday) return;
    try {
      await useStreakFreeze(freezeStatus.yesterdayDate);
      triggerHaptic('success');
      showToast('Dün donduruldu 🧊 Serin güvende!');
      await loadData(selectedDate);
    } catch (err) {
      Alert.alert(
        'Dondurma Kullanılamadı',
        err instanceof Error ? err.message : 'Haftalık hakkın dolmuş.'
      );
    }
  };

  const handleAddOrEditTask = async (data: {
    title: string;
    time_slot: TimeSlot;
    time_label: string | null;
    duration_min: number;
    energy_level: EnergyLevel;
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
        duration_min: data.duration_min,
        energy_level: data.energy_level,
      });
      setAddModalVisible(false);
      triggerHaptic('light');
    }
    await loadData(selectedDate);
  };

  const handleComplete = async (task: Task) => {
    triggerHaptic('success');
    const { xpEarned } = await markTaskCompleted(task.id);
    showToast(`Yaptım ✓ (+${xpEarned} XP)`);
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
    const { awarenessXp } = await markTaskFailed(task.id, reasonTag, note);
    triggerHaptic('light');
    showToast(`${reasonTag} · +${awarenessXp} Öz-Farkındalık XP`);
    await loadData(selectedDate);
  };

  const handleConfirmPartial = async (task: Task, note: string) => {
    setReasonSheet({ visible: false, mode: 'partial', task: null });
    const { xpEarned } = await markTaskPartial(task.id, note);
    triggerHaptic('success');
    showToast(`Kısmen tamamlandı (+${xpEarned} XP)`);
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
        `"${task.title}" sürekli yarına kalıyor. Gerçekten yarın mı yapacaksın, yoksa bugün neden yapamadığını seçip yüzleşelim mi?`,
        [
          { text: 'Vazgeç', style: 'cancel' },
          {
            text: 'Sebebini Seç (+10 XP)',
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
  const quotaPct = Math.min(100, Math.round((score.totalFocusMin / focusQuotaMin) * 100));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header & Date Navigator */}
      <View style={styles.headerBar}>
        <View style={styles.dateNav}>
          <Pressable
            onPress={() => setSelectedDate((d) => addDays(d, -1))}
            style={styles.navIconBtn}
            hitSlop={8}>
            <Ionicons name="chevron-back" size={20} color={colors.text} />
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
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.headerBadges}>
          <View style={styles.xpHeaderBadge}>
            <Text style={styles.xpHeaderText}>+{score.dayXp} XP</Text>
          </View>
          <View style={styles.streakBadge}>
            <Text style={styles.streakFire}>🔥</Text>
            <Text style={styles.streakText}>{streak.current}</Text>
          </View>
        </View>
      </View>

      {!isToday && (
        <Pressable
          onPress={() => setSelectedDate(getTodayStr())}
          style={styles.backToTodayBanner}>
          <Ionicons name="today-outline" size={14} color={colors.indigo} />
          <Text style={styles.backToTodayText}>Bugüne dön</Text>
        </Pressable>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.indigo}
          />
        }>
        {/* Progress & Daily Focus Quota Card */}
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
                          ? colors.emerald
                          : score.rate >= 40
                            ? colors.amber
                            : colors.text,
                    },
                  ]}>
                  %{score.rate}
                </Text>
                {activeCount > 0 && score.rate >= 70 && (
                  <View style={styles.targetHitPill}>
                    <Ionicons name="flame" size={12} color={colors.emerald} />
                    <Text style={styles.targetHitText}>Seri (%70+)</Text>
                  </View>
                )}
              </View>
            </View>

            {isDayClosed ? (
              <Pressable onPress={handleReopenDay} style={styles.sealedPill}>
                <Ionicons name="lock-closed" size={13} color={colors.violet} />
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
                  <Ionicons name="moon-outline" size={14} color={colors.violet} />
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

          {/* Daily Focus Quota Strip */}
          <View style={styles.quotaStrip}>
            <View style={styles.quotaHeaderRow}>
              <Text style={styles.quotaLabel}>
                ⏱ Odak Kotası: {score.totalFocusMin} / {focusQuotaMin} dk
                {score.deepWorkBonusMin > 0
                  ? ` (+${score.deepWorkBonusMin} dk Akış)`
                  : ''}
              </Text>
              <Text
                style={[
                  styles.quotaPctText,
                  quotaPct >= 100 && { color: colors.emerald },
                ]}>
                {quotaPct >= 100 ? 'Kota Doldu ✓' : `%${quotaPct}`}
              </Text>
            </View>
            <View style={styles.quotaTrack}>
              <View
                style={[
                  styles.quotaFill,
                  {
                    width: `${quotaPct}%`,
                    backgroundColor: quotaPct >= 100 ? colors.emerald : colors.indigo,
                  },
                ]}
              />
            </View>
          </View>

          <View style={styles.miniStatsRow}>
            <Text style={styles.miniStat}>
              <Text style={{ color: colors.emerald, fontWeight: '700' }}>
                {score.completed}
              </Text>{' '}
              tam
            </Text>
            <Text style={styles.miniDot}>·</Text>
            <Text style={styles.miniStat}>
              <Text style={{ color: colors.amber, fontWeight: '700' }}>
                {score.partial}
              </Text>{' '}
              kısmen
            </Text>
            <Text style={styles.miniDot}>·</Text>
            <Text style={styles.miniStat}>
              <Text style={{ color: colors.coral, fontWeight: '700' }}>
                {score.failed}
              </Text>{' '}
              aksayan
            </Text>
            <Text style={styles.miniDot}>·</Text>
            <Text style={styles.miniStat}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>
                {score.pending}
              </Text>{' '}
              kalan
            </Text>
          </View>
        </View>

        {/* Zero-Typing Quick-Add Bar + Horizontal Micro-Chips */}
        {!isDayClosed && (
          <View style={styles.quickAddCard}>
            <View style={styles.quickInputRow}>
              <Ionicons name="flash-outline" size={18} color={colors.indigo} />
              <TextInput
                value={quickInput}
                onChangeText={setQuickInput}
                placeholder='Hızlı ekle: "Yarın 14:00 Siber Vatan 50dk"...'
                placeholderTextColor={colors.textMuted}
                style={styles.quickInput}
                returnKeyType="done"
                onSubmitEditing={handleQuickAddSubmit}
              />
              {quickInput.trim().length > 0 ? (
                <Pressable onPress={handleQuickAddSubmit} style={styles.quickSendBtn}>
                  <Ionicons name="add" size={20} color={colors.white} />
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    setEditingTask(null);
                    setAddModalVisible(true);
                  }}
                  style={styles.quickDetailBtn}
                  accessibilityLabel="Detaylı görev ekle">
                  <Ionicons name="options-outline" size={17} color={colors.textSecondary} />
                </Pressable>
              )}
            </View>

            {/* Real-time NLP Parse Preview Pills */}
            {parsedPreview && (
              <View style={styles.parsePreviewRow}>
                {parsedPreview.dateTag && (
                  <View style={styles.parsePill}>
                    <Text style={styles.parsePillText}>📅 {parsedPreview.dateTag}</Text>
                  </View>
                )}
                <View style={styles.parsePill}>
                  <Text style={styles.parsePillText}>
                    ⏰ {TIME_SLOT_META[parsedPreview.time_slot].label}
                    {parsedPreview.time_label ? ` ${parsedPreview.time_label}` : ''}
                  </Text>
                </View>
                <View style={styles.parsePill}>
                  <Text style={styles.parsePillText}>
                    ⏱ {parsedPreview.duration_min} dk
                  </Text>
                </View>
                <View style={styles.parsePill}>
                  <Text style={styles.parsePillText}>
                    {ENERGY_META[parsedPreview.energy_level].emoji}{' '}
                    {ENERGY_META[parsedPreview.energy_level].short}
                  </Text>
                </View>
              </View>
            )}

            {/* 1-Tap Horizontal Micro-Templates */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.microChipsScroll}>
              {quickChips.map((chip) => (
                <Pressable
                  key={chip.title}
                  onPress={() => handleTapQuickChip(chip)}
                  style={({ pressed }) => [
                    styles.microChip,
                    pressed && { opacity: 0.72, transform: [{ scale: 0.97 }] },
                  ]}>
                  <Ionicons name="add" size={13} color={colors.indigo} />
                  <Text style={styles.microChipText}>{chip.title}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Weekly Streak Freeze Rescue Banner */}
        {isToday && freezeStatus?.canFreezeYesterday && streak.best > 0 && (
          <Pressable
            onPress={handleUseYesterdayFreeze}
            style={({ pressed }) => [styles.freezeBanner, pressed && { opacity: 0.85 }]}>
            <Text style={styles.freezeEmoji}>🧊</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.freezeTitle}>Zincir Dondurma Hakkın Hazır</Text>
              <Text style={styles.freezeSub}>
                Dün %70 altına düştün — haftalık 1 dondurma hakkınla serini kurtar.
              </Text>
            </View>
            <View style={styles.freezeBtn}>
              <Text style={styles.freezeBtnText}>Dondur</Text>
            </View>
          </Pressable>
        )}

        {/* Smart Weekday Template Suggestion Banner */}
        {!isDayClosed && suggestedTemplates.length > 0 && (
          <View style={styles.suggestCard}>
            <View style={styles.suggestTop}>
              <Ionicons name="sparkles" size={15} color={colors.emerald} />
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
                <View style={[styles.suggestBtn, { backgroundColor: `${tpl.color}26` }]}>
                  <Text style={[styles.suggestBtnText, { color: tpl.color }]}>Yükle</Text>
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

        {/* Energy Filter Bar ("Yorgunum / Düşük Efor") */}
        {tasks.length > 0 && (
          <View style={styles.filterRow}>
            <Pressable
              onPress={() => setEnergyFilter('all')}
              style={[
                styles.filterPill,
                energyFilter === 'all' && styles.filterPillActive,
              ]}>
              <Text
                style={[
                  styles.filterPillText,
                  energyFilter === 'all' && styles.filterPillTextActive,
                ]}>
                Tümü ({tasks.length})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setEnergyFilter(energyFilter === 'low' ? 'all' : 'low')}
              style={[
                styles.filterPill,
                energyFilter === 'low' && {
                  backgroundColor: colors.emeraldSoft,
                  borderColor: colors.emeraldBorder,
                },
              ]}>
              <Text
                style={[
                  styles.filterPillText,
                  energyFilter === 'low' && { color: colors.emerald, fontWeight: '800' },
                ]}>
                🌿 Yorgunum (Düşük Efor)
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setEnergyFilter(energyFilter === 'high' ? 'all' : 'high')}
              style={[
                styles.filterPill,
                energyFilter === 'high' && {
                  backgroundColor: colors.amberSoft,
                  borderColor: colors.amberBorder,
                },
              ]}>
              <Text
                style={[
                  styles.filterPillText,
                  energyFilter === 'high' && { color: colors.amber, fontWeight: '800' },
                ]}>
                ⚡ Yüksek
              </Text>
            </Pressable>
          </View>
        )}

        {/* Task List or Empty State */}
        {tasks.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="sparkles-outline" size={26} color={colors.indigo} />
            </View>
            <Text style={styles.emptyTitle}>Bu gün henüz boş</Text>
            <Text style={styles.emptySubtitle}>
              Yukarıdaki mikro haplara dokun, tek satırda yaz ya da aşağıdan hazır bir
              rutin aktar.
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
                      pressed && { backgroundColor: colors.surfacePressed },
                    ]}>
                    <View style={[styles.tplColorDot, { backgroundColor: tpl.color }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.quickTplName}>{tpl.name}</Text>
                      <Text style={styles.quickTplCount}>{tpl.items.length} görev</Text>
                    </View>
                    <View style={styles.quickTplAction}>
                      <Text style={styles.quickTplActionText}>Aktar</Text>
                      <Ionicons name="arrow-forward" size={14} color={colors.indigo} />
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ) : (
          <View style={styles.taskList}>
            {!isDayClosed && score.pending > 0 && (
              <Text style={styles.swipeHintText}>
                İpucu: Kartı sağa kaydır → Yaptım · Sola kaydır → Sebep seç
              </Text>
            )}

            {filteredTasks.length === 0 ? (
              <View style={styles.emptyFilterBox}>
                <Text style={styles.emptyFilterText}>
                  Bu efor filtresinde görev yok.
                </Text>
                <Pressable onPress={() => setEnergyFilter('all')}>
                  <Text style={styles.emptyFilterReset}>Tümünü Göster</Text>
                </Pressable>
              </View>
            ) : (
              filteredTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  isDayClosed={isDayClosed}
                  onComplete={handleComplete}
                  onPartial={handleOpenPartial}
                  onFail={handleOpenFail}
                  onPostpone={handlePostpone}
                  onFocus={(t) => setFocusTask(t)}
                  onReset={handleReset}
                  onEdit={(t) => {
                    setEditingTask(t);
                    setAddModalVisible(true);
                  }}
                  onDelete={handleDelete}
                />
              ))
            )}

            {!isDayClosed && (
              <Pressable
                onPress={() => setCloseDayVisible(true)}
                style={({ pressed }) => [
                  styles.endDayBanner,
                  pressed && { opacity: 0.85 },
                ]}>
                <View style={styles.endDayIcon}>
                  <Ionicons name="lock-closed-outline" size={20} color={colors.violet} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.endDayTitle}>Günü Kapat & Mühürle</Text>
                  <Text style={styles.endDaySub}>
                    {score.pending > 0
                      ? `Bekleyen ${score.pending} görev var — bitirdiğinde günü mühürle.`
                      : 'Tüm görevler işaretlendi! 10 saniyede günün muhasebesini yap.'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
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
          accessibilityLabel="Detaylı görev ekle">
          <Ionicons name="add" size={28} color={colors.white} />
        </Pressable>
      )}

      <AddTaskModal
        visible={addModalVisible}
        heading={editingTask ? 'Görevi Düzenle' : 'Detaylı Görev Ekle'}
        submitLabel={editingTask ? 'Değişiklikleri Kaydet' : 'Görevi Ekle'}
        initialTitle={editingTask?.title ?? ''}
        initialSlot={editingTask?.time_slot ?? 'aksam'}
        initialTimeLabel={editingTask?.time_label ?? ''}
        initialDuration={editingTask?.duration_min ?? 30}
        initialEnergy={editingTask?.energy_level ?? 'normal'}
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

      <ZenFocusModal
        visible={focusTask !== null}
        task={focusTask}
        onClose={() => setFocusTask(null)}
        onSessionSaved={async (msg) => {
          showToast(msg);
          await loadData(selectedDate);
        }}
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
    headerBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: Spacing.lg,
      paddingTop: Spacing.sm,
      paddingBottom: Spacing.md,
      gap: 8,
    },
    dateNav: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      flex: 1,
    },
    navIconBtn: {
      width: 34,
      height: 34,
      borderRadius: Radius.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dateTitleWrap: {
      flex: 1,
    },
    dateTitle: {
      color: colors.text,
      fontSize: 19,
      fontWeight: '800',
    },
    dateSubtitle: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '500',
      marginTop: 1,
    },
    headerBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    xpHeaderBadge: {
      backgroundColor: colors.violetSoft,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: Radius.pill,
    },
    xpHeaderText: {
      color: colors.violet,
      fontSize: 12,
      fontWeight: '800',
    },
    streakBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.amberBorder,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: Radius.pill,
    },
    streakFire: {
      fontSize: 13,
    },
    streakText: {
      color: colors.amber,
      fontSize: 13,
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
      backgroundColor: colors.indigoSoft,
      borderWidth: 1,
      borderColor: colors.indigoBorder,
    },
    backToTodayText: {
      color: colors.indigo,
      fontSize: 12,
      fontWeight: '700',
    },
    scrollContent: {
      paddingHorizontal: Spacing.lg,
      paddingBottom: 110,
      gap: 12,
    },
    summaryCard: {
      backgroundColor: colors.surface,
      borderRadius: Radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: Spacing.lg,
      gap: 11,
    },
    summaryTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
    },
    summaryKicker: {
      color: colors.textMuted,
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
      fontSize: 33,
      fontWeight: '900',
      letterSpacing: -1,
      fontVariant: ['tabular-nums'],
    },
    targetHitPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.emeraldSoft,
      borderWidth: 1,
      borderColor: colors.emeraldBorder,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: Radius.pill,
    },
    targetHitText: {
      color: colors.emerald,
      fontSize: 11,
      fontWeight: '700',
    },
    closeDayChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.violetSoft,
      borderWidth: 1,
      borderColor: 'rgba(139, 92, 246, 0.35)',
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: Radius.pill,
    },
    closeDayChipText: {
      color: colors.violet,
      fontSize: 12,
      fontWeight: '700',
    },
    sealedPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.violetSoft,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: Radius.pill,
    },
    sealedPillText: {
      color: colors.violet,
      fontSize: 12,
      fontWeight: '700',
    },
    progressTrack: {
      height: 9,
      borderRadius: Radius.pill,
      backgroundColor: colors.bg,
      overflow: 'hidden',
      flexDirection: 'row',
      position: 'relative',
    },
    progressFillEmerald: {
      backgroundColor: colors.emerald,
      height: '100%',
    },
    progressFillAmber: {
      backgroundColor: colors.amber,
      height: '100%',
    },
    targetLine: {
      position: 'absolute',
      left: '70%',
      top: 0,
      bottom: 0,
      width: 2,
      backgroundColor: colors.mode === 'obsidian' ? 'rgba(255,255,255,0.45)' : 'rgba(30,41,59,0.3)',
    },
    quotaStrip: {
      gap: 5,
    },
    quotaHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    quotaLabel: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    quotaPctText: {
      color: colors.indigo,
      fontSize: 11,
      fontWeight: '800',
    },
    quotaTrack: {
      height: 5,
      borderRadius: Radius.pill,
      backgroundColor: colors.bg,
      overflow: 'hidden',
    },
    quotaFill: {
      height: '100%',
      borderRadius: Radius.pill,
    },
    miniStatsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    miniStat: {
      color: colors.textSecondary,
      fontSize: 12,
    },
    miniDot: {
      color: colors.textMuted,
    },
    quickAddCard: {
      backgroundColor: colors.surface,
      borderRadius: Radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      gap: 10,
    },
    quickInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      borderRadius: Radius.md,
      paddingLeft: 11,
      paddingRight: 6,
      paddingVertical: 6,
    },
    quickInput: {
      flex: 1,
      color: colors.text,
      fontSize: 14,
      paddingVertical: 5,
    },
    quickSendBtn: {
      width: 34,
      height: 34,
      borderRadius: Radius.sm,
      backgroundColor: colors.indigo,
      alignItems: 'center',
      justifyContent: 'center',
    },
    quickDetailBtn: {
      width: 34,
      height: 34,
      borderRadius: Radius.sm,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    parsePreviewRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    parsePill: {
      backgroundColor: colors.indigoSoft,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: Radius.pill,
    },
    parsePillText: {
      color: colors.indigo,
      fontSize: 11,
      fontWeight: '700',
    },
    microChipsScroll: {
      gap: 7,
      paddingRight: 6,
    },
    microChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: Radius.pill,
    },
    microChipText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '600',
    },
    freezeBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.cyanSoft,
      borderWidth: 1,
      borderColor: colors.cyanBorder,
      borderRadius: Radius.lg,
      padding: 12,
    },
    freezeEmoji: {
      fontSize: 22,
    },
    freezeTitle: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '800',
    },
    freezeSub: {
      color: colors.textSecondary,
      fontSize: 11,
      marginTop: 1,
    },
    freezeBtn: {
      backgroundColor: colors.cyan,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: Radius.md,
    },
    freezeBtnText: {
      color: colors.white,
      fontSize: 12,
      fontWeight: '800',
    },
    suggestCard: {
      backgroundColor: colors.emeraldSoft,
      borderWidth: 1,
      borderColor: colors.emeraldBorder,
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
      color: colors.emerald,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.7,
    },
    suggestRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 11,
    },
    suggestName: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
    },
    suggestCount: {
      color: colors.textSecondary,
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
      backgroundColor: colors.violetSoft,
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
      color: colors.text,
      fontSize: 15,
      fontWeight: '700',
    },
    sealedNote: {
      color: colors.textSecondary,
      fontSize: 13,
      fontStyle: 'italic',
      marginTop: 4,
      lineHeight: 19,
    },
    sealedNoteMuted: {
      color: colors.textMuted,
      fontSize: 12,
      marginTop: 3,
    },
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    filterPill: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: Radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterPillActive: {
      backgroundColor: colors.indigoSoft,
      borderColor: colors.indigoBorder,
    },
    filterPillText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '600',
    },
    filterPillTextActive: {
      color: colors.indigo,
      fontWeight: '800',
    },
    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: Radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: Spacing.xl,
      alignItems: 'center',
      gap: 10,
    },
    emptyIconCircle: {
      width: 54,
      height: 54,
      borderRadius: Radius.pill,
      backgroundColor: colors.indigoSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    emptyTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '700',
    },
    emptySubtitle: {
      color: colors.textSecondary,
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
      color: colors.textMuted,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.8,
    },
    quickTplRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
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
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
    },
    quickTplCount: {
      color: colors.textMuted,
      fontSize: 12,
      marginTop: 1,
    },
    quickTplAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    quickTplActionText: {
      color: colors.indigo,
      fontSize: 13,
      fontWeight: '700',
    },
    taskList: {
      gap: 10,
    },
    swipeHintText: {
      color: colors.textMuted,
      fontSize: 11,
      textAlign: 'center',
      marginBottom: 2,
    },
    emptyFilterBox: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.lg,
      padding: Spacing.xl,
      alignItems: 'center',
      gap: 8,
    },
    emptyFilterText: {
      color: colors.textSecondary,
      fontSize: 13,
    },
    emptyFilterReset: {
      color: colors.indigo,
      fontSize: 13,
      fontWeight: '700',
    },
    endDayBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.surface,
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
      backgroundColor: colors.violetSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    endDayTitle: {
      color: colors.text,
      fontSize: 15,
      fontWeight: '700',
    },
    endDaySub: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 2,
      lineHeight: 17,
    },
    toast: {
      position: 'absolute',
      bottom: 88,
      alignSelf: 'center',
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: Radius.pill,
      maxWidth: '90%',
    },
    toastText: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
      textAlign: 'center',
    },
    fab: {
      position: 'absolute',
      right: 20,
      bottom: 20,
      width: 56,
      height: 56,
      borderRadius: Radius.pill,
      backgroundColor: colors.indigo,
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 6,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.32,
      shadowRadius: 8,
    },
    fabPressed: {
      transform: [{ scale: 0.94 }],
      opacity: 0.9,
    },
  });
