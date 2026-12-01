import { eventTheme } from '../eventTheme';

describe('event themes', () => {
  it('WrestleMania is the biggest, the rest of the big four next, other PLEs get their own colours', () => {
    expect(eventTheme({ kind: 'ple', title: 'WrestleMania 43 — Night 1' })).toMatchObject({ key: 'wrestlemania', prestige: 'mega' });
    expect(eventTheme({ kind: 'ple', title: 'Survivor Series: WarGames' })).toMatchObject({ key: 'survivor', prestige: 'major' });
    expect(eventTheme({ kind: 'ple', title: 'SummerSlam' })?.prestige).toBe('major');
    expect(eventTheme({ kind: 'ple', title: 'Money in the Bank' })).toMatchObject({ key: 'mitb', prestige: 'ple' });
    expect(eventTheme({ kind: 'ple', title: 'Some New PLE' })).toMatchObject({ key: 'ple', prestige: 'ple' });
  });
  it('weekly TV keeps its normal look', () => {
    expect(eventTheme({ kind: 'raw', title: 'Raw — Mon 7 Dec' })).toBeNull();
    expect(eventTheme({ kind: 'smackdown', title: 'SmackDown' })).toBeNull();
  });
});
