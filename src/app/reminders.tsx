import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import * as Updates from 'expo-updates';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { OnboardingModal } from '@/components/OnboardingModal';
import { Radius, Spacing, TAG_COLORS, ThemePalette } from '@/constants/theme';
import { useAppTheme } from '@/context/ThemeContext';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import {
  addReasonTag,
  addReminder,
  completeOnboarding,
  deleteReasonTag,
  deleteReminder,
  exportBackupJson,
  exportTasksCsv,
  getDailyFocusQuota,
  getReasonTags,
  getReminders,
  importBackupJson,
  setDailyFocusQuota,
  updateReminder,
} from '@/db/repository';
import {
  sendTestNotification,
  syncScheduledReminders,
} from '@/services/notifications';
import { OnboardingProfile, ReasonTag, ReminderSetting } from '@/types/models';
import { formatTime } from '@/utils/date';

const QUOTA_PRESETS = [60, 90, 120, 150, 180];
const APP_BUILD_LABEL = 'v2.0.3 (OTA)';

export default function RemindersScreen() {
  const { mode, colors, changeTheme } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [reminders, setReminders] = useState<ReminderSetting[]>([]);
  const [reasonTags, setReasonTags] = useState<ReasonTag[]>([]);
  const [quotaMin, setQuotaMin] = useState<number>(120);
  const [toast, setToast] = useState<string | null>(null);

  const [remModal, setRemModal] = useState(false);
  const [editingRem, setEditingRem] = useState<ReminderSetting | null>(null);
  const [remTitle, setRemTitle] = useState('');
  const [remBody, setRemBody] = useState('');
  const [remHour, setRemHour] = useState(21);
  const [remMinute, setRemMinute] = useState(0);

  const [newTagLabel, setNewTagLabel] = useState('');
  const [newTagColor, setNewTagColor] = useState(TAG_COLORS[0]);

  const [restoreModal, setRestoreModal] = useState(false);
  const [restoreText, setRestoreText] = useState('');
  const [onboardingPreview, setOnboardingPreview] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const keyboardHeight = useKeyboardHeight(remModal || restoreModal);

  const handleCheckOtaUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const check = await Updates.checkForUpdateAsync();
      if (check.isAvailable) {
        showToast('Yeni güncelleme indiriliyor...');
        await Updates.fetchUpdateAsync();
        Alert.alert(
          'Güncelleme Hazır! 🚀',
          'Yeni sürüm indirildi. Şimdi yeniden başlatıp uygulayalım mı?',
          [
            { text: 'Sonra', style: 'cancel' },
            {
              text: 'Yeniden Başlat',
              onPress: () => {
                Updates.reloadAsync().catch(() => {});
              },
            },
          ]
        );
      } else {
        showToast(`Uygulama güncel (${APP_BUILD_LABEL}) ✓`);
      }
    } catch {
      showToast(`Sürüm: ${APP_BUILD_LABEL} (çevrimdışı veya geliştirme modu)`);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const loadAll = useCallback(async () => {
    const [rems, tags, quota] = await Promise.all([
      getReminders(),
      getReasonTags(),
      getDailyFocusQuota(),
    ]);
    setReminders(rems);
    setReasonTags(tags);
    setQuotaMin(quota);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll])
  );

  const handleSelectQuota = async (mins: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setQuotaMin(mins);
    await setDailyFocusQuota(mins);
    showToast(`Günlük odak kotası: ${mins} dk`);
  };

  const syncAndNotify = async (successText?: string) => {
    const res = await syncScheduledReminders();
    if (!res.granted && Platform.OS !== 'web') {
      Alert.alert(
        'Bildirim İzni Gerekli',
        'Hatırlatıcıların telefonunda çalabilmesi için bildirim iznine onay vermen gerekiyor.'
      );
      return;
    }
    if (successText) {
      showToast(successText);
    }
  };

  const handleToggleReminder = async (rem: ReminderSetting, nextVal: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    await updateReminder(rem.id, { enabled: nextVal ? 1 : 0 });
    await loadAll();
    await syncAndNotify(nextVal ? 'Hatırlatıcı aktif edildi' : 'Hatırlatıcı kapatıldı');
  };

  const openAddModal = () => {
    setEditingRem(null);
    setRemTitle('');
    setRemBody('');
    setRemHour(19);
    setRemMinute(0);
    setRemModal(true);
  };

  const openEditModal = (rem: ReminderSetting) => {
    setEditingRem(rem);
    setRemTitle(rem.title);
    setRemBody(rem.body);
    setRemHour(rem.hour);
    setRemMinute(rem.minute);
    setRemModal(true);
  };

  const handleSaveReminder = async () => {
    if (!remTitle.trim() || !remBody.trim()) return;
    if (editingRem) {
      await updateReminder(editingRem.id, {
        title: remTitle,
        body: remBody,
        hour: remHour,
        minute: remMinute,
      });
    } else {
      await addReminder({
        title: remTitle,
        body: remBody,
        hour: remHour,
        minute: remMinute,
      });
    }
    setRemModal(false);
    await loadAll();
    await syncAndNotify('Hatırlatıcı kaydedildi');
  };

  const handleDeleteReminder = (rem: ReminderSetting) => {
    Alert.alert('Hatırlatıcıyı Sil', `"${rem.title}" silinsin mi?`, [
      { text: 'İptal', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          await deleteReminder(rem.id);
          await loadAll();
          await syncAndNotify('Hatırlatıcı silindi');
        },
      },
    ]);
  };

  const handleTestNotification = async () => {
    const ok = await sendTestNotification();
    if (ok) {
      showToast('2 saniye içinde test bildirimi gelecek 🔔');
    } else {
      Alert.alert(
        'Test Bildirimi Gönderilemedi',
        'Android/iOS cihazında bildirim izinlerinin açık olduğundan emin ol.'
      );
    }
  };

  const handleAddReasonTag = async () => {
    const clean = newTagLabel.trim();
    if (!clean) return;
    await addReasonTag(clean, newTagColor);
    setNewTagLabel('');
    await loadAll();
    showToast(`"${clean}" eklendi`);
  };

  const handleDeleteTag = (tag: ReasonTag) => {
    Alert.alert('Sebep Etiketini Sil', `"${tag.label}" listeden kaldırılsın mı?`, [
      { text: 'İptal', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          await deleteReasonTag(tag.id);
          await loadAll();
        },
      },
    ]);
  };

  const handleExportBackup = async () => {
    try {
      const json = await exportBackupJson();
      await Share.share({
        title: 'GünDüzen Veri Yedeği (JSON)',
        message: json,
      });
    } catch {
      Alert.alert('Yedekleme Hatası', 'Yedek paylaşılırken bir sorun oluştu.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await exportTasksCsv();
      await Share.share({
        title: 'GünDüzen Görev Analiz Tablosu (CSV)',
        message: csv,
      });
    } catch {
      Alert.alert('CSV Hatası', 'CSV dışa aktarılırken bir sorun oluştu.');
    }
  };

  const handleImportBackup = () => {
    if (!restoreText.trim()) return;
    Alert.alert(
      'Yedekten Geri Yükle',
      'Mevcut görevler ve şablonlar yapıştırdığın yedekle değiştirilecek. Devam edilsin mi?',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Geri Yükle',
          style: 'destructive',
          onPress: async () => {
            try {
              const stats = await importBackupJson(restoreText);
              setRestoreModal(false);
              setRestoreText('');
              await loadAll();
              syncScheduledReminders().catch(() => {});
              showToast(
                `Geri yüklendi: ${stats.tasks} görev, ${stats.templates} şablon`
              );
            } catch (err) {
              Alert.alert(
                'Geri Yükleme Başarısız',
                err instanceof Error ? err.message : 'Geçersiz yedek verisi.'
              );
            }
          },
        },
      ]
    );
  };

  const handleReRunOnboarding = async (cfg: {
    profile: OnboardingProfile;
    closeHour: number;
    closeMinute: number;
  }) => {
    await completeOnboarding({
      profile: cfg.profile,
      closeHour: cfg.closeHour,
      closeMinute: cfg.closeMinute,
      replaceTemplates: true,
    });
    setOnboardingPreview(false);
    await loadAll();
    syncScheduledReminders().catch(() => {});
    showToast('Başlangıç şablonları ve kapanış saati güncellendi');
  };

  const adjustHour = (delta: number) => setRemHour((h) => (h + delta + 24) % 24);
  const adjustMinute = (delta: number) => setRemMinute((m) => (m + delta + 60) % 60);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Ayarlar & Bildirim</Text>
          <Text style={styles.subtitle}>Tema, odak kotası, hatırlatıcı ve yedekleme</Text>
        </View>
        <Pressable
          onPress={openAddModal}
          style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.85 }]}>
          <Ionicons name="add" size={18} color={colors.white} />
          <Text style={styles.addBtnText}>Alarm</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Theme Selector (Obsidian Focus vs Warm Paper) */}
        <View style={styles.tagSectionCard}>
          <Text style={styles.sectionHeading}>Tema & Görünüm</Text>
          <Text style={styles.sectionSub}>
            Zen Odak Sayacı her iki temada da gözü yormayan tam siyah modda açılır.
          </Text>

          <View style={styles.themeRow}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                changeTheme('obsidian');
              }}
              style={[
                styles.themeCard,
                { backgroundColor: '#111216', borderColor: mode === 'obsidian' ? colors.indigo : '#272A34' },
              ]}>
              <Text style={styles.themeEmoji}>🌑</Text>
              <Text style={[styles.themeTitle, { color: '#F3F5F8' }]}>
                Obsidian Focus
              </Text>
              <Text style={[styles.themeSub, { color: '#9CA6B8' }]}>
                OLED dostu antrasit
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                changeTheme('paper');
              }}
              style={[
                styles.themeCard,
                { backgroundColor: '#F8F7F4', borderColor: mode === 'paper' ? colors.indigo : '#E4DFD5' },
              ]}>
              <Text style={styles.themeEmoji}>📄</Text>
              <Text style={[styles.themeTitle, { color: '#1E293B' }]}>Warm Paper</Text>
              <Text style={[styles.themeSub, { color: '#526075' }]}>
                Sıcak defter hissi
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Daily Focus Quota Selector */}
        <View style={styles.tagSectionCard}>
          <Text style={styles.sectionHeading}>Günlük Odak Kotası</Text>
          <Text style={styles.sectionSub}>
            Bu süreye ulaştığında kalan görevleri suçluluk duymadan yarına kaydırabilirsin.
          </Text>
          <View style={styles.quotaRow}>
            {QUOTA_PRESETS.map((mins) => {
              const selected = quotaMin === mins;
              return (
                <Pressable
                  key={mins}
                  onPress={() => handleSelectQuota(mins)}
                  style={[styles.quotaPill, selected && styles.quotaPillSelected]}>
                  <Text
                    style={[
                      styles.quotaPillText,
                      selected && { color: colors.white, fontWeight: '800' },
                    ]}>
                    {mins} dk
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Reminders List */}
        <View style={styles.section}>
          {reminders.map((rem) => (
            <Pressable
              key={rem.id}
              onPress={() => openEditModal(rem)}
              style={styles.remCard}>
              <View style={styles.remTopRow}>
                <View style={styles.timeBadge}>
                  <Ionicons name="alarm-outline" size={15} color={colors.indigo} />
                  <Text style={styles.timeBadgeText}>
                    {formatTime(rem.hour, rem.minute)}
                  </Text>
                </View>

                <View style={styles.remControls}>
                  <Pressable
                    onPress={() => handleDeleteReminder(rem)}
                    hitSlop={8}
                    style={{ padding: 4 }}>
                    <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                  </Pressable>
                  <Switch
                    value={rem.enabled === 1}
                    onValueChange={(v) => handleToggleReminder(rem, v)}
                    trackColor={{ false: colors.surfaceElevated, true: colors.indigo }}
                    thumbColor={colors.white}
                  />
                </View>
              </View>

              <Text style={styles.remTitle}>{rem.title}</Text>
              <Text style={styles.remBody}>{rem.body}</Text>
              <Text style={styles.remEditHint}>Saat veya mesajı düzenlemek için dokun</Text>
            </Pressable>
          ))}

          <Pressable
            onPress={handleTestNotification}
            style={({ pressed }) => [styles.testBtn, pressed && { opacity: 0.8 }]}>
            <Ionicons name="notifications-outline" size={17} color={colors.indigo} />
            <Text style={styles.testBtnText}>Test Bildirimi Gönder (2 sn)</Text>
          </Pressable>
        </View>

        {/* Custom Reason Tags Manager */}
        <View style={styles.tagSectionCard}>
          <Text style={styles.sectionHeading}>Özel Sebep Etiketlerim</Text>
          <Text style={styles.sectionSub}>
            4 ana görsel bahane kartının yanında ekstra etiketlerini buradan yönetebilirsin.
          </Text>

          <View style={styles.tagList}>
            {reasonTags.map((tag) => (
              <View
                key={tag.id}
                style={[styles.tagChip, { borderColor: `${tag.color}66` }]}>
                <View style={[styles.tagDot, { backgroundColor: tag.color }]} />
                <Text style={styles.tagLabel}>{tag.label}</Text>
                <Pressable onPress={() => handleDeleteTag(tag)} hitSlop={6}>
                  <Ionicons name="close" size={14} color={colors.textMuted} />
                </Pressable>
              </View>
            ))}
          </View>

          <View style={styles.newTagBox}>
            <TextInput
              value={newTagLabel}
              onChangeText={setNewTagLabel}
              placeholder="Yeni sebep etiketi yaz..."
              placeholderTextColor={colors.textMuted}
              style={styles.tagInput}
              maxLength={40}
              onSubmitEditing={handleAddReasonTag}
            />
            <Pressable
              onPress={handleAddReasonTag}
              disabled={!newTagLabel.trim()}
              style={[styles.tagAddBtn, !newTagLabel.trim() && { opacity: 0.4 }]}>
              <Text style={styles.tagAddBtnText}>Ekle</Text>
            </Pressable>
          </View>

          <View style={styles.colorRow}>
            {TAG_COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setNewTagColor(c)}
                style={[
                  styles.colorDot,
                  { backgroundColor: c },
                  newTagColor === c && styles.colorDotSelected,
                ]}
              />
            ))}
          </View>
        </View>

        {/* JSON / CSV Backup & Onboarding Card */}
        <View style={styles.tagSectionCard}>
          <Text style={styles.sectionHeading}>Veri Yedekleme & Dışa Aktarım</Text>
          <Text style={styles.sectionSub}>
            JSON ile tam yedek alabilir, CSV ile görev verilerini Excel veya Python&apos;da
            inceleyebilirsin.
          </Text>

          <View style={styles.backupRow}>
            <Pressable
              onPress={handleExportBackup}
              style={({ pressed }) => [
                styles.backupBtnPrimary,
                pressed && { opacity: 0.8 },
              ]}>
              <Ionicons name="share-outline" size={16} color={colors.emerald} />
              <Text style={[styles.backupBtnText, { color: colors.emerald }]}>
                JSON Yedek
              </Text>
            </Pressable>

            <Pressable
              onPress={handleExportCsv}
              style={({ pressed }) => [
                styles.backupBtnIndigo,
                pressed && { opacity: 0.8 },
              ]}>
              <Ionicons name="document-text-outline" size={16} color={colors.indigo} />
              <Text style={[styles.backupBtnText, { color: colors.indigo }]}>
                CSV Çıktı
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => setRestoreModal(true)}
            style={({ pressed }) => [
              styles.backupBtnSecondary,
              pressed && { opacity: 0.8 },
            ]}>
            <Ionicons name="download-outline" size={16} color={colors.text} />
            <Text style={styles.backupBtnText}>JSON Yedekten Geri Yükle</Text>
          </Pressable>

          <Pressable
            onPress={() => setOnboardingPreview(true)}
            style={({ pressed }) => [styles.wizardRow, pressed && { opacity: 0.8 }]}>
            <Ionicons name="sparkles-outline" size={16} color={colors.violet} />
            <Text style={styles.wizardRowText}>
              Kurulum Sihirbazını &amp; Hazır Profilleri Aç
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </Pressable>

          <Pressable
            onPress={handleCheckOtaUpdate}
            disabled={checkingUpdate}
            style={({ pressed }) => [styles.wizardRow, pressed && { opacity: 0.8 }]}>
            <Ionicons name="cloud-download-outline" size={16} color={colors.indigo} />
            <Text style={styles.wizardRowText}>
              {checkingUpdate
                ? 'Güncelleme kontrol ediliyor...'
                : `Güncelleme Kontrol Et · ${APP_BUILD_LABEL}`}
            </Text>
            <Ionicons name="refresh-outline" size={15} color={colors.textMuted} />
          </Pressable>
        </View>
      </ScrollView>

      {toast && (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}

      {/* Reminder Modal */}
      <Modal
        visible={remModal}
        transparent
        animationType="slide"
        onRequestClose={() => setRemModal(false)}>
        <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
          <Pressable
            style={styles.dismissArea}
            onPress={() => {
              Keyboard.dismiss();
              setRemModal(false);
            }}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>
              {editingRem ? 'Hatırlatıcıyı Düzenle' : 'Yeni Hatırlatıcı'}
            </Text>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.sheetScroll}>
              <View style={styles.timePickerRow}>
                <View style={styles.stepperCol}>
                  <Pressable onPress={() => adjustHour(1)} style={styles.stepBtn}>
                    <Ionicons name="chevron-up" size={20} color={colors.text} />
                  </Pressable>
                  <Text style={styles.stepVal}>{String(remHour).padStart(2, '0')}</Text>
                  <Pressable onPress={() => adjustHour(-1)} style={styles.stepBtn}>
                    <Ionicons name="chevron-down" size={20} color={colors.text} />
                  </Pressable>
                </View>

                <Text style={styles.timeColon}>:</Text>

                <View style={styles.stepperCol}>
                  <Pressable onPress={() => adjustMinute(5)} style={styles.stepBtn}>
                    <Ionicons name="chevron-up" size={20} color={colors.text} />
                  </Pressable>
                  <Text style={styles.stepVal}>{String(remMinute).padStart(2, '0')}</Text>
                  <Pressable onPress={() => adjustMinute(-5)} style={styles.stepBtn}>
                    <Ionicons name="chevron-down" size={20} color={colors.text} />
                  </Pressable>
                </View>
              </View>

              <Text style={styles.label}>Başlık</Text>
              <TextInput
                value={remTitle}
                onChangeText={setRemTitle}
                placeholder="Örn: Yurda Dönüş / Geçiş Anı"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                maxLength={50}
              />

              <Text style={styles.label}>Bildirim Mesajı</Text>
              <TextInput
                value={remBody}
                onChangeText={setRemBody}
                placeholder="Kendine ne hatırlatmak istersin?"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { height: 74, textAlignVertical: 'top' }]}
                multiline
                maxLength={140}
              />
            </ScrollView>

            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                handleSaveReminder();
              }}
              disabled={!remTitle.trim() || !remBody.trim()}
              style={[
                styles.saveBtn,
                (!remTitle.trim() || !remBody.trim()) && { opacity: 0.4 },
              ]}>
              <Text style={styles.saveBtnText}>Kaydet</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Restore JSON Backup Modal */}
      <Modal
        visible={restoreModal}
        transparent
        animationType="slide"
        onRequestClose={() => setRestoreModal(false)}>
        <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
          <Pressable
            style={styles.dismissArea}
            onPress={() => {
              Keyboard.dismiss();
              setRestoreModal(false);
            }}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>JSON Yedekten Geri Yükle</Text>
            <Text style={styles.sectionSub}>
              Daha önce dışa aktardığın GünDüzen JSON yedeğini aşağıya yapıştır:
            </Text>

            <TextInput
              value={restoreText}
              onChangeText={setRestoreText}
              placeholder='{"app": "gunduzen", "version": 2, ...}'
              placeholderTextColor={colors.textMuted}
              style={styles.jsonInput}
              multiline
              scrollEnabled
              textAlignVertical="top"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                handleImportBackup();
              }}
              disabled={!restoreText.trim()}
              style={[styles.saveBtn, !restoreText.trim() && { opacity: 0.4 }]}>
              <Text style={styles.saveBtnText}>Verileri Geri Yükle</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <OnboardingModal
        visible={onboardingPreview}
        allowSkip
        onSkip={() => setOnboardingPreview(false)}
        onComplete={handleReRunOnboarding}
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
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.indigo,
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: Radius.md,
    },
    addBtnText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: '700',
    },
    scrollContent: {
      paddingHorizontal: Spacing.lg,
      paddingBottom: 42,
      gap: 16,
    },
    themeRow: {
      flexDirection: 'row',
      gap: 10,
    },
    themeCard: {
      flex: 1,
      borderWidth: 2,
      borderRadius: Radius.lg,
      padding: 14,
      gap: 4,
    },
    themeEmoji: {
      fontSize: 22,
    },
    themeTitle: {
      fontSize: 14,
      fontWeight: '800',
      marginTop: 2,
    },
    themeSub: {
      fontSize: 11,
    },
    quotaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 6,
    },
    quotaPill: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 9,
      borderRadius: Radius.md,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    quotaPillSelected: {
      backgroundColor: colors.indigo,
      borderColor: colors.indigo,
    },
    quotaPillText: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },
    section: {
      gap: 12,
    },
    remCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
      gap: 6,
    },
    remTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 2,
    },
    timeBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
      borderWidth: 1,
      borderColor: colors.indigoBorder,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: Radius.pill,
    },
    timeBadgeText: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '800',
    },
    remControls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    remTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '700',
    },
    remBody: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 19,
    },
    remEditHint: {
      color: colors.textMuted,
      fontSize: 11,
      marginTop: 2,
    },
    testBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.indigoSoft,
      borderWidth: 1,
      borderColor: colors.indigoBorder,
      borderRadius: Radius.md,
      paddingVertical: 13,
    },
    testBtnText: {
      color: colors.indigo,
      fontSize: 14,
      fontWeight: '700',
    },
    tagSectionCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.xl,
      padding: Spacing.lg,
      gap: 12,
    },
    sectionHeading: {
      color: colors.text,
      fontSize: 16,
      fontWeight: '700',
    },
    sectionSub: {
      color: colors.textSecondary,
      fontSize: 12,
      lineHeight: 18,
    },
    tagList: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    tagChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderRadius: Radius.pill,
      paddingHorizontal: 11,
      paddingVertical: 7,
    },
    tagDot: {
      width: 7,
      height: 7,
      borderRadius: Radius.pill,
    },
    tagLabel: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '600',
    },
    newTagBox: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 4,
    },
    tagInput: {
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
    tagAddBtn: {
      backgroundColor: colors.indigo,
      paddingHorizontal: 16,
      justifyContent: 'center',
      borderRadius: Radius.md,
    },
    tagAddBtnText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: '700',
    },
    colorRow: {
      flexDirection: 'row',
      gap: 10,
    },
    colorDot: {
      width: 24,
      height: 24,
      borderRadius: Radius.pill,
    },
    colorDotSelected: {
      borderWidth: 2.5,
      borderColor: colors.text,
    },
    backupRow: {
      flexDirection: 'row',
      gap: 8,
    },
    backupBtnPrimary: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.emeraldSoft,
      borderWidth: 1,
      borderColor: colors.emeraldBorder,
      borderRadius: Radius.md,
      paddingVertical: 12,
    },
    backupBtnIndigo: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.indigoSoft,
      borderWidth: 1,
      borderColor: colors.indigoBorder,
      borderRadius: Radius.md,
      paddingVertical: 12,
    },
    backupBtnSecondary: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      paddingVertical: 12,
    },
    backupBtnText: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '700',
    },
    wizardRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 12,
    },
    wizardRowText: {
      flex: 1,
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
    },
    toast: {
      position: 'absolute',
      bottom: 24,
      alignSelf: 'center',
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: Radius.pill,
    },
    toastText: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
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
      paddingBottom: 22,
      maxHeight: '86%',
    },
    sheetScroll: {
      flexGrow: 0,
    },
    jsonInput: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: colors.text,
      fontSize: 13,
      height: 135,
      marginTop: 10,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: Radius.pill,
      backgroundColor: colors.border,
      alignSelf: 'center',
      marginBottom: 14,
    },
    sheetTitle: {
      color: colors.text,
      fontSize: 19,
      fontWeight: '700',
      marginBottom: 10,
    },
    timePickerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 16,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.lg,
      paddingVertical: 12,
      marginBottom: 12,
    },
    stepperCol: {
      alignItems: 'center',
      gap: 6,
    },
    stepBtn: {
      width: 44,
      height: 32,
      borderRadius: Radius.sm,
      backgroundColor: colors.surfaceElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepVal: {
      color: colors.text,
      fontSize: 30,
      fontWeight: '900',
      minWidth: 48,
      textAlign: 'center',
    },
    timeColon: {
      color: colors.textMuted,
      fontSize: 28,
      fontWeight: '800',
    },
    label: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginTop: 8,
      marginBottom: 6,
    },
    input: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: colors.text,
      fontSize: 14,
    },
    saveBtn: {
      backgroundColor: colors.indigo,
      paddingVertical: 14,
      borderRadius: Radius.md,
      alignItems: 'center',
      marginTop: 16,
    },
    saveBtnText: {
      color: colors.white,
      fontSize: 15,
      fontWeight: '700',
    },
  });
