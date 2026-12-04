/**
 * Light or dark: the player's choice (System, Dark or Light), kept on this device. Dark unless
 * they pick otherwise. Changing it swaps the palette and remounts the screens (see ThemeRoot).
 */
import React, { useEffect, useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { APPEARANCE_KEY, applyScheme, resolveScheme, scheme, schemeVersion, type AppearancePref } from './tokens';

let pref: AppearancePref = 'dark';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

function apply() {
  if (applyScheme(resolveScheme(pref, Appearance.getColorScheme()))) emit();
}

let loaded = false;
async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const saved = (await AsyncStorage.getItem(APPEARANCE_KEY)) as AppearancePref | null;
    if (saved === 'system' || saved === 'light' || saved === 'dark') { pref = saved; emit(); apply(); }
  } catch { /* keep dark */ }
}

export async function setAppearance(p: AppearancePref) {
  pref = p;
  emit();
  apply();
  try { await AsyncStorage.setItem(APPEARANCE_KEY, p); } catch { /* still applied for now */ }
}

export function useAppearance(): AppearancePref {
  useEffect(() => { load(); }, []);
  return useSyncExternalStore(subscribe, () => pref, () => pref);
}

export function useScheme() {
  return useSyncExternalStore(subscribe, () => scheme, () => scheme);
}

/** Wraps the app: loads the choice, follows the phone when on System, remounts on a change. */
export function ThemeRoot({ children }: { children: React.ReactNode }) {
  const v = useSyncExternalStore(subscribe, schemeVersion, schemeVersion);
  useEffect(() => {
    load();
    const sub = Appearance.addChangeListener(() => { if (pref === 'system') apply(); });
    return () => sub.remove();
  }, []);
  return React.createElement(React.Fragment, { key: v }, children);
}
