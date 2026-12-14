import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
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
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (visible && task) {
      const base = (task.duration_min || 30) * 60;
      setRemainingSec(base);
      setElapsedSec(0);
      setExtraMinAdded(0);
      setRunning(true);
      setReachedZero(false);
      setRebalanceOffer(null);
    }
  }, [visible, task]);

  useEffect(() => {
    if (!visible || !running || rebalanceOffer) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    intervalRef.current = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setReachedZero(true);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => {}
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [visible, running, rebalanceOffer]);

  if (!task) return null;

  const handleExtendFlow = (minutes = 20) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setExtraMinAdded((prev) => prev + minutes);
    setRemainingSec((prev) => prev + minutes * 60);
    setReachedZero(false);
    setRunning(true);
  };

  const handleFinishSession = async () => {
    setRunning(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

    // Compute actual focused minutes (if user finishes early, count elapsed or min 1m; if timer completed, at least planned+extra)
    const elapsedMin = Math.max(1, Math.round(elapsedSec / 60));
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
      onRequestClose={onClose}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={styles.zenRoot}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <View style={styles.zenPill}>
            <View style={styles.zenDot} />
            <Text style={styles.zenPillText}>ZEN ODAK MODU</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={12} style={styles.exitBtn}>
            <Ionicons name="close" size={22} color="#8E96A5" />
          </Pressable>
        </View>

        {rebalanceOffer ? (
          /* Guilt-Free Deep Work Rebalancing Offer */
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
              <Text style={styles.offerPrimaryText}>
                Evet, Cezasız Yarına Kaydır
              </Text>
            </Pressable>

            <Pressable onPress={handleDeclineRebalance} style={styles.offerGhostBtn}>
              <Text style={styles.offerGhostText}>Hayır, Bugün Listemde Kalsın</Text>
            </Pressable>
          </View>
        ) : (
          /* Main Pure-Black Zen Countdown */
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

            {/* Thin Minimal Progress Bar */}
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
            </View>

            <Text style={styles.subInfo}>
              {reachedZero
                ? 'Planlanan süre doldu! İşin bitti mi yoksa akışta devam mı?'
                : `Plan: ${plannedMin} dk · Geçen: ${Math.floor(elapsedSec / 60)} dk`}
            </Text>

            {/* Primary Controls */}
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
                  <Pressable
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                        () => {}
                      );
                      setRunning((r) => !r);
                    }}
                    style={styles.controlSecondary}>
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
    backgroundColor: ObsidianPalette.indigo,
  },
  zenPillText: {
    color: '#A5B4FC',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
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
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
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
