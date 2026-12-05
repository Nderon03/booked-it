import { pageTitle } from '@/lib/pageTitle';

describe('pageTitle', () => {
  it('names the page and the app', () => {
    expect(pageTitle('/')).toBe('Shows · Booked It');
    expect(pageTitle('/groups')).toBe('Groups · Booked It');
    expect(pageTitle('/friends?x=1')).toBe('Friends · Booked It');
  });
  it('falls back to the app name', () => {
    expect(pageTitle('/nowhere')).toBe('Booked It');
    expect(pageTitle('')).toBe('Shows · Booked It');
  });
});
