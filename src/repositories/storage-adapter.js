/**
 * Safe wrapper around browser localStorage with transparent in-memory fallback.
 * Complies with Master HTML Guide v4.0 (try/catch against SecurityError in sandboxed iframes).
 */
export class SafeStorageAdapter {
  /**
   * Create a SafeStorageAdapter instance.
   * @param {Storage|null} [browserStorage] - Optional Storage backend (defaults to globalThis.localStorage).
   */
  constructor(browserStorage = undefined) {
    this.memoryStore = new Map();
    this.usingFallback = false;
    this.storage = this.resolveStorage(browserStorage);
  }

  /**
   * Resolve and probe the storage backend safely.
   * @param {Storage|null|undefined} candidate - Injected storage or undefined for global lookup.
   * @returns {Storage|null} Working Storage object or null if unavailable.
   */
  resolveStorage(candidate) {
    try {
      const target = candidate !== undefined ? candidate : globalThis.localStorage;
      if (
        !target ||
        typeof target.getItem !== 'function' ||
        typeof target.setItem !== 'function' ||
        typeof target.removeItem !== 'function'
      ) {
        this.usingFallback = true;
        return null;
      }
      return target;
    } catch {
      this.usingFallback = true;
      return null;
    }
  }

  /**
   * Read a value by key, falling back to in-memory storage on error.
   * @param {string} key - Storage key.
   * @returns {string|null} Stored string value or null.
   */
  getItem(key) {
    if (!this.storage) {
      return this.memoryStore.has(key) ? this.memoryStore.get(key) : null;
    }
    try {
      return this.storage.getItem(key);
    } catch {
      this.usingFallback = true;
      return this.memoryStore.has(key) ? this.memoryStore.get(key) : null;
    }
  }

  /**
   * Persist a string value by key, falling back to in-memory storage on error.
   * @param {string} key - Storage key.
   * @param {string} value - Serialized string value.
   */
  setItem(key, value) {
    this.memoryStore.set(key, String(value));
    if (!this.storage) {
      return;
    }
    try {
      this.storage.setItem(key, String(value));
    } catch {
      this.usingFallback = true;
    }
  }

  /**
   * Remove a key from storage and in-memory fallback.
   * @param {string} key - Storage key.
   */
  removeItem(key) {
    this.memoryStore.delete(key);
    if (!this.storage) {
      return;
    }
    try {
      this.storage.removeItem(key);
    } catch {
      this.usingFallback = true;
    }
  }

  /**
   * Report whether the adapter fell back to in-memory storage.
   * @returns {boolean} True when operating in memory fallback mode.
   */
  isUsingFallback() {
    return this.usingFallback;
  }
}
