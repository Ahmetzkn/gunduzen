import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
  Modal,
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
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import {
  addPinnedChip,
  addReasonTag,
  addTask,
  applyTemplateToDate,
  autoApplyTemplatesIfNeeded,
  closeDay,
  computeDayScore,
  deletePinnedChip,
  deleteTask,
  getCurrentStreak,
  getDailyFocusQuota,
  getDailyLog,
  getPinnedChips,
  getReasonTags,
  getSuggestedTemplatesForDate,
  getTasksForDate,
  getTemplatesWithItems,
  getWeeklyFreezeStatus,
  markTaskCompleted,
  markTaskFailed,
  markTaskPartial,
  moveTaskOrder,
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
  PinnedChip,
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
  const [pinnedChips, setPinnedChips] = useState<PinnedChip[]>([]);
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
  const [chipManagerVisible, setChipManagerVisible] = useState(false);
  const [newChipInput, setNewChipInput] = useState('');
  const chipKeyboardHeight = useKeyboardHeight(chipManagerVisible);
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

  const loadData = useCallback(
    async (date: string, runAutoApply = false) => {
      if (runAutoApply) {
        const autoRes = await autoApplyTemplatesIfNeeded(date);
        if (autoRes.addedCount > 0) {
          showToast(
            `Otomatik yüklendi: ${autoRes.appliedNames.join(', ')} (+${autoRes.addedCount})`
          );
        }
      }

      const [taskList, log, tags, tpls, st, chips, quota, freeze] = await Promise.all([
        getTasksForDate(date),
        getDailyLog(date),
        getReasonTags(),
        getTemplatesWithItems(),
        getCurrentStreak(),
        getPinnedChips(),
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
      setPinnedChips(chips);
      setFocusQuotaMin(quota);
      setFreezeStatus(freeze);
    },
    [showToast]
  );

  useFocusEffect(
    useCallback(() => {
      loadData(selectedDate, true);
    }, [selectedDate, loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData(selectedDate, false);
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

  const handleTapPinnedChip = async (chip: PinnedChip) => {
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

  const handleAddPinnedChip = async () => {
    const raw = newChipInput.trim();
    if (!raw) return;
    const parsed = parseQuickTaskInput(raw, selectedDate);
    await addPinnedChip({
      title: parsed.title,
      duration_min: parsed.duration_min,
      energy_level: parsed.energy_level,
      time_slot: parsed.time_slot,
    });
    setNewChipInput('');
    triggerHaptic('light');
    await loadData(selectedDate);
  };

  const handleDeletePinnedChip = async (id: number) => {
    await deletePinnedChip(id);
    await loadData(selectedDate);
  };

  const handleMoveTask = async (task: Task, dir: 'up' | 'down') => {
    triggerHaptic('light');
    await moveTaskOrder(selectedDate, task.id, dir);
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
      {/* Compact Header & Date Navigator */}
      <View style={styles.headerBar}>
        <View style={styles.dateNav}>
          <Pressable
            onPress={() => setSelectedDate((d) => addDays(d, -1))}
            style={styles.navIconBtn}
            hitSlop={8}>
            <Ionicons name="chevron-back" size={18} color={colors.text} />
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
            <Ionicons name="chevron-forward" size={18} color={colors.text} />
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
        {/* Sleek Compact Score + Focus Quota Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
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
              <View>
                <Text style={styles.miniSummaryLine}>
                  <Text style={{ color: colors.emerald, fontWeight: '700' }}>
                    {score.completed}
                  </Text>{' '}
                  tam ·{' '}
                  <Text style={{ color: colors.amber, fontWeight: '700' }}>
                    {score.partial}
                  </Text>{' '}
                  kısmen ·{' '}
                  <Text style={{ color: colors.coral, fontWeight: '700' }}>
                    {score.failed}
                  </Text>{' '}
                  aksayan
                </Text>
                <Text style={styles.quotaInline}>
                  ⏱ Odak: {score.totalFocusMin}/{focusQuotaMin} dk
                  {score.deepWorkBonusMin > 0
                    ? ` (+${score.deepWorkBonusMin} Akış)`
                    : quotaPct >= 100
                      ? ' ✓'
                      : ''}
                </Text>
              </View>
            </View>

            {isDayClosed ? (
              <Pressable onPress={handleReopenDay} style={styles.sealedPill}>
                <Ionicons name="lock-closed" size={12} color={colors.violet} />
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
                  <Ionicons name="moon-outline" size={13} color={colors.violet} />
                  <Text style={styles.closeDayChipText}>Kapat</Text>
                </Pressable>
              )
            )}
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFillEmerald, { width: `${completedPercent}%` }]} />
            <View style={[styles.progressFillAmber, { width: `${partialPercent}%` }]} />
            <View style={styles.targetLine} />
          </View>
        </View>

        {/* Sleek Zero-Typing Quick-Add Bar + Pinned Micro-Chips */}
        {!isDayClosed && (
          <View style={styles.quickAddCard}>
            <View style={styles.quickInputRow}>
              <Ionicons name="flash-outline" size={17} color={colors.indigo} />
              <TextInput
                value={quickInput}
                onChangeText={setQuickInput}
                placeholder='Hızlı ekle: "Yarın 14:00 Siber Vatan 50dk"'
                placeholderTextColor={colors.textMuted}
                style={styles.quickInput}
                returnKeyType="done"
                onSubmitEditing={handleQuickAddSubmit}
              />
              {quickInput.trim().length > 0 ? (
                <Pressable onPress={handleQuickAddSubmit} style={styles.quickSendBtn}>
                  <Ionicons name="add" size={19} color={colors.white} />
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    setEditingTask(null);
                    setAddModalVisible(true);
                  }}
                  style={styles.quickDetailBtn}
                  accessibilityLabel="Detaylı görev ekle">
                  <Ionicons name="add" size={18} color={colors.text} />
                </Pressable>
              )}
            </View>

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
                  <Text style={styles.parsePillText}>⏱ {parsedPreview.duration_min}dk</Text>
                </View>
                <View style={styles.parsePill}>
                  <Text style={styles.parsePillText}>
                    {ENERGY_META[parsedPreview.energy_level].emoji}{' '}
                    {ENERGY_META[parsedPreview.energy_level].short}
                  </Text>
                </View>
              </View>
            )}

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.microChipsScroll}>
              {pinnedChips.map((chip) => (
                <Pressable
                  key={chip.id}
                  onPress={() => handleTapPinnedChip(chip)}
                  style={({ pressed }) => [
                    styles.microChip,
                    pressed && { opacity: 0.72, transform: [{ scale: 0.97 }] },
                  ]}>
                  <Ionicons name="add" size={12} color={colors.indigo} />
                  <Text style={styles.microChipText}>{chip.title}</Text>
                </Pressable>
              ))}

              <Pressable
                onPress={() => setChipManagerVisible(true)}
                style={styles.microChipEdit}>
                <Ionicons name="settings-outline" size={12} color={colors.textSecondary} />
                <Text style={styles.microChipEditText}>Düzenle</Text>
              </Pressable>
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
              <Ionicons name="sparkles" size={14} color={colors.emerald} />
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

        {/* Energy Filter Bar */}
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
                🌿 Yorgunum (Düşük)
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
              <Ionicons name="sparkles-outline" size={24} color={colors.indigo} />
            </View>
            <Text style={styles.emptyTitle}>Bu gün henüz boş</Text>
            <Text style={styles.emptySubtitle}>
              Yukarıdaki sabit haplara dokun, tek satırda yaz ya da aşağıdan bir rutin aktar.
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
              filteredTasks.map((task, idx) => {
                const canReorder = energyFilter === 'all' && !isDayClosed;
                return (
                  <TaskCard
                    key={task.id}
                    task={task}
                    isDayClosed={isDayClosed}
                    canMoveUp={canReorder && idx > 0}
                    canMoveDown={canReorder && idx < filteredTasks.length - 1}
                    onMoveUp={(t) => handleMoveTask(t, 'up')}
                    onMoveDown={(t) => handleMoveTask(t, 'down')}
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
                );
              })
            )}

            {!isDayClosed && (
              <Pressable
                onPress={() => setCloseDayVisible(true)}
                style={({ pressed }) => [
                  styles.endDayBanner,
                  pressed && { opacity: 0.85 },
                ]}>
                <View style={styles.endDayIcon}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.violet} />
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

      {/* Pinned Micro-Chips Manager Modal */}
      <Modal
        visible={chipManagerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setChipManagerVisible(false)}>
        <View style={[styles.backdrop, { paddingBottom: chipKeyboardHeight }]}>
          <Pressable
            style={styles.dismissArea}
            onPress={() => {
              Keyboard.dismiss();
              setChipManagerVisible(false);
            }}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Sabit Mikro Haplar</Text>
                <Text style={styles.sheetSub}>
                  Bugün ekranında tek dokunuşla eklemek istediğin favori görevlerini yönet.
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setChipManagerVisible(false);
                }}
                style={styles.closeBtn}>
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.newChipRow}>
              <TextInput
                value={newChipInput}
                onChangeText={setNewChipInput}
                placeholder='Örn: "45dk Algoritma" veya "Su İç 5dk"'
                placeholderTextColor={colors.textMuted}
                style={styles.chipInput}
                onSubmitEditing={handleAddPinnedChip}
              />
              <Pressable
                onPress={handleAddPinnedChip}
                disabled={!newChipInput.trim()}
                style={[styles.chipAddBtn, !newChipInput.trim() && { opacity: 0.4 }]}>
                <Text style={styles.chipAddBtnText}>Ekle</Text>
              </Pressable>
            </View>

            <ScrollView
              style={{ maxHeight: 220 }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 8, paddingTop: 10 }}>
              {pinnedChips.map((chip) => (
                <View key={chip.id} style={styles.chipManageRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chipManageTitle}>{chip.title}</Text>
                    <Text style={styles.chipManageMeta}>
                      ⏱ {chip.duration_min} dk · {ENERGY_META[chip.energy_level].emoji}{' '}
                      {ENERGY_META[chip.energy_level].short}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => handleDeletePinnedChip(chip.id)}
                    hitSlop={8}
                    style={{ padding: 6 }}>
                    <Ionicons name="trash-outline" size={16} color={colors.coral} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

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
      paddingTop: 6,
      paddingBottom: 10,
      gap: 8,
    },
    dateNav: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    navIconBtn: {
      width: 32,
      height: 32,
      borderRadius: Radius.sm,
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
      fontSize: 18,
      fontWeight: '800',
    },
    dateSubtitle: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '500',
    },
    headerBadges: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    xpHeaderBadge: {
      backgroundColor: colors.violetSoft,
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: Radius.pill,
    },
    xpHeaderText: {
      color: colors.violet,
      fontSize: 11,
      fontWeight: '800',
    },
    streakBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.amberBorder,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: Radius.pill,
    },
    streakFire: {
      fontSize: 12,
    },
    streakText: {
      color: colors.amber,
      fontSize: 12,
      fontWeight: '800',
    },
    backToTodayBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginHorizontal: Spacing.lg,
      marginBottom: 8,
      paddingVertical: 6,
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
      paddingBottom: 32,
      gap: 10,
    },
    summaryCard: {
      backgroundColor: colors.surface,
      borderRadius: Radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      paddingVertical: 11,
      gap: 8,
    },
    summaryTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    rateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      flex: 1,
    },
    rateBig: {
      fontSize: 28,
      fontWeight: '900',
      letterSpacing: -1,
      fontVariant: ['tabular-nums'],
    },
    miniSummaryLine: {
      color: colors.textSecondary,
      fontSize: 11,
    },
    quotaInline: {
      color: colors.indigo,
      fontSize: 11,
      fontWeight: '700',
      marginTop: 1,
    },
    closeDayChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.violetSoft,
      borderWidth: 1,
      borderColor: 'rgba(139, 92, 246, 0.35)',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: Radius.pill,
    },
    closeDayChipText: {
      color: colors.violet,
      fontSize: 11,
      fontWeight: '700',
    },
    sealedPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.violetSoft,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: Radius.pill,
    },
    sealedPillText: {
      color: colors.violet,
      fontSize: 11,
      fontWeight: '700',
    },
    progressTrack: {
      height: 7,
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
      backgroundColor:
        colors.mode === 'obsidian' ? 'rgba(255,255,255,0.42)' : 'rgba(30,41,59,0.28)',
    },
    quickAddCard: {
      backgroundColor: colors.surface,
      borderRadius: Radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      gap: 8,
    },
    quickInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      borderRadius: Radius.md,
      paddingLeft: 10,
      paddingRight: 5,
      paddingVertical: 4,
    },
    quickInput: {
      flex: 1,
      color: colors.text,
      fontSize: 13,
      paddingVertical: 5,
    },
    quickSendBtn: {
      width: 32,
      height: 32,
      borderRadius: Radius.sm,
      backgroundColor: colors.indigo,
      alignItems: 'center',
      justifyContent: 'center',
    },
    quickDetailBtn: {
      width: 32,
      height: 32,
      borderRadius: Radius.sm,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    parsePreviewRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 5,
    },
    parsePill: {
      backgroundColor: colors.indigoSoft,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: Radius.pill,
    },
    parsePillText: {
      color: colors.indigo,
      fontSize: 11,
      fontWeight: '700',
    },
    microChipsScroll: {
      gap: 6,
      paddingRight: 4,
    },
    microChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: Radius.pill,
    },
    microChipText: {
      color: colors.text,
      fontSize: 11,
      fontWeight: '600',
    },
    microChipEdit: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.border,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: Radius.pill,
    },
    microChipEditText: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    freezeBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.cyanSoft,
      borderWidth: 1,
      borderColor: colors.cyanBorder,
      borderRadius: Radius.md,
      padding: 10,
    },
    freezeEmoji: {
      fontSize: 20,
    },
    freezeTitle: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '800',
    },
    freezeSub: {
      color: colors.textSecondary,
      fontSize: 11,
      marginTop: 1,
    },
    freezeBtn: {
      backgroundColor: colors.cyan,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: Radius.sm,
    },
    freezeBtnText: {
      color: colors.white,
      fontSize: 11,
      fontWeight: '800',
    },
    suggestCard: {
      backgroundColor: colors.emeraldSoft,
      borderWidth: 1,
      borderColor: colors.emeraldBorder,
      borderRadius: Radius.lg,
      padding: 10,
      gap: 7,
    },
    suggestTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 3,
    },
    suggestKicker: {
      color: colors.emerald,
      fontSize: 10,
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
      paddingHorizontal: 11,
      paddingVertical: 9,
    },
    suggestName: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '700',
    },
    suggestCount: {
      color: colors.textSecondary,
      fontSize: 11,
    },
    suggestBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: Radius.pill,
    },
    suggestBtnText: {
      fontSize: 11,
      fontWeight: '800',
    },
    sealedCard: {
      backgroundColor: colors.violetSoft,
      borderRadius: Radius.md,
      borderWidth: 1,
      borderColor: 'rgba(139, 92, 246, 0.35)',
      padding: 12,
    },
    sealedCardHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    sealedEmoji: {
      fontSize: 22,
    },
    sealedTitle: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
    },
    sealedNote: {
      color: colors.textSecondary,
      fontSize: 12,
      fontStyle: 'italic',
      marginTop: 3,
    },
    sealedNoteMuted: {
      color: colors.textMuted,
      fontSize: 11,
      marginTop: 2,
    },
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    filterPill: {
      paddingHorizontal: 10,
      paddingVertical: 5,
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
      fontSize: 11,
      fontWeight: '600',
    },
    filterPillTextActive: {
      color: colors.indigo,
      fontWeight: '800',
    },
    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: Radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: Spacing.lg,
      alignItems: 'center',
      gap: 8,
    },
    emptyIconCircle: {
      width: 46,
      height: 46,
      borderRadius: Radius.pill,
      backgroundColor: colors.indigoSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '700',
    },
    emptySubtitle: {
      color: colors.textSecondary,
      fontSize: 12,
      textAlign: 'center',
      lineHeight: 18,
    },
    quickTplWrap: {
      width: '100%',
      gap: 7,
      marginTop: 4,
    },
    quickTplLabel: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.8,
    },
    quickTplRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    tplColorDot: {
      width: 9,
      height: 9,
      borderRadius: Radius.pill,
    },
    quickTplName: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '700',
    },
    quickTplCount: {
      color: colors.textMuted,
      fontSize: 11,
    },
    quickTplAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    quickTplActionText: {
      color: colors.indigo,
      fontSize: 12,
      fontWeight: '700',
    },
    taskList: {
      gap: 8,
    },
    emptyFilterBox: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      padding: Spacing.lg,
      alignItems: 'center',
      gap: 6,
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
      gap: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: 'rgba(139, 92, 246, 0.35)',
      borderRadius: Radius.md,
      padding: 12,
      marginTop: 4,
    },
    endDayIcon: {
      width: 36,
      height: 36,
      borderRadius: Radius.sm,
      backgroundColor: colors.violetSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    endDayTitle: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '700',
    },
    endDaySub: {
      color: colors.textSecondary,
      fontSize: 11,
      marginTop: 1,
    },
    toast: {
      position: 'absolute',
      bottom: 20,
      alignSelf: 'center',
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 16,
      paddingVertical: 9,
      borderRadius: Radius.pill,
      maxWidth: '90%',
    },
    toastText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '600',
      textAlign: 'center',
    },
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
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: Radius.pill,
      backgroundColor: colors.border,
      alignSelf: 'center',
      marginBottom: 14,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      marginBottom: 12,
    },
    sheetTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '800',
    },
    sheetSub: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
    closeBtn: {
      width: 30,
      height: 30,
      borderRadius: Radius.pill,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    newChipRow: {
      flexDirection: 'row',
      gap: 8,
    },
    chipInput: {
      flex: 1,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 13,
    },
    chipAddBtn: {
      backgroundColor: colors.indigo,
      paddingHorizontal: 16,
      justifyContent: 'center',
      borderRadius: Radius.md,
    },
    chipAddBtnText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: '700',
    },
    chipManageRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    chipManageTitle: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
    },
    chipManageMeta: {
      color: colors.textMuted,
      fontSize: 11,
      marginTop: 1,
    },
  });
