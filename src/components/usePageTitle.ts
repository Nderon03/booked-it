/** Websites only: keeps the browser tab's title in step with the page ("Season · App"). */
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { usePathname } from 'expo-router';
import { pageTitle } from '@/lib/pageTitle';

export function usePageTitle() {
  const path = usePathname();
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = pageTitle(path);
  }, [path]);
}
