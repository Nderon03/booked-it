import { Platform, Share } from 'react-native';
import * as Linking from 'expo-linking';
import { env } from './env';

export function inviteUrl(code: string): string {
  if (env.appUrl) return `${env.appUrl}/join/${code}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/join/${code}`;
  return Linking.createURL(`/join/${code}`);
}

export async function shareInvite(groupName: string, code: string) {
  const url = inviteUrl(code);
  const message = `Join "${groupName}" on BOOKED IT and call the next show with us. Code: ${code}\n${url}`;
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: object) => Promise<void> }) : null;
    if (nav?.share) return nav.share({ title: 'BOOKED IT', text: message }).catch(() => {});
    await nav?.clipboard?.writeText(message);
    return;
  }
  await Share.share({ message });
}
