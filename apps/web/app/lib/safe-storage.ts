type Kind = "local" | "session";

const area = (kind: Kind) => (kind === "local" ? window.localStorage : window.sessionStorage);

export function readStorage(kind: Kind, key: string): string | null {
  try {
    return area(kind).getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(kind: Kind, key: string, value: string): boolean {
  try {
    area(kind).setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(kind: Kind, key: string): boolean {
  try {
    area(kind).removeItem(key);
    return true;
  } catch {
    return false;
  }
}
