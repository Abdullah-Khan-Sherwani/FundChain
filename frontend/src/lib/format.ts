import { formatUnits, parseUnits } from "ethers";

export function formatAmount(value: bigint, decimals = 18): string {
  const raw = formatUnits(value, decimals);
  if (!raw.includes(".")) return raw;
  return raw.replace(/\.?0+$/, "");
}

/** Returns null for empty, invalid or non-positive input. */
export function parseAmount(value: string, decimals: number): bigint | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = parseUnits(trimmed, decimals);
    return parsed > 0n ? parsed : null;
  } catch {
    return null;
  }
}

export function progressPercent(part: bigint, total: bigint): number {
  if (total === 0n) return 0;
  return Math.min(100, Number((part * 10000n) / total) / 100);
}

export function timeLeft(deadline: number): string {
  const seconds = deadline - Math.floor(Date.now() / 1000);
  if (seconds <= 0) return "Ended";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}

export function formatDate(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString();
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
