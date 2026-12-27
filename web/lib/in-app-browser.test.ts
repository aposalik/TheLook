import assert from "node:assert/strict";
import test from "node:test";
import { isInAppBrowser } from "./in-app-browser";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";

test("recognises browsers built into other apps", () => {
  for (const userAgent of [
    `${IPHONE} Mobile/22B83 Instagram 356.0.0.31.91 (iPhone16,1; iOS 18_1; en_US)`,
    `${IPHONE} Mobile/22B83 [FBAN/FBIOS;FBAV/489.0.0.51.107;FBDV/iPhone16,1]`,
    `${IPHONE} Mobile/22B83 musical_ly_37.0.0 JsSdk/2.0 NetType/WIFI BytedanceWebview/d8a21c6`,
    "Mozilla/5.0 (Linux; Android 15; Pixel 9 Build/AP4A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
  ]) assert.equal(isInAppBrowser(userAgent), true, userAgent);
});

test("leaves ordinary browsers alone", () => {
  for (const userAgent of [
    `${IPHONE} Version/18.1 Mobile/15E148 Safari/604.1`,
    `${IPHONE} CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1`,
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    `${MAC} AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36`,
    `${MAC} AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15`,
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  ]) assert.equal(isInAppBrowser(userAgent), false, userAgent);
});
