import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'pending-invite';
export const savePendingInvite = (code: string) => AsyncStorage.setItem(KEY, code).catch(() => {});
export async function takePendingInvite(): Promise<string | null> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    if (v) await AsyncStorage.removeItem(KEY);
    return v;
  } catch {
    return null;
  }
}
