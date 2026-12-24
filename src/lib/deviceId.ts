const KEY = "zeyrix-device-id";

// A random id of this browser, sent when a guest account is opened: the backend limits how many one device may open.
// It is not proof of anything and is missing where the storage is blocked.
export function getDeviceId(): string | null {
  try {
    let id = window.localStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}
