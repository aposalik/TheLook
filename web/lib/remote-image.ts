/**
 * The only way server code may load an image whose location came from a client.
 *
 * Addresses are checked inside the socket's own DNS lookup, so the address that
 * was approved is the one that is connected to. Checking first and then calling
 * fetch() would resolve twice, which DNS rebinding can exploit.
 */
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { readFile } from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import path from "node:path";

const MAX_BYTES = 10_000_000;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 12_000;
const PRIVATE_URL = "Private or local image URLs are not allowed";

const blockedV4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blockedV4.addSubnet(network, prefix, "ipv4");

// IPv6 is an allowlist: global unicast only, minus ranges that embed an IPv4 address.
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new BlockList();
for (const [network, prefix] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
] as const) blockedV6.addSubnet(network, prefix, "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blockedV4.check(address, "ipv4");
  if (family === 6) return globalV6.check(address, "ipv6") && !blockedV6.check(address, "ipv6");
  return false;
}

const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, resolved) => {
    const addresses = resolved as LookupAddress[] | undefined;
    if (error) return callback(error, "", 0);
    if (!addresses?.length || addresses.some((entry) => !isPublicAddress(entry.address))) {
      return callback(new Error(PRIVATE_URL), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0]!.address, addresses[0]!.family);
  });
};

/** Our own Supabase origin serves signed URLs and is a loopback address in local development. */
function defaultTrustedOrigins(): string[] {
  try {
    return [new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin];
  } catch {
    return [];
  }
}

type FetchOptions = { trustedOrigins?: string[]; maxBytes?: number; timeoutMs?: number };
type HopResult = { redirect: string } | { bytes: Buffer; contentType: string };

function requestOnce(url: URL, trusted: boolean, maxBytes: number, signal: AbortSignal): Promise<HopResult> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const request = client.get(url, {
      signal,
      agent: false,
      headers: { accept: "image/*", "accept-encoding": "identity", "user-agent": "TheLook/1.0" },
      ...(trusted ? {} : { lookup: publicLookup }),
    }, (response) => {
      const fail = (message: string) => {
        reject(new Error(message));
        response.destroy();
      };
      const status = response.statusCode ?? 0;
      if ([301, 302, 303, 307, 308].includes(status)) {
        response.destroy();
        const location = response.headers.location;
        if (!location) return reject(new Error("Image redirect had no destination"));
        return resolve({ redirect: location });
      }
      if (status < 200 || status >= 300) return fail(`Could not fetch image (${status})`);
      const contentType = (response.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase();
      if (!contentType.startsWith("image/")) return fail("The URL did not return an image");
      const tooLarge = `Image is larger than ${Math.floor(maxBytes / 1_000_000)} MB`;
      if (Number(response.headers["content-length"] ?? 0) > maxBytes) return fail(tooLarge);

      const chunks: Buffer[] = [];
      let size = 0;
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBytes) return fail(tooLarge);
        chunks.push(chunk);
      });
      response.on("end", () => resolve({ bytes: Buffer.concat(chunks), contentType }));
      response.on("error", reject);
    });
    request.on("error", reject);
  });
}

export function isRemoteUrl(value: string | undefined | null): boolean {
  return /^https?:\/\//i.test(value ?? "");
}

/** Download an image from a client-supplied URL, refusing private networks on every hop. */
export async function fetchRemoteImage(
  input: string,
  { trustedOrigins = defaultTrustedOrigins(), maxBytes = MAX_BYTES, timeoutMs = TIMEOUT_MS }: FetchOptions = {},
): Promise<{ bytes: Buffer; contentType: string }> {
  // One deadline for the whole chain, so redirects and slow bodies cannot extend it.
  const signal = AbortSignal.timeout(timeoutMs);
  let url = new URL(input);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http(s) image URLs are allowed");
    const trusted = trustedOrigins.includes(url.origin);
    // Sockets skip the lookup hook for literal IPs, so those are checked here.
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (!trusted && isIP(host) && !isPublicAddress(host)) throw new Error(PRIVATE_URL);

    let result: HopResult;
    try {
      result = await requestOnce(url, trusted, maxBytes, signal);
    } catch (error) {
      if (signal.aborted) throw new Error("Image download timed out");
      throw error;
    }
    if (!("redirect" in result)) return result;
    url = new URL(result.redirect, url);
  }
  throw new Error("Too many image redirects");
}

/** Read a bundled image by its path under /public. Rejects paths that leave it. */
export async function readPublicImage(relativePath: string): Promise<Buffer> {
  const root = path.join(process.cwd(), "public");
  const full = path.resolve(root, relativePath.replace(/^\/+/, ""));
  if (!full.startsWith(root + path.sep)) throw new Error("Invalid image path");
  return readFile(full);
}
