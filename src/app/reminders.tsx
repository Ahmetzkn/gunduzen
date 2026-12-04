import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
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
import { Palette, Radius, Spacing, TAG_COLORS } from '@/constants/theme';
import {
  addReasonTag,
  addReminder,
  completeOnboarding,
  deleteReasonTag,
  deleteReminder,
  exportBackupJson,
  getReasonTags,
  getReminders,
  importBackupJson,
  updateReminder,
} from '@/db/repository';
import {
  sendTestNotification,
  syncScheduledReminders,
} from '@/services/notifications';
import { OnboardingProfile, ReasonTag, ReminderSetting } from '@/types/models';
import { formatTime } from '@/utils/date';

export default function RemindersScreen() {
  const [reminders, setReminders] = useState<ReminderSetting[]>([]);
  const [reasonTags, setReasonTags] = useState<ReasonTag[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Add/Edit Reminder Modal
  const [remModal, setRemModal] = useState(false);
  const [editingRem, setEditingRem] = useState<ReminderSetting | null>(null);
  const [remTitle, setRemTitle] = useState('');
  const [remBody, setRemBody] = useState('');
  const [remHour, setRemHour] = useState(21);
  const [remMinute, setRemMinute] = useState(0);

  // Add Reason Tag inline
  const [newTagLabel, setNewTagLabel] = useState('');
  const [newTagColor, setNewTagColor] = useState(TAG_COLORS[0]);

  // JSON Backup Restore Modal
  const [restoreModal, setRestoreModal] = useState(false);
  const [restoreText, setRestoreText] = useState('');

  // Re-open Onboarding preview
  const [onboardingPreview, setOnboardingPreview] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const loadAll = useCallback(async () => {
    const [rems, tags] = await Promise.all([getReminders(), getReasonTags()]);
    setReminders(rems);
    setReasonTags(tags);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll])
  );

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
        title: 'GünDüzen Veri Yedeği',
        message: json,
      });
    } catch {
      Alert.alert('Yedekleme Hatası', 'Yedek paylaşılırken bir sorun oluştu.');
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
          <Text style={styles.title}>Hatırlatıcı & Ayarlar</Text>
          <Text style={styles.subtitle}>Bildirimler, sebep çipleri ve yedekleme</Text>
        </View>
        <Pressable
          onPress={openAddModal}
          style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.85 }]}>
          <Ionicons name="add" size={18} color={Palette.white} />
          <Text style={styles.addBtnText}>Ekle</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Reminders List */}
        <View style={styles.section}>
          {reminders.map((rem) => (
            <Pressable
              key={rem.id}
              onPress={() => openEditModal(rem)}
              style={styles.remCard}>
              <View style={styles.remTopRow}>
                <View style={styles.timeBadge}>
                  <Ionicons name="alarm-outline" size={15} color={Palette.indigo} />
                  <Text style={styles.timeBadgeText}>
                    {formatTime(rem.hour, rem.minute)}
                  </Text>
                </View>

                <View style={styles.remControls}>
                  <Pressable
                    onPress={() => handleDeleteReminder(rem)}
                    hitSlop={8}
                    style={{ padding: 4 }}>
                    <Ionicons name="trash-outline" size={16} color={Palette.textMuted} />
                  </Pressable>
                  <Switch
                    value={rem.enabled === 1}
                    onValueChange={(v) => handleToggleReminder(rem, v)}
                    trackColor={{ false: Palette.surfaceElevated, true: Palette.indigo }}
                    thumbColor={Palette.white}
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
            <Ionicons name="notifications-outline" size={17} color={Palette.indigo} />
            <Text style={styles.testBtnText}>Test Bildirimi Gönder (2 sn)</Text>
          </Pressable>
        </View>

        {/* Custom Reason Tags Manager */}
        <View style={styles.tagSectionCard}>
          <Text style={styles.sectionHeading}>Sebep Etiketlerim (Bahane Çipleri)</Text>
          <Text style={styles.sectionSub}>
            “Yapmadım” dediğinde karşına tek dokunuşta çıkan etiketleri buradan
            kişiselleştirebilirsin.
          </Text>

          <View style={styles.tagList}>
            {reasonTags.map((tag) => (
              <View
                key={tag.id}
                style={[styles.tagChip, { borderColor: `${tag.color}66` }]}>
                <View style={[styles.tagDot, { backgroundColor: tag.color }]} />
                <Text style={styles.tagLabel}>{tag.label}</Text>
                <Pressable onPress={() => handleDeleteTag(tag)} hitSlop={6}>
                  <Ionicons name="close" size={14} color={Palette.textMuted} />
                </Pressable>
              </View>
            ))}
          </View>

          <View style={styles.newTagBox}>
            <TextInput
              value={newTagLabel}
              onChangeText={setNewTagLabel}
              placeholder="Yeni sebep etiketi yaz..."
              placeholderTextColor={Palette.textMuted}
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

        {/* JSON Backup & Onboarding Card */}
        <View style={styles.tagSectionCard}>
          <Text style={styles.sectionHeading}>Veri Yedekleme & Kurulum</Text>
          <Text style={styles.sectionSub}>
            Tüm verilerin sadece telefonunda saklanır. Telefon değiştirmeden önce JSON
            yedeğini Drive, Notlar veya WhatsApp&apos;a kaydedebilirsin.
          </Text>

          <View style={styles.backupRow}>
            <Pressable
              onPress={handleExportBackup}
              style={({ pressed }) => [styles.backupBtnPrimary, pressed && { opacity: 0.8 }]}>
              <Ionicons name="share-outline" size={16} color={Palette.emerald} />
              <Text style={[styles.backupBtnText, { color: Palette.emerald }]}>
                Yedeği Dışa Aktar
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setRestoreModal(true)}
              style={({ pressed }) => [styles.backupBtnSecondary, pressed && { opacity: 0.8 }]}>
              <Ionicons name="download-outline" size={16} color={Palette.text} />
              <Text style={styles.backupBtnText}>Geri Yükle</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => setOnboardingPreview(true)}
            style={({ pressed }) => [styles.wizardRow, pressed && { opacity: 0.8 }]}>
            <Ionicons name="sparkles-outline" size={16} color={Palette.violet} />
            <Text style={styles.wizardRowText}>
              Kurulum Sihirbazını &amp; Hazır Profilleri Aç
            </Text>
            <Ionicons name="chevron-forward" size={16} color={Palette.textMuted} />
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
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={styles.dismissArea} onPress={() => setRemModal(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>
              {editingRem ? 'Hatırlatıcıyı Düzenle' : 'Yeni Hatırlatıcı'}
            </Text>

            <View style={styles.timePickerRow}>
              <View style={styles.stepperCol}>
                <Pressable onPress={() => adjustHour(1)} style={styles.stepBtn}>
                  <Ionicons name="chevron-up" size={20} color={Palette.text} />
                </Pressable>
                <Text style={styles.stepVal}>{String(remHour).padStart(2, '0')}</Text>
                <Pressable onPress={() => adjustHour(-1)} style={styles.stepBtn}>
                  <Ionicons name="chevron-down" size={20} color={Palette.text} />
                </Pressable>
              </View>

              <Text style={styles.timeColon}>:</Text>

              <View style={styles.stepperCol}>
                <Pressable onPress={() => adjustMinute(5)} style={styles.stepBtn}>
                  <Ionicons name="chevron-up" size={20} color={Palette.text} />
                </Pressable>
                <Text style={styles.stepVal}>{String(remMinute).padStart(2, '0')}</Text>
                <Pressable onPress={() => adjustMinute(-5)} style={styles.stepBtn}>
                  <Ionicons name="chevron-down" size={20} color={Palette.text} />
                </Pressable>
              </View>
            </View>

            <Text style={styles.label}>Başlık</Text>
            <TextInput
              value={remTitle}
              onChangeText={setRemTitle}
              placeholder="Örn: Yurda Dönüş / Geçiş Anı"
              placeholderTextColor={Palette.textMuted}
              style={styles.input}
              maxLength={50}
            />

            <Text style={styles.label}>Bildirim Mesajı</Text>
            <TextInput
              value={remBody}
              onChangeText={setRemBody}
              placeholder="Kendine ne hatırlatmak istersin?"
              placeholderTextColor={Palette.textMuted}
              style={[styles.input, { minHeight: 64, textAlignVertical: 'top' }]}
              multiline
              maxLength={140}
            />

            <Pressable
              onPress={handleSaveReminder}
              disabled={!remTitle.trim() || !remBody.trim()}
              style={[
                styles.saveBtn,
                (!remTitle.trim() || !remBody.trim()) && { opacity: 0.4 },
              ]}>
              <Text style={styles.saveBtnText}>Kaydet</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Restore JSON Backup Modal */}
      <Modal
        visible={restoreModal}
        transparent
        animationType="slide"
        onRequestClose={() => setRestoreModal(false)}>
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={styles.dismissArea} onPress={() => setRestoreModal(false)} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>JSON Yedekten Geri Yükle</Text>
            <Text style={styles.sectionSub}>
              Daha önce dışa aktardığın GünDüzen JSON yedeğini aşağıya yapıştır:
            </Text>

            <TextInput
              value={restoreText}
              onChangeText={setRestoreText}
              placeholder='{"app": "gunduzen", "version": 1, ...}'
              placeholderTextColor={Palette.textMuted}
              style={[
                styles.input,
                { minHeight: 130, textAlignVertical: 'top', marginTop: 12 },
              ]}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Pressable
              onPress={handleImportBackup}
              disabled={!restoreText.trim()}
              style={[styles.saveBtn, !restoreText.trim() && { opacity: 0.4 }]}>
              <Text style={styles.saveBtnText}>Verileri Geri Yükle</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Re-open Onboarding Wizard */}
      <OnboardingModal
        visible={onboardingPreview}
        allowSkip
        onSkip={() => setOnboardingPreview(false)}
        onComplete={handleReRunOnboarding}
      />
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Palette.indigo,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: Radius.md,
  },
  addBtnText: {
    color: Palette.white,
    fontSize: 13,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: 42,
    gap: 16,
  },
  section: {
    gap: 12,
  },
  remCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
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
    backgroundColor: Palette.indigoSoft,
    borderWidth: 1,
    borderColor: Palette.indigoBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  timeBadgeText: {
    color: Palette.text,
    fontSize: 14,
    fontWeight: '800',
  },
  remControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  remTitle: {
    color: Palette.text,
    fontSize: 16,
    fontWeight: '700',
  },
  remBody: {
    color: Palette.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  remEditHint: {
    color: Palette.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Palette.indigoSoft,
    borderWidth: 1,
    borderColor: Palette.indigoBorder,
    borderRadius: Radius.md,
    paddingVertical: 13,
  },
  testBtnText: {
    color: Palette.indigo,
    fontSize: 14,
    fontWeight: '700',
  },
  tagSectionCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    gap: 12,
  },
  sectionHeading: {
    color: Palette.text,
    fontSize: 16,
    fontWeight: '700',
  },
  sectionSub: {
    color: Palette.textSecondary,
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
    backgroundColor: Palette.bg,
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
    color: Palette.text,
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
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: Palette.text,
    fontSize: 13,
  },
  tagAddBtn: {
    backgroundColor: Palette.indigo,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  tagAddBtnText: {
    color: Palette.white,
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
    borderColor: Palette.white,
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
    backgroundColor: Palette.emeraldSoft,
    borderWidth: 1,
    borderColor: Palette.emeraldBorder,
    borderRadius: Radius.md,
    paddingVertical: 12,
  },
  backupBtnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Palette.surfaceElevated,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingVertical: 12,
  },
  backupBtnText: {
    color: Palette.text,
    fontSize: 13,
    fontWeight: '700',
  },
  wizardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.borderSubtle,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  wizardRowText: {
    flex: 1,
    color: Palette.text,
    fontSize: 13,
    fontWeight: '600',
  },
  toast: {
    position: 'absolute',
    bottom: 24,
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
  backdrop: {
    flex: 1,
    backgroundColor: Palette.overlay,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    backgroundColor: Palette.surface,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderTopWidth: 1,
    borderColor: Palette.border,
    paddingHorizontal: Spacing.xl,
    paddingTop: 10,
    paddingBottom: 28,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: Radius.pill,
    backgroundColor: Palette.border,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetTitle: {
    color: Palette.text,
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 10,
  },
  timePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.border,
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
    backgroundColor: Palette.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    color: Palette.text,
    fontSize: 30,
    fontWeight: '900',
    minWidth: 48,
    textAlign: 'center',
  },
  timeColon: {
    color: Palette.textMuted,
    fontSize: 28,
    fontWeight: '800',
  },
  label: {
    color: Palette.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 8,
    marginBottom: 6,
  },
  input: {
    backgroundColor: Palette.bg,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: Palette.text,
    fontSize: 14,
  },
  saveBtn: {
    backgroundColor: Palette.indigo,
    paddingVertical: 14,
    borderRadius: Radius.md,
    alignItems: 'center',
    marginTop: 16,
  },
  saveBtnText: {
    color: Palette.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
