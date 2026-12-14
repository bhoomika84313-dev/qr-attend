const KEY = "qrattend_device_id";
let memoryId = "";

export function getDeviceId(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && saved.length >= 16) return saved;
  } catch {
    if (memoryId) return memoryId;
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  memoryId = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // kept in memory for this page load
  }
  return id;
}

export interface Position {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export function getPosition(): Promise<Position | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  });
}
