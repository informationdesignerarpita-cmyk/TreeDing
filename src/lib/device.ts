// Small wrappers around localStorage. Private browsing can throw, so every call is guarded.
const NAME_KEY = "treeding.name";
const VISITOR_KEY = "treeding.visitorId";

export function readName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {}
}

let memoryVisitorId: string | null = null;

/** A random id for this device, used only for the 30-second limit. */
export function visitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    memoryVisitorId ??= crypto.randomUUID();
    return memoryVisitorId;
  }
}
