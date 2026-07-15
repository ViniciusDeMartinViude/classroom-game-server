/** Simple per-socket sliding-window rate limiter for Socket.IO events. */
export class SocketRateLimiter {
  private timestamps: number[] = [];
  private violations = 0;

  constructor(
    private readonly maxEventsPerSecond: number,
    private readonly maxViolationsBeforeDisconnect = 8,
  ) {}

  /** Returns true if the event is allowed. */
  allow(): boolean {
    const now = Date.now();
    const windowStart = now - 1000;
    this.timestamps = this.timestamps.filter((t) => t > windowStart);
    if (this.timestamps.length >= this.maxEventsPerSecond) {
      this.violations += 1;
      return false;
    }
    this.timestamps.push(now);
    return true;
  }

  shouldDisconnect(): boolean {
    return this.violations >= this.maxViolationsBeforeDisconnect;
  }
}

export function payloadSizeBytes(payload: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(payload) ?? "", "utf-8");
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}
