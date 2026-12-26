import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, before } from "node:test";
import { fetchRemoteImage, isPublicAddress, readPublicImage } from "./remote-image";

const PIXELS = Buffer.from("fake image bytes");
let server: http.Server;
let origin = "";
let hits: string[] = [];

before(async () => {
  server = http.createServer((req, res) => {
    hits.push(req.url ?? "");
    if (req.url === "/ok.png") return res.writeHead(200, { "content-type": "image/png" }).end(PIXELS);
    if (req.url === "/page") return res.writeHead(200, { "content-type": "text/html" }).end("<html>");
    if (req.url === "/hop") return res.writeHead(302, { location: "/ok.png" }).end();
    if (req.url === "/loop") return res.writeHead(302, { location: "/loop" }).end();
    if (req.url === "/to-private") return res.writeHead(302, { location: `http://localhost:${port()}/ok.png` }).end();
    if (req.url === "/to-file") return res.writeHead(302, { location: "file:///etc/passwd" }).end();
    if (req.url === "/big") {
      // Chunked, so there is no content-length to reject early.
      res.writeHead(200, { "content-type": "image/png" });
      res.write(Buffer.alloc(600));
      return res.end(Buffer.alloc(600));
    }
    if (req.url === "/slow") return void res.writeHead(200, { "content-type": "image/png" }).write("x");
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${port()}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});
const port = () => (server.address() as AddressInfo).port;
const trusted = () => ({ trustedOrigins: [origin] });

test("private, reserved and embedded-IPv4 addresses are not public", () => {
  for (const address of [
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254",
    "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "::", "::1", "fe80::1", "febf::1",
    "fd00::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::7f00:1", "2002:7f00:1::", "ff02::1", "not-an-ip",
  ]) assert.equal(isPublicAddress(address), false, address);
});

test("public addresses are allowed", () => {
  for (const address of ["1.1.1.1", "172.32.0.1", "100.128.0.1", "2606:4700:4700::1111"]) {
    assert.equal(isPublicAddress(address), true, address);
  }
});

test("untrusted loopback URLs are refused without a request being sent", async () => {
  hits = [];
  for (const url of [
    `${origin}/ok.png`,
    `http://localhost:${port()}/ok.png`,
    `http://2130706433:${port()}/ok.png`,
    `http://0x7f.1:${port()}/ok.png`,
    `http://[::ffff:127.0.0.1]:${port()}/ok.png`,
  ]) {
    await assert.rejects(fetchRemoteImage(url, { trustedOrigins: [] }), /Private or local/, url);
  }
  assert.deepEqual(hits, []);
});

test("a trusted origin is fetched and its redirects are followed", async () => {
  const direct = await fetchRemoteImage(`${origin}/ok.png`, trusted());
  assert.deepEqual(direct, { bytes: PIXELS, contentType: "image/png" });
  const redirected = await fetchRemoteImage(`${origin}/hop`, trusted());
  assert.deepEqual(redirected.bytes, PIXELS);
});

test("redirects are checked again on every hop", async () => {
  await assert.rejects(fetchRemoteImage(`${origin}/to-private`, trusted()), /Private or local/);
  await assert.rejects(fetchRemoteImage(`${origin}/to-file`, trusted()), /Only http/);
  await assert.rejects(fetchRemoteImage(`${origin}/loop`, trusted()), /Too many/);
});

test("non-images, oversized bodies and stalled bodies are refused", async () => {
  await assert.rejects(fetchRemoteImage(`${origin}/page`, trusted()), /did not return an image/);
  await assert.rejects(fetchRemoteImage(`${origin}/missing`, trusted()), /404/);
  await assert.rejects(fetchRemoteImage(`${origin}/big`, { ...trusted(), maxBytes: 1000 }), /larger than/);
  await assert.rejects(fetchRemoteImage(`${origin}/slow`, { ...trusted(), timeoutMs: 200 }), /timed out/);
});

test("bundled images cannot be read from outside public", async () => {
  await assert.rejects(readPublicImage("/../package.json"), /Invalid image path/);
  await assert.rejects(readPublicImage("garments/../../.env.local"), /Invalid image path/);
  assert.ok((await readPublicImage("/garments/top_shirt-blue.jpg")).length > 0);
});
