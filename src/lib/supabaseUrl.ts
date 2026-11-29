/**
 * Accepts the Supabase URL however it was pasted: "https://ref.supabase.co", with a trailing
 * "/rest/v1/", or even the dashboard link "https://supabase.com/dashboard/project/ref/…".
 */
export function normaliseSupabaseUrl(raw: string): string {
  const v = raw.trim().replace(/^["']|["']$/g, '');
  if (!v) return '';
  const dash = v.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dash) return `https://${dash[1]}.supabase.co`;
  if (/^[a-z0-9]{20}$/i.test(v)) return `https://${v}.supabase.co`; // just the project ref
  try {
    return new URL(/^https?:\/\//.test(v) ? v : `https://${v}`).origin;
  } catch {
    return v.replace(/\/+$/, '');
  }
}
