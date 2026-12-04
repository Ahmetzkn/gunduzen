import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Palette, Radius, Spacing } from '@/constants/theme';
import { OnboardingProfile } from '@/types/models';
import { formatTime } from '@/utils/date';

interface OnboardingModalProps {
  visible: boolean;
  allowSkip?: boolean;
  onSkip?: () => void;
  onComplete: (config: {
    profile: OnboardingProfile;
    closeHour: number;
    closeMinute: number;
  }) => Promise<void>;
}

const PROFILE_CARDS: Array<{
  key: OnboardingProfile;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
}> = [
  {
    key: 'student',
    title: 'Öğrenci & Sınav',
    subtitle: 'Ders günü, derin çalışma bloğu ve hafta sonu tekrarı',
    icon: 'school-outline',
    color: Palette.indigo,
  },
  {
    key: 'worker',
    title: 'Çalışan Rutini',
    subtitle: 'Mesai sonrası yürüyüş, kişisel gelişim ve akşam düzeni',
    icon: 'briefcase-outline',
    color: Palette.emerald,
  },
  {
    key: 'personal',
    title: 'İŞKUR & Ders (Karma)',
    subtitle: 'İŞKUR Günü, Ders & Siber Vatan ve Hafta Sonu şablonları',
    icon: 'terminal-outline',
    color: Palette.amber,
  },
  {
    key: 'blank',
    title: 'Sıfırdan Başla',
    subtitle: 'Hazır şablon olmadan kendi rutinlerimi kendim kuracağım',
    icon: 'sparkles-outline',
    color: Palette.violet,
  },
];

const CLOSE_TIME_OPTIONS: Array<{ hour: number; minute: number; label: string }> = [
  { hour: 21, minute: 30, label: '21:30' },
  { hour: 22, minute: 0, label: '22:00' },
  { hour: 22, minute: 30, label: '22:30' },
  { hour: 23, minute: 0, label: '23:00' },
  { hour: 23, minute: 30, label: '23:30' },
];

