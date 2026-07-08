export function randomId(): string {
  const cryptoObj = globalThis.crypto;

  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return cryptoObj.randomUUID();
  }

  return `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}