import { normaliseSupabaseUrl } from '../supabaseUrl';

describe('Supabase URL however it was pasted', () => {
  it.each([
    ['https://abcdefghijklmnopqrst.supabase.co', 'https://abcdefghijklmnopqrst.supabase.co'],
    ['https://abcdefghijklmnopqrst.supabase.co/', 'https://abcdefghijklmnopqrst.supabase.co'],
    ['https://abcdefghijklmnopqrst.supabase.co/rest/v1/', 'https://abcdefghijklmnopqrst.supabase.co'],
    ['"https://abcdefghijklmnopqrst.supabase.co"', 'https://abcdefghijklmnopqrst.supabase.co'],
    ['https://supabase.com/dashboard/project/abcdefghijklmnopqrst/settings/api', 'https://abcdefghijklmnopqrst.supabase.co'],
    ['abcdefghijklmnopqrst', 'https://abcdefghijklmnopqrst.supabase.co'],
    ['abcdefghijklmnopqrst.supabase.co', 'https://abcdefghijklmnopqrst.supabase.co'],
  ])('%s', (input, out) => expect(normaliseSupabaseUrl(input)).toBe(out));
});
