/** The browser tab's title for a page: "Season · Booked It". */
export const APP_NAME = 'Booked It';

const PAGES: Record<string, string> = {
  '': 'Shows',
  'deep-cut': 'Deep Cut',
  'groups': 'Groups',
  'me': 'Me',
  'admin': 'Admin',
  'forgot-password': 'Reset password',
  'reset-password': 'New password',
  'friends': 'Friends',
  'group': 'Group',
  'history': 'History',
  'join': 'Join group',
  'player': 'Player',
  'show': 'Show',
  'sign-in': 'Sign in',
  'sign-up': 'Sign up',
};

export function pageTitle(pathname: string): string {
  const first = (pathname ?? '').split('?')[0].split('/').filter(Boolean)[0] ?? '';
  const page = PAGES[first];
  return page ? `${page} · ${APP_NAME}` : APP_NAME;
}
