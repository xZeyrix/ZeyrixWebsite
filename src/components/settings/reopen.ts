// Switching the language swaps the whole `[locale]` subtree, the open settings with it: they ask to be opened again.
let requestedAt = 0;

export function keepSettingsOpen() {
  requestedAt = Date.now();
}

export function shouldReopenSettings() {
  return Date.now() - requestedAt < 5000;
}

export function forgetSettingsReopen() {
  requestedAt = 0;
}
