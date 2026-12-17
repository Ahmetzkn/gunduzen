import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  Modal,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ObsidianPalette, Radius, Spacing } from '@/constants/theme';
import {
  completeTaskFocusSession,
  postponeTaskToTomorrow,
} from '@/db/repository';
import {
  cancelScheduledNotification,
  scheduleFocusEndNotification,
} from '@/services/notifications';
import { Task } from '@/types/models';

interface ZenFocusModalProps {
  visible: boolean;
  task: Task | null;
  onClose: () => void;
  onSessionSaved: (message: string) => Promise<void>;
}

interface RebalanceOffer {
  xpEarned: number;
  focusedMin: number;
  deepWorkBonus: number;
  totalFocusedToday: number;
  quotaMinutes: number;
  suggestedTask: Task;
}

function formatClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ZenFocusModal({
  visible,
  task,
  onClose,
  onSessionSaved,
}: ZenFocusModalProps) {
  const plannedMin = task?.duration_min || 30;
  const [remainingSec, setRemainingSec] = useState(plannedMin * 60);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [extraMinAdded, setExtraMinAdded] = useState(0);
  const [running, setRunning] = useState(true);
  const [reachedZero, setReachedZero] = useState(false);
  const [rebalanceOffer, setRebalanceOffer] = useState<RebalanceOffer | null>(null);

  // Wall-clock refs so screen lock / backgrounding NEVER loses real time
  const endTimeMsRef = useRef<number | null>(null);
  const runStartMsRef = useRef<number | null>(null);
  const accumulatedElapsedMsRef = useRef<number>(0);
  const scheduledNotifIdRef = useRef<string | null>(null);

  const clearFocusNotif = useCallback(() => {
    const id = scheduledNotifIdRef.current;
    scheduledNotifIdRef.current = null;
    if (id) {
      cancelScheduledNotification(id).catch(() => {});
    }
  }, []);

  const scheduleNotifForRemaining = useCallback(
    async (taskTitle: string, seconds: number) => {
      clearFocusNotif();
      const id = await scheduleFocusEndNotification(taskTitle, seconds);
      scheduledNotifIdRef.current = id;
    },
    [clearFocusNotif]
  );

  // Initialize fresh session when modal opens
  useEffect(() => {
    if (visible && task) {
      const baseSec = (task.duration_min || 30) * 60;
      const now = Date.now();
      setRemainingSec(baseSec);
      setElapsedSec(0);
      setExtraMinAdded(0);
      setRunning(true);
      setReachedZero(false);
      setRebalanceOffer(null);

      accumulatedElapsedMsRef.current = 0;
      runStartMsRef.current = now;
      endTimeMsRef.current = now + baseSec * 1000;
      scheduleNotifForRemaining(task.title, baseSec);
    } else {
      clearFocusNotif();
      endTimeMsRef.current = null;
      runStartMsRef.current = null;
    }

    return () => {
      clearFocusNotif();
    };
  }, [visible, task, scheduleNotifForRemaining, clearFocusNotif]);

  const syncFromWallClock = useCallback(() => {
    if (!running || rebalanceOffer || !endTimeMsRef.current || !runStartMsRef.current) {
      return;
    }
    const now = Date.now();
    const msLeft = endTimeMsRef.current - now;
    const totalElapsedMs = accumulatedElapsedMsRef.current + (now - runStartMsRef.current);
    setElapsedSec(Math.max(0, Math.floor(totalElapsedMs / 1000)));

    if (msLeft <= 0) {
      accumulatedElapsedMsRef.current = totalElapsedMs;
      runStartMsRef.current = null;
      endTimeMsRef.current = null;
      setRemainingSec(0);
      setRunning(false);
      setReachedZero(true);
      clearFocusNotif();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      setRemainingSec(Math.ceil(msLeft / 1000));
    }
  }, [running, rebalanceOffer, clearFocusNotif]);

  // Tick every 500ms from wall clock (accurate even after JS throttling)
  useEffect(() => {
    if (!visible || !running || rebalanceOffer) return;
    const timer = setInterval(syncFromWallClock, 500);
    return () => clearInterval(timer);
  }, [visible, running, rebalanceOffer, syncFromWallClock]);

  // Recalculate instantly when returning from lock screen / another app
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        syncFromWallClock();
      }
    });
    return () => sub.remove();
  }, [visible, syncFromWallClock]);

  if (!task) return null;

  const handleTogglePause = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (running) {
      // Pause: bank elapsed ms and cancel pending finish alert
      const now = Date.now();
      if (runStartMsRef.current) {
        accumulatedElapsedMsRef.current += now - runStartMsRef.current;
      }
      if (endTimeMsRef.current) {
        const leftSec = Math.max(0, Math.ceil((endTimeMsRef.current - now) / 1000));
        setRemainingSec(leftSec);
      }
      runStartMsRef.current = null;
      endTimeMsRef.current = null;
      setRunning(false);
      clearFocusNotif();
    } else {
      // Resume from current remainingSec
      const now = Date.now();
      const resumeSec = Math.max(1, remainingSec);
      runStartMsRef.current = now;
      endTimeMsRef.current = now + resumeSec * 1000;
      setReachedZero(false);
      setRunning(true);
      scheduleNotifForRemaining(task.title, resumeSec);
    }
  };

  const handleExtendFlow = (minutes = 20) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const now = Date.now();
    const addedSec = minutes * 60;
    const nextRemainingSec = (endTimeMsRef.current
      ? Math.max(0, Math.ceil((endTimeMsRef.current - now) / 1000))
      : remainingSec) + addedSec;

    if (!runStartMsRef.current) {
      runStartMsRef.current = now;
    }
    endTimeMsRef.current = now + nextRemainingSec * 1000;
    setExtraMinAdded((prev) => prev + minutes);
    setRemainingSec(nextRemainingSec);
    setReachedZero(false);
    setRunning(true);
    scheduleNotifForRemaining(task.title, nextRemainingSec);
  };

  const handleExit = () => {
    clearFocusNotif();
    onClose();
  };

  const handleFinishSession = async () => {
    clearFocusNotif();
    setRunning(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

    const now = Date.now();
    const totalElapsedMs =
      accumulatedElapsedMsRef.current +
      (runStartMsRef.current ? now - runStartMsRef.current : 0);
    const elapsedMin = Math.max(1, Math.round(totalElapsedMs / 60000));
    const focusedMin = reachedZero
      ? Math.max(elapsedMin, plannedMin + extraMinAdded)
      : elapsedMin;
    const deepWorkBonus = Math.max(extraMinAdded, Math.max(0, focusedMin - plannedMin));

    const result = await completeTaskFocusSession(task.id, focusedMin, deepWorkBonus);

    if (result.suggestedDeferTask && (deepWorkBonus > 0 || result.quotaExceeded)) {
      setRebalanceOffer({
        xpEarned: result.xpEarned,
        focusedMin,
        deepWorkBonus,
        totalFocusedToday: result.totalFocusedToday,
        quotaMinutes: result.quotaMinutes,
        suggestedTask: result.suggestedDeferTask,
      });
      return;
    }

    const msg =
      deepWorkBonus > 0
        ? `Derin Odak! ${focusedMin} dk (+${deepWorkBonus} dk Akış · +${result.xpEarned} XP)`
        : `Odak tamamlandı! ${focusedMin} dk · +${result.xpEarned} XP`;
    await onSessionSaved(msg);
    onClose();
  };

  const handleAcceptRebalance = async () => {
    if (!rebalanceOffer) return;
    await postponeTaskToTomorrow(rebalanceOffer.suggestedTask.id, true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await onSessionSaved(
      `Derin odak kaydedildi (+${rebalanceOffer.xpEarned} XP) · "${rebalanceOffer.suggestedTask.title}" cezasız yarına kaydırıldı`
    );
    onClose();
  };

  const handleDeclineRebalance = async () => {
    if (!rebalanceOffer) return;
    await onSessionSaved(
      `Harika odak! ${rebalanceOffer.focusedMin} dk (+${rebalanceOffer.xpEarned} XP)`
    );
    onClose();
  };

  const totalPlannedSec = (plannedMin + extraMinAdded) * 60;
  const progressPct =
    totalPlannedSec > 0
      ? Math.min(100, Math.round(((totalPlannedSec - remainingSec) / totalPlannedSec) * 100))
      : 0;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={handleExit}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={styles.zenRoot}>
        <View style={styles.topBar}>
          <View style={styles.zenPill}>
            <View style={styles.zenDot} />
            <Text style={styles.zenPillText}>ZEN ODAK · ARKA PLAN AKTİF</Text>
          </View>
          <Pressable onPress={handleExit} hitSlop={12} style={styles.exitBtn}>
            <Ionicons name="close" size={22} color="#8E96A5" />
          </Pressable>
        </View>

        {rebalanceOffer ? (
          <View style={styles.rebalanceWrap}>
            <View style={styles.rebalanceIcon}>
              <Ionicons name="sparkles" size={32} color={ObsidianPalette.indigo} />
            </View>
            <Text style={styles.rebalanceKicker}>DERİN ODAK & AKILLI DENGELEME</Text>
            <Text style={styles.rebalanceTitle}>Harika bir odak çıkardın!</Text>
            <Text style={styles.rebalanceDesc}>
              Bugün toplam{' '}
              <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>
                {rebalanceOffer.totalFocusedToday} / {rebalanceOffer.quotaMinutes} dk
              </Text>{' '}
              odaklandın
              {rebalanceOffer.deepWorkBonus > 0
                ? ` (+${rebalanceOffer.deepWorkBonus} dk Derin Odak Bonusu)`
                : ''}
              .
            </Text>

            <View style={styles.offerCard}>
              <Text style={styles.offerPrompt}>
                Geri kalma stresi yaşama — sıradaki şu görevi erteleme cezası olmadan
                yarına kaydırmamı ister misin?
              </Text>
              <Text style={styles.offerTaskTitle}>
                “{rebalanceOffer.suggestedTask.title}”
              </Text>
            </View>

            <Pressable onPress={handleAcceptRebalance} style={styles.offerPrimaryBtn}>
              <Ionicons name="arrow-forward-circle" size={19} color="#FFFFFF" />
              <Text style={styles.offerPrimaryText}>Evet, Cezasız Yarına Kaydır</Text>
            </Pressable>

            <Pressable onPress={handleDeclineRebalance} style={styles.offerGhostBtn}>
              <Text style={styles.offerGhostText}>Hayır, Bugün Listemde Kalsın</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.centerWrap}>
            <Text style={styles.taskTitle} numberOfLines={3}>
              {task.title}
            </Text>

            {extraMinAdded > 0 && (
              <View style={styles.deepWorkPill}>
                <Ionicons name="flame" size={14} color={ObsidianPalette.indigo} />
                <Text style={styles.deepWorkText}>
                  Derin Odak Bonusu: +{extraMinAdded} dk akış
                </Text>
              </View>
            )}

            <Text style={styles.timerDigits}>{formatClock(remainingSec)}</Text>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
            </View>

            <Text style={styles.subInfo}>
              {reachedZero
                ? 'Planlanan süre doldu! İşin bitti mi yoksa akışta devam mı?'
                : `Plan: ${plannedMin} dk · Geçen: ${Math.floor(elapsedSec / 60)} dk · Ekranı kilitlesen de sayar`}
            </Text>

            {reachedZero ? (
              <View style={styles.finishChoices}>
                <Pressable onPress={handleFinishSession} style={styles.doneBigBtn}>
                  <Ionicons name="checkmark-circle" size={20} color="#000000" />
                  <Text style={styles.doneBigText}>Bitirdim (Yaptım ✓)</Text>
                </Pressable>

                <Pressable
                  onPress={() => handleExtendFlow(20)}
                  style={styles.extendBigBtn}>
                  <Ionicons name="flame-outline" size={20} color="#FFFFFF" />
                  <Text style={styles.extendBigText}>Akıştayım, +20 dk Uzat</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.controlsWrap}>
                <View style={styles.controlsRow}>
                  <Pressable onPress={handleTogglePause} style={styles.controlSecondary}>
                    <Ionicons
                      name={running ? 'pause' : 'play'}
                      size={22}
                      color="#FFFFFF"
                    />
                    <Text style={styles.controlSecondaryText}>
                      {running ? 'Duraklat' : 'Devam Et'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => handleExtendFlow(20)}
                    style={styles.controlIndigo}>
                    <Ionicons name="add-circle-outline" size={20} color="#818CF8" />
                    <Text style={styles.controlIndigoText}>+20 dk Akış</Text>
                  </Pressable>
                </View>

                <Pressable onPress={handleFinishSession} style={styles.doneBigBtn}>
                  <Ionicons name="checkmark" size={20} color="#000000" />
                  <Text style={styles.doneBigText}>Tamamladım · Yaptım İşaretle</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  zenRoot: {
    flex: 1,
    backgroundColor: '#000000',
    paddingHorizontal: Spacing.xl,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.md,
  },
  zenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#121318',
    borderWidth: 1,
    borderColor: '#232632',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  zenDot: {
    width: 7,
    height: 7,
    borderRadius: Radius.pill,
    backgroundColor: ObsidianPalette.emerald,
  },
  zenPillText: {
    color: '#A5B4FC',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  exitBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    backgroundColor: '#14151B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 18,
    paddingBottom: 36,
  },
  taskTitle: {
    color: '#F3F5F8',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 30,
    paddingHorizontal: 8,
  },
  deepWorkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(99, 102, 241, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.45)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  deepWorkText: {
    color: '#A5B4FC',
    fontSize: 12,
    fontWeight: '700',
  },
  timerDigits: {
    color: '#FFFFFF',
    fontSize: 78,
    fontWeight: '900',
    letterSpacing: -2,
    fontVariant: ['tabular-nums'],
    marginVertical: 6,
  },
  progressTrack: {
    width: '82%',
    height: 5,
    borderRadius: Radius.pill,
    backgroundColor: '#1B1D26',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: ObsidianPalette.indigo,
    borderRadius: Radius.pill,
  },
  subInfo: {
    color: '#8E96A5',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  controlsWrap: {
    width: '100%',
    gap: 12,
    marginTop: 22,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  controlSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#161820',
    borderWidth: 1,
    borderColor: '#292D3B',
    paddingVertical: 15,
    borderRadius: Radius.lg,
  },
  controlSecondaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  controlIndigo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.4)',
    paddingVertical: 15,
    borderRadius: Radius.lg,
  },
  controlIndigoText: {
    color: '#A5B4FC',
    fontSize: 14,
    fontWeight: '700',
  },
  finishChoices: {
    width: '100%',
    gap: 12,
    marginTop: 18,
  },
  doneBigBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: ObsidianPalette.emerald,
    paddingVertical: 16,
    borderRadius: Radius.lg,
  },
  doneBigText: {
    color: '#000000',
    fontSize: 15,
    fontWeight: '800',
  },
  extendBigBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: ObsidianPalette.indigo,
    paddingVertical: 16,
    borderRadius: Radius.lg,
  },
  extendBigText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  rebalanceWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    paddingBottom: 24,
  },
  rebalanceIcon: {
    width: 68,
    height: 68,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(99, 102, 241, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rebalanceKicker: {
    color: '#818CF8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  rebalanceTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  rebalanceDesc: {
    color: '#9CA6B8',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  offerCard: {
    width: '100%',
    backgroundColor: '#13151C',
    borderWidth: 1,
    borderColor: '#272A36',
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: 8,
    marginVertical: 6,
  },
  offerPrompt: {
    color: '#9CA6B8',
    fontSize: 13,
    lineHeight: 19,
  },
  offerTaskTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  offerPrimaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: ObsidianPalette.indigo,
    paddingVertical: 15,
    borderRadius: Radius.lg,
  },
  offerPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  offerGhostBtn: {
    paddingVertical: 12,
  },
  offerGhostText: {
    color: '#8E96A5',
    fontSize: 14,
    fontWeight: '600',
  },
});
