import os from "node:os";

export interface LanAddress {
  interfaceName: string;
  address: string;
}

/** Returns private, non-internal IPv4 addresses suitable for LAN access. */
export function getLanAddresses(): LanAddress[] {
  const interfaces = os.networkInterfaces();
  const results: LanAddress[] = [];
  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === "IPv4" && !addr.internal) {
        results.push({ interfaceName: name, address: addr.address });
      }
    }
  }
  return results;
}

export function buildUrl(host: string, port: number, path = ""): string {
  return `http://${host}:${port}${path}`;
}
