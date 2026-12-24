import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify as cryptoVerify } from "node:crypto";
import { buildCdpJwt } from "../src/middleware/x402.js";

describe("buildCdpJwt", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const rawPriv = privateKey.export({ format: "der", type: "pkcs8" }) as Buffer;
  const seed = rawPriv.subarray(rawPriv.length - 32);
  const pub = publicKey.export({ format: "der", type: "spki" }) as Buffer;
  const secret = Buffer.concat([seed, pub.subarray(pub.length - 32)]).toString("base64");

  test("signs a verifiable EdDSA token bound to method, host and path", () => {
    const url = new URL("https://api.cdp.coinbase.com/platform/v2/x402/verify");
    const jwt = buildCdpJwt("key-123", secret, "post", url, 1_700_000_000);
    const [h, c, s] = jwt.split(".");
    const header = JSON.parse(Buffer.from(h, "base64url").toString());
    const claims = JSON.parse(Buffer.from(c, "base64url").toString());
    assert.equal(header.alg, "EdDSA");
    assert.equal(header.kid, "key-123");
    assert.equal(claims.sub, "key-123");
    assert.deepEqual(claims.uris, ["POST api.cdp.coinbase.com/platform/v2/x402/verify"]);
    assert.equal(claims.exp - claims.nbf, 120);
    assert.equal(
      cryptoVerify(null, Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s, "base64url")),
      true,
    );
  });

  test("rejects a secret that is not a 64-byte Ed25519 key", () => {
    assert.throws(() =>
      buildCdpJwt("k", Buffer.from("short").toString("base64"), "POST", new URL("https://x.test/a")),
    );
  });
});
