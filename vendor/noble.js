// Bundled from @noble/curves and @noble/post-quantum (MIT, Paul Miller). Built by tools/vendor/build.mjs.
(() => {
  // node_modules/@noble/hashes/utils.js
  function isBytes(a) {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
  }
  var atitle = (title) => title ? `"${title}" ` : "";
  function anumber(n, title = "") {
    if (typeof n !== "number")
      throw new TypeError(atitle(title) + "expected number, got " + typeof n);
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
    return n;
  }
  function abool(value, title = "") {
    if (typeof value !== "boolean")
      throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
    return value;
  }
  function abytes(value, length, title = "") {
    if (isBytes(value) && (length === void 0 || value.length === length))
      return value;
    if (length !== void 0)
      anumber(length, "length");
    const bytes = isBytes(value);
    const ofLen = length !== void 0 ? ` of length ${length}` : "";
    const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
    const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
    if (!bytes)
      throw new TypeError(message);
    throw new RangeError(message);
  }
  function ahash(h) {
    if (typeof h !== "function" || typeof h.create !== "function")
      throw new TypeError("expected hash wrapped by utils.createHasher");
    if (Object.prototype.hasOwnProperty.call(h, "tupleMode") && h.tupleMode)
      throw new TypeError("expected a byte-stream hash");
    anumber(h.outputLen);
    anumber(h.blockLen);
    if (h.outputLen < 1 || h.blockLen < 1)
      throw new Error("hash blockLen / outputLen must be >= 1");
  }
  function aexists(instance, checkFinished = true) {
    if (checkFinished !== true && checkFinished !== false)
      throw new TypeError('"checkFinished" expected boolean, got type=' + typeof checkFinished);
    if (instance.destroyed)
      throw new Error("hash was destroyed");
    if (checkFinished && instance.finished)
      throw new Error("digest() was already called");
  }
  function aoutput(out, instance) {
    abytes(out, void 0, "output");
    const min = instance.outputLen;
    if (!(out.length >= min)) {
      throw new RangeError('"output" expected length >= ' + min);
    }
  }
  function _i32(arr) {
    return new Int32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
  }
  function clean(...arrays) {
    for (let i = 0; i < arrays.length; i++) {
      arrays[i].fill(0);
    }
  }
  function createView(arr) {
    return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
  }
  var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
  function byteSwap(word) {
    return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
  }
  function byteSwap32(arr) {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = byteSwap(arr[i]);
    }
    return arr;
  }
  var swap32IfBE = isLE ? (u) => u : byteSwap32;
  var hasHexBuiltin = /* @__PURE__ */ (() => (
    // @ts-ignore
    typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
  ))();
  var hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
  function bytesToHex(bytes) {
    abytes(bytes);
    if (hasHexBuiltin)
      return bytes.toHex();
    const batch = [];
    let hex = "";
    for (const byte of bytes) {
      batch.push(hexes[byte]);
      if (batch.length === 4096) {
        hex += batch.join("");
        batch.length = 0;
      }
    }
    return hex + batch.join("");
  }
  function asciiToBase16(ch) {
    return ch >= 48 && ch <= 57 ? ch - 48 : ch >= 65 && ch <= 70 ? ch - (65 - 10) : ch >= 97 && ch <= 102 ? ch - (97 - 10) : void 0;
  }
  function hexToBytes(hex) {
    if (typeof hex !== "string")
      throw new TypeError("hex string expected, got " + typeof hex);
    if (hasHexBuiltin) {
      try {
        return Uint8Array.fromHex(hex);
      } catch (error) {
        if (error instanceof SyntaxError)
          throw new RangeError(error.message);
        throw error;
      }
    }
    const hl = hex.length;
    const al = hl / 2;
    if (hl % 2)
      throw new RangeError("hex string expected, got unpadded hex of length " + hl);
    const array = new Uint8Array(al);
    for (let ai = 0, hi = 0; ai < al; ai++, hi += 2) {
      const n1 = asciiToBase16(hex.charCodeAt(hi));
      const n2 = asciiToBase16(hex.charCodeAt(hi + 1));
      if (n1 === void 0 || n2 === void 0) {
        const char = hex[hi] + hex[hi + 1];
        throw new RangeError('hex string expected, got non-hex character "' + char + '" at index ' + hi);
      }
      array[ai] = n1 * 16 + n2;
    }
    return array;
  }
  function concatBytes(...arrays) {
    let sum = 0;
    for (let i = 0; i < arrays.length; i++) {
      const a = arrays[i];
      abytes(a);
      sum += a.length;
    }
    const res = new Uint8Array(sum);
    for (let i = 0, pad = 0; i < arrays.length; i++) {
      const a = arrays[i];
      res.set(a, pad);
      pad += a.length;
    }
    return res;
  }
  function _wrapShortHash(stateful, maxLen, direct, onlyDefaultOpts = false) {
    const U8_PROTOTYPE = Uint8Array.prototype;
    const GET_PROTOTYPE = Object.getPrototypeOf;
    const IS_VIEW = ArrayBuffer.isView;
    const HAS_OWN = Object.prototype.hasOwnProperty;
    const GET_TAG = Object.getOwnPropertyDescriptor(GET_PROTOTYPE(U8_PROTOTYPE), Symbol.toStringTag).get;
    const oneShot = (msg, opts) => (
      // These intrinsic checks cannot invoke input-controlled code: Proxies fail isView before
      // getPrototypeOf, while subclasses, Buffer, cross-realm views, and forged metadata stay on the
      // stateful path. Passing all checks guarantees a plain Uint8Array, so abytes(msg) is skipped.
      onlyDefaultOpts && opts !== void 0 || !IS_VIEW(msg) || GET_PROTOTYPE(msg) !== U8_PROTOTYPE || GET_TAG.call(msg) !== "Uint8Array" || HAS_OWN.call(msg, "length") || HAS_OWN.call(msg, "buffer") || HAS_OWN.call(msg, "byteOffset") || HAS_OWN.call(msg, "byteLength") || msg.length > maxLen ? stateful(msg, opts) : direct(msg, msg.length)
    );
    return Object.freeze(Object.assign(oneShot, stateful));
  }
  function _initHasher(hashC, hashCons, info) {
    const tmp = hashCons(void 0);
    hashC.outputLen = tmp.outputLen;
    hashC.blockLen = tmp.blockLen;
    hashC.canXOF = tmp.canXOF;
    hashC.create = (opts) => hashCons(opts);
    if (info)
      Object.assign(hashC, info);
    return Object.freeze(hashC);
  }
  function _createHasher(hashCons, info) {
    const hashC = (msg, opts) => {
      const h = hashCons(opts);
      try {
        return h.update(msg).digest();
      } catch (error) {
        h.destroy();
        throw error;
      }
    };
    return _initHasher(hashC, hashCons, info);
  }
  function randomBytes(bytesLength = 32) {
    anumber(bytesLength, "bytesLength");
    const cr = typeof globalThis === "object" ? globalThis.crypto : null;
    if (typeof cr?.getRandomValues !== "function")
      throw new Error("crypto.getRandomValues must be defined");
    if (bytesLength > 65536)
      throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
    return cr.getRandomValues(new Uint8Array(bytesLength));
  }
  var oidNist = (suffix) => ({
    // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
    // Larger suffix values would need base-128 OID encoding and a different length byte.
    oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
  });

  // node_modules/@noble/hashes/sha3.js
  var SHA3_IOTA = /* @__PURE__ */ (() => {
    const t = new Int32Array(48);
    for (let round = 0, R = 1; round < 24; round++) {
      for (let j = 0; j < 7; j++) {
        R = (R << 1 ^ (R >> 7) * 113) & 255;
        if (R & 2) {
          if (j === 0)
            t[round] ^= 1;
          else
            t[round + 24] ^= 1 << (1 << j - 1) - 1;
        }
      }
    }
    return t;
  })();
  var SHA3_SCRATCH = /* @__PURE__ */ new Int32Array(50);
  var rotl = (x, s) => x << s | x >>> 32 - s;
  function keccakP1600BI(s, rounds) {
    const t = SHA3_SCRATCH;
    let v;
    let c0, c1, c2, c3, c4;
    let c5, c6, c7, c8, c9;
    let d0, d1, d2, d3, d4;
    let d5, d6, d7, d8, d9;
    let e0, e1, e2, e3, e4;
    c0 = s[0] ^ s[10] ^ s[20] ^ s[30] ^ s[40];
    c1 = s[1] ^ s[11] ^ s[21] ^ s[31] ^ s[41];
    c2 = s[2] ^ s[12] ^ s[22] ^ s[32] ^ s[42];
    c3 = s[3] ^ s[13] ^ s[23] ^ s[33] ^ s[43];
    c4 = s[4] ^ s[14] ^ s[24] ^ s[34] ^ s[44];
    c5 = s[5] ^ s[15] ^ s[25] ^ s[35] ^ s[45];
    c6 = s[6] ^ s[16] ^ s[26] ^ s[36] ^ s[46];
    c7 = s[7] ^ s[17] ^ s[27] ^ s[37] ^ s[47];
    c8 = s[8] ^ s[18] ^ s[28] ^ s[38] ^ s[48];
    c9 = s[9] ^ s[19] ^ s[29] ^ s[39] ^ s[49];
    const start = 24 - rounds;
    for (let round = start & ~1; round < 24; round++) {
      if (round < start)
        t.set(s);
      else {
        const a = s, b = t;
        d0 = rotl(c3, 1) ^ c8;
        d1 = c2 ^ c9;
        d2 = rotl(c5, 1) ^ c0;
        d3 = c4 ^ c1;
        d4 = rotl(c7, 1) ^ c2;
        d5 = c6 ^ c3;
        d6 = rotl(c9, 1) ^ c4;
        d7 = c8 ^ c5;
        d8 = rotl(c1, 1) ^ c6;
        d9 = c0 ^ c7;
        e0 = a[0] ^ d0;
        e1 = rotl(a[12] ^ d2, 22);
        e2 = rotl(a[25] ^ d5, 22);
        e3 = rotl(a[37] ^ d7, 11);
        e4 = rotl(a[48] ^ d8, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round];
        b[0] = v;
        c0 = v;
        v = e1 ^ ~e2 & e3;
        b[2] = v;
        c2 = v;
        v = ~e2 ^ (e3 | e4);
        b[4] = v;
        c4 = v;
        v = e3 ^ e4 & e0;
        b[6] = v;
        c6 = v;
        v = e4 ^ (e0 | e1);
        b[8] = v;
        c8 = v;
        e0 = rotl(a[6] ^ d6, 14);
        e1 = rotl(a[18] ^ d8, 10);
        e2 = rotl(a[21] ^ d1, 2);
        e3 = rotl(a[33] ^ d3, 23);
        e4 = rotl(a[45] ^ d5, 31);
        v = e0 ^ e1 & e2;
        b[10] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[12] = v;
        c2 ^= v;
        v = e2 ^ (~e3 | e4);
        b[14] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[16] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[18] = v;
        c8 ^= v;
        e0 = rotl(a[3] ^ d3, 1);
        e1 = rotl(a[14] ^ d4, 3);
        e2 = rotl(a[27] ^ d7, 13);
        e3 = rotl(a[38] ^ d8, 4);
        e4 = rotl(a[40] ^ d0, 9);
        v = e0 ^ e1 & e2;
        b[20] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[22] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[24] = v;
        c4 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[26] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[28] = v;
        c8 ^= v;
        e0 = rotl(a[9] ^ d9, 14);
        e1 = rotl(a[10] ^ d0, 18);
        e2 = rotl(a[22] ^ d2, 5);
        e3 = rotl(a[35] ^ d5, 8);
        e4 = rotl(a[46] ^ d6, 28);
        v = e0 ^ (e1 | e2);
        b[30] = v;
        c0 ^= v;
        v = e1 ^ e2 & ~e3;
        b[32] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[34] = v;
        c4 ^= v;
        v = e3 ^ (e4 | e0);
        b[36] = v;
        c6 ^= v;
        v = e4 ^ e0 & e1;
        b[38] = v;
        c8 ^= v;
        e0 = rotl(a[4] ^ d4, 31);
        e1 = rotl(a[17] ^ d7, 28);
        e2 = rotl(a[29] ^ d9, 20);
        e3 = rotl(a[31] ^ d1, 21);
        e4 = rotl(a[42] ^ d2, 1);
        v = e0 ^ e1 & e2;
        b[40] = v;
        c0 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[42] = v;
        c2 ^= v;
        v = e2 ^ (e3 | e4);
        b[44] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[46] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[48] = v;
        c8 ^= v;
        e0 = a[1] ^ d1;
        e1 = rotl(a[13] ^ d3, 22);
        e2 = rotl(a[24] ^ d4, 21);
        e3 = rotl(a[36] ^ d6, 10);
        e4 = rotl(a[49] ^ d9, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round + 24];
        b[1] = v;
        c1 = v;
        v = e1 ^ ~e2 & e3;
        b[3] = v;
        c3 = v;
        v = ~e2 ^ (e3 | e4);
        b[5] = v;
        c5 = v;
        v = e3 ^ e4 & e0;
        b[7] = v;
        c7 = v;
        v = e4 ^ (e0 | e1);
        b[9] = v;
        c9 = v;
        e0 = rotl(a[7] ^ d7, 14);
        e1 = rotl(a[19] ^ d9, 10);
        e2 = rotl(a[20] ^ d0, 1);
        e3 = rotl(a[32] ^ d2, 22);
        e4 = rotl(a[44] ^ d4, 30);
        v = e0 ^ e1 & e2;
        b[11] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[13] = v;
        c3 ^= v;
        v = e2 ^ (~e3 | e4);
        b[15] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[17] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[19] = v;
        c9 ^= v;
        e0 = a[2] ^ d2;
        e1 = rotl(a[15] ^ d5, 3);
        e2 = rotl(a[26] ^ d6, 12);
        e3 = rotl(a[39] ^ d9, 4);
        e4 = rotl(a[41] ^ d1, 9);
        v = e0 ^ e1 & e2;
        b[21] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[23] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[25] = v;
        c5 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[27] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[29] = v;
        c9 ^= v;
        e0 = rotl(a[8] ^ d8, 13);
        e1 = rotl(a[11] ^ d1, 18);
        e2 = rotl(a[23] ^ d3, 5);
        e3 = rotl(a[34] ^ d4, 7);
        e4 = rotl(a[47] ^ d7, 28);
        v = e0 ^ (e1 | e2);
        b[31] = v;
        c1 ^= v;
        v = e1 ^ e2 & ~e3;
        b[33] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[35] = v;
        c5 ^= v;
        v = e3 ^ (e4 | e0);
        b[37] = v;
        c7 ^= v;
        v = e4 ^ e0 & e1;
        b[39] = v;
        c9 ^= v;
        e0 = rotl(a[5] ^ d5, 31);
        e1 = rotl(a[16] ^ d6, 27);
        e2 = rotl(a[28] ^ d8, 19);
        e3 = rotl(a[30] ^ d0, 20);
        e4 = rotl(a[43] ^ d3, 1);
        v = e0 ^ e1 & e2;
        b[41] = v;
        c1 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[43] = v;
        c3 ^= v;
        v = e2 ^ (e3 | e4);
        b[45] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[47] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[49] = v;
        c9 ^= v;
      }
      round++;
      {
        const a = t, b = s;
        d0 = rotl(c3, 1) ^ c8;
        d1 = c2 ^ c9;
        d2 = rotl(c5, 1) ^ c0;
        d3 = c4 ^ c1;
        d4 = rotl(c7, 1) ^ c2;
        d5 = c6 ^ c3;
        d6 = rotl(c9, 1) ^ c4;
        d7 = c8 ^ c5;
        d8 = rotl(c1, 1) ^ c6;
        d9 = c0 ^ c7;
        e0 = a[0] ^ d0;
        e1 = rotl(a[12] ^ d2, 22);
        e2 = rotl(a[25] ^ d5, 22);
        e3 = rotl(a[37] ^ d7, 11);
        e4 = rotl(a[48] ^ d8, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round];
        b[0] = v;
        c0 = v;
        v = e1 ^ ~e2 & e3;
        b[2] = v;
        c2 = v;
        v = ~e2 ^ (e3 | e4);
        b[4] = v;
        c4 = v;
        v = e3 ^ e4 & e0;
        b[6] = v;
        c6 = v;
        v = e4 ^ (e0 | e1);
        b[8] = v;
        c8 = v;
        e0 = rotl(a[6] ^ d6, 14);
        e1 = rotl(a[18] ^ d8, 10);
        e2 = rotl(a[21] ^ d1, 2);
        e3 = rotl(a[33] ^ d3, 23);
        e4 = rotl(a[45] ^ d5, 31);
        v = e0 ^ e1 & e2;
        b[10] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[12] = v;
        c2 ^= v;
        v = e2 ^ (~e3 | e4);
        b[14] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[16] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[18] = v;
        c8 ^= v;
        e0 = rotl(a[3] ^ d3, 1);
        e1 = rotl(a[14] ^ d4, 3);
        e2 = rotl(a[27] ^ d7, 13);
        e3 = rotl(a[38] ^ d8, 4);
        e4 = rotl(a[40] ^ d0, 9);
        v = e0 ^ e1 & e2;
        b[20] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[22] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[24] = v;
        c4 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[26] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[28] = v;
        c8 ^= v;
        e0 = rotl(a[9] ^ d9, 14);
        e1 = rotl(a[10] ^ d0, 18);
        e2 = rotl(a[22] ^ d2, 5);
        e3 = rotl(a[35] ^ d5, 8);
        e4 = rotl(a[46] ^ d6, 28);
        v = e0 ^ (e1 | e2);
        b[30] = v;
        c0 ^= v;
        v = e1 ^ e2 & ~e3;
        b[32] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[34] = v;
        c4 ^= v;
        v = e3 ^ (e4 | e0);
        b[36] = v;
        c6 ^= v;
        v = e4 ^ e0 & e1;
        b[38] = v;
        c8 ^= v;
        e0 = rotl(a[4] ^ d4, 31);
        e1 = rotl(a[17] ^ d7, 28);
        e2 = rotl(a[29] ^ d9, 20);
        e3 = rotl(a[31] ^ d1, 21);
        e4 = rotl(a[42] ^ d2, 1);
        v = e0 ^ e1 & e2;
        b[40] = v;
        c0 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[42] = v;
        c2 ^= v;
        v = e2 ^ (e3 | e4);
        b[44] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[46] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[48] = v;
        c8 ^= v;
        e0 = a[1] ^ d1;
        e1 = rotl(a[13] ^ d3, 22);
        e2 = rotl(a[24] ^ d4, 21);
        e3 = rotl(a[36] ^ d6, 10);
        e4 = rotl(a[49] ^ d9, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round + 24];
        b[1] = v;
        c1 = v;
        v = e1 ^ ~e2 & e3;
        b[3] = v;
        c3 = v;
        v = ~e2 ^ (e3 | e4);
        b[5] = v;
        c5 = v;
        v = e3 ^ e4 & e0;
        b[7] = v;
        c7 = v;
        v = e4 ^ (e0 | e1);
        b[9] = v;
        c9 = v;
        e0 = rotl(a[7] ^ d7, 14);
        e1 = rotl(a[19] ^ d9, 10);
        e2 = rotl(a[20] ^ d0, 1);
        e3 = rotl(a[32] ^ d2, 22);
        e4 = rotl(a[44] ^ d4, 30);
        v = e0 ^ e1 & e2;
        b[11] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[13] = v;
        c3 ^= v;
        v = e2 ^ (~e3 | e4);
        b[15] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[17] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[19] = v;
        c9 ^= v;
        e0 = a[2] ^ d2;
        e1 = rotl(a[15] ^ d5, 3);
        e2 = rotl(a[26] ^ d6, 12);
        e3 = rotl(a[39] ^ d9, 4);
        e4 = rotl(a[41] ^ d1, 9);
        v = e0 ^ e1 & e2;
        b[21] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[23] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[25] = v;
        c5 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[27] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[29] = v;
        c9 ^= v;
        e0 = rotl(a[8] ^ d8, 13);
        e1 = rotl(a[11] ^ d1, 18);
        e2 = rotl(a[23] ^ d3, 5);
        e3 = rotl(a[34] ^ d4, 7);
        e4 = rotl(a[47] ^ d7, 28);
        v = e0 ^ (e1 | e2);
        b[31] = v;
        c1 ^= v;
        v = e1 ^ e2 & ~e3;
        b[33] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[35] = v;
        c5 ^= v;
        v = e3 ^ (e4 | e0);
        b[37] = v;
        c7 ^= v;
        v = e4 ^ e0 & e1;
        b[39] = v;
        c9 ^= v;
        e0 = rotl(a[5] ^ d5, 31);
        e1 = rotl(a[16] ^ d6, 27);
        e2 = rotl(a[28] ^ d8, 19);
        e3 = rotl(a[30] ^ d0, 20);
        e4 = rotl(a[43] ^ d3, 1);
        v = e0 ^ e1 & e2;
        b[41] = v;
        c1 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[43] = v;
        c3 ^= v;
        v = e2 ^ (e3 | e4);
        b[45] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[47] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[49] = v;
        c9 ^= v;
      }
    }
  }
  function unshuffle32(x) {
    let t = (x ^ x >>> 1) & 572662306;
    x ^= t ^ t << 1;
    t = (x ^ x >>> 2) & 202116108;
    x ^= t ^ t << 2;
    t = (x ^ x >>> 4) & 15728880;
    x ^= t ^ t << 4;
    t = (x ^ x >>> 8) & 65280;
    return x ^ t ^ t << 8;
  }
  function shuffle32(x) {
    let t = (x ^ x >>> 8) & 65280;
    x ^= t ^ t << 8;
    t = (x ^ x >>> 4) & 15728880;
    x ^= t ^ t << 4;
    t = (x ^ x >>> 2) & 202116108;
    x ^= t ^ t << 2;
    t = (x ^ x >>> 1) & 572662306;
    return x ^ t ^ t << 1;
  }
  function toBI(s, words) {
    for (let i = 0; i < words; i += 2) {
      const lo = unshuffle32(s[i]);
      const hi = unshuffle32(s[i + 1]);
      s[i] = lo & 65535 | hi << 16;
      s[i + 1] = lo >>> 16 | hi & 4294901760;
    }
  }
  function fromBI(s, words) {
    for (let i = 0; i < words; i += 2) {
      const ev = s[i];
      const od = s[i + 1];
      s[i] = shuffle32(ev & 65535 | od << 16);
      s[i + 1] = shuffle32(ev >>> 16 | od & 4294901760);
    }
  }
  function flipLC(s) {
    s[2] = ~s[2];
    s[3] = ~s[3];
    s[14] = ~s[14];
    s[15] = ~s[15];
    s[16] = ~s[16];
    s[17] = ~s[17];
    s[28] = ~s[28];
    s[29] = ~s[29];
    s[34] = ~s[34];
    s[35] = ~s[35];
    s[44] = ~s[44];
    s[45] = ~s[45];
  }
  function wipeScratch() {
    for (let i = 0; i < 50; i++)
      SHA3_SCRATCH[i] = 0;
  }
  function keccakP1600(s, rounds) {
    toBI(s, 50);
    flipLC(s);
    keccakP1600BI(s, rounds);
    flipLC(s);
    fromBI(s, 50);
    wipeScratch();
  }
  var setBytes = Uint8Array.prototype.set;
  var checkRounds = (rounds) => {
    anumber(rounds, "rounds");
    if (rounds < 1 || rounds > 24)
      throw new Error('"rounds" expected integer 1..24');
  };
  function keccakP(s, rounds = 24) {
    if (!(s instanceof Uint32Array))
      throw new TypeError('"s" expected Uint32Array(50), got type=' + typeof s);
    if (s.length !== 50)
      throw new RangeError('"s" expected Uint32Array(50), got length=' + s.length);
    checkRounds(rounds);
    keccakP1600(_i32(s), rounds);
  }

  // node_modules/@noble/post-quantum/utils.js
  /*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) */
  var abytesDoc = abytes;
  var randomBytes2 = randomBytes;
  function aobject(value, title = "object") {
    if (value === null || typeof value !== "object" || Array.isArray(value) || Object.prototype.toString.call(value) !== "[object Object]")
      throw new TypeError(title === "object" ? "expected valid options object" : `"${title}" expected object, got type=${typeof value}`);
    return value;
  }
  function equalBytes(a, b) {
    a = abytes(a);
    b = abytes(b);
    if (a.length !== b.length)
      return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++)
      diff |= a[i] ^ b[i];
    return diff === 0;
  }
  function copyBytes(bytes) {
    return new Uint8Array(abytes(bytes));
  }
  function validateOpts(opts) {
    if (isBytes(opts))
      throw new TypeError('"opts" expected object, got Uint8Array');
    if (ArrayBuffer.isView(opts))
      throw new TypeError('"opts" expected object, got ArrayBuffer view');
    aobject(opts, "opts");
  }
  var hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function getOwnOption(opts, key) {
    if (hasOwn(opts, key))
      return opts[key];
    if (!(key in opts))
      return void 0;
    for (let p = Object.getPrototypeOf(opts); p !== null; p = Object.getPrototypeOf(p)) {
      if (!hasOwn(p, key))
        continue;
      if (p === Object.prototype)
        return void 0;
      throw new TypeError(`"${key}" option must be an own property`);
    }
    return void 0;
  }
  var VER_OPT_KEYS = /* @__PURE__ */ Object.freeze([
    "context"
  ]);
  var SIG_OPT_KEYS = /* @__PURE__ */ Object.freeze([
    "context",
    "extraEntropy"
  ]);
  function checkOptKeys(opts, allowed) {
    validateOpts(opts);
    for (const k of Object.keys(opts)) {
      if (allowed.includes(k))
        continue;
      if (opts[k] === void 0)
        continue;
      throw new TypeError('unexpected option "' + String(k) + '"; expected one of: ' + allowed.join(", "));
    }
    const normalized = /* @__PURE__ */ Object.create(null);
    for (const k of allowed) {
      const v = getOwnOption(opts, k);
      if (v !== void 0)
        normalized[k] = v;
    }
    return Object.freeze(normalized);
  }
  function validateVerOpts(opts, allowed = VER_OPT_KEYS) {
    const normalized = checkOptKeys(opts, allowed);
    if (normalized.context !== void 0)
      abytes(normalized.context, void 0, "opts.context");
    return normalized;
  }
  function validateSigOpts(opts, allowed = SIG_OPT_KEYS) {
    const normalized = checkOptKeys(opts, allowed);
    if (normalized.context !== void 0)
      abytes(normalized.context, void 0, "opts.context");
    if (normalized.extraEntropy !== false && normalized.extraEntropy !== void 0)
      abytes(normalized.extraEntropy, void 0, "opts.extraEntropy");
    return normalized;
  }
  function cleanBytes(...list) {
    for (const t of list) {
      if (Array.isArray(t))
        for (const b of t)
          b.fill(0);
      else
        t.fill(0);
    }
  }
  var EMPTY = /* @__PURE__ */ Uint8Array.of();
  function getMessage(msg, ctx = EMPTY) {
    abytes(msg, void 0, "msg");
    abytes(ctx, void 0, "ctx");
    if (ctx.length > 255)
      throw new RangeError("context should be 255 bytes or less");
    return concatBytes(new Uint8Array([0, ctx.length]), ctx, msg);
  }
  var oidNistP = /* @__PURE__ */ Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2]);
  var XOF_OID_OUTPUT_LEN = /* @__PURE__ */ (() => ({
    "060960864801650304020b": 32,
    // id-shake128, SHAKE128(M, 256)
    "060960864801650304020c": 64
    // id-shake256, SHAKE256(M, 512)
  }))();
  function checkHash(hash, requiredStrength = 0) {
    if (typeof hash !== "function" || typeof hash.create !== "function")
      throw new TypeError('"hash" expected hash function, got type=' + typeof hash);
    ahash(hash);
    anumber(requiredStrength, "requiredStrength");
    const oid = hash.oid;
    abytes(oid, void 0, "hash.oid");
    if (!equalBytes(oid.subarray(0, 10), oidNistP))
      throw new Error('"hash.oid" is invalid: expected NIST hash');
    const xofLen = XOF_OID_OUTPUT_LEN[bytesToHex(oid)];
    if (xofLen !== void 0 && hash.outputLen !== xofLen) {
      throw new Error("Pre-hash XOF output length must be " + xofLen + " bytes for this OID, got: " + hash.outputLen);
    }
    const collisionResistance = hash.outputLen * 8 / 2;
    if (requiredStrength > collisionResistance) {
      throw new Error("Pre-hash security strength too low: " + collisionResistance + ", required: " + requiredStrength);
    }
  }
  function getMessagePrehash(hash, msg, ctx = EMPTY) {
    checkHash(hash);
    abytes(msg, void 0, "msg");
    abytes(ctx, void 0, "ctx");
    if (ctx.length > 255)
      throw new RangeError("context should be 255 bytes or less");
    const { outputLen, oid } = hash;
    const hashed = abytes(hash(msg), outputLen, "hash(msg)");
    return concatBytes(new Uint8Array([1, ctx.length]), ctx, oid, hashed);
  }

  // node_modules/@noble/post-quantum/ml-dsa.js
  /*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) */
  var INTERNAL_SIG_OPT_KEYS = /* @__PURE__ */ Object.freeze([
    "extraEntropy",
    "externalMu"
  ]);
  var INTERNAL_VER_OPT_KEYS = /* @__PURE__ */ Object.freeze(["externalMu"]);
  function validateInternalOpts(opts, allowed) {
    const normalized = checkOptKeys(opts, allowed);
    if (normalized.externalMu !== void 0)
      abool(normalized.externalMu, "opts.externalMu");
    return normalized;
  }
  var N = 256;
  var Q = 8380417;
  var Q_HALF = 4190208;
  var ROOT_OF_UNITY = 1753;
  var F = 8347681;
  var F_S = -32736;
  var D = 13;
  var T0_BIAS = 4096;
  var GAMMA1_17 = 131072;
  var GAMMA1_19 = 524288;
  var GAMMA2_1 = Math.floor((Q - 1) / 88) | 0;
  var GAMMA2_2 = Math.floor((Q - 1) / 32) | 0;
  var PARAMS = /* @__PURE__ */ (() => Object.freeze({
    2: Object.freeze({
      K: 4,
      L: 4,
      D,
      GAMMA1: 2 ** 17,
      GAMMA2: GAMMA2_1,
      TAU: 39,
      ETA: 2,
      OMEGA: 80
    }),
    3: Object.freeze({
      K: 6,
      L: 5,
      D,
      GAMMA1: 2 ** 19,
      GAMMA2: GAMMA2_2,
      TAU: 49,
      ETA: 4,
      OMEGA: 55
    }),
    5: Object.freeze({
      K: 8,
      L: 7,
      D,
      GAMMA1: 2 ** 19,
      GAMMA2: GAMMA2_2,
      TAU: 60,
      ETA: 2,
      OMEGA: 75
    })
  }))();
  var NTT_TABLES = /* @__PURE__ */ (() => {
    const pows = new Int32Array(N);
    pows[0] = 1;
    for (let i = 1; i < N; i++)
      pows[i] = pows[i - 1] * ROOT_OF_UNITY % Q;
    const zetasS = new Int32Array(N);
    const zetasF = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let brv = 0;
      for (let b = 0, x = i; b < 8; b++, x >>= 1)
        brv = brv << 1 | x & 1;
      const z = pows[brv];
      const zs = z > Q_HALF ? z - Q : z;
      zetasS[i] = zs;
      zetasF[i] = zs / Q;
    }
    const z1Raw = pows[128];
    const z1fRaw = z1Raw * F % Q;
    const z1fS = z1fRaw > Q_HALF ? z1fRaw - Q : z1fRaw;
    return { zetasS, zetasF, z1fS, z1fF: z1fS / Q, invQ: 1 / Q, fF: F_S / Q };
  })();
  function nttForward(a, off) {
    const { zetasS, zetasF } = NTT_TABLES;
    let k = 0;
    for (let len = 128; len >= 2; len >>= 2) {
      const half = len >> 1, step = len << 1;
      for (let start = 0; start < N; start += step) {
        const z0 = zetasS[++k], z0F = zetasF[k], k1 = k << 1;
        const z1 = zetasS[k1], z1F = zetasF[k1], z2 = zetasS[k1 + 1], z2F = zetasF[k1 + 1];
        for (let j = off + start, end = off + start + half; j < end; j++) {
          const j1 = j + half, j2 = j + len, j3 = j2 + half;
          const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
          const t2 = Math.imul(x2, z0) - Math.imul(x2 * z0F | 0, Q) | 0;
          const t3 = Math.imul(x3, z0) - Math.imul(x3 * z0F | 0, Q) | 0;
          const y0 = x0 + t2 | 0, y2 = x0 - t2 | 0, y1 = x1 + t3 | 0, y3 = x1 - t3 | 0;
          const u1 = Math.imul(y1, z1) - Math.imul(y1 * z1F | 0, Q) | 0;
          const u3 = Math.imul(y3, z2) - Math.imul(y3 * z2F | 0, Q) | 0;
          a[j] = y0 + u1 | 0;
          a[j1] = y0 - u1 | 0;
          a[j2] = y2 + u3 | 0;
          a[j3] = y2 - u3 | 0;
        }
      }
      k += N / len;
    }
  }
  function nttInverse(a, off) {
    const { zetasS, zetasF, z1fS, z1fF, fF } = NTT_TABLES;
    for (let len = 1; len < 64; len <<= 2) {
      const dbl = len << 1, step = len << 2;
      for (let start = 0, kp = 128 / len - 1; start < N; start += step, kp--) {
        const kR = kp << 1, kL = kR + 1;
        const zL2 = zetasS[kL], zLF2 = zetasF[kL], zR2 = zetasS[kR], zRF2 = zetasF[kR];
        const zP = zetasS[kp], zPF = zetasF[kp];
        for (let j = off + start, end = off + start + len; j < end; j++) {
          const j1 = j + len, j2 = j + dbl, j3 = j2 + len;
          const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
          const y0 = x0 + x1 | 0, d0 = x1 - x0 | 0;
          const y1 = Math.imul(d0, zL2) - Math.imul(d0 * zLF2 | 0, Q) | 0;
          const y2 = x2 + x3 | 0, d1 = x3 - x2 | 0;
          const y3 = Math.imul(d1, zR2) - Math.imul(d1 * zRF2 | 0, Q) | 0;
          a[j] = y0 + y2 | 0;
          const d2 = y2 - y0 | 0;
          a[j2] = Math.imul(d2, zP) - Math.imul(d2 * zPF | 0, Q) | 0;
          a[j1] = y1 + y3 | 0;
          const d3 = y3 - y1 | 0;
          a[j3] = Math.imul(d3, zP) - Math.imul(d3 * zPF | 0, Q) | 0;
        }
      }
    }
    const zL = zetasS[3], zLF = zetasF[3], zR = zetasS[2], zRF = zetasF[2];
    for (let j = off, end = off + 64; j < end; j++) {
      const j1 = j + 64, j2 = j + 128, j3 = j + 192;
      const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
      const y0 = x0 + x1 | 0, d0 = x1 - x0 | 0;
      const y1 = Math.imul(d0, zL) - Math.imul(d0 * zLF | 0, Q) | 0;
      const y2 = x2 + x3 | 0, d1 = x3 - x2 | 0;
      const y3 = Math.imul(d1, zR) - Math.imul(d1 * zRF | 0, Q) | 0;
      const s0 = y0 + y2 | 0, d2 = y2 - y0 | 0;
      a[j] = Math.imul(s0, F_S) - Math.imul(s0 * fF | 0, Q) | 0;
      a[j2] = Math.imul(d2, z1fS) - Math.imul(d2 * z1fF | 0, Q) | 0;
      const s1 = y1 + y3 | 0, d3 = y3 - y1 | 0;
      a[j1] = Math.imul(s1, F_S) - Math.imul(s1 * fF | 0, Q) | 0;
      a[j3] = Math.imul(d3, z1fS) - Math.imul(d3 * z1fF | 0, Q) | 0;
    }
  }
  function mulNTTInto(dst, a, aOff, b) {
    const { invQ } = NTT_TABLES;
    for (let i = 0; i < N; i++) {
      const ai = a[aOff + i];
      const bi = b[i];
      const q = ai * bi * invQ | 0;
      dst[i] = Math.imul(ai, bi) - Math.imul(q, Q) | 0;
    }
  }
  function polyChknormCentered(p, off, B) {
    let bad = 0;
    for (let i = off; i < off + N; i++) {
      const v = p[i];
      const m = v >> 31;
      const abs = (v ^ m) - m;
      bad |= B - 1 - abs >> 31;
    }
    return bad !== 0;
  }
  function polyCenter(p) {
    for (let c = 0; c < N; c++) {
      let t = p[c];
      t = t + (t >> 31 & Q) | 0;
      p[c] = t - (Q_HALF - t >> 31 & Q) | 0;
    }
  }
  function power2RoundInto(t1, t0, t, s2, s2Off) {
    for (let c = 0; c < N; c++) {
      let v = t[c] + s2[s2Off + c] | 0;
      v = v + (v >> 31 & Q) | 0;
      v = v + (v >> 31 & Q) | 0;
      v = v - (Q - 1 - v >> 31 & Q) | 0;
      const r1 = v + 4095 >> D;
      t1[c] = r1;
      t0[c] = v - (r1 << D);
    }
  }
  function packT1(out, outOff, p) {
    for (let i = 0; i < 64; i++) {
      const j = i << 2, o = outOff + i * 5;
      const t0 = p[j], t1 = p[j + 1], t2 = p[j + 2], t3 = p[j + 3];
      out[o] = t0;
      out[o + 1] = t0 >> 8 | t1 << 2;
      out[o + 2] = t1 >> 6 | t2 << 4;
      out[o + 3] = t2 >> 4 | t3 << 6;
      out[o + 4] = t3 >> 2;
    }
  }
  function unpackT1(out, src, srcOff) {
    for (let i = 0; i < 64; i++) {
      const j = i << 2, o = srcOff + i * 5;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4];
      out[j] = b0 | (b1 & 3) << 8;
      out[j + 1] = b1 >> 2 | (b2 & 15) << 6;
      out[j + 2] = b2 >> 4 | (b3 & 63) << 4;
      out[j + 3] = b3 >> 6 | b4 << 2;
    }
  }
  function packT0(out, outOff, p) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = outOff + i * 13;
      const t0 = T0_BIAS - p[j], t1 = T0_BIAS - p[j + 1], t2 = T0_BIAS - p[j + 2], t3 = T0_BIAS - p[j + 3], t4 = T0_BIAS - p[j + 4], t5 = T0_BIAS - p[j + 5], t6 = T0_BIAS - p[j + 6], t7 = T0_BIAS - p[j + 7];
      out[o] = t0;
      out[o + 1] = t0 >> 8 | t1 << 5;
      out[o + 2] = t1 >> 3;
      out[o + 3] = t1 >> 11 | t2 << 2;
      out[o + 4] = t2 >> 6 | t3 << 7;
      out[o + 5] = t3 >> 1;
      out[o + 6] = t3 >> 9 | t4 << 4;
      out[o + 7] = t4 >> 4;
      out[o + 8] = t4 >> 12 | t5 << 1;
      out[o + 9] = t5 >> 7 | t6 << 6;
      out[o + 10] = t6 >> 2;
      out[o + 11] = t6 >> 10 | t7 << 3;
      out[o + 12] = t7 >> 5;
    }
  }
  function unpackT0(out, outOff, src, srcOff) {
    for (let i = 0; i < 32; i++) {
      const j = outOff + (i << 3), o = srcOff + i * 13;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4], b5 = src[o + 5], b6 = src[o + 6], b7 = src[o + 7], b8 = src[o + 8], b9 = src[o + 9], b10 = src[o + 10], b11 = src[o + 11], b12 = src[o + 12];
      out[j] = T0_BIAS - (b0 | (b1 & 31) << 8);
      out[j + 1] = T0_BIAS - (b1 >> 5 | b2 << 3 | (b3 & 3) << 11);
      out[j + 2] = T0_BIAS - (b3 >> 2 | (b4 & 127) << 6);
      out[j + 3] = T0_BIAS - (b4 >> 7 | b5 << 1 | (b6 & 15) << 9);
      out[j + 4] = T0_BIAS - (b6 >> 4 | b7 << 4 | (b8 & 1) << 12);
      out[j + 5] = T0_BIAS - (b8 >> 1 | (b9 & 63) << 7);
      out[j + 6] = T0_BIAS - (b9 >> 6 | b10 << 2 | (b11 & 7) << 10);
      out[j + 7] = T0_BIAS - (b11 >> 3 | b12 << 5);
    }
  }
  function packEta2(out, outOff, p, pOff) {
    for (let i = 0; i < 32; i++) {
      const j = pOff + (i << 3), o = outOff + i * 3;
      const t0 = 2 - p[j], t1 = 2 - p[j + 1], t2 = 2 - p[j + 2], t3 = 2 - p[j + 3], t4 = 2 - p[j + 4], t5 = 2 - p[j + 5], t6 = 2 - p[j + 6], t7 = 2 - p[j + 7];
      out[o] = t0 | t1 << 3 | t2 << 6;
      out[o + 1] = t2 >> 2 | t3 << 1 | t4 << 4 | t5 << 7;
      out[o + 2] = t5 >> 1 | t6 << 2 | t7 << 5;
    }
  }
  function unpackEta2(out, outOff, src, srcOff) {
    for (let i = 0; i < 32; i++) {
      const j = outOff + (i << 3), o = srcOff + i * 3;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2];
      const t0 = b0 & 7, t1 = b0 >> 3 & 7, t2 = b0 >> 6 | (b1 & 1) << 2, t3 = b1 >> 1 & 7, t4 = b1 >> 4 & 7, t5 = b1 >> 7 | (b2 & 3) << 1, t6 = b2 >> 2 & 7, t7 = b2 >> 5;
      if ((t0 | t1 | t2 | t3 | t4 | t5 | t6 | t7) > 4 && (t0 > 4 || t1 > 4 || t2 > 4 || t3 > 4 || t4 > 4 || t5 > 4 || t6 > 4 || t7 > 4))
        throw new Error("malformed key s1/s2 outside of ETA range [-2, 2]");
      out[j] = 2 - t0;
      out[j + 1] = 2 - t1;
      out[j + 2] = 2 - t2;
      out[j + 3] = 2 - t3;
      out[j + 4] = 2 - t4;
      out[j + 5] = 2 - t5;
      out[j + 6] = 2 - t6;
      out[j + 7] = 2 - t7;
    }
  }
  function packEta4(out, outOff, p, pOff) {
    for (let i = 0; i < 128; i++) {
      const j = pOff + (i << 1), o = outOff + i;
      const t0 = 4 - p[j], t1 = 4 - p[j + 1];
      out[o] = t0 | t1 << 4;
    }
  }
  function unpackEta4(out, outOff, src, srcOff) {
    for (let i = 0; i < 128; i++) {
      const j = outOff + (i << 1), o = srcOff + i;
      const b0 = src[o];
      const t0 = b0 & 15, t1 = b0 >> 4;
      if (t0 > 8 || t1 > 8)
        throw new Error("malformed key s1/s2 outside of ETA range [-4, 4]");
      out[j] = 4 - t0;
      out[j + 1] = 4 - t1;
    }
  }
  function packZ18(out, outOff, p, pOff) {
    for (let i = 0; i < 64; i++) {
      const j = pOff + (i << 2), o = outOff + i * 9;
      const t0 = GAMMA1_17 - p[j], t1 = GAMMA1_17 - p[j + 1], t2 = GAMMA1_17 - p[j + 2], t3 = GAMMA1_17 - p[j + 3];
      out[o] = t0;
      out[o + 1] = t0 >> 8;
      out[o + 2] = t0 >> 16 | t1 << 2;
      out[o + 3] = t1 >> 6;
      out[o + 4] = t1 >> 14 | t2 << 4;
      out[o + 5] = t2 >> 4;
      out[o + 6] = t2 >> 12 | t3 << 6;
      out[o + 7] = t3 >> 2;
      out[o + 8] = t3 >> 10;
    }
  }
  function unpackZ18(out, outOff, src, srcOff) {
    for (let i = 0; i < 64; i++) {
      const j = outOff + (i << 2), o = srcOff + i * 9;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4], b5 = src[o + 5], b6 = src[o + 6], b7 = src[o + 7], b8 = src[o + 8];
      out[j] = GAMMA1_17 - (b0 | b1 << 8 | (b2 & 3) << 16);
      out[j + 1] = GAMMA1_17 - (b2 >> 2 | b3 << 6 | (b4 & 15) << 14);
      out[j + 2] = GAMMA1_17 - (b4 >> 4 | b5 << 4 | (b6 & 63) << 12);
      out[j + 3] = GAMMA1_17 - (b6 >> 6 | b7 << 2 | b8 << 10);
    }
  }
  function packZ20(out, outOff, p, pOff) {
    for (let i = 0; i < 128; i++) {
      const j = pOff + (i << 1), o = outOff + i * 5;
      const t0 = GAMMA1_19 - p[j], t1 = GAMMA1_19 - p[j + 1];
      out[o] = t0;
      out[o + 1] = t0 >> 8;
      out[o + 2] = t0 >> 16 | t1 << 4;
      out[o + 3] = t1 >> 4;
      out[o + 4] = t1 >> 12;
    }
  }
  function unpackZ20(out, outOff, src, srcOff) {
    for (let i = 0; i < 128; i++) {
      const j = outOff + (i << 1), o = srcOff + i * 5;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4];
      out[j] = GAMMA1_19 - (b0 | b1 << 8 | (b2 & 15) << 16);
      out[j + 1] = GAMMA1_19 - (b2 >> 4 | b3 << 4 | b4 << 12);
    }
  }
  function newSponge() {
    const buf = new ArrayBuffer(200);
    return { st: new Uint8Array(buf), st32: new Uint32Array(buf) };
  }
  function permute(st32) {
    swap32IfBE(st32);
    keccakP(st32);
    swap32IfBE(st32);
  }
  function shake256Absorb(sp, in1, in2, in3) {
    const { st, st32 } = sp;
    st32.fill(0);
    let pos = 0;
    const absorb = (buf) => {
      const len = buf.length;
      let i = 0;
      if (pos === 0 && (buf.byteOffset & 3) === 0 && len >= 136) {
        const b32 = new Uint32Array(buf.buffer, buf.byteOffset, len >> 2);
        let w = 0;
        while (len - i >= 136) {
          for (let k = 0; k < 34; k++)
            st32[k] ^= b32[w + k];
          permute(st32);
          w += 34;
          i += 136;
        }
      }
      while (i < len) {
        st[pos++] ^= buf[i++];
        if (pos === 136) {
          permute(st32);
          pos = 0;
        }
      }
    };
    absorb(in1);
    if (in2)
      absorb(in2);
    if (in3)
      absorb(in3);
    st[pos] ^= 31;
    st[135] ^= 128;
    permute(st32);
  }
  function shake256Fixed(sp, in1, in2, in3, out) {
    shake256Absorb(sp, in1, in2, in3);
    const { st, st32 } = sp;
    let pos = 0;
    const len = out.length;
    while (pos < len) {
      if (pos > 0)
        permute(st32);
      const take = Math.min(136, len - pos);
      out.set(st.subarray(0, take), pos);
      pos += take;
    }
  }
  function expandPolyA(sp, rho, j, i, out, outOff) {
    const { st, st32 } = sp;
    st32.fill(0);
    st.set(rho, 0);
    st[32] = j;
    st[33] = i;
    st[34] = 31;
    st[167] = 128;
    let cnt = 0;
    while (cnt < N) {
      permute(st32);
      for (let p = 0; p < 168 && cnt < N; p += 3) {
        const t = (st[p] | st[p + 1] << 8 | st[p + 2] << 16) & 8388607;
        if (t < Q)
          out[outOff + cnt++] = t;
      }
    }
  }
  function expandPolyAMAC(sp, rho, j, i, acc, sHat, sOff) {
    const { st, st32 } = sp;
    st32.fill(0);
    st.set(rho, 0);
    st[32] = j;
    st[33] = i;
    st[34] = 31;
    st[167] = 128;
    let cnt = 0;
    while (cnt < N) {
      permute(st32);
      for (let p = 0; p < 168 && cnt < N; p += 3) {
        const t = (st[p] | st[p + 1] << 8 | st[p + 2] << 16) & 8388607;
        if (t < Q) {
          acc[cnt] += t * sHat[sOff + cnt];
          cnt++;
        }
      }
    }
  }
  function expandEta(sp, rhoPrime, nonce, eta, out, outOff) {
    const { st, st32 } = sp;
    st32.fill(0);
    st.set(rhoPrime, 0);
    st[64] = nonce & 255;
    st[65] = nonce >> 8 & 255;
    st[66] = 31;
    st[135] = 128;
    let cnt = 0;
    if (eta === 2) {
      while (cnt < N) {
        permute(st32);
        for (let p = 0; p < 136 && cnt < N; p++) {
          const b = st[p];
          const t0 = b & 15;
          const t1 = b >> 4;
          if (t0 < 15)
            out[outOff + cnt++] = 2 - (t0 - (205 * t0 >> 10) * 5);
          if (t1 < 15 && cnt < N)
            out[outOff + cnt++] = 2 - (t1 - (205 * t1 >> 10) * 5);
        }
      }
    } else {
      while (cnt < N) {
        permute(st32);
        for (let p = 0; p < 136 && cnt < N; p++) {
          const b = st[p];
          const t0 = b & 15;
          const t1 = b >> 4;
          if (t0 < 9)
            out[outOff + cnt++] = 4 - t0;
          if (t1 < 9 && cnt < N)
            out[outOff + cnt++] = 4 - t1;
        }
      }
    }
  }
  function sampleInBall(sp, seed, tau, out) {
    out.fill(0);
    shake256Absorb(sp, seed, null, null);
    const { st, st32 } = sp;
    let signsLo = (st[0] | st[1] << 8 | st[2] << 16 | st[3] << 24) >>> 0;
    let signsHi = (st[4] | st[5] << 8 | st[6] << 16 | st[7] << 24) >>> 0;
    let pos = 8;
    const start = N - tau;
    for (let i = start; i < N; i++) {
      let b;
      do {
        if (pos >= 136) {
          permute(st32);
          pos = 0;
        }
        b = st[pos++];
      } while (b > i);
      out[i] = out[b];
      const bit = i - start < 32 ? signsLo & 1 : signsHi & 1;
      if (i - start < 32)
        signsLo >>>= 1;
      else
        signsHi >>>= 1;
      out[b] = 1 - (bit << 1);
    }
  }
  function getRounding(GAMMA2) {
    const isGamma2_2 = GAMMA2 === GAMMA2_2;
    const ALPHA = 2 * GAMMA2;
    const highBitsAndPackW1 = (w, wOff, w1, w1Out, w1PackOff) => {
      if (isGamma2_2) {
        for (let c = 0; c < N; c += 2) {
          let v0 = w[wOff + c];
          v0 = v0 + (v0 >> 31 & Q) | 0;
          v0 = v0 - (Q - 1 - v0 >> 31 & Q) | 0;
          w[wOff + c] = v0;
          const h0 = Math.imul(v0 + 127 >> 7, 1025) + (1 << 21) >> 22 & 15;
          w1[wOff + c] = h0;
          let v1 = w[wOff + c + 1];
          v1 = v1 + (v1 >> 31 & Q) | 0;
          v1 = v1 - (Q - 1 - v1 >> 31 & Q) | 0;
          w[wOff + c + 1] = v1;
          const h1 = Math.imul(v1 + 127 >> 7, 1025) + (1 << 21) >> 22 & 15;
          w1[wOff + c + 1] = h1;
          w1Out[w1PackOff++] = h0 | h1 << 4;
        }
      } else {
        for (let c = 0; c < N; c += 4) {
          let v0 = w[wOff + c];
          v0 = v0 + (v0 >> 31 & Q) | 0;
          v0 = v0 - (Q - 1 - v0 >> 31 & Q) | 0;
          w[wOff + c] = v0;
          let h0 = Math.imul(v0 + 127 >> 7, 11275) + (1 << 23) >> 24;
          h0 ^= 43 - h0 >> 31 & h0;
          w1[wOff + c] = h0;
          let v1 = w[wOff + c + 1];
          v1 = v1 + (v1 >> 31 & Q) | 0;
          v1 = v1 - (Q - 1 - v1 >> 31 & Q) | 0;
          w[wOff + c + 1] = v1;
          let h1 = Math.imul(v1 + 127 >> 7, 11275) + (1 << 23) >> 24;
          h1 ^= 43 - h1 >> 31 & h1;
          w1[wOff + c + 1] = h1;
          let v2 = w[wOff + c + 2];
          v2 = v2 + (v2 >> 31 & Q) | 0;
          v2 = v2 - (Q - 1 - v2 >> 31 & Q) | 0;
          w[wOff + c + 2] = v2;
          let h2 = Math.imul(v2 + 127 >> 7, 11275) + (1 << 23) >> 24;
          h2 ^= 43 - h2 >> 31 & h2;
          w1[wOff + c + 2] = h2;
          let v3 = w[wOff + c + 3];
          v3 = v3 + (v3 >> 31 & Q) | 0;
          v3 = v3 - (Q - 1 - v3 >> 31 & Q) | 0;
          w[wOff + c + 3] = v3;
          let h3 = Math.imul(v3 + 127 >> 7, 11275) + (1 << 23) >> 24;
          h3 ^= 43 - h3 >> 31 & h3;
          w1[wOff + c + 3] = h3;
          w1Out[w1PackOff++] = h0 | h1 << 6;
          w1Out[w1PackOff++] = h1 >> 2 | h2 << 4;
          w1Out[w1PackOff++] = h2 >> 4 | h3 << 2;
        }
      }
    };
    const lowBitsSub = (r0All, rOff, w, cs2) => {
      if (isGamma2_2) {
        for (let c = 0; c < N; c++) {
          let t = cs2[c];
          t = t + (t >> 31 & Q) | 0;
          t = t - (Q_HALF - t >> 31 & Q) | 0;
          let v = w[rOff + c] - t | 0;
          v = v + (v >> 31 & Q) | 0;
          v = v - (Q - 1 - v >> 31 & Q) | 0;
          const a1 = Math.imul(v + 127 >> 7, 1025) + (1 << 21) >> 22 & 15;
          let a0 = v - Math.imul(a1, ALPHA) | 0;
          a0 = a0 - (Q_HALF - a0 >> 31 & Q) | 0;
          r0All[rOff + c] = a0;
        }
      } else {
        for (let c = 0; c < N; c++) {
          let t = cs2[c];
          t = t + (t >> 31 & Q) | 0;
          t = t - (Q_HALF - t >> 31 & Q) | 0;
          let v = w[rOff + c] - t | 0;
          v = v + (v >> 31 & Q) | 0;
          v = v - (Q - 1 - v >> 31 & Q) | 0;
          let a1 = Math.imul(v + 127 >> 7, 11275) + (1 << 23) >> 24;
          a1 ^= 43 - a1 >> 31 & a1;
          let a0 = v - Math.imul(a1, ALPHA) | 0;
          a0 = a0 - (Q_HALF - a0 >> 31 & Q) | 0;
          r0All[rOff + c] = a0;
        }
      }
    };
    const useHintAndPackW1 = (wApprox, hRow, w1Out, w1PackOff) => {
      if (isGamma2_2) {
        for (let c = 0; c < N; c += 2) {
          let v0 = wApprox[c];
          v0 = v0 + (v0 >> 31 & Q) | 0;
          v0 = v0 - (Q - 1 - v0 >> 31 & Q) | 0;
          let a10 = Math.imul(v0 + 127 >> 7, 1025) + (1 << 21) >> 22 & 15;
          if (hRow[c]) {
            let a00 = v0 - Math.imul(a10, ALPHA) | 0;
            a00 = a00 - (Q_HALF - a00 >> 31 & Q) | 0;
            a10 = a00 > 0 ? a10 + 1 & 15 : a10 - 1 & 15;
          }
          let v1 = wApprox[c + 1];
          v1 = v1 + (v1 >> 31 & Q) | 0;
          v1 = v1 - (Q - 1 - v1 >> 31 & Q) | 0;
          let a11 = Math.imul(v1 + 127 >> 7, 1025) + (1 << 21) >> 22 & 15;
          if (hRow[c + 1]) {
            let a01 = v1 - Math.imul(a11, ALPHA) | 0;
            a01 = a01 - (Q_HALF - a01 >> 31 & Q) | 0;
            a11 = a01 > 0 ? a11 + 1 & 15 : a11 - 1 & 15;
          }
          w1Out[w1PackOff++] = a10 | a11 << 4;
        }
      } else {
        const useOne = (idx) => {
          let v = wApprox[idx];
          v = v + (v >> 31 & Q) | 0;
          v = v - (Q - 1 - v >> 31 & Q) | 0;
          let a1 = Math.imul(v + 127 >> 7, 11275) + (1 << 23) >> 24;
          a1 ^= 43 - a1 >> 31 & a1;
          if (hRow[idx]) {
            let a0 = v - Math.imul(a1, ALPHA) | 0;
            a0 = a0 - (Q_HALF - a0 >> 31 & Q) | 0;
            a1 = a0 > 0 ? a1 === 43 ? 0 : a1 + 1 : a1 === 0 ? 43 : a1 - 1;
          }
          return a1;
        };
        for (let c = 0; c < N; c += 4) {
          const a0 = useOne(c);
          const a1 = useOne(c + 1);
          const a2 = useOne(c + 2);
          const a3 = useOne(c + 3);
          w1Out[w1PackOff++] = a0 | a1 << 6;
          w1Out[w1PackOff++] = a1 >> 2 | a2 << 4;
          w1Out[w1PackOff++] = a2 >> 4 | a3 << 2;
        }
      }
    };
    return { highBitsAndPackW1, lowBitsSub, useHintAndPackW1 };
  }
  function getDilithium(opts_) {
    const opts = opts_;
    const { K, L, GAMMA1, GAMMA2, TAU, ETA, OMEGA } = opts;
    const { CRH_BYTES, TR_BYTES, C_TILDE_BYTES, securityLevel } = opts;
    if (![2, 4].includes(ETA))
      throw new Error("Wrong ETA");
    if (![GAMMA1_17, GAMMA1_19].includes(GAMMA1))
      throw new Error("Wrong GAMMA1");
    if (![GAMMA2_1, GAMMA2_2].includes(GAMMA2))
      throw new Error("Wrong GAMMA2");
    const BETA = TAU * ETA;
    const isGamma2_2 = GAMMA2 === GAMMA2_2;
    const INV_Q = 1 / Q;
    const { highBitsAndPackW1, lowBitsSub, useHintAndPackW1 } = getRounding(GAMMA2);
    const ETA_POLY_BYTES = ETA === 2 ? 96 : 128;
    const Z_POLY_BYTES = GAMMA1 === GAMMA1_17 ? 576 : 640;
    const W1_POLY_BYTES = isGamma2_2 ? 128 : 192;
    const PK_LEN = 32 + K * 320;
    const SK_LEN = 32 + 32 + TR_BYTES + (L + K) * ETA_POLY_BYTES + K * 416;
    const SIG_LEN = C_TILDE_BYTES + L * Z_POLY_BYTES + OMEGA + K;
    const packEta = ETA === 2 ? packEta2 : packEta4;
    const unpackEta = ETA === 2 ? unpackEta2 : unpackEta4;
    const packZ = GAMMA1 === GAMMA1_17 ? packZ18 : packZ20;
    const unpackZ = GAMMA1 === GAMMA1_17 ? unpackZ18 : unpackZ20;
    const matRowMul = (w, wOff, A, aRow, z) => {
      const a0 = aRow;
      const a1 = aRow + 256;
      const a2 = aRow + 512;
      const a3 = aRow + 768;
      if (L === 7) {
        const a4 = aRow + 1024;
        const a5 = aRow + 1280;
        const a6 = aRow + 1536;
        for (let c = 0; c < N; c++) {
          const sum = A[a0 + c] * z[c] + A[a1 + c] * z[256 + c] + A[a2 + c] * z[512 + c] + A[a3 + c] * z[768 + c] + A[a4 + c] * z[1024 + c] + A[a5 + c] * z[1280 + c] + A[a6 + c] * z[1536 + c];
          w[wOff + c] = sum - (sum * INV_Q | 0) * Q | 0;
        }
      } else if (L === 5) {
        const a4 = aRow + 1024;
        for (let c = 0; c < N; c++) {
          const sum = A[a0 + c] * z[c] + A[a1 + c] * z[256 + c] + A[a2 + c] * z[512 + c] + A[a3 + c] * z[768 + c] + A[a4 + c] * z[1024 + c];
          w[wOff + c] = sum - (sum * INV_Q | 0) * Q | 0;
        }
      } else {
        for (let c = 0; c < N; c++) {
          const sum = A[a0 + c] * z[c] + A[a1 + c] * z[256 + c] + A[a2 + c] * z[512 + c] + A[a3 + c] * z[768 + c];
          w[wOff + c] = sum - (sum * INV_Q | 0) * Q | 0;
        }
      }
    };
    const expandMask = (sp, rhoPrime, kappa, maskBuf, out, outOff) => {
      const { st, st32 } = sp;
      st32.fill(0);
      st.set(rhoPrime, 0);
      st[64] = kappa & 255;
      st[65] = kappa >> 8 & 255;
      st[66] = 31;
      st[135] = 128;
      let off = 0;
      for (let b = 0; b < 4; b++) {
        permute(st32);
        maskBuf.set(st.subarray(0, 136), off);
        off += 136;
      }
      permute(st32);
      maskBuf.set(st.subarray(0, Z_POLY_BYTES - 544), off);
      unpackZ(out, outOff, maskBuf, 0);
    };
    const signRandBytes = 32;
    const internal = Object.freeze({
      info: Object.freeze({ type: "internal-ml-dsa" }),
      lengths: Object.freeze({
        secretKey: SK_LEN,
        publicKey: PK_LEN,
        seed: 32,
        signature: SIG_LEN,
        signRand: signRandBytes
      }),
      keygen: (seed) => {
        const seedDst = new Uint8Array(32 + 2);
        const randSeed = seed === void 0;
        if (randSeed)
          seed = randomBytes2(32);
        abytesDoc(seed, 32, "seed");
        seedDst.set(seed);
        if (randSeed)
          cleanBytes(seed);
        seedDst[32] = K;
        seedDst[33] = L;
        const sp = newSponge();
        const seedExpanded = new Uint8Array(128);
        const s1 = new Int32Array(L * N);
        const s2 = new Int32Array(K * N);
        const s1Hat = new Int32Array(L * N);
        const acc = new Float64Array(N);
        const t = new Int32Array(N);
        const t0 = new Int32Array(N);
        const t1 = new Int32Array(N);
        try {
          shake256Fixed(sp, seedDst, null, null, seedExpanded);
          const rho = seedExpanded.subarray(0, 32);
          const rhoPrime = seedExpanded.subarray(32, 96);
          const K_ = seedExpanded.subarray(96, 128);
          for (let i = 0; i < L; i++)
            expandEta(sp, rhoPrime, i, ETA, s1, i * N);
          for (let i = 0; i < K; i++)
            expandEta(sp, rhoPrime, L + i, ETA, s2, i * N);
          s1Hat.set(s1);
          for (let i = 0; i < L; i++)
            nttForward(s1Hat, i * N);
          const publicKey = new Uint8Array(PK_LEN);
          publicKey.set(rho, 0);
          const secretKey = new Uint8Array(SK_LEN);
          secretKey.set(rho, 0);
          secretKey.set(K_, 32);
          let skOff = 64 + TR_BYTES;
          for (let i = 0; i < L; i++, skOff += ETA_POLY_BYTES)
            packEta(secretKey, skOff, s1, i * N);
          for (let i = 0; i < K; i++, skOff += ETA_POLY_BYTES)
            packEta(secretKey, skOff, s2, i * N);
          for (let i = 0, pkOff = 32; i < K; i++, pkOff += 320, skOff += 416) {
            acc.fill(0);
            for (let j = 0; j < L; j++)
              expandPolyAMAC(sp, rho, j, i, acc, s1Hat, j * N);
            for (let c = 0; c < N; c++) {
              const s = acc[c];
              t[c] = s - (s * INV_Q | 0) * Q | 0;
            }
            nttInverse(t, 0);
            power2RoundInto(t1, t0, t, s2, i * N);
            packT1(publicKey, pkOff, t1);
            packT0(secretKey, skOff, t0);
          }
          shake256Fixed(sp, publicKey, null, null, secretKey.subarray(64, 64 + TR_BYTES));
          return { publicKey, secretKey };
        } finally {
          cleanBytes(sp.st, seedDst, seedExpanded, s1, s2, s1Hat, t, t0, t1);
          acc.fill(0);
        }
      },
      getPublicKey: (secretKey) => {
        abytesDoc(secretKey, SK_LEN, "secretKey");
        const rho = secretKey.subarray(0, 32);
        const sp = newSponge();
        const s1Hat = new Int32Array(L * N);
        const s2 = new Int32Array(K * N);
        const acc = new Float64Array(N);
        const tmp = new Int32Array(N);
        const t1 = new Int32Array(N);
        try {
          let off = 64 + TR_BYTES;
          for (let i = 0; i < L; i++, off += ETA_POLY_BYTES) {
            unpackEta(s1Hat, i * N, secretKey, off);
            nttForward(s1Hat, i * N);
          }
          for (let i = 0; i < K; i++, off += ETA_POLY_BYTES) {
            unpackEta(s2, i * N, secretKey, off);
          }
          const publicKey = new Uint8Array(PK_LEN);
          publicKey.set(rho, 0);
          for (let i = 0, pkOff = 32; i < K; i++, pkOff += 320) {
            acc.fill(0);
            for (let j = 0; j < L; j++)
              expandPolyAMAC(sp, rho, j, i, acc, s1Hat, j * N);
            for (let c = 0; c < N; c++) {
              const s = acc[c];
              tmp[c] = s - (s * INV_Q | 0) * Q | 0;
            }
            nttInverse(tmp, 0);
            power2RoundInto(t1, tmp, tmp, s2, i * N);
            packT1(publicKey, pkOff, t1);
          }
          return publicKey;
        } finally {
          cleanBytes(sp.st, s1Hat, s2, tmp, t1);
          acc.fill(0);
        }
      },
      // NOTE: random is optional.
      sign: (msg, secretKey, opts2 = {}) => {
        opts2 = validateSigOpts(opts2, INTERNAL_SIG_OPT_KEYS);
        opts2 = validateInternalOpts(opts2, INTERNAL_SIG_OPT_KEYS);
        const { extraEntropy: random, externalMu = false } = opts2;
        if (externalMu)
          abytesDoc(msg, CRH_BYTES, "mu");
        else
          abytesDoc(msg, void 0, "msg");
        const ownRnd = random === false || random === void 0;
        const rnd = random === false ? new Uint8Array(32) : random === void 0 ? randomBytes2(signRandBytes) : random;
        abytesDoc(rnd, 32, "extraEntropy");
        const s1Hat = new Int32Array(L * N);
        const s2Hat = new Int32Array(K * N);
        const t0Hat = new Int32Array(K * N);
        try {
          abytesDoc(secretKey, SK_LEN, "secretKey");
          let off = 64 + TR_BYTES;
          for (let i = 0; i < L; i++, off += ETA_POLY_BYTES) {
            unpackEta(s1Hat, i * N, secretKey, off);
            nttForward(s1Hat, i * N);
          }
          for (let i = 0; i < K; i++, off += ETA_POLY_BYTES) {
            unpackEta(s2Hat, i * N, secretKey, off);
            nttForward(s2Hat, i * N);
          }
          for (let i = 0; i < K; i++, off += 416) {
            unpackT0(t0Hat, i * N, secretKey, off);
            nttForward(t0Hat, i * N);
          }
        } catch (error) {
          cleanBytes(s1Hat, s2Hat, t0Hat);
          if (ownRnd)
            cleanBytes(rnd);
          throw error;
        }
        const rho = secretKey.subarray(0, 32);
        const _K = secretKey.subarray(32, 64);
        const tr = secretKey.subarray(64, 64 + TR_BYTES);
        const sp = newSponge();
        const A = new Int32Array(K * L * N);
        const mu = externalMu ? msg : new Uint8Array(CRH_BYTES);
        const rhoprime = new Uint8Array(CRH_BYTES);
        const maskBuf = new Uint8Array(Z_POLY_BYTES);
        const y = new Int32Array(L * N);
        const zNtt = new Int32Array(L * N);
        const w = new Int32Array(K * N);
        const w1 = new Uint8Array(K * N);
        const cTildeIn = new Uint8Array(CRH_BYTES + K * W1_POLY_BYTES);
        const cTilde = new Uint8Array(C_TILDE_BYTES);
        const cHat = new Int32Array(N);
        const zOut = new Int32Array(L * N);
        const tmp = new Int32Array(N);
        const r0All = new Int32Array(K * N);
        const hintBuf = new Uint8Array(OMEGA + K);
        try {
          for (let i = 0; i < K; i++) {
            for (let j = 0; j < L; j++)
              expandPolyA(sp, rho, j, i, A, (i * L + j) * N);
          }
          if (!externalMu)
            shake256Fixed(sp, tr, msg, null, mu);
          shake256Fixed(sp, _K, rnd, mu, rhoprime);
          if (ownRnd)
            cleanBytes(rnd);
          cTildeIn.set(mu, 0);
          main_loop: for (let kappa = 0; ; ) {
            for (let i = 0; i < L; i++, kappa++) {
              expandMask(sp, rhoprime, kappa, maskBuf, y, i * N);
            }
            zNtt.set(y);
            for (let i = 0; i < L; i++)
              nttForward(zNtt, i * N);
            for (let i = 0, w1PackOff = CRH_BYTES; i < K; i++, w1PackOff += W1_POLY_BYTES) {
              const wOff = i * N;
              matRowMul(w, wOff, A, i * L * N, zNtt);
              nttInverse(w, wOff);
              highBitsAndPackW1(w, wOff, w1, cTildeIn, w1PackOff);
            }
            shake256Fixed(sp, cTildeIn, null, null, cTilde);
            sampleInBall(sp, cTilde, TAU, cHat);
            nttForward(cHat, 0);
            for (let i = 0; i < L; i++) {
              const zOff = i * N;
              mulNTTInto(tmp, s1Hat, zOff, cHat);
              nttInverse(tmp, 0);
              polyCenter(tmp);
              for (let c = 0; c < N; c++)
                zOut[zOff + c] = tmp[c] + y[zOff + c] | 0;
              if (polyChknormCentered(zOut, zOff, GAMMA1 - BETA))
                continue main_loop;
            }
            for (let i = 0; i < K; i++) {
              const rOff = i * N;
              mulNTTInto(tmp, s2Hat, rOff, cHat);
              nttInverse(tmp, 0);
              lowBitsSub(r0All, rOff, w, tmp);
              if (polyChknormCentered(r0All, rOff, GAMMA2 - BETA))
                continue main_loop;
            }
            let cnt = 0;
            hintBuf.fill(0);
            for (let i = 0; i < K; i++) {
              const hOff = i * N;
              mulNTTInto(tmp, t0Hat, hOff, cHat);
              nttInverse(tmp, 0);
              polyCenter(tmp);
              if (polyChknormCentered(tmp, 0, GAMMA2))
                continue main_loop;
              for (let c = 0; c < N; c++) {
                const zSigned = r0All[hOff + c] + tmp[c] | 0;
                if (zSigned > GAMMA2 || zSigned < -GAMMA2 || zSigned === -GAMMA2 && w1[hOff + c] !== 0) {
                  if (cnt >= OMEGA)
                    continue main_loop;
                  hintBuf[cnt++] = c;
                }
              }
              hintBuf[OMEGA + i] = cnt;
            }
            const res = new Uint8Array(SIG_LEN);
            res.set(cTilde, 0);
            let sigOff = C_TILDE_BYTES;
            for (let i = 0; i < L; i++, sigOff += Z_POLY_BYTES)
              packZ(res, sigOff, zOut, i * N);
            res.set(hintBuf, sigOff);
            return res;
          }
        } finally {
          cleanBytes(sp.st, A, s1Hat, s2Hat, t0Hat, rhoprime, maskBuf, y, zNtt, w, w1, cTildeIn, cTilde, cHat, zOut, tmp, r0All, hintBuf);
          if (ownRnd)
            cleanBytes(rnd);
          if (!externalMu)
            cleanBytes(mu);
        }
      },
      verify: (sig, msg, publicKey, opts2 = {}) => {
        opts2 = validateInternalOpts(opts2, INTERNAL_VER_OPT_KEYS);
        const { externalMu = false } = opts2;
        if (externalMu)
          abytesDoc(msg, CRH_BYTES, "mu");
        else
          abytesDoc(msg, void 0, "msg");
        abytesDoc(publicKey, PK_LEN, "publicKey");
        abytesDoc(sig, SIG_LEN, "signature");
        const sigCopy = copyBytes(sig);
        const cTilde = sigCopy.subarray(0, C_TILDE_BYTES);
        const hintOff = C_TILDE_BYTES + L * Z_POLY_BYTES;
        let prevK = 0;
        for (let i = 0; i < K; i++) {
          const ki = sigCopy[hintOff + OMEGA + i];
          if (ki < prevK || ki > OMEGA)
            return false;
          for (let j = prevK + 1; j < ki; j++) {
            if (sigCopy[hintOff + j] <= sigCopy[hintOff + j - 1])
              return false;
          }
          prevK = ki;
        }
        for (let j = prevK; j < OMEGA; j++)
          if (sigCopy[hintOff + j] !== 0)
            return false;
        const z = new Int32Array(L * N);
        for (let i = 0; i < L; i++) {
          unpackZ(z, i * N, sigCopy, C_TILDE_BYTES + i * Z_POLY_BYTES);
          if (polyChknormCentered(z, i * N, GAMMA1 - BETA))
            return false;
          nttForward(z, i * N);
        }
        const sp = newSponge();
        const rho = publicKey.subarray(0, 32);
        const tr = new Uint8Array(TR_BYTES);
        shake256Fixed(sp, publicKey, null, null, tr);
        const mu = externalMu ? msg : new Uint8Array(CRH_BYTES);
        if (!externalMu)
          shake256Fixed(sp, tr, msg, null, mu);
        const cHat = new Int32Array(N);
        sampleInBall(sp, cTilde, TAU, cHat);
        nttForward(cHat, 0);
        const c2In = new Uint8Array(CRH_BYTES + K * W1_POLY_BYTES);
        c2In.set(mu, 0);
        const acc = new Float64Array(N);
        const wApprox = new Int32Array(N);
        const t1Poly = new Int32Array(N);
        const hRow = new Uint8Array(N);
        for (let i = 0, hStart = 0, w1PackOff = CRH_BYTES; i < K; i++, w1PackOff += W1_POLY_BYTES) {
          unpackT1(t1Poly, publicKey, 32 + i * 320);
          for (let c = 0; c < N; c++)
            t1Poly[c] <<= D;
          nttForward(t1Poly, 0);
          acc.fill(0);
          for (let j = 0; j < L; j++)
            expandPolyAMAC(sp, rho, j, i, acc, z, j * N);
          for (let c = 0; c < N; c++) {
            const ti = t1Poly[c];
            const ci = cHat[c];
            const ct = Math.imul(ti, ci) - Math.imul(ti * ci * INV_Q | 0, Q) | 0;
            const sum = acc[c] - ct;
            wApprox[c] = sum - (sum * INV_Q | 0) * Q | 0;
          }
          nttInverse(wApprox, 0);
          const hEnd = sigCopy[hintOff + OMEGA + i];
          for (let j = hStart; j < hEnd; j++)
            hRow[sigCopy[hintOff + j]] = 1;
          useHintAndPackW1(wApprox, hRow, c2In, w1PackOff);
          for (let j = hStart; j < hEnd; j++)
            hRow[sigCopy[hintOff + j]] = 0;
          hStart = hEnd;
        }
        const c2 = new Uint8Array(C_TILDE_BYTES);
        shake256Fixed(sp, c2In, null, null, c2);
        return equalBytes(cTilde, c2);
      }
    });
    return Object.freeze({
      info: Object.freeze({ type: "ml-dsa" }),
      internal,
      securityLevel,
      keygen: internal.keygen,
      lengths: internal.lengths,
      getPublicKey: internal.getPublicKey,
      sign: (msg, secretKey, opts2 = {}) => {
        opts2 = validateSigOpts(opts2);
        const M = getMessage(msg, opts2.context);
        const res = internal.sign(M, secretKey, {
          extraEntropy: opts2.extraEntropy,
          externalMu: false
        });
        cleanBytes(M);
        return res;
      },
      verify: (sig, msg, publicKey, opts2 = {}) => {
        opts2 = validateVerOpts(opts2);
        abytesDoc(sig, void 0, "signature");
        return internal.verify(sig, getMessage(msg, opts2.context), publicKey, { externalMu: false });
      },
      prehash: (hash) => {
        checkHash(hash, securityLevel);
        const rawHash = hash;
        return Object.freeze({
          info: Object.freeze({ type: "hashml-dsa" }),
          securityLevel,
          lengths: internal.lengths,
          keygen: internal.keygen,
          getPublicKey: internal.getPublicKey,
          sign: (msg, secretKey, opts2 = {}) => {
            opts2 = validateSigOpts(opts2);
            const M = getMessagePrehash(rawHash, msg, opts2.context);
            const res = internal.sign(M, secretKey, {
              extraEntropy: opts2.extraEntropy,
              externalMu: false
            });
            cleanBytes(M);
            return res;
          },
          verify: (sig, msg, publicKey, opts2 = {}) => {
            opts2 = validateVerOpts(opts2);
            abytesDoc(sig, void 0, "signature");
            return internal.verify(sig, getMessagePrehash(rawHash, msg, opts2.context), publicKey, {
              externalMu: false
            });
          }
        });
      }
    });
  }
  var ml_dsa65 = /* @__PURE__ */ (() => getDilithium({
    ...PARAMS[3],
    CRH_BYTES: 64,
    TR_BYTES: 64,
    C_TILDE_BYTES: 48,
    securityLevel: 192
  }))();

  // node_modules/@noble/hashes/_u64.js
  var fromNumH = (n) => n / 2 ** 32 | 0;
  var fromNumL = (n) => n >>> 0;
  function setU64FromNum(view, byteOffset, n, isLE2) {
    const h = fromNumH(n);
    const l = fromNumL(n);
    view.setUint32(byteOffset, isLE2 ? l : h, isLE2);
    view.setUint32(byteOffset + 4, isLE2 ? h : l, isLE2);
  }

  // node_modules/@noble/hashes/_md.js
  var HashMD = class {
    blockLen;
    outputLen;
    canXOF = false;
    padOffset;
    isLE;
    // For partial updates less than block size
    buffer;
    view;
    finished = false;
    length = 0;
    pos = 0;
    destroyed = false;
    constructor(blockLen, outputLen, padOffset, isLE2) {
      anumber(blockLen, "blockLen");
      anumber(outputLen, "outputLen");
      anumber(padOffset, "padOffset");
      abool(isLE2, "isLE");
      this.blockLen = blockLen;
      this.outputLen = outputLen;
      this.padOffset = padOffset;
      this.isLE = isLE2;
      this.buffer = new Uint8Array(blockLen);
      this.view = createView(this.buffer);
    }
    update(data) {
      aexists(this);
      abytes(data);
      const { view, buffer, blockLen } = this;
      const len = data.length;
      let processed = false;
      for (let pos = 0; pos < len; ) {
        const take = Math.min(blockLen - this.pos, len - pos);
        if (take === blockLen) {
          if (len - pos < 2 * blockLen && data.byteLength - pos >= blockLen) {
            buffer.set(len === blockLen ? data : data.subarray(pos, pos + blockLen));
            this.process(view, 0);
            buffer.fill(0);
            pos += blockLen;
            processed = true;
            continue;
          }
          const dataView = createView(data);
          for (; blockLen <= len - pos; pos += blockLen)
            this.process(dataView, pos);
          processed = true;
          continue;
        }
        buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
        this.pos += take;
        pos += take;
        if (this.pos === blockLen) {
          this.process(view, 0);
          this.pos = 0;
          processed = true;
        }
      }
      this.length += data.length;
      if (processed)
        this.roundClean();
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const { buffer, view, blockLen, isLE: isLE2 } = this;
      let { pos } = this;
      buffer[pos++] = 128;
      buffer.fill(0, pos);
      if (this.padOffset > blockLen - pos) {
        this.process(view, 0);
        buffer.fill(0);
      }
      setU64FromNum(view, blockLen - 8, this.length * 8, isLE2);
      this.process(view, 0);
      this.roundClean();
      const len = this.outputLen;
      const outLen = len / 4;
      const state = this.get();
      if (len % 4 || outLen > state.length)
        throw new Error("invalid outputLen");
      for (let i = 0, p = 0; i < outLen; i++, p += 4) {
        const w = state[i];
        if (isLE2) {
          out[p] = w;
          out[p + 1] = w >>> 8;
          out[p + 2] = w >>> 16;
          out[p + 3] = w >>> 24;
        } else {
          out[p] = w >>> 24;
          out[p + 1] = w >>> 16;
          out[p + 2] = w >>> 8;
          out[p + 3] = w;
        }
      }
    }
    digest() {
      const { buffer, outputLen } = this;
      this.digestInto(buffer);
      const res = buffer.slice(0, outputLen);
      this.destroy();
      return res;
    }
    _cloneIntoMeta(to) {
      const { buffer, length, finished, destroyed, pos } = this;
      to.destroyed = destroyed;
      to.finished = finished;
      to.length = length;
      to.pos = pos;
      if (pos)
        to.buffer.set(buffer);
      return to;
    }
    clone() {
      return this._cloneInto();
    }
  };
  var SHA512_IV = /* @__PURE__ */ Uint32Array.from([
    1779033703,
    4089235720,
    3144134277,
    2227873595,
    1013904242,
    4271175723,
    2773480762,
    1595750129,
    1359893119,
    2917565137,
    2600822924,
    725511199,
    528734635,
    4215389547,
    1541459225,
    327033209
  ]);

  // node_modules/@noble/hashes/sha2.js
  function setBig32(out, pos, word) {
    out[pos] = word >>> 24;
    out[pos + 1] = word >>> 16;
    out[pos + 2] = word >>> 8;
    out[pos + 3] = word;
  }
  var SHA512_K = /* @__PURE__ */ (() => {
    const K = new Uint32Array(160);
    const big = BigInt;
    const _2n4 = big(2);
    const _3n2 = big(3);
    const _2_32n = big(2 ** 32);
    for (let p = 2, i = 0; i < 160; p++) {
      let d = 2;
      while (p % d)
        d++;
      if (d < p)
        continue;
      const n = big(p) << big(192);
      let y = big(Math.ceil(Math.cbrt(p) * 2 ** 40)) << big(24);
      let x;
      do {
        x = y;
        y = (_2n4 * x + n / (x * x)) / _3n2;
      } while (y < x);
      K[i++] = Number(x / _2_32n);
      K[i++] = Number(x % _2_32n);
    }
    return K;
  })();
  var SHA512_W_H = /* @__PURE__ */ new Uint32Array(16);
  var SHA512_W_L = /* @__PURE__ */ new Uint32Array(16);
  var SHA512_S = /* @__PURE__ */ new Int32Array(16);
  var sha512OneShotBusy = false;
  function sha512Compress(S, Wh, Wl) {
    let Ah = S[0] | 0;
    let Al = S[1] | 0;
    let Bh = S[2] | 0;
    let Bl = S[3] | 0;
    let Ch = S[4] | 0;
    let Cl = S[5] | 0;
    let Dh = S[6] | 0;
    let Dl = S[7] | 0;
    let Eh = S[8] | 0;
    let El = S[9] | 0;
    let Fh = S[10] | 0;
    let Fl = S[11] | 0;
    let Gh = S[12] | 0;
    let Gl = S[13] | 0;
    let Hh = S[14] | 0;
    let Hl = S[15] | 0;
    for (let i = 0; i < 80; i++) {
      const j = i & 15;
      if (i >= 16) {
        const xh = Wh[j + 1 & 15];
        const xl = Wl[j + 1 & 15];
        const yh = Wh[j + 14 & 15];
        const yl = Wl[j + 14 & 15];
        const s0h = xh >>> 1 ^ xl << 31 ^ xh >>> 8 ^ xl << 24 ^ xh >>> 7;
        const s0l = xh << 31 ^ xl >>> 1 ^ xh << 24 ^ xl >>> 8 ^ xh << 25 ^ xl >>> 7;
        const s1h = yh >>> 19 ^ yl << 13 ^ yh << 3 ^ yl >>> 29 ^ yh >>> 6;
        const s1l = yh << 13 ^ yl >>> 19 ^ yh >>> 29 ^ yl << 3 ^ yh << 26 ^ yl >>> 6;
        const lo = Wl[j + 9 & 15] + Wl[j] + (s0l >>> 0) + (s1l >>> 0);
        Wh[j] = Wh[j + 9 & 15] + Wh[j] + s0h + s1h + (lo / 2 ** 32 | 0);
        Wl[j] = lo;
      }
      const S1h = Eh >>> 14 ^ El << 18 ^ Eh >>> 18 ^ El << 14 ^ Eh << 23 ^ El >>> 9;
      const S1l = Eh << 18 ^ El >>> 14 ^ Eh << 14 ^ El >>> 18 ^ Eh >>> 9 ^ El << 23;
      const t1l = (Hl >>> 0) + SHA512_K[2 * i + 1] + Wl[j] + ((Gl ^ El & (Fl ^ Gl)) >>> 0) + (S1l >>> 0);
      const T1h = Hh + SHA512_K[2 * i] + Wh[j] + (Gh ^ Eh & (Fh ^ Gh)) + S1h;
      const S0h = Ah >>> 28 ^ Al << 4 ^ Ah << 30 ^ Al >>> 2 ^ Ah << 25 ^ Al >>> 7;
      const S0l = Ah << 4 ^ Al >>> 28 ^ Ah >>> 2 ^ Al << 30 ^ Ah >>> 7 ^ Al << 25;
      const MAJh = Ah & Bh ^ Ch & (Ah ^ Bh);
      const MAJl = Al & Bl ^ Cl & (Al ^ Bl);
      Hh = Gh;
      Hl = Gl;
      Gh = Fh;
      Gl = Fl;
      Fh = Eh;
      Fl = El;
      const el = (Dl >>> 0) + t1l;
      Eh = Dh + T1h + (el / 2 ** 32 | 0) | 0;
      El = el | 0;
      Dh = Ch;
      Dl = Cl;
      Ch = Bh;
      Cl = Bl;
      Bh = Ah;
      Bl = Al;
      const al = t1l + (S0l >>> 0) + (MAJl >>> 0);
      Ah = T1h + S0h + MAJh + (al / 2 ** 32 | 0) | 0;
      Al = al | 0;
    }
    let l = (S[1] >>> 0) + (Al >>> 0);
    S[0] += Ah + (l / 2 ** 32 | 0);
    S[1] = l;
    l = (S[3] >>> 0) + (Bl >>> 0);
    S[2] += Bh + (l / 2 ** 32 | 0);
    S[3] = l;
    l = (S[5] >>> 0) + (Cl >>> 0);
    S[4] += Ch + (l / 2 ** 32 | 0);
    S[5] = l;
    l = (S[7] >>> 0) + (Dl >>> 0);
    S[6] += Dh + (l / 2 ** 32 | 0);
    S[7] = l;
    l = (S[9] >>> 0) + (El >>> 0);
    S[8] += Eh + (l / 2 ** 32 | 0);
    S[9] = l;
    l = (S[11] >>> 0) + (Fl >>> 0);
    S[10] += Fh + (l / 2 ** 32 | 0);
    S[11] = l;
    l = (S[13] >>> 0) + (Gl >>> 0);
    S[12] += Gh + (l / 2 ** 32 | 0);
    S[13] = l;
    l = (S[15] >>> 0) + (Hl >>> 0);
    S[14] += Hh + (l / 2 ** 32 | 0);
    S[15] = l;
  }
  function sha512PaddedWord(input, len, pos) {
    if (pos + 4 <= len)
      return input[pos] << 24 | input[pos + 1] << 16 | input[pos + 2] << 8 | input[pos + 3];
    let word = 0;
    for (let k = 0; k < 4 && pos + k <= len; k++)
      word |= (pos + k < len ? input[pos + k] : 128) << 24 - 8 * k;
    return word;
  }
  function sha512OneShotCore(input, len, IV, outputLen, S, Wh, Wl) {
    S.set(IV);
    const end = len < 112 ? 128 : 256;
    for (let block = 0; block < end; block += 128) {
      for (let i = 0; i < 16; i++) {
        Wh[i] = sha512PaddedWord(input, len, block + i * 8);
        Wl[i] = sha512PaddedWord(input, len, block + i * 8 + 4);
      }
      if (block + 128 === end)
        Wl[15] = len * 8;
      sha512Compress(S, Wh, Wl);
    }
    const out = new Uint8Array(outputLen);
    for (let pos = 0; pos < outputLen; pos += 4)
      setBig32(out, pos, S[pos >>> 2]);
    return out;
  }
  function sha512HashOneShot(input, len, IV, outputLen) {
    const shared = !sha512OneShotBusy;
    const S = shared ? SHA512_S : new Int32Array(16);
    const Wh = shared ? SHA512_W_H : new Uint32Array(16);
    const Wl = shared ? SHA512_W_L : new Uint32Array(16);
    if (shared)
      sha512OneShotBusy = true;
    try {
      return sha512OneShotCore(input, len, IV, outputLen, S, Wh, Wl);
    } finally {
      clean(S, Wh, Wl);
      if (shared)
        sha512OneShotBusy = false;
    }
  }
  function sha512Wrap(stateful, IV) {
    const outputLen = stateful.outputLen;
    return _wrapShortHash(stateful, 239, (input, len) => sha512HashOneShot(input, len, IV, outputLen));
  }
  var SHA2_64B = class extends HashMD {
    // Chaining value as sixteen high/low u32 halves: Ah, Al, Bh, Bl, ..., Hh, Hl. The shared
    // compressor updates it in place, so `process()` copies no state in or out. Int32Array matches
    // the compressor's other callers (one element type at every call site).
    S;
    constructor(outputLen, IV) {
      super(128, outputLen, 16, false);
      this.S = new Int32Array(IV);
    }
    get() {
      return this.S;
    }
    _cloneInto(to) {
      (to ||= new this.constructor()).S.set(this.S);
      return this._cloneIntoMeta(to);
    }
    process(view, offset) {
      for (let i = 0; i < 16; i++, offset += 8) {
        SHA512_W_H[i] = view.getUint32(offset);
        SHA512_W_L[i] = view.getUint32(offset + 4);
      }
      sha512Compress(this.S, SHA512_W_H, SHA512_W_L);
    }
    roundClean() {
      clean(SHA512_W_H, SHA512_W_L);
    }
    destroy() {
      this.destroyed = true;
      clean(this.buffer, this.S);
    }
  };
  var _SHA512 = class extends SHA2_64B {
    constructor() {
      super(64, SHA512_IV);
    }
  };
  var sha512 = /* @__PURE__ */ sha512Wrap(
    /* @__PURE__ */ _createHasher(() => new _SHA512(), /* @__PURE__ */ oidNist(3)),
    SHA512_IV
  );

  // node_modules/@noble/curves/utils.js
  /*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
  function aarray(item, title, inner = () => {
  }) {
    if (!Array.isArray(item))
      throw new TypeError(`"${title}" expected array, got type=${typeof item}`);
    for (let i = 0; i < item.length; i++)
      inner(item[i], `${title}[${i}]`);
    return item;
  }
  var abytes2 = (value, length, title) => abytes(value, length, title);
  var anumber2 = anumber;
  function aobject2(value, title = "object") {
    if (value === null || typeof value !== "object" || Array.isArray(value) || ArrayBuffer.isView(value) || Object.prototype.toString.call(value) !== "[object Object]")
      throw new TypeError(title === "object" ? "expected valid options object" : `"${title}" expected object, got type=${typeof value}`);
    return value;
  }
  var hasOwn2 = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function _getOwnOption(options, key) {
    const o = options;
    if (hasOwn2(o, key))
      return options[key];
    if (!(key in o))
      return void 0;
    for (let p = Object.getPrototypeOf(o); p !== null; p = Object.getPrototypeOf(p)) {
      if (!hasOwn2(p, key))
        continue;
      if (p === Object.prototype)
        return void 0;
      throw new TypeError(`param "${String(key)}" is invalid: expected own property`);
    }
    return void 0;
  }
  function afunction(value, title) {
    if (typeof value !== "function")
      throw new TypeError(`"${title}" is invalid: expected function, got ${typeof value}`);
    return value;
  }
  var bytesToHex2 = bytesToHex;
  var concatBytes2 = (...arrays) => concatBytes(...arrays);
  var hexToBytes2 = (hex) => hexToBytes(hex);
  var isBytes2 = isBytes;
  var randomBytes3 = (bytesLength) => randomBytes(bytesLength);
  var _0n = /* @__PURE__ */ BigInt(0);
  var _1n = /* @__PURE__ */ BigInt(1);
  var atitle2 = (title) => title ? `"${title}" ` : "";
  function abool2(value, title = "") {
    if (typeof value !== "boolean")
      throw new TypeError(atitle2(title) + "expected boolean, got type=" + typeof value);
    return value;
  }
  function abignumber(n) {
    if (typeof n === "bigint") {
      if (!isPosBig(n))
        throw new RangeError("positive bigint expected, got " + n);
    } else
      anumber2(n);
    return n;
  }
  function asafenumber(value, title = "") {
    if (typeof value !== "number") {
      const prefix = title && `"${title}" `;
      throw new TypeError(prefix + "expected number, got type=" + typeof value);
    }
    if (!Number.isSafeInteger(value)) {
      const prefix = title && `"${title}" `;
      throw new RangeError(prefix + "expected safe integer, got " + value);
    }
  }
  function hexToNumber(hex) {
    if (typeof hex !== "string")
      throw new TypeError("hex string expected, got " + typeof hex);
    return hex === "" ? _0n : BigInt("0x" + hex);
  }
  function bytesToNumberBE(bytes) {
    return hexToNumber(bytesToHex(bytes));
  }
  function bytesToNumberLE(bytes) {
    return hexToNumber(bytesToHex(copyBytes2(abytes(bytes)).reverse()));
  }
  function numberToBytesBE(n, len) {
    anumber(len);
    if (len === 0)
      throw new Error("zero output length is invalid");
    n = abignumber(n);
    const expectedLen = len * 2;
    const hex = n.toString(16);
    if (hex.length > expectedLen)
      throw new RangeError("number is too large");
    return hexToBytes(hex.padStart(expectedLen, "0"));
  }
  function numberToBytesLE(n, len) {
    return numberToBytesBE(n, len).reverse();
  }
  function copyBytes2(bytes) {
    return Uint8Array.from(abytes2(bytes));
  }
  function isPosBig(n) {
    return typeof n === "bigint" && _0n <= n;
  }
  function inRange(n, min, max) {
    return isPosBig(n) && isPosBig(min) && isPosBig(max) && min <= n && n < max;
  }
  function aInRange(title, n, min, max) {
    if (!inRange(n, min, max))
      throw new RangeError("expected valid " + title + ": " + min + " <= n < " + max + ", got " + n);
  }
  function bitLen(n) {
    if (n < _0n)
      throw new Error("expected non-negative bigint, got " + n);
    return n === _0n ? 0 : n.toString(2).length;
  }
  var bitMask = (n) => {
    anumber2(n, "n");
    return (_1n << BigInt(n)) - _1n;
  };
  function validateObject(object, fields = {}, optFields = {}, title = "object") {
    aobject2(object, title);
    aobject2(fields, "fields");
    aobject2(optFields, "optFields");
    function checkField(fieldName, expectedType, isOpt) {
      const label = title === "object" ? `param "${String(fieldName)}"` : `"${title}.${String(fieldName)}"`;
      let val;
      if (!isOpt && expectedType === "function") {
        val = object[fieldName];
      } else {
        try {
          val = _getOwnOption(object, fieldName);
        } catch {
          throw new TypeError(`${label} is invalid: expected own property`);
        }
      }
      if (isOpt && val === void 0)
        return;
      const current = typeof val;
      if (current !== expectedType || val === null)
        throw new TypeError(`${label} is invalid: expected ${expectedType}, got ${current}`);
    }
    const iter = (f, isOpt) => Object.entries(f).forEach(([k, v]) => checkField(k, v, isOpt));
    iter(fields, false);
    iter(optFields, true);
  }

  // node_modules/@noble/curves/abstract/modular.js
  /*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
  var _0n2 = /* @__PURE__ */ BigInt(0);
  var _1n2 = /* @__PURE__ */ BigInt(1);
  var _2n = /* @__PURE__ */ BigInt(2);
  var _3n = /* @__PURE__ */ BigInt(3);
  var _4n = /* @__PURE__ */ BigInt(4);
  var _5n = /* @__PURE__ */ BigInt(5);
  var _7n = /* @__PURE__ */ BigInt(7);
  var _8n = /* @__PURE__ */ BigInt(8);
  var _9n = /* @__PURE__ */ BigInt(9);
  var _15n = /* @__PURE__ */ BigInt(15);
  var _16n = /* @__PURE__ */ BigInt(16);
  var POW_WINDOWED_MIN = /* @__PURE__ */ BigInt("0x10000000000000000");
  function mod(a, b) {
    if (b <= _0n2)
      throw new Error("mod: expected positive modulus, got " + b);
    const result = a % b;
    return result >= _0n2 ? result : b + result;
  }
  function pow(num, power, modulo) {
    if (modulo <= _1n2)
      throw new Error("pow: expected modulus > 1, got " + modulo);
    if (typeof power !== "bigint")
      throw new TypeError("invalid exponent: expected bigint, got " + typeof power);
    if (power < _0n2)
      throw new Error("invalid exponent, negatives unsupported");
    if (power === _0n2)
      return _1n2;
    if (power === _1n2)
      return num;
    let d = num % modulo;
    if (d < _0n2)
      d += modulo;
    if (power < POW_WINDOWED_MIN) {
      let p2 = _1n2;
      while (power > _0n2) {
        if (power & _1n2)
          p2 = p2 * d % modulo;
        d = d * d % modulo;
        power >>= _1n2;
      }
      return p2;
    }
    const digits = [];
    while (power > _0n2) {
      digits.push(Number(power & _15n));
      power >>= _4n;
    }
    const table = new Array(16);
    table[0] = _1n2;
    table[1] = d;
    for (let i = 2; i < 16; i++)
      table[i] = table[i - 1] * d % modulo;
    let p = table[digits[digits.length - 1]];
    for (let w = digits.length - 2; w >= 0; w--) {
      p = p * p % modulo;
      p = p * p % modulo;
      p = p * p % modulo;
      p = p * p % modulo;
      const digit = digits[w];
      if (digit !== 0)
        p = p * table[digit] % modulo;
    }
    return p;
  }
  function pow2(x, power, modulo) {
    if (modulo <= _1n2)
      throw new Error("pow2: expected modulus > 1, got " + modulo);
    if (power < _0n2)
      throw new Error("pow2: expected non-negative exponent, got " + power);
    let res = x;
    while (power-- > _0n2) {
      res *= res;
      res %= modulo;
    }
    return res;
  }
  function invert(number, modulo) {
    if (number === _0n2)
      throw new Error("invert: expected non-zero number");
    if (modulo <= _1n2)
      throw new Error("invert: expected modulus > 1, got " + modulo);
    let a = mod(number, modulo);
    let b = modulo;
    let x = _0n2, u = _1n2;
    while (a !== _0n2) {
      const q = b / a;
      const r = b - a * q;
      const m = x - u * q;
      b = a, a = r, x = u, u = m;
    }
    const gcd = b;
    if (gcd !== _1n2)
      throw new Error("invert: does not exist");
    return mod(x, modulo);
  }
  function assertIsSquare(Fp2, root, n) {
    const F2 = Fp2;
    if (!F2.eql(F2.sqr(root), n))
      throw new Error("Cannot find square root");
  }
  function aoddModulus(order, fnName) {
    if ((order & _1n2) === _0n2)
      throw new Error(fnName + ": expected odd modulus, got " + order);
  }
  function sqrt3mod4(Fp2, n) {
    const F2 = Fp2;
    const p1div4 = (F2.ORDER + _1n2) / _4n;
    const root = F2.pow(n, p1div4);
    assertIsSquare(F2, root, n);
    return root;
  }
  function sqrt5mod8(Fp2, n) {
    const F2 = Fp2;
    const p5div8 = (F2.ORDER - _5n) / _8n;
    const n2 = F2.mul(n, _2n);
    const v = F2.pow(n2, p5div8);
    const nv = F2.mul(n, v);
    const i = F2.mul(F2.mul(nv, _2n), v);
    const root = F2.mul(nv, F2.sub(i, F2.ONE));
    assertIsSquare(F2, root, n);
    return root;
  }
  function sqrt9mod16(P) {
    const Fp_ = Field(P);
    const tn = tonelliShanks(P);
    const c1 = tn(Fp_, Fp_.neg(Fp_.ONE));
    const c2 = tn(Fp_, c1);
    const c3 = tn(Fp_, Fp_.neg(c1));
    const c4 = (P + _7n) / _16n;
    return ((Fp2, n) => {
      const F2 = Fp2;
      let tv1 = F2.pow(n, c4);
      let tv2 = F2.mul(tv1, c1);
      const tv3 = F2.mul(tv1, c2);
      const tv4 = F2.mul(tv1, c3);
      const e1 = F2.eql(F2.sqr(tv2), n);
      const e2 = F2.eql(F2.sqr(tv3), n);
      tv1 = F2.cmov(tv1, tv2, e1);
      tv2 = F2.cmov(tv4, tv3, e2);
      const e3 = F2.eql(F2.sqr(tv2), n);
      const root = F2.cmov(tv1, tv2, e3);
      assertIsSquare(F2, root, n);
      return root;
    });
  }
  function tonelliShanks(P) {
    if (P < _3n)
      throw new Error("sqrt is not defined for small field");
    aoddModulus(P, "tonelliShanks");
    let Q2 = P - _1n2;
    let S = 0;
    while (Q2 % _2n === _0n2) {
      Q2 /= _2n;
      S++;
    }
    let Z = _2n;
    const _Fp = Field(P);
    while (FpLegendre(_Fp, Z) === 1) {
      if (Z++ > 1e3)
        throw new Error("Cannot find square root: probably non-prime P");
    }
    if (S === 1)
      return sqrt3mod4;
    let cc = _Fp.pow(Z, Q2);
    const Q1div2 = (Q2 + _1n2) / _2n;
    return function tonelliSlow(Fp2, n) {
      const F2 = Fp2;
      if (F2.is0(n))
        return n;
      if (FpLegendre(F2, n) !== 1)
        throw new Error("Cannot find square root");
      let M = S;
      let c = F2.mul(F2.ONE, cc);
      let t = F2.pow(n, Q2);
      let R = F2.pow(n, Q1div2);
      while (!F2.eql(t, F2.ONE)) {
        if (F2.is0(t))
          throw new Error("Cannot find square root: probably non-prime P");
        let i = 1;
        let t_tmp = F2.sqr(t);
        while (!F2.eql(t_tmp, F2.ONE)) {
          i++;
          t_tmp = F2.sqr(t_tmp);
          if (i === M)
            throw new Error("Cannot find square root");
        }
        const exponent = _1n2 << BigInt(M - i - 1);
        const b = F2.pow(c, exponent);
        M = i;
        c = F2.sqr(b);
        t = F2.mul(t, c);
        R = F2.mul(R, b);
      }
      return R;
    };
  }
  function FpSqrt(P) {
    aoddModulus(P, "Fp.sqrt");
    if (P % _4n === _3n)
      return sqrt3mod4;
    if (P % _8n === _5n)
      return sqrt5mod8;
    if (P % _16n === _9n)
      return sqrt9mod16(P);
    return tonelliShanks(P);
  }
  var isNegativeLE = (num, modulo) => (mod(num, modulo) & _1n2) === _1n2;
  var FIELD_FIELDS = [
    "create",
    "isValid",
    "is0",
    "neg",
    "inv",
    "sqrt",
    "sqr",
    "eql",
    "add",
    "sub",
    "mul",
    "pow",
    "div",
    "addN",
    "subN",
    "mulN",
    "sqrN"
  ];
  function validateField(field) {
    aobject2(field, "field");
    if (typeof field.ORDER !== "bigint")
      throw new TypeError('param "ORDER" is invalid: expected bigint, got ' + typeof field.ORDER);
    asafenumber(field.BYTES, "BYTES");
    asafenumber(field.BITS, "BITS");
    for (const name of FIELD_FIELDS)
      afunction(field[name], "field." + name);
    if (field.BYTES < 1 || field.BITS < 1)
      throw new Error("invalid field: expected BYTES/BITS > 0");
    if (field.ORDER <= _1n2)
      throw new Error("invalid field: expected ORDER > 1, got " + field.ORDER);
    return field;
  }
  function FpInvertBatch(Fp2, nums, passZero = false) {
    validateField(Fp2);
    aarray(nums, "nums");
    abool2(passZero, "passZero");
    const F2 = Fp2;
    const inverted = new Array(nums.length).fill(passZero ? F2.ZERO : void 0);
    const multipliedAcc = nums.reduce((acc, num, i) => {
      if (F2.is0(num))
        return acc;
      inverted[i] = acc;
      return F2.mul(acc, num);
    }, F2.ONE);
    const invertedAcc = F2.inv(multipliedAcc);
    nums.reduceRight((acc, num, i) => {
      if (F2.is0(num))
        return acc;
      inverted[i] = F2.mul(acc, inverted[i]);
      return F2.mul(acc, num);
    }, invertedAcc);
    return inverted;
  }
  function FpLegendre(Fp2, n) {
    validateField(Fp2);
    const F2 = Fp2;
    aoddModulus(F2.ORDER, "FpLegendre");
    const p1mod2 = (F2.ORDER - _1n2) / _2n;
    const powered = F2.pow(n, p1mod2);
    const yes = F2.eql(powered, F2.ONE);
    const zero = F2.eql(powered, F2.ZERO);
    const no = F2.eql(powered, F2.neg(F2.ONE));
    if (!yes && !zero && !no)
      throw new Error("invalid Legendre symbol result");
    return yes ? 1 : zero ? 0 : -1;
  }
  function nLength(n, nBitLength) {
    if (nBitLength !== void 0)
      anumber2(nBitLength);
    if (n <= _0n2)
      throw new Error("invalid n length: expected positive n, got " + n);
    if (nBitLength !== void 0 && nBitLength < 1)
      throw new Error("invalid n length: expected positive bit length, got " + nBitLength);
    const bits = bitLen(n);
    if (nBitLength !== void 0 && nBitLength < bits)
      throw new Error(`invalid n length: expected nBitLength (${nBitLength}) >= bitLen(n) (${bits})`);
    const _nBitLength = nBitLength !== void 0 ? nBitLength : bits;
    const nByteLength = Math.ceil(_nBitLength / 8);
    return { nBitLength: _nBitLength, nByteLength };
  }
  var FIELD_SQRT = /* @__PURE__ */ new WeakMap();
  var _Field = class {
    ORDER;
    BITS;
    BYTES;
    isLE;
    ZERO = _0n2;
    ONE = _1n2;
    _lengths;
    _mod;
    constructor(ORDER, opts = {}) {
      if (ORDER <= _1n2)
        throw new Error("invalid field: expected ORDER > 1, got " + ORDER);
      let _nbitLength = void 0;
      this.isLE = false;
      validateObject(opts, {}, {
        BITS: "number",
        sqrt: "function",
        isLE: "boolean",
        allowedLengths: "object",
        modFromBytes: "boolean"
      });
      const BITS = _getOwnOption(opts, "BITS");
      const sqrt = _getOwnOption(opts, "sqrt");
      const isLE2 = _getOwnOption(opts, "isLE");
      const allowedLengths = _getOwnOption(opts, "allowedLengths");
      const modFromBytes = _getOwnOption(opts, "modFromBytes");
      if (typeof BITS === "number")
        _nbitLength = BITS;
      if (typeof sqrt === "function")
        Object.defineProperty(this, "sqrt", { value: sqrt, enumerable: true });
      if (typeof isLE2 === "boolean")
        this.isLE = isLE2;
      if (allowedLengths)
        this._lengths = Object.freeze(allowedLengths.slice());
      if (typeof modFromBytes === "boolean")
        this._mod = modFromBytes;
      const { nBitLength, nByteLength } = nLength(ORDER, _nbitLength);
      if (nByteLength > 2048)
        throw new Error("invalid field: expected ORDER of <= 2048 bytes");
      this.ORDER = ORDER;
      this.BITS = nBitLength;
      this.BYTES = nByteLength;
      Object.freeze(this);
    }
    create(num) {
      return mod(num, this.ORDER);
    }
    isValid(num) {
      if (typeof num !== "bigint")
        throw new TypeError("invalid field element: expected bigint, got " + typeof num);
      return _0n2 <= num && num < this.ORDER;
    }
    is0(num) {
      return num === _0n2;
    }
    // is valid and invertible
    isValidNot0(num) {
      return !this.is0(num) && this.isValid(num);
    }
    isOdd(num) {
      return (num & _1n2) === _1n2;
    }
    neg(num) {
      return mod(-num, this.ORDER);
    }
    eql(lhs, rhs) {
      return lhs === rhs;
    }
    sqr(num) {
      return mod(num * num, this.ORDER);
    }
    add(lhs, rhs) {
      return mod(lhs + rhs, this.ORDER);
    }
    sub(lhs, rhs) {
      return mod(lhs - rhs, this.ORDER);
    }
    mul(lhs, rhs) {
      return mod(lhs * rhs, this.ORDER);
    }
    pow(num, power) {
      return pow(num, power, this.ORDER);
    }
    div(lhs, rhs) {
      return mod(lhs * invert(rhs, this.ORDER), this.ORDER);
    }
    // Same as above, but doesn't normalize
    sqrN(num) {
      return num * num;
    }
    addN(lhs, rhs) {
      return lhs + rhs;
    }
    subN(lhs, rhs) {
      return lhs - rhs;
    }
    mulN(lhs, rhs) {
      return lhs * rhs;
    }
    inv(num) {
      return invert(num, this.ORDER);
    }
    sqrt(num) {
      let sqrt = FIELD_SQRT.get(this);
      if (!sqrt)
        FIELD_SQRT.set(this, sqrt = FpSqrt(this.ORDER));
      return sqrt(this, num);
    }
    toBytes(num) {
      return this.isLE ? numberToBytesLE(num, this.BYTES) : numberToBytesBE(num, this.BYTES);
    }
    fromBytes(bytes, skipValidation = false) {
      abytes2(bytes);
      abool2(skipValidation, "skipValidation");
      const { _lengths: allowedLengths, BYTES, isLE: isLE2, ORDER, _mod: modFromBytes } = this;
      if (allowedLengths) {
        if (bytes.length < 1 || !allowedLengths.includes(bytes.length) || bytes.length > BYTES) {
          throw new Error("Field.fromBytes: expected " + allowedLengths + " bytes, got " + bytes.length);
        }
        const padded = new Uint8Array(BYTES);
        padded.set(bytes, isLE2 ? 0 : padded.length - bytes.length);
        bytes = padded;
      }
      if (bytes.length !== BYTES)
        throw new Error("Field.fromBytes: expected " + BYTES + " bytes, got " + bytes.length);
      let scalar = isLE2 ? bytesToNumberLE(bytes) : bytesToNumberBE(bytes);
      if (modFromBytes)
        scalar = mod(scalar, ORDER);
      if (!skipValidation) {
        if (!this.isValid(scalar))
          throw new Error("invalid field element: outside of range 0..ORDER");
      }
      return scalar;
    }
    // TODO: we don't need it here, move out to separate fn
    invertBatch(lst) {
      return FpInvertBatch(this, lst, true);
    }
    // We can't move this out because Fp6, Fp12 implement it
    // and it's unclear what to return in there.
    cmov(a, b, condition) {
      abool2(condition, "condition");
      return condition ? b : a;
    }
  };
  function Field(ORDER, opts = {}) {
    Object.freeze(_Field.prototype);
    return new _Field(ORDER, opts);
  }

  // node_modules/@noble/curves/abstract/curve.js
  /*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
  var _0n3 = /* @__PURE__ */ BigInt(0);
  var _1n3 = /* @__PURE__ */ BigInt(1);
  var _4n2 = /* @__PURE__ */ BigInt(4);
  var BLIND_BYTES = 16;
  var BLIND_BITS = 128;
  var FW_WINDOW = 5;
  var TABLE_BYTES_MAX = /* @__PURE__ */ (() => 2 ** 31)();
  function validatePointCons(Point) {
    const pc = Point;
    if (typeof pc !== "function")
      throw new TypeError('"Point" expected constructor, got type=' + typeof Point);
    afunction(pc.fromAffine, "Point.fromAffine");
    afunction(pc.fromBytes, "Point.fromBytes");
    afunction(pc.fromHex, "Point.fromHex");
    aobject2(pc.BASE, "Point.BASE");
    aobject2(pc.ZERO, "Point.ZERO");
    validateField(pc.Fp);
    validateField(pc.Fn);
  }
  function normalizeZ(c, points) {
    validatePointCons(c);
    validateMSMPoints(points, c);
    const invertedZs = FpInvertBatch(c.Fp, points.map((p) => p.Z));
    return points.map((p, i) => c.fromAffine(p.toAffine(invertedZs[i])));
  }
  function validateW(W, bits, min = 1) {
    anumber2(W, "windowSize");
    if (W < min || W > bits)
      throw new RangeError("invalid window size, expected [" + min + ".." + bits + "], got W=" + W);
  }
  function validateTableBytes(numPoints, fpBytes) {
    const bytes = numPoints * (4 * fpBytes + 128);
    if (bytes > TABLE_BYTES_MAX)
      throw new RangeError("invalid window size: table would need ~" + Math.ceil(bytes / 2 ** 20) + " MiB, max " + TABLE_BYTES_MAX / 2 ** 20 + " MiB");
  }
  function probeRandomBytes(randomBytes4, length) {
    if (randomBytes4 === void 0)
      return void 0;
    afunction(randomBytes4, "randomBytes");
    try {
      const probe = randomBytes4(length);
      if (!isBytes2(probe) || probe.length !== length)
        return void 0;
    } catch {
      return void 0;
    }
    return randomBytes4;
  }
  function validateMSMPoints(points, c) {
    aarray(points, "points");
    points.forEach((p, i) => {
      if (!(p instanceof c))
        throw new Error("invalid point at index " + i);
    });
  }
  function validateMSMScalars(scalars, field, maxScalar) {
    if (!Array.isArray(scalars))
      throw new Error("array of scalars expected");
    scalars.forEach((s, i) => {
      const ok = maxScalar === void 0 ? field.isValid(s) : isPosBig(s) && s < maxScalar;
      if (!ok)
        throw new Error("invalid scalar at index " + i);
    });
  }
  var pointWindowSizes = /* @__PURE__ */ new WeakMap();
  function getWindowSize(P) {
    return pointWindowSizes.get(P) || 1;
  }
  function oddMultiples(p, size) {
    const dbl = p.double();
    const t = [p];
    for (let j = 1; j < size; j++)
      t.push(t[j - 1].add(dbl));
    return t;
  }
  function wnafDigits(n, W) {
    const size = 2 ** W;
    const half = size / 2;
    const mask = BigInt(size - 1);
    const d = [];
    while (n > _0n3) {
      let w = 0;
      if (n & _1n3) {
        w = Number(n & mask);
        if (w >= half)
          w -= size;
        n -= BigInt(w);
      }
      d.push(w);
      n >>= _1n3;
    }
    return d;
  }
  function signedWindowDigits(n, W, windows) {
    const size = 2 ** W;
    const half = size / 2;
    const mask = BigInt(size - 1);
    const shiftBy = BigInt(W);
    const d = [];
    for (let w = 0; w < windows; w++) {
      let v = Number(n & mask);
      n >>= shiftBy;
      if (v > half) {
        v -= size;
        n += _1n3;
      }
      d.push(v);
    }
    if (n !== _0n3)
      throw new Error("invalid wnaf");
    return d;
  }
  function wnafWalk(zero, tables, digits) {
    let max = 0;
    for (const d of digits)
      max = Math.max(max, d.length);
    let acc = zero;
    for (let bit = max - 1; bit >= 0; bit--) {
      if (bit !== max - 1)
        acc = acc.double();
      for (let i = 0; i < digits.length; i++) {
        const w = digits[i][bit];
        if (w) {
          const item = tables[i][Math.abs(w) - 1 >> 1];
          acc = acc.add(w < 0 ? item.negate() : item);
        }
      }
    }
    return acc;
  }
  var ScalarMultiplier = class {
    Point;
    BASE;
    ZERO;
    randomBytes;
    wnafPrecomputes = /* @__PURE__ */ new WeakMap();
    baseCanBeBlinded;
    bits;
    // Parametrized with a given Point class (not individual point)
    constructor(Point, randomBytes4) {
      validatePointCons(Point);
      this.randomBytes = probeRandomBytes(randomBytes4, BLIND_BYTES);
      this.Point = Point;
      this.BASE = Point.BASE;
      this.ZERO = Point.ZERO;
      this.bits = Point.Fn.BITS;
    }
    /**
     * Creates a signed fixed-window wNAF precomputation table: for every window w, the
     * multiples `[1..2^(W−1)]⋅2^(w⋅W)⋅P`, flattened. All doublings are baked into the table,
     * so cached multiplication is additions-only. `windows = ceil(bits/W) + 1`: the extra
     * window absorbs the final carry of signed-digit recoding.
     * For a 256-bit curve and W=6, the table is 44⋅32 = 1408 points.
     * @param point - Point instance
     * @param W - window size
     * @param bits - scalar bitlength the table must cover
     */
    buildWnafTable(point, W, bits) {
      const windows = Math.ceil(bits / W) + 1;
      const half = 2 ** (W - 1);
      const comp = [];
      let base = point;
      for (let w = 0; w < windows; w++) {
        let acc = base;
        for (let i = 0; i < half; i++) {
          comp.push(acc);
          acc = acc.add(base);
        }
        base = comp[comp.length - 1].double();
      }
      return { W, bits, windows, comp };
    }
    /**
     * Implements ec multiplication using precomputed signed fixed-window wNAF tables.
     * Constant-time: fixed window count with one table addition per window — zero digits feed
     * the fake accumulator — and no doublings; the lookup scans the whole window slice.
     * Scalar bounds are validated by the public entry points ({@link ScalarMultiplier.mulCT},
     * {@link ScalarMultiplier.mulCTBlinded}, {@link ScalarMultiplier.mulUnsafe});
     * signedWindowDigits throws if `n` exceeds the table.
     * @returns real and fake (for const-time) points
     */
    wnafCachedCT(precomputes, n) {
      const { W, windows, comp } = precomputes;
      const half = 2 ** (W - 1);
      const digits = signedWindowDigits(n, W, windows);
      let p = this.ZERO;
      let f = this.BASE;
      for (let w = 0; w < windows; w++) {
        const digit = digits[w];
        const start = w * half;
        const idx = Math.abs(digit) - 1;
        let sel = comp[start];
        for (let i = 1; i < half; i++)
          sel = i === idx ? comp[start + i] : sel;
        const neg = sel.negate();
        if (digit === 0)
          f = f.add(comp[start]);
        else
          p = p.add(digit < 0 ? neg : sel);
      }
      return { p, f };
    }
    // Cache key is point identity plus (W, bits); at most two entries exist per point (public-width
    // `Fn.BITS` and blinded `Fn.BITS + BLIND_BITS`). Callers must not reuse the same point with
    // incompatible `transform(...)` layouts and expect a separate cache entry.
    getWnafPrecomputes(W, point, bits, transform) {
      let entries = this.wnafPrecomputes.get(point);
      let comp = entries?.find((entry) => entry.W === W && entry.bits === bits);
      if (!comp) {
        comp = this.buildWnafTable(point, W, bits);
        if (typeof transform === "function")
          comp = { ...comp, comp: transform(comp.comp) };
        if (!entries) {
          entries = [];
          this.wnafPrecomputes.set(point, entries);
        }
        entries.push(comp);
      }
      return comp;
    }
    assertPoint(point) {
      if (!(point instanceof this.Point))
        throw new TypeError('"point" expected Point instance, got type=' + typeof point);
    }
    // Shared prologue of the constant-time entry points. Rejects scalar 0: in key/signature-style
    // callers a zero scalar means broken upstream plumbing, and concrete Points already reject it.
    // Uses inRange instead of Fn.isValidNot0: validateField() only certifies the arithmetic subset.
    validateMulInput(point, scalar) {
      this.assertPoint(point);
      if (!inRange(scalar, _1n3, this.Point.Fn.ORDER))
        throw new Error("invalid scalar");
    }
    // Constant-time dispatch shared by mulCT / mulCTBlinded. Un-precomputed points (W===1, e.g.
    // ECDH peer keys) skip building a throwaway cached table in favor of a small fixed-window
    // multiply. `n` must be < 2^bits.
    runCT(point, n, bits, transform) {
      const W = getWindowSize(point);
      if (W === 1)
        return this.fixedWindowCT(point, n, bits);
      return this.wnafCachedCT(this.getWnafPrecomputes(W, point, bits, transform), n);
    }
    mulCT(point, scalar, transform) {
      this.validateMulInput(point, scalar);
      return this.runCT(point, scalar, this.bits, transform);
    }
    mulCTBlinded(point, scalar, transform) {
      this.validateMulInput(point, scalar);
      if (this.randomBytes === void 0)
        throw new Error("randomBytes is required for scalar blinding");
      const bits = this.Point.Fn.BITS + BLIND_BITS;
      const blind = this.randomBytes(BLIND_BYTES);
      if (!isBytes2(blind) || blind.length !== BLIND_BYTES)
        throw new Error("randomBytes returned invalid byte array");
      blind[0] = blind[0] & 63 | 128;
      const n = scalar + bytesToNumberBE(blind) * this.Point.Fn.ORDER;
      return this.runCT(point, n, bits, transform);
    }
    /**
     * Constant-time multiplication `n*point` for an un-precomputed point, via a small fixed window.
     * A cached wNAF table only pays off when reused; a flat 2^FW_WINDOW table (`size-1` adds) is
     * far cheaper to build for a single use. The point-operation sequence is independent of `n`:
     * build the table, then per window exactly FW_WINDOW doublings, a data-oblivious scan over
     * every table entry, and one addition (adds the identity when the window digit is 0 — never
     * skipped).
     *
     * `n` must be `< 2^bits`. Assumes complete addition (adding the identity costs the same as any
     * add), which holds for the Weierstrass/Edwards point types used here. The table is left in
     * projective form (no normalizeZ): normalizing this small a table costs more than the
     * mixed-add savings it would buy for a single multiply.
     * @returns real point `p`; `f` duplicates it only to match {@link wnafCachedCT}'s return shape
     * (this path needs no fake accumulator — its op-count is already scalar-independent).
     */
    fixedWindowCT(point, n, bits) {
      const W = FW_WINDOW;
      const size = 1 << W;
      const mask = bitMask(W);
      const table = new Array(size);
      table[0] = this.ZERO;
      for (let i = 1; i < size; i++)
        table[i] = table[i - 1].add(point);
      const windows = Math.ceil(bits / W);
      let acc = this.ZERO;
      for (let window = windows - 1; window >= 0; window--) {
        if (window !== windows - 1)
          for (let d = 0; d < W; d++)
            acc = acc.double();
        const digit = Number(n >> BigInt(window * W) & mask);
        let sel = table[0];
        for (let i = 1; i < size; i++)
          sel = i === digit ? table[i] : sel;
        acc = acc.add(sel);
      }
      return { p: acc, f: acc };
    }
    shouldBlind(point, cofactor) {
      if (this.randomBytes === void 0)
        return false;
      if (cofactor === _1n3)
        return true;
      if (point !== this.BASE)
        return false;
      if (this.baseCanBeBlinded === void 0)
        this.baseCanBeBlinded = this.mulUnsafe(this.BASE, this.Point.Fn.ORDER).is0();
      return this.baseCanBeBlinded;
    }
    mulSecret(point, scalar, cofactor, transform) {
      return this.shouldBlind(point, cofactor) ? this.mulCTBlinded(point, scalar, transform) : this.mulCT(point, scalar, transform);
    }
    mulUnsafe(point, scalar, transform) {
      this.assertPoint(point);
      if (!isPosBig(scalar))
        throw new Error("invalid scalar");
      const W = getWindowSize(point);
      if (W === 1 || scalar >= this.Point.Fn.ORDER)
        return mulAddUnsafe(this.Point, [point], [scalar], true);
      const precomputes = this.getWnafPrecomputes(W, point, this.bits, transform);
      return this.wnafCachedCT(precomputes, scalar).p;
    }
    // Remembers the window size used for precomputed wNAF multiplication of the given point
    // and drops any previously built tables. Usually only the base point is precomputed.
    // W=1 resets the point to the un-precomputed (table-less) paths.
    // W is additionally capped so tables stay under ~2 GiB ({@link TABLE_BYTES_MAX}).
    setWindowSize(point, W) {
      this.assertPoint(point);
      validateW(W, this.bits);
      const windows = Math.ceil((this.bits + BLIND_BITS) / W) + 1;
      validateTableBytes(windows * 2 ** (W - 1), this.Point.Fp.BYTES);
      pointWindowSizes.set(point, W);
      this.wnafPrecomputes.delete(point);
    }
    // True when a window size is set: tables themselves are built lazily on first multiply.
    hasWindowSize(point) {
      return getWindowSize(point) !== 1;
    }
  };
  function mulAddUnsafe(c, points, scalars, allowOversized = false) {
    validatePointCons(c);
    validateMSMPoints(points, c);
    abool2(allowOversized, "allowOversized");
    validateMSMScalars(scalars, c.Fn, allowOversized ? c.Fn.ORDER ** _4n2 : void 0);
    if (points.length !== scalars.length)
      throw new Error("arrays of points and scalars must have equal length");
    const tables = points.map((p) => oddMultiples(p, 4));
    const digits = scalars.map((n) => wnafDigits(n, 4));
    return wnafWalk(c.ZERO, tables, digits);
  }
  function createField(order, field, isLE2) {
    if (field) {
      if (field.ORDER !== order)
        throw new Error("Field.ORDER must match order: Fp == p, Fn == n");
      validateField(field);
      return field;
    } else {
      return Field(order, { isLE: isLE2 });
    }
  }
  function createCurveFields(type, CURVE, curveOpts = {}, FpFnLE) {
    if (type !== "weierstrass" && type !== "edwards")
      throw new Error('expected curve type "weierstrass" or "edwards"');
    if (FpFnLE === void 0)
      FpFnLE = type === "edwards";
    if (!CURVE || typeof CURVE !== "object")
      throw new Error(`expected valid ${type} CURVE object`);
    validateObject(curveOpts);
    const _b = type === "weierstrass" ? "b" : "d";
    const own = {};
    for (const p of ["p", "n", "h", "Gx", "Gy", "a", _b]) {
      const val = _getOwnOption(CURVE, p);
      if (val !== void 0)
        own[p] = val;
    }
    for (const p of ["p", "n", "h"]) {
      const val = own[p];
      if (!(isPosBig(val) && val !== _0n3))
        throw new Error(`CURVE.${p} must be positive bigint`);
    }
    const Fp2 = createField(own.p, _getOwnOption(curveOpts, "Fp"), FpFnLE);
    const Fn = createField(own.n, _getOwnOption(curveOpts, "Fn"), FpFnLE);
    for (const p of ["Gx", "Gy", "a", _b]) {
      if (!Fp2.isValid(own[p]))
        throw new Error(`CURVE.${p} must be valid field element of CURVE.Fp`);
    }
    CURVE = Object.freeze({ ...CURVE, ...own });
    return { CURVE, Fp: Fp2, Fn };
  }
  function createKeygen(randomSecretKey, getPublicKey) {
    return function keygen(seed) {
      const secretKey = randomSecretKey(seed);
      return { secretKey, publicKey: getPublicKey(secretKey) };
    };
  }

  // node_modules/@noble/curves/abstract/edwards.js
  /*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
  var _0n4 = /* @__PURE__ */ BigInt(0);
  var _1n4 = /* @__PURE__ */ BigInt(1);
  var _2n2 = /* @__PURE__ */ BigInt(2);
  var _4n3 = /* @__PURE__ */ BigInt(4);
  var _8n2 = /* @__PURE__ */ BigInt(8);
  function isEdValidXY(Fp2, CURVE, x, y) {
    const x2 = Fp2.sqr(x);
    const y2 = Fp2.sqr(y);
    const left = Fp2.add(Fp2.mul(CURVE.a, x2), y2);
    const right = Fp2.add(Fp2.ONE, Fp2.mul(CURVE.d, Fp2.mul(x2, y2)));
    return Fp2.eql(left, right);
  }
  function edwards(params, extraOpts = {}) {
    validateObject(extraOpts, {}, { FpFnLE: "boolean" }, "extraOpts");
    const opts = extraOpts;
    const validated = createCurveFields("edwards", params, opts, _getOwnOption(opts, "FpFnLE"));
    const { Fp: Fp2, Fn } = validated;
    let CURVE = validated.CURVE;
    const { h: cofactor } = CURVE;
    if (FpLegendre(Fp2, CURVE.a) !== 1)
      throw new Error("edwards: CURVE.a must be a square in Fp for complete addition formulas");
    if (FpLegendre(Fp2, CURVE.d) !== -1)
      throw new Error("edwards: CURVE.d must be a non-square in Fp for complete addition formulas");
    validateObject(opts, {}, { uvRatio: "function", randomBytes: "function" });
    const randomBytes4 = _getOwnOption(opts, "randomBytes") ?? randomBytes3;
    const uvRatioOpt = _getOwnOption(opts, "uvRatio");
    const MASK = _2n2 << BigInt(Fp2.BYTES * 8) - _1n4;
    if (!Fp2.isLE)
      throw new RangeError("edwards: Fp must be little-endian");
    if (Fp2.ORDER >= MASK >> _1n4)
      throw new RangeError("edwards: Fp needs a spare top bit for the sign of x, use wider Fp");
    function isOdd(n) {
      if (!Fp2.isOdd)
        throw new Error("Field does not have .isOdd()");
      return Fp2.isOdd(n);
    }
    const uvRatio2 = uvRatioOpt === void 0 ? (u, v) => {
      try {
        return { isValid: true, value: Fp2.sqrt(Fp2.div(u, v)) };
      } catch (e) {
        return { isValid: false, value: _0n4 };
      }
    } : uvRatioOpt;
    if (!isEdValidXY(Fp2, CURVE, CURVE.Gx, CURVE.Gy))
      throw new Error("bad curve params: generator point");
    const mulA = Fp2.eql(CURVE.a, Fp2.neg(Fp2.ONE)) ? (x) => Fp2.neg(x) : Fp2.eql(CURVE.a, Fp2.ONE) ? (x) => x : (x) => Fp2.mul(CURVE.a, x);
    function acoord(title, n, banZero = false) {
      const min = banZero ? _1n4 : _0n4;
      aInRange("coordinate " + title, n, min, Fp2.ORDER);
      return n;
    }
    function aedpoint(other) {
      if (!(other instanceof Point))
        throw new Error("EdwardsPoint expected");
    }
    class Point {
      static BASE = new Point(CURVE.Gx, CURVE.Gy, Fp2.ONE, Fp2.mul(CURVE.Gx, CURVE.Gy));
      static ZERO = new Point(Fp2.ZERO, Fp2.ONE, Fp2.ONE, Fp2.ZERO);
      static Fp = Fp2;
      static Fn = Fn;
      X;
      Y;
      Z;
      T;
      constructor(X, Y, Z, T) {
        this.X = acoord("x", X);
        this.Y = acoord("y", Y);
        this.Z = acoord("z", Z, true);
        this.T = acoord("t", T);
        Object.freeze(this);
      }
      static CURVE() {
        return CURVE;
      }
      /**
       * Create one extended Edwards point from affine coordinates.
       * Does NOT validate that the point is on-curve or torsion-free.
       * Use `.assertValidity()` on adversarial inputs.
       */
      static fromAffine(p) {
        if (p instanceof Point)
          throw new Error("extended point not allowed");
        const { x, y } = p || {};
        acoord("x", x);
        acoord("y", y);
        return new Point(x, y, Fp2.ONE, Fp2.mul(x, y));
      }
      // Uses algo from RFC8032 5.1.3.
      static fromBytes(bytes, zip215 = false) {
        const len = Fp2.BYTES;
        const { a, d } = CURVE;
        bytes = copyBytes2(abytes2(bytes, len, "point"));
        abool2(zip215, "zip215");
        const normed = copyBytes2(bytes);
        const lastByte = bytes[len - 1];
        normed[len - 1] = lastByte & ~128;
        const y = bytesToNumberLE(normed);
        const max = zip215 ? MASK : Fp2.ORDER;
        aInRange("point.y", y, _0n4, max);
        const y2 = Fp2.sqr(y);
        const u = Fp2.sub(y2, Fp2.ONE);
        const v = Fp2.sub(Fp2.mulN(d, y2), a);
        let { isValid, value: x } = uvRatio2(u, v);
        if (!isValid)
          throw new RangeError("bad point: invalid y coordinate");
        const isXOdd = isOdd(x);
        const isLastByteOdd = (lastByte & 128) !== 0;
        if (!zip215 && Fp2.is0(x) && isLastByteOdd)
          throw new RangeError("bad point: x=0 and x_0=1");
        if (isLastByteOdd !== isXOdd)
          x = Fp2.neg(x);
        return Point.fromAffine({ x, y: zip215 ? Fp2.create(y) : y });
      }
      static fromHex(hex, zip215 = false) {
        return Point.fromBytes(hexToBytes2(hex), zip215);
      }
      get x() {
        return this.toAffine().x;
      }
      get y() {
        return this.toAffine().y;
      }
      precompute(windowSize = 6, isLazy = true) {
        abool2(isLazy, "isLazy");
        wnaf.setWindowSize(this, windowSize);
        if (!isLazy)
          this.multiply(_2n2);
        return this;
      }
      // Useful in fromAffine() - not for fromBytes(), which always created valid points.
      assertValidity() {
        const p = this;
        const { a, d } = CURVE;
        if (p.is0())
          throw new RangeError("bad point: ZERO");
        const { X, Y, Z, T } = p;
        const X2 = Fp2.sqr(X);
        const Y2 = Fp2.sqr(Y);
        const Z2 = Fp2.sqr(Z);
        const Z4 = Fp2.sqr(Z2);
        const aX2 = Fp2.mul(X2, a);
        const left = Fp2.mul(Fp2.add(aX2, Y2), Z2);
        const right = Fp2.add(Z4, Fp2.mul(d, Fp2.mul(X2, Y2)));
        if (!Fp2.eql(left, right))
          throw new RangeError("bad point: equation left != right (1)");
        const XY = Fp2.mul(X, Y);
        const ZT = Fp2.mul(Z, T);
        if (!Fp2.eql(XY, ZT))
          throw new RangeError("bad point: equation left != right (2)");
      }
      // Compare one point to another.
      equals(other) {
        aedpoint(other);
        const { X: X1, Y: Y1, Z: Z1 } = this;
        const { X: X2, Y: Y2, Z: Z2 } = other;
        const X1Z2 = Fp2.mul(X1, Z2);
        const X2Z1 = Fp2.mul(X2, Z1);
        const Y1Z2 = Fp2.mul(Y1, Z2);
        const Y2Z1 = Fp2.mul(Y2, Z1);
        return Fp2.eql(X1Z2, X2Z1) && Fp2.eql(Y1Z2, Y2Z1);
      }
      is0() {
        return this.equals(Point.ZERO);
      }
      negate() {
        return new Point(Fp2.neg(this.X), this.Y, this.Z, Fp2.neg(this.T));
      }
      // Fast algo for doubling Extended Point.
      // https://hyperelliptic.org/EFD/g1p/auto-twisted-extended.html#doubling-dbl-2008-hwcd
      // Cost: 4M + 4S + 1*a + 6add + 1*2.
      double() {
        const { X: X1, Y: Y1, Z: Z1 } = this;
        const A = Fp2.sqr(X1);
        const B = Fp2.sqr(Y1);
        const C = Fp2.mul(Fp2.sqr(Z1), _2n2);
        const D2 = mulA(A);
        const x1y1 = Fp2.addN(X1, Y1);
        const E = Fp2.sub(Fp2.subN(Fp2.sqr(x1y1), A), B);
        const G = Fp2.addN(D2, B);
        const F2 = Fp2.subN(G, C);
        const H = Fp2.subN(D2, B);
        const X3 = Fp2.mul(E, F2);
        const Y3 = Fp2.mul(G, H);
        const T3 = Fp2.mul(E, H);
        const Z3 = Fp2.mul(F2, G);
        return new Point(X3, Y3, Z3, T3);
      }
      // Fast algo for adding 2 Extended Points.
      // https://hyperelliptic.org/EFD/g1p/auto-twisted-extended.html#addition-add-2008-hwcd
      // Cost: 9M + 1*a + 1*d + 7add.
      add(other) {
        aedpoint(other);
        const { d } = CURVE;
        const { X: X1, Y: Y1, Z: Z1, T: T1 } = this;
        const { X: X2, Y: Y2, Z: Z2, T: T2 } = other;
        const A = Fp2.mul(X1, X2);
        const B = Fp2.mul(Y1, Y2);
        const C = Fp2.mul(Fp2.mulN(T1, d), T2);
        const D2 = Fp2.mul(Z1, Z2);
        const E = Fp2.sub(Fp2.subN(Fp2.mulN(Fp2.addN(X1, Y1), Fp2.addN(X2, Y2)), A), B);
        const F2 = Fp2.subN(D2, C);
        const G = Fp2.addN(D2, C);
        const H = Fp2.sub(B, mulA(A));
        const X3 = Fp2.mul(E, F2);
        const Y3 = Fp2.mul(G, H);
        const T3 = Fp2.mul(E, H);
        const Z3 = Fp2.mul(F2, G);
        return new Point(X3, Y3, Z3, T3);
      }
      subtract(other) {
        aedpoint(other);
        return this.add(other.negate());
      }
      // Constant-time multiplication.
      multiply(scalar) {
        if (!Fn.isValidNot0(scalar))
          throw new RangeError("invalid scalar: expected 1 <= sc < curve.n");
        const { p, f } = wnaf.mulSecret(this, scalar, cofactor, normalize);
        return normalize([p, f])[0];
      }
      // Non-constant-time multiplication. Uses double-and-add algorithm.
      // It's faster, but should only be used when you don't care about
      // an exposed private key e.g. sig verification.
      // Keeps the same subgroup-scalar contract: 0 is allowed for public-scalar callers, but
      // n and larger values are rejected instead of being reduced mod n to the identity point.
      multiplyUnsafe(scalar) {
        if (!Fn.isValid(scalar))
          throw new RangeError("invalid scalar: expected 0 <= sc < curve.n");
        if (scalar === _0n4)
          return Point.ZERO;
        if (this.is0() || scalar === _1n4)
          return this;
        return wnaf.mulUnsafe(this, scalar, normalize);
      }
      // Checks if point is of small order.
      // If you add something to small order point, you will have "dirty"
      // point with torsion component.
      // Clears cofactor and checks if the result is 0.
      isSmallOrder() {
        return this.clearCofactor().is0();
      }
      // Multiplies point by curve order and checks if the result is 0.
      // Returns `false` is the point is dirty.
      isTorsionFree() {
        return wnaf.mulUnsafe(this, CURVE.n).is0();
      }
      // Converts Extended point to default (x, y) coordinates.
      // Can accept precomputed Z^-1 - for example, from invertBatch.
      toAffine(invertedZ) {
        const p = this;
        let iz = invertedZ;
        if (iz != null && typeof iz !== "bigint")
          throw new TypeError('"invertedZ" expected bigint, got type=' + typeof iz);
        const { X, Y, Z } = p;
        const is0 = p.is0();
        if (iz == null)
          iz = is0 ? Fp2.create(_8n2) : Fp2.inv(Z);
        const x = Fp2.mul(X, iz);
        const y = Fp2.mul(Y, iz);
        const zz = Fp2.mul(Z, iz);
        if (is0)
          return { x: Fp2.ZERO, y: Fp2.ONE };
        if (!Fp2.eql(zz, Fp2.ONE))
          throw new Error("invZ was invalid");
        return { x, y };
      }
      clearCofactor() {
        if (cofactor === _1n4)
          return this;
        if (cofactor === _2n2)
          return this.double();
        if (cofactor === _4n3)
          return this.double().double();
        if (cofactor === _8n2)
          return this.double().double().double();
        return this.multiplyUnsafe(cofactor);
      }
      toBytes() {
        const { x, y } = this.toAffine();
        const bytes = Fp2.toBytes(y);
        bytes[bytes.length - 1] |= isOdd(x) ? 128 : 0;
        return bytes;
      }
      toHex() {
        return bytesToHex2(this.toBytes());
      }
      toString() {
        return `<Point ${this.is0() ? "ZERO" : this.toHex()}>`;
      }
    }
    const normalize = (points) => normalizeZ(Point, points);
    const wnaf = new ScalarMultiplier(Point, randomBytes4);
    if (wnaf.bits >= 6)
      Point.BASE.precompute(6);
    Object.freeze(Point.prototype);
    Object.freeze(Point);
    return Point;
  }
  function eddsa(Point, cHash, eddsaOpts = {}) {
    validatePointCons(Point);
    if (typeof cHash !== "function")
      throw new Error('"hash" function param is required');
    const hash = cHash;
    const opts = eddsaOpts;
    validateObject(opts, {}, {
      adjustScalarBytes: "function",
      randomBytes: "function",
      domain: "function",
      prehash: "function",
      zip215: "boolean",
      mapToCurve: "function",
      toMontgomery: "function",
      toMontgomerySecret: "function"
    });
    const prehash = _getOwnOption(opts, "prehash");
    const { BASE, Fp: Fp2, Fn } = Point;
    if (!Fn.isLE)
      throw new RangeError("eddsa: Fn must be little-endian");
    const outputLen = hash.outputLen;
    const expectedLen = 2 * Fp2.BYTES;
    if (outputLen !== void 0) {
      asafenumber(outputLen, "hash.outputLen");
      if (outputLen !== expectedLen)
        throw new Error(`hash.outputLen must be ${expectedLen}, got ${outputLen}`);
    }
    const randomBytes4 = _getOwnOption(opts, "randomBytes") ?? randomBytes3;
    const toMontgomery2 = _getOwnOption(opts, "toMontgomery");
    const toMontgomerySecret2 = _getOwnOption(opts, "toMontgomerySecret");
    const adjustScalarBytesOpt = _getOwnOption(opts, "adjustScalarBytes");
    const adjustScalarBytes2 = adjustScalarBytesOpt === void 0 ? (bytes) => bytes : adjustScalarBytesOpt;
    const domainOpt = _getOwnOption(opts, "domain");
    const domain = domainOpt === void 0 ? (data, ctx, phflag) => {
      abool2(phflag, "phflag");
      if (ctx.length || phflag)
        throw new Error("Contexts/pre-hash are not supported");
      return data;
    } : domainOpt;
    function modN_LE(hash2) {
      return Fn.create(bytesToNumberLE(hash2));
    }
    function getPrivateScalar(key) {
      const len = lengths.secretKey;
      abytes2(key, lengths.secretKey, "secretKey");
      const hashed = abytes2(hash(key), 2 * len, "hashedSecretKey");
      const head = adjustScalarBytes2(hashed.slice(0, len));
      const prefix = hashed.slice(len, 2 * len);
      const scalar = modN_LE(head);
      return { head, prefix, scalar };
    }
    function getExtendedPublicKey(secretKey) {
      const { head, prefix, scalar } = getPrivateScalar(secretKey);
      const point = BASE.multiply(scalar);
      const pointBytes = point.toBytes();
      return { head, prefix, scalar, point, pointBytes };
    }
    function getPublicKey(secretKey) {
      return getExtendedPublicKey(secretKey).pointBytes;
    }
    function hashDomainToScalar(context = Uint8Array.of(), ...msgs) {
      const msg = concatBytes2(...msgs);
      return modN_LE(hash(domain(msg, abytes2(context, void 0, "context"), !!prehash)));
    }
    function sign(msg, secretKey, options = {}) {
      validateObject(options, {}, {}, "options");
      msg = copyBytes2(abytes2(msg, void 0, "message"));
      let context = _getOwnOption(options, "context");
      if (context !== void 0)
        context = copyBytes2(abytes2(context, void 0, "context"));
      if (prehash)
        msg = prehash(msg);
      const { prefix, scalar, pointBytes } = getExtendedPublicKey(secretKey);
      const r = hashDomainToScalar(context, prefix, msg);
      const R = BASE.multiply(r).toBytes();
      const k = hashDomainToScalar(context, R, pointBytes, msg);
      const s = Fn.create(r + k * scalar);
      if (!Fn.isValid(s))
        throw new Error("sign failed: invalid s");
      const rs = concatBytes2(R, Fn.toBytes(s));
      return abytes2(rs, lengths.signature, "result");
    }
    const verifyOpts = {
      zip215: _getOwnOption(opts, "zip215")
    };
    function verify(sig, msg, publicKey, options = verifyOpts) {
      validateObject(options);
      const context = _getOwnOption(options, "context");
      const zip215Option = _getOwnOption(options, "zip215");
      const zip215 = zip215Option === void 0 ? !!verifyOpts.zip215 : zip215Option;
      const len = lengths.signature;
      sig = copyBytes2(abytes2(sig, len, "signature"));
      msg = abytes2(msg, void 0, "message");
      publicKey = copyBytes2(abytes2(publicKey, lengths.publicKey, "publicKey"));
      if (zip215 !== void 0)
        abool2(zip215, "zip215");
      domain(Uint8Array.of(), context === void 0 ? Uint8Array.of() : abytes2(context, void 0, "context"), !!prehash);
      if (prehash)
        msg = prehash(msg);
      const mid = len / 2;
      const r = sig.subarray(0, mid);
      const s = bytesToNumberLE(sig.subarray(mid, len));
      let A, R, SB;
      try {
        A = Point.fromBytes(publicKey, zip215);
        R = Point.fromBytes(r, zip215);
        SB = BASE.multiplyUnsafe(s);
      } catch (error) {
        return false;
      }
      if (!zip215 && A.isSmallOrder())
        return false;
      const k = hashDomainToScalar(context, r, publicKey, msg);
      const RkA = R.add(A.multiplyUnsafe(k));
      return RkA.subtract(SB).clearCofactor().is0();
    }
    const _size = Fp2.BYTES;
    const lengths = {
      secretKey: _size,
      publicKey: _size,
      signature: 2 * _size,
      seed: _size
    };
    function randomSecretKey(seed) {
      seed = seed === void 0 ? randomBytes4(lengths.seed) : seed;
      return abytes2(seed, lengths.seed, "seed");
    }
    function isValidSecretKey(key) {
      return isBytes2(key) && key.length === lengths.secretKey;
    }
    function isValidPublicKey(key, zip215) {
      if (zip215 !== void 0)
        abool2(zip215, "zip215");
      try {
        return !!Point.fromBytes(key, zip215 === void 0 ? verifyOpts.zip215 : zip215);
      } catch (error) {
        return false;
      }
    }
    const utils = {
      getExtendedPublicKey,
      randomSecretKey,
      isValidSecretKey,
      isValidPublicKey,
      /** Converts an Edwards public key to a companion Montgomery public key. */
      toMontgomery(publicKey) {
        if (toMontgomery2 === void 0)
          throw new Error("Montgomery conversion is not supported for this curve");
        return toMontgomery2(Point.fromBytes(publicKey));
      },
      toMontgomerySecret(secretKey) {
        if (toMontgomerySecret2 === void 0)
          throw new Error("Montgomery conversion is not supported for this curve");
        return toMontgomerySecret2(secretKey);
      }
    };
    Object.freeze(lengths);
    Object.freeze(utils);
    return Object.freeze({
      keygen: createKeygen(randomSecretKey, getPublicKey),
      getPublicKey,
      sign,
      verify,
      utils,
      Point,
      lengths
    });
  }

  // node_modules/@noble/curves/ed25519.js
  /*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
  var _1n5 = /* @__PURE__ */ BigInt(1);
  var _2n3 = /* @__PURE__ */ BigInt(2);
  var _5n2 = /* @__PURE__ */ BigInt(5);
  var _8n3 = /* @__PURE__ */ BigInt(8);
  var ed25519_CURVE_p = /* @__PURE__ */ BigInt("0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffed");
  var ed25519_CURVE = /* @__PURE__ */ (() => ({
    p: ed25519_CURVE_p,
    n: BigInt("0x1000000000000000000000000000000014def9dea2f79cd65812631a5cf5d3ed"),
    h: _8n3,
    a: BigInt("0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffec"),
    d: BigInt("0x52036cee2b6ffe738cc740797779e89800700a4d4141d8ab75eb4dca135978a3"),
    Gx: BigInt("0x216936d3cd6e53fec0a4e231fdd6dc5c692cc7609525a7b2c9562d608f25d51a"),
    Gy: BigInt("0x6666666666666666666666666666666666666666666666666666666666666658")
  }))();
  function ed25519_pow_2_252_3(x) {
    const _10n = BigInt(10), _20n = BigInt(20), _40n = BigInt(40), _80n = BigInt(80);
    const P = ed25519_CURVE_p;
    const x2 = x * x % P;
    const b2 = x2 * x % P;
    const b4 = pow2(b2, _2n3, P) * b2 % P;
    const b5 = pow2(b4, _1n5, P) * x % P;
    const b10 = pow2(b5, _5n2, P) * b5 % P;
    const b20 = pow2(b10, _10n, P) * b10 % P;
    const b40 = pow2(b20, _20n, P) * b20 % P;
    const b80 = pow2(b40, _40n, P) * b40 % P;
    const b160 = pow2(b80, _80n, P) * b80 % P;
    const b240 = pow2(b160, _80n, P) * b80 % P;
    const b250 = pow2(b240, _10n, P) * b10 % P;
    const pow_p_5_8 = pow2(b250, _2n3, P) * x % P;
    return { pow_p_5_8, b2 };
  }
  function adjustScalarBytes(bytes) {
    bytes[0] &= 248;
    bytes[31] &= 127;
    bytes[31] |= 64;
    return bytes;
  }
  var ED25519_SQRT_M1 = /* @__PURE__ */ BigInt("19681161376707505956807079304988542015446066515923890162744021073123829784752");
  function uvRatio(u, v) {
    const P = ed25519_CURVE_p;
    const v3 = mod(v * v * v, P);
    const v7 = mod(v3 * v3 * v, P);
    const pow3 = ed25519_pow_2_252_3(u * v7).pow_p_5_8;
    let x = mod(u * v3 * pow3, P);
    const vx2 = mod(v * x * x, P);
    const root1 = x;
    const root2 = mod(x * ED25519_SQRT_M1, P);
    const useRoot1 = vx2 === u;
    const useRoot2 = vx2 === mod(-u, P);
    const noRoot = vx2 === mod(-u * ED25519_SQRT_M1, P);
    if (useRoot1)
      x = root1;
    if (useRoot2 || noRoot)
      x = root2;
    if (isNegativeLE(x, P))
      x = mod(-x, P);
    return { isValid: useRoot1 || useRoot2, value: x };
  }
  var ed25519_Point = /* @__PURE__ */ edwards(ed25519_CURVE, { uvRatio });
  var Fp = /* @__PURE__ */ (() => ed25519_Point.Fp)();
  function toMontgomery(point) {
    const { y } = point;
    return Fp.toBytes(Fp.div(_1n5 + y, _1n5 - y));
  }
  function toMontgomerySecret(secretKey) {
    const size = ed25519_Point.Fp.BYTES;
    abytes(secretKey, size);
    return adjustScalarBytes(sha512(secretKey.subarray(0, size))).slice(0, size);
  }
  function ed(opts) {
    return eddsa(ed25519_Point, sha512, Object.assign({ adjustScalarBytes, toMontgomery, toMontgomerySecret, zip215: true }, opts));
  }
  var ed25519 = /* @__PURE__ */ ed({});

  // entry.mjs
  globalThis.CrowsNestNoble = Object.freeze({
    ed25519Verify: (sig, msg, pub) => {
      try {
        return ed25519.verify(sig, msg, pub);
      } catch {
        return false;
      }
    },
    mldsa65Verify: (sig, msg, pub) => {
      try {
        return ml_dsa65.verify(sig, msg, pub);
      } catch {
        return false;
      }
    }
  });
})();
