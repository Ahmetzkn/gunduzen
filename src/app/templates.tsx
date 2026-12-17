import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
  Modal,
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

import { AddTaskModal } from '@/components/AddTaskModal';
import {
  ENERGY_META,
  Radius,
  Spacing,
  TAG_COLORS,
  ThemePalette,
} from '@/constants/theme';
import { useAppTheme } from '@/context/ThemeContext';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import {
  addTemplateItem,
  applyTemplateToDate,
  createTemplate,
  deleteTemplate,
  deleteTemplateItem,
  exportSingleTemplateJson,
  getTemplatesWithItems,
  importSingleTemplateJson,
  updateTemplateAutoApply,
  updateTemplateWeekdays,
} from '@/db/repository';
import { EnergyLevel, TemplateWithItems, TimeSlot } from '@/types/models';
import { getTodayStr, TIME_SLOT_META, WEEKDAY_PILLS } from '@/utils/date';

export default function TemplatesScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [templates, setTemplates] = useState<TemplateWithItems[]>([]);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [newTplModal, setNewTplModal] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [tplColor, setTplColor] = useState(TAG_COLORS[0]);
  const [tplWeekdays, setTplWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);

  const [addItemForTplId, setAddItemForTplId] = useState<number | null>(null);
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const keyboardHeight = useKeyboardHeight(newTplModal || importModalVisible);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const loadTemplates = useCallback(async () => {
    const data = await getTemplatesWithItems();
    setTemplates(data);
    setExpandedId((prev) => (prev === null && data.length > 0 ? data[0].id : prev));
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadTemplates();
    }, [loadTemplates])
  );

  const handleToggleTemplateDay = async (tpl: TemplateWithItems, day: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const exists = tpl.weekdays.includes(day);
    const nextDays = exists
      ? tpl.weekdays.filter((d) => d !== day)
      : [...tpl.weekdays, day];
    await updateTemplateWeekdays(tpl.id, nextDays);
    await loadTemplates();
  };

  const handleToggleAutoApply = async (tpl: TemplateWithItems, enabled: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    await updateTemplateAutoApply(tpl.id, enabled);
    await loadTemplates();
    showToast(
      enabled
        ? `"${tpl.name}" seçili günlerde sabah otomatik yüklenecek`
        : 'Otomatik yükleme kapatıldı'
    );
  };

  const toggleNewTplDay = (day: number) => {
    setTplWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleApplyToToday = async (tpl: TemplateWithItems) => {
    const today = getTodayStr();
    const { addedCount, skippedCount } = await applyTemplateToDate(tpl.id, today);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

    if (addedCount > 0) {
      Alert.alert(
        'Bugüne Aktarıldı',
        `"${tpl.name}" şablonundan ${addedCount} görev bugüne eklendi.${
          skippedCount > 0 ? ` (${skippedCount} görev zaten vardı.)` : ''
        }`,
        [
          { text: 'Burada Kal', style: 'cancel' },
          { text: 'Bugüne Git', onPress: () => router.push('/') },
        ]
      );
    } else if (skippedCount > 0) {
      showToast('Bu şablonun görevleri zaten bugünde mevcut.');
    } else {
      showToast('Şablonda aktarılacak görev yok.');
    }
  };

  const handleCreateTemplate = async () => {
    const name = tplName.trim();
    if (!name) return;
    const newId = await createTemplate({
      name,
      description: tplDesc.trim() || null,
      color: tplColor,
      weekdays: tplWeekdays,
    });
    setNewTplModal(false);
    setTplName('');
    setTplDesc('');
    setTplWeekdays([1, 2, 3, 4, 5]);
    await loadTemplates();
    setExpandedId(newId);
    showToast(`"${name}" şablonu oluşturuldu`);
  };

  const handleDeleteTemplate = (tpl: TemplateWithItems) => {
    Alert.alert(
      'Şablonu Sil',
      `"${tpl.name}" şablonu ve içindeki tüm maddeler silinsin mi? (Bugüne aktarılmış görevler silinmez.)`,
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            await deleteTemplate(tpl.id);
            await loadTemplates();
          },
        },
      ]
    );
  };

  const handleAddItem = async (data: {
    title: string;
    time_slot: TimeSlot;
    time_label: string | null;
    duration_min: number;
    energy_level: EnergyLevel;
  }) => {
    if (addItemForTplId === null) return;
    await addTemplateItem({
      template_id: addItemForTplId,
      title: data.title,
      time_slot: data.time_slot,
      time_label: data.time_label,
      duration_min: data.duration_min,
      energy_level: data.energy_level,
    });
    setAddItemForTplId(null);
    await loadTemplates();
  };

  const handleDeleteItem = async (itemId: number) => {
    await deleteTemplateItem(itemId);
    await loadTemplates();
  };

  const handleShareTemplate = async (tpl: TemplateWithItems) => {
    try {
      const json = await exportSingleTemplateJson(tpl.id);
      await Share.share({
        title: `GünDüzen Şablonu: ${tpl.name}`,
        message: json,
      });
    } catch {
      showToast('Şablon paylaşılamadı.');
    }
  };

  const handleImportTemplate = async () => {
    if (!importJsonText.trim()) return;
    try {
      const res = await importSingleTemplateJson(importJsonText);
      setImportModalVisible(false);
      setImportJsonText('');
      await loadTemplates();
      setExpandedId(res.templateId);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast(`"${res.name}" eklendi (${res.itemCount} görev)`);
    } catch (err) {
      Alert.alert(
        'Şablon İçe Aktarılamadı',
        err instanceof Error ? err.message : 'Geçersiz şablon verisi.'
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Rutin Şablonları</Text>
          <Text style={styles.subtitle}>
            Gün ata → Bugün ekranında otomatik önerilsin
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setImportModalVisible(true)}
            style={({ pressed }) => [styles.importBtn, pressed && { opacity: 0.85 }]}>
            <Ionicons name="download-outline" size={16} color={colors.text} />
            <Text style={styles.importBtnText}>İçe Aktar</Text>
          </Pressable>

          <Pressable
            onPress={() => setNewTplModal(true)}
            style={({ pressed }) => [styles.newBtn, pressed && { opacity: 0.85 }]}>
            <Ionicons name="add" size={18} color={colors.white} />
            <Text style={styles.newBtnText}>Yeni</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {templates.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="layers-outline" size={32} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Henüz şablon yok</Text>
            <Text style={styles.emptySub}>
              Hafta içi, ders günü veya hafta sonu için kendi şablonlarını oluşturabilirsin.
            </Text>
          </View>
        ) : (
          templates.map((tpl) => {
            const isExpanded = expandedId === tpl.id;
            return (
              <View key={tpl.id} style={styles.card}>
                <Pressable
                  onPress={() => setExpandedId(isExpanded ? null : tpl.id)}
                  style={styles.cardHeader}>
                  <View style={[styles.colorBar, { backgroundColor: tpl.color }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tplName}>{tpl.name}</Text>
                    {tpl.description ? (
                      <Text style={styles.tplDesc} numberOfLines={2}>
                        {tpl.description}
                      </Text>
                    ) : null}
                    <Text style={styles.tplCount}>{tpl.items.length} rutin görev</Text>
                  </View>

                  <Ionicons
                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                    size={20}
                    color={colors.textSecondary}
                  />
                </Pressable>

                <View style={styles.weekdaySection}>
                  <Text style={styles.weekdayLabel}>ÖNERİLECEĞİ GÜNLER</Text>
                  <View style={styles.weekdayRow}>
                    {WEEKDAY_PILLS.map((wp) => {
                      const active = tpl.weekdays.includes(wp.day);
                      return (
                        <Pressable
                          key={wp.day}
                          onPress={() => handleToggleTemplateDay(tpl, wp.day)}
                          style={[
                            styles.dayPill,
                            active && {
                              backgroundColor: `${tpl.color}28`,
                              borderColor: tpl.color,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.dayPillText,
                              active && { color: colors.text, fontWeight: '800' },
                            ]}>
                            {wp.short}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.autoApplyRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.autoApplyTitle}>Sabah Otomatik Yükle</Text>
                    <Text style={styles.autoApplySub}>
                      Seçili günlerde uygulamayı açınca görevler direkt eklenir
                    </Text>
                  </View>
                  <Switch
                    value={tpl.auto_apply === 1}
                    onValueChange={(val) => handleToggleAutoApply(tpl, val)}
                    trackColor={{ false: colors.surfaceElevated, true: tpl.color }}
                    thumbColor={colors.white}
                  />
                </View>

                <View style={styles.cardActions}>
                  <Pressable
                    onPress={() => handleApplyToToday(tpl)}
                    style={({ pressed }) => [
                      styles.applyBtn,
                      {
                        backgroundColor: `${tpl.color}22`,
                        borderColor: `${tpl.color}66`,
                      },
                      pressed && { opacity: 0.8 },
                    ]}>
                    <Ionicons name="flash-outline" size={16} color={tpl.color} />
                    <Text style={[styles.applyBtnText, { color: tpl.color }]}>
                      Bugüne Aktar
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setAddItemForTplId(tpl.id)}
                    style={styles.secondaryBtn}>
                    <Ionicons name="add" size={16} color={colors.text} />
                    <Text style={styles.secondaryBtnText}>Madde Ekle</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => handleShareTemplate(tpl)}
                    style={styles.deleteTplBtn}
                    accessibilityLabel="Şablonu paylaş">
                    <Ionicons name="share-outline" size={16} color={colors.textSecondary} />
                  </Pressable>

                  <Pressable
                    onPress={() => handleDeleteTemplate(tpl)}
                    style={styles.deleteTplBtn}
                    accessibilityLabel="Şablonu sil">
                    <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                  </Pressable>
                </View>

                {isExpanded && (
                  <View style={styles.itemsList}>
                    {tpl.items.length === 0 ? (
                      <Text style={styles.noItemsText}>
                        Bu şablonda henüz madde yok. Yukarıdan “Madde Ekle”ye dokun.
                      </Text>
                    ) : (
                      tpl.items.map((item) => {
                        const energy = ENERGY_META[item.energy_level ?? 'normal'];
                        return (
                          <View key={item.id} style={styles.itemRow}>
                            <View style={styles.itemSlotPill}>
                              <Text style={styles.itemSlotText}>
                                {TIME_SLOT_META[item.time_slot]?.label ?? 'Gün İçi'} ·{' '}
                                {item.duration_min || 30}dk
                              </Text>
                            </View>
                            <Text style={styles.itemTitle} numberOfLines={2}>
                              {item.energy_level !== 'normal' ? `${energy.emoji} ` : ''}
                              {item.title}
                            </Text>
                            <Pressable
                              onPress={() => handleDeleteItem(item.id)}
                              hitSlop={8}
                              style={styles.itemDelBtn}>
                              <Ionicons
                                name="close-circle-outline"
                                size={18}
                                color={colors.textMuted}
                              />
                            </Pressable>
                          </View>
                        );
                      })
                    )}
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {toast && (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}

      <Modal
        visible={newTplModal}
        transparent
        animationType="slide"
        onRequestClose={() => setNewTplModal(false)}>
        <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
          <Pressable
            style={styles.dismissArea}
            onPress={() => {
              Keyboard.dismiss();
              setNewTplModal(false);
            }}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Yeni Rutin Şablonu</Text>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.sheetScroll}>
              <Text style={styles.label}>Şablon Adı</Text>
              <TextInput
                value={tplName}
                onChangeText={setTplName}
                placeholder="Örn: Sınav Haftası Günü"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                autoFocus
                maxLength={45}
              />

              <Text style={styles.label}>Kısa Açıklama (İsteğe bağlı)</Text>
              <TextInput
                value={tplDesc}
                onChangeText={setTplDesc}
                placeholder="Hangi günler için kullanacaksın?"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                maxLength={90}
              />

              <Text style={styles.label}>Hangi Günlerde Önerilsin?</Text>
              <View style={styles.weekdayRow}>
                {WEEKDAY_PILLS.map((wp) => {
                  const active = tplWeekdays.includes(wp.day);
                  return (
                    <Pressable
                      key={wp.day}
                      onPress={() => toggleNewTplDay(wp.day)}
                      style={[
                        styles.dayPill,
                        active && {
                          backgroundColor: `${tplColor}28`,
                          borderColor: tplColor,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.dayPillText,
                          active && { color: colors.text, fontWeight: '800' },
                        ]}>
                        {wp.short}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Renk Vurgusu</Text>
              <View style={styles.colorRow}>
                {TAG_COLORS.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setTplColor(c)}
                    style={[
                      styles.colorCircle,
                      { backgroundColor: c },
                      tplColor === c && styles.colorCircleSelected,
                    ]}
                  />
                ))}
              </View>
            </ScrollView>

            <Pressable
              onPress={() => {
                Keyboard.dismiss();
                handleCreateTemplate();
              }}
              disabled={!tplName.trim()}
              style={[styles.createBtn, !tplName.trim() && { opacity: 0.4 }]}>
              <Text style={styles.createBtnText}>Şablonu Oluştur</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={importModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setImportModalVisible(false)}>
        <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
          <Pressable
            style={styles.dismissArea}
            onPress={() => {
              Keyboard.dismiss();
              setImportModalVisible(false);
            }}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>Şablon İçe Aktar (JSON)</Text>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setImportModalVisible(false);
                }}
                hitSlop={10}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.tplDesc}>
              Mevcut görevlerin veya diğer şablonların silinmez; sadece yeni şablon olarak
              eklenir.
            </Text>

            <TextInput
              value={importJsonText}
              onChangeText={setImportJsonText}
              placeholder='{"type": "gunduzen_template", "name": "...", "items": [...]}'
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
                handleImportTemplate();
              }}
              disabled={!importJsonText.trim()}
              style={[
                styles.createBtn,
                { marginTop: 12 },
                !importJsonText.trim() && { opacity: 0.4 },
              ]}>
              <Text style={styles.createBtnText}>Şablonu Ekle</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <AddTaskModal
        visible={addItemForTplId !== null}
        heading="Şablona Görev Ekle"
        submitLabel="Şablona Kaydet"
        onClose={() => setAddItemForTplId(null)}
        onSubmit={handleAddItem}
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
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    importBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 10,
      paddingVertical: 9,
      borderRadius: Radius.md,
    },
    importBtnText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    newBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.indigo,
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: Radius.md,
    },
    newBtnText: {
      color: colors.white,
      fontSize: 13,
      fontWeight: '700',
    },
    scrollContent: {
      paddingHorizontal: Spacing.lg,
      paddingBottom: 40,
      gap: 14,
    },
    emptyBox: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: Radius.xl,
      padding: Spacing.xxl,
      alignItems: 'center',
      gap: 8,
    },
    emptyTitle: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '700',
    },
    emptySub: {
      color: colors.textSecondary,
      fontSize: 13,
      textAlign: 'center',
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: Radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: Spacing.lg,
      gap: 12,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    colorBar: {
      width: 5,
      alignSelf: 'stretch',
      borderRadius: Radius.pill,
    },
    tplName: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '700',
    },
    tplDesc: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 2,
      lineHeight: 17,
    },
    tplCount: {
      color: colors.textMuted,
      fontSize: 11,
      fontWeight: '700',
      marginTop: 4,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    weekdaySection: {
      gap: 6,
    },
    weekdayLabel: {
      color: colors.textMuted,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 0.7,
    },
    weekdayRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 5,
    },
    dayPill: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 7,
      borderRadius: Radius.sm,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
    },
    dayPillText: {
      color: colors.textMuted,
      fontSize: 11,
      fontWeight: '600',
    },
    autoApplyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      borderRadius: Radius.md,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    autoApplyTitle: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    autoApplySub: {
      color: colors.textMuted,
      fontSize: 11,
      marginTop: 1,
    },
    cardActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    applyBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: Radius.md,
      borderWidth: 1,
    },
    applyBtnText: {
      fontSize: 13,
      fontWeight: '800',
    },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: Radius.md,
    },
    secondaryBtnText: {
      color: colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    deleteTplBtn: {
      width: 38,
      height: 38,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: Radius.md,
      backgroundColor: colors.surfaceElevated,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
    },
    itemsList: {
      borderTopWidth: 1,
      borderTopColor: colors.borderSubtle,
      paddingTop: 10,
      gap: 8,
    },
    noItemsText: {
      color: colors.textMuted,
      fontSize: 12,
      fontStyle: 'italic',
    },
    itemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      borderRadius: Radius.md,
      paddingHorizontal: 10,
      paddingVertical: 9,
    },
    itemSlotPill: {
      backgroundColor: colors.surfaceElevated,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: Radius.sm,
    },
    itemSlotText: {
      color: colors.textSecondary,
      fontSize: 10,
      fontWeight: '700',
    },
    itemTitle: {
      flex: 1,
      color: colors.text,
      fontSize: 13,
      fontWeight: '500',
    },
    itemDelBtn: {
      padding: 2,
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
    sheetHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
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
      marginBottom: 12,
    },
    label: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginTop: 10,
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
    colorRow: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 4,
      marginBottom: 14,
    },
    colorCircle: {
      width: 28,
      height: 28,
      borderRadius: Radius.pill,
    },
    colorCircleSelected: {
      borderWidth: 3,
      borderColor: colors.text,
    },
    createBtn: {
      backgroundColor: colors.indigo,
      paddingVertical: 14,
      borderRadius: Radius.md,
      alignItems: 'center',
      marginTop: 4,
    },
    createBtnText: {
      color: colors.white,
      fontSize: 15,
      fontWeight: '700',
    },
  });
