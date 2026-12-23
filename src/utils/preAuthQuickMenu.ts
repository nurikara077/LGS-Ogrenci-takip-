// Fixed historical key. Never read or deserialize the retired account list.
export function clearLegacyPreAuthDirectory(): void {
  try {
    localStorage.removeItem('ogrenci_takip_state_v3_preAuthQuickMenu_v1:kurum-1');
  } catch {
    // Storage may be blocked. Do not prevent login. Retry on the next page load.
  }
}
