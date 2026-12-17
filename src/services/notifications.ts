import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { getReminders, updateReminder } from '@/db/repository';

const ANDROID_CHANNEL_ID = 'gunduzen-reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: 'GünDüzen Hatırlatıcıları',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#6366F1',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    if (existingStatus === 'granted') {
      return true;
    }

    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

export async function syncScheduledReminders(): Promise<{
  granted: boolean;
  scheduledCount: number;
}> {
  if (Platform.OS === 'web') {
    return { granted: false, scheduledCount: 0 };
  }

  const granted = await ensureNotificationPermissions();
  if (!granted) {
    return { granted: false, scheduledCount: 0 };
  }

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const reminders = await getReminders();
    let scheduledCount = 0;

    for (const rem of reminders) {
      if (rem.enabled === 1) {
        const id = await Notifications.scheduleNotificationAsync({
          content: {
            title: rem.title,
            body: rem.body,
            sound: true,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: rem.hour,
            minute: rem.minute,
            channelId: Platform.OS === 'android' ? ANDROID_CHANNEL_ID : undefined,
          },
        });
        await updateReminder(rem.id, { notification_id: id });
        scheduledCount++;
      } else if (rem.notification_id) {
        await updateReminder(rem.id, { notification_id: null });
      }
    }

    return { granted: true, scheduledCount };
  } catch {
    return { granted, scheduledCount: 0 };
  }
}

export async function scheduleFocusEndNotification(
  taskTitle: string,
  secondsFromNow: number
): Promise<string | null> {
  if (Platform.OS === 'web' || secondsFromNow < 2) {
    return null;
  }

  const granted = await ensureNotificationPermissions();
  if (!granted) return null;

  try {
    return await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Odak Süren Doldu! 🎯',
        body: `"${taskTitle}" — Bitirdin mi yoksa +20 dk akışta devam mı?`,
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: Math.max(2, Math.round(secondsFromNow)),
        channelId: Platform.OS === 'android' ? ANDROID_CHANNEL_ID : undefined,
      },
    });
  } catch {
    return null;
  }
}

export async function cancelScheduledNotification(id: string | null): Promise<void> {
  if (!id || Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // Ignore already fired/cancelled notification
  }
}

export async function sendTestNotification(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  const granted = await ensureNotificationPermissions();
  if (!granted) return false;

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'GünDüzen Test Bildirimi',
        body: 'Bildirimlerin aktif! Kırılma saatlerinde yanında olacağım.',
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        channelId: Platform.OS === 'android' ? ANDROID_CHANNEL_ID : undefined,
      },
    });
    return true;
  } catch {
    return false;
  }
}
