import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { OnboardingModal } from '@/components/OnboardingModal';
import { ObsidianPalette } from '@/constants/theme';
import { AppThemeProvider, useAppTheme } from '@/context/ThemeContext';
import { getDatabase } from '@/db/database';
import { completeOnboarding, isOnboardingDone } from '@/db/repository';
import { syncScheduledReminders } from '@/services/notifications';
import { OnboardingProfile } from '@/types/models';

SplashScreen.preventAutoHideAsync().catch(() => {});

function AppShell({
  showOnboarding,
  onFinishOnboarding,
}: {
  showOnboarding: boolean;
  onFinishOnboarding: (cfg: {
    profile: OnboardingProfile;
    closeHour: number;
    closeMinute: number;
  }) => Promise<void>;
}) {
  const { colors, isDark } = useAppTheme();

  return (
    <SafeAreaProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.borderSubtle,
            borderTopWidth: 1,
            height: Platform.OS === 'ios' ? 84 : 64,
            paddingTop: 6,
            paddingBottom: Platform.OS === 'ios' ? 24 : 8,
          },
          tabBarActiveTintColor: colors.indigo,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '700',
          },
          sceneStyle: {
            backgroundColor: colors.bg,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Bugün',
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? 'checkmark-done-circle' : 'checkmark-done-circle-outline'}
                size={23}
                color={focused ? colors.indigo : colors.textMuted}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="templates"
          options={{
            title: 'Şablonlar',
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? 'layers' : 'layers-outline'}
                size={22}
                color={focused ? colors.indigo : colors.textMuted}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="analytics"
          options={{
            title: 'Analiz',
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? 'bar-chart' : 'bar-chart-outline'}
                size={22}
                color={focused ? colors.indigo : colors.textMuted}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="reminders"
          options={{
            title: 'Ayarlar',
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? 'settings' : 'settings-outline'}
                size={22}
                color={focused ? colors.indigo : colors.textMuted}
              />
            ),
          }}
        />
      </Tabs>

      <OnboardingModal visible={showOnboarding} onComplete={onFinishOnboarding} />
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await getDatabase();
        const done = await isOnboardingDone();
        if (mounted) {
          setShowOnboarding(!done);
        }
        syncScheduledReminders().catch(() => {});
      } finally {
        if (mounted) {
          setReady(true);
          SplashScreen.hideAsync().catch(() => {});
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleFinishOnboarding = async (cfg: {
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
    syncScheduledReminders().catch(() => {});
    setShowOnboarding(false);
  };

  if (!ready) {
    return (
      <View style={styles.loader}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={ObsidianPalette.indigo} />
      </View>
    );
  }

  return (
    <AppThemeProvider>
      <AppShell
        showOnboarding={showOnboarding}
        onFinishOnboarding={handleFinishOnboarding}
      />
    </AppThemeProvider>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    backgroundColor: ObsidianPalette.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