export function OnboardingModal({
  visible,
  allowSkip = false,
  onSkip,
  onComplete,
}: OnboardingModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [profile, setProfile] = useState<OnboardingProfile>('personal');
  const [closeHour, setCloseHour] = useState(22);
  const [closeMinute, setCloseMinute] = useState(30);
  const [saving, setSaving] = useState(false);

  const handleFinish = async () => {
    if (saving) return;
    setSaving(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    try {
      await onComplete({ profile, closeHour, closeMinute });
      setStep(1);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen">
      <SafeAreaView style={styles.safeArea}>
        {/* Top Progress Dots & Optional Skip */}
        <View style={styles.topBar}>
          <View style={styles.dotsRow}>
            {[1, 2, 3].map((idx) => (
              <View
                key={idx}
                style={[styles.dot, step === idx && styles.dotActive]}
              />
            ))}
          </View>
          {allowSkip && onSkip && (
            <Pressable onPress={onSkip} hitSlop={10}>
              <Text style={styles.skipText}>Kapat</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}>
          {step === 1 && (
            <View style={styles.stepWrap}>
              <Image
                source={require('@/assets/images/icon.png')}
                style={styles.logo}
                resizeMode="cover"
              />
              <Text style={styles.kicker}>GÜNDÜZEN</Text>
              <Text style={styles.heading}>Yapmadıklarını gizleme, nedenini gör.</Text>
              <Text style={styles.desc}>
                Sıradan bir yapılacaklar listesi değil — günlük disiplinini ölçen ve
                erteleme kalıplarını sana dürüstçe gösteren kişisel aynan.
              </Text>

              <View style={styles.featureList}>
                <View style={styles.featureRow}>
                  <View style={[styles.featureIcon, { backgroundColor: Palette.coralSoft }]}>
                    <Ionicons name="pricetag-outline" size={18} color={Palette.coral} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.featureTitle}>Tek Dokunuşta Sebep Kaydı</Text>
                    <Text style={styles.featureSub}>
                      Yapamadığın görevlerde 2 saniyede nedeni işaretle, haftalık analizini gör.
                    </Text>
                  </View>
                </View>

                <View style={styles.featureRow}>
                  <View style={[styles.featureIcon, { backgroundColor: Palette.emeraldSoft }]}>
                    <Ionicons name="flame-outline" size={18} color={Palette.emerald} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.featureTitle}>Ya Hep Ya Hiç Yok (%70 Seri)</Text>
                    <Text style={styles.featureSub}>
                      Kısmen yaptım seçeneği ve %70 gerçekçi seri ile zinciri kırmadan sürdür.
                    </Text>
                  </View>
                </View>

                <View style={styles.featureRow}>
                  <View style={[styles.featureIcon, { backgroundColor: Palette.indigoSoft }]}>
                    <Ionicons name="shield-checkmark-outline" size={18} color={Palette.indigo} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.featureTitle}>%100 Çevrimdışı & Özel</Text>
                    <Text style={styles.featureSub}>
                      Hesap yok, reklam yok. Tüm verilerin sadece senin telefonunda kalır.
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          )}

          {step === 2 && (
            <View style={styles.stepWrap}>
              <Text style={styles.kicker}>ADIM 2 / 3</Text>
              <Text style={styles.heading}>Başlangıç rutinini seç</Text>
              <Text style={styles.desc}>
                Seçimine göre haftanın günlerine atanmış hazır şablonlar oluşturacağız.
                Sonradan hepsini dilediğin gibi değiştirebilirsin.
              </Text>

              <View style={styles.profileList}>
                {PROFILE_CARDS.map((card) => {
                  const selected = profile === card.key;
                  return (
                    <Pressable
                      key={card.key}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                          () => {}
                        );
                        setProfile(card.key);
                      }}
                      style={[
                        styles.profileCard,
                        selected && {
                          borderColor: card.color,
                          backgroundColor: `${card.color}18`,
                        },
                      ]}>
                      <View
                        style={[
                          styles.profileIconBox,
                          { backgroundColor: `${card.color}22` },
                        ]}>
                        <Ionicons name={card.icon} size={22} color={card.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.profileTitle}>{card.title}</Text>
                        <Text style={styles.profileSub}>{card.subtitle}</Text>
                      </View>
                      <Ionicons
                        name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                        size={22}
                        color={selected ? card.color : Palette.textMuted}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {step === 3 && (
            <View style={styles.stepWrap}>
              <Text style={styles.kicker}>ADIM 3 / 3</Text>
              <Text style={styles.heading}>Günü kaçta kapatırsın?</Text>
              <Text style={styles.desc}>
                Her gece bu saatte sana kısa bir hatırlatma göndereceğiz: bekleyen
                maddeleri işaretle ve günü mühürle.
              </Text>

              <View style={styles.bigTimeCard}>
                <Ionicons name="moon" size={26} color={Palette.violet} />
                <Text style={styles.bigTimeText}>
                  {formatTime(closeHour, closeMinute)}
                </Text>
                <Text style={styles.bigTimeSub}>Gün Sonu Muhasebesi</Text>
              </View>

              <View style={styles.timeChipsRow}>
                {CLOSE_TIME_OPTIONS.map((opt) => {
                  const selected =
                    closeHour === opt.hour && closeMinute === opt.minute;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => {
                        setCloseHour(opt.hour);
                        setCloseMinute(opt.minute);
                      }}
                      style={[
                        styles.timeChip,
                        selected && styles.timeChipSelected,
                      ]}>
                      <Text
                        style={[
                          styles.timeChipText,
                          selected && { color: Palette.white },
                        ]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>

        {/* Bottom Action Footer */}
        <View style={styles.footer}>
          {step > 1 ? (
            <Pressable
              onPress={() => setStep((s) => (s === 3 ? 2 : 1))}
              style={styles.backBtn}>
              <Ionicons name="arrow-back" size={20} color={Palette.text} />
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => {
              if (step < 3) {
                setStep((s) => (s === 1 ? 2 : 3));
              } else {
                handleFinish();
              }
            }}
            disabled={saving}
            style={({ pressed }) => [
              styles.nextBtn,
              pressed && { opacity: 0.85 },
            ]}>
            <Text style={styles.nextBtnText}>
              {step < 3 ? 'Devam Et' : saving ? 'Hazırlanıyor...' : "GünDüzen'e Başla"}
            </Text>
            <Ionicons
              name={step < 3 ? 'arrow-forward' : 'checkmark'}
              size={18}
              color={Palette.white}
            />
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Palette.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surfaceElevated,
  },
  dotActive: {
    width: 24,
    backgroundColor: Palette.indigo,
  },
  skipText: {
    color: Palette.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  body: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: 24,
  },
  stepWrap: {
    gap: 14,
  },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Palette.border,
    marginBottom: 4,
  },
  kicker: {
    color: Palette.indigo,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  heading: {
    color: Palette.text,
    fontSize: 28,
    fontWeight: '900',
    lineHeight: 34,
  },
  desc: {
    color: Palette.textSecondary,
    fontSize: 14,
    lineHeight: 21,
  },
  featureList: {
    gap: 12,
    marginTop: 8,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.lg,
    padding: 14,
  },
  featureIcon: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureTitle: {
    color: Palette.text,
    fontSize: 14,
    fontWeight: '700',
  },
  featureSub: {
    color: Palette.textSecondary,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 2,
  },
  profileList: {
    gap: 10,
    marginTop: 6,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.lg,
    padding: 14,
  },
  profileIconBox: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileTitle: {
    color: Palette.text,
    fontSize: 15,
    fontWeight: '700',
  },
  profileSub: {
    color: Palette.textSecondary,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  bigTimeCard: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.35)',
    borderRadius: Radius.xl,
    paddingVertical: 26,
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  bigTimeText: {
    color: Palette.text,
    fontSize: 44,
    fontWeight: '900',
    letterSpacing: -1,
  },
  bigTimeSub: {
    color: Palette.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  timeChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  timeChip: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: Radius.md,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
  },
  timeChipSelected: {
    backgroundColor: Palette.violet,
    borderColor: Palette.violet,
  },
  timeChipText: {
    color: Palette.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: Palette.borderSubtle,
  },
  backBtn: {
    width: 50,
    height: 50,
    borderRadius: Radius.md,
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtn: {
    flex: 1,
    height: 50,
    borderRadius: Radius.md,
    backgroundColor: Palette.indigo,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextBtnText: {
    color: Palette.white,
    fontSize: 15,
    fontWeight: '800',
  },
});
