import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Palette } from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { syncScheduledReminders } from '@/services/notifications';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await getDatabase();
        // Best-effort reminder sync (non-blocking if permissions denied)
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

  if (!ready) {
    return (
      <View style={styles.loader}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={Palette.indigo} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: Palette.surface,
            borderTopColor: Palette.borderSubtle,
            borderTopWidth: 1,
            height: Platform.OS === 'ios' ? 84 : 64,
            paddingTop: 6,
            paddingBottom: Platform.OS === 'ios' ? 24 : 8,
          },
          tabBarActiveTintColor: Palette.indigo,
          tabBarInactiveTintColor: Palette.textMuted,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '700',
          },
          sceneStyle: {
            backgroundColor: Palette.bg,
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
                color={focused ? Palette.indigo : Palette.textMuted}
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
                color={focused ? Palette.indigo : Palette.textMuted}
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
                color={focused ? Palette.indigo : Palette.textMuted}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="reminders"
          options={{
            title: 'Hatırlatıcı',
            tabBarIcon: ({ focused }) => (
              <Ionicons
                name={focused ? 'notifications' : 'notifications-outline'}
                size={22}
                color={focused ? Palette.indigo : Palette.textMuted}
              />
            ),
          }}
        />
      </Tabs>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    backgroundColor: Palette.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
