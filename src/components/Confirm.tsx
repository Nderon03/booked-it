import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, P } from './ui';
import { c, font, radius, space } from '@/theme/tokens';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
}

type Ask = (o: ConfirmOptions) => Promise<boolean>;
const Ctx = createContext<Ask | null>(null);

/** In-app confirmations in the app's own design — never the browser's pop-up. */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const ask = useCallback<Ask>((o) => new Promise<boolean>((resolve) => {
    resolver.current = resolve;
    setOpts(o);
  }), []);
  const close = (v: boolean) => {
    resolver.current?.(v);
    resolver.current = null;
    setOpts(null);
  };
  return (
    <Ctx.Provider value={ask}>
      {children}
      <Modal visible={!!opts} transparent animationType="fade" onRequestClose={() => close(false)}>
        <Pressable onPress={() => close(false)} style={{ flex: 1, backgroundColor: 'rgba(8,8,12,0.72)', alignItems: 'center', justifyContent: 'center', padding: space(5) }}>
          <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 400, backgroundColor: c.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: c.borderStrong, padding: space(5), gap: space(4) }}>
            {opts ? (
              <>
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: opts.danger ? c.badSoft : c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={opts.icon ?? (opts.danger ? 'warning-outline' : 'help-circle-outline')} size={24} color={opts.danger ? c.bad : c.primary} />
                </View>
                <View style={{ gap: space(2) }}>
                  <Text style={{ fontFamily: font.displayHeavy, fontSize: 24, color: c.text, textTransform: 'uppercase' }}>{opts.title}</Text>
                  {opts.message ? <P muted>{opts.message}</P> : null}
                </View>
                <View style={{ gap: space(2) }}>
                  <Button title={opts.confirmLabel ?? 'Yes'} variant={opts.danger ? 'danger' : 'primary'} onPress={() => close(true)} />
                  <Button title={opts.cancelLabel ?? 'Cancel'} variant="secondary" onPress={() => close(false)} />
                </View>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </Ctx.Provider>
  );
}

export function useConfirm(): Ask {
  const ask = useContext(Ctx);
  if (!ask) throw new Error('useConfirm outside ConfirmProvider');
  return ask;
}
