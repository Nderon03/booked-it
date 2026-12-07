import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { BlitzGame } from '@/blitz/BlitzScreens';

export default function BlitzByCode() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <BlitzGame code={String(code ?? '').toUpperCase()} />;
}
