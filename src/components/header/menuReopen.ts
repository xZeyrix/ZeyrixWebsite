// Switching the language swaps the whole `[locale]` subtree, so the header is built anew.
// The mobile menu asks to be opened again, so picking a language does not throw the user out of it.
let requestedAt = 0;

export function requestMenuReopen() {
  requestedAt = Date.now();
}

export function clearMenuReopen() {
  requestedAt = 0;
}

export function shouldReopenMenu() {
  return Date.now() - requestedAt < 5000;
}
