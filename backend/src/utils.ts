import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// In-memory fallback for environments where localStorage is blocked (e.g. Incognito, some mobile browsers)
const memoryStore = new Map<string, string>();

const safeSetItem = (key: string, value: string) => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
  } catch (e) {
    // Ignore error
  }
  memoryStore.set(key, value);
};

const safeGetItem = (key: string) => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const val = window.localStorage.getItem(key);
      if (val !== null) return val;
    }
  } catch (e) {
    // Ignore error
  }
  return memoryStore.get(key) || null;
};

const safeRemoveItem = (key: string) => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch (e) {
    // Ignore error
  }
  memoryStore.delete(key);
};

// Indian Standard Time (IST / Asia/Kolkata) Date & Time Formatter Utilities
export const TIMEZONE_IST = 'Asia/Kolkata';
export const LOCALE_IN = 'en-IN';

/**
 * Formats date and time in Indian Standard Time (IST)
 * e.g. "18 Aug 2026, 03:45 PM" or "18 Aug 2026, 03:45:10 PM"
 */
export const formatDateTimeIST = (
  date: string | number | Date | null | undefined,
  includeSeconds: boolean = false
): string => {
  if (!date) return '-';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat(LOCALE_IN, {
    timeZone: TIMEZONE_IST,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: true,
  }).format(d);
};

/**
 * Formats time only in Indian Standard Time (IST)
 * e.g. "03:45 PM" or "03:45:12 PM"
 */
export const formatTimeIST = (
  date: string | number | Date | null | undefined,
  includeSeconds: boolean = true
): string => {
  if (!date) return '-';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat(LOCALE_IN, {
    timeZone: TIMEZONE_IST,
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: true,
  }).format(d);
};

/**
 * Formats date only in Indian Standard Time (IST)
 * e.g. "18 Aug 2026" or "18/08/2026"
 */
export const formatDateIST = (
  date: string | number | Date | null | undefined,
  numeric: boolean = false
): string => {
  if (!date) return '-';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat(LOCALE_IN, {
    timeZone: TIMEZONE_IST,
    day: '2-digit',
    month: numeric ? '2-digit' : 'short',
    year: 'numeric',
  }).format(d);
};

/**
 * Converts ISO string or timestamp to HTML datetime-local input string (YYYY-MM-DDTHH:mm)
 * specifically in Indian Standard Time (Asia/Kolkata)
 */
export const toLocalDatetimeString = (dateString: string | number | Date | null | undefined): string => {
  if (!dateString) return '';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return '';
  
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE_IST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(d);
  const get = (type: string) => parts.find(p => p.type === type)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
};

// Basic auth state
export const setAuthToken = (token: string) => safeSetItem('token', token);
export const getAuthToken = () => safeGetItem('token');
export const clearAuthToken = () => safeRemoveItem('token');

export const setAuthUser = (user: any) => safeSetItem('user', JSON.stringify(user));
export const getAuthUser = () => {
  const u = safeGetItem('user');
  return u ? JSON.parse(u) : null;
};
export const clearAuthUser = () => safeRemoveItem('user');
