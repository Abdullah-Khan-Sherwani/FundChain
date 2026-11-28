import { ethers } from 'ethers';

export const CAMPAIGN_STATES = ['Funding', 'Failed', 'Active', 'Completed', 'Cancelled'];

export function shortAddress(addr) {
  if (!addr) return '';
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function shortHash(hash) {
  if (!hash) return '';
  return `${hash.slice(0, 10)}...${hash.slice(-6)}`;
}

export function formatToken(amount, decimals = 18, maxDigits = 2) {
  if (amount === null || amount === undefined) return '0';
  const formatted = ethers.formatUnits(amount, decimals);
  const num = Number(formatted);
  if (Number.isNaN(num)) return formatted;
  return num.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  });
}

export function parseToken(value, decimals = 18) {
  const str = String(value || '').trim();
  if (!str) throw new Error('Enter a valid token amount.');
  return ethers.parseUnits(str, decimals);
}

export function formatDateTime(unixSeconds) {
  const ts = Number(unixSeconds);
  if (!ts) return '—';
  return new Date(ts * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTimeRemaining(unixSeconds) {
  const diff = Number(unixSeconds) - Math.floor(Date.now() / 1000);
  if (diff <= 0) return 'Ended';
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${mins}m left`;
}

export function computeProgress(pledged, goal) {
  if (!goal || goal === 0n) return 0;
  const pct = Number((pledged * 10000n) / goal) / 100;
  return Math.min(100, Math.max(0, pct));
}
