/**
 * Minimal zero-dependency RFC 6455 WebSocket server over Node's built-in http + crypto.
 * Supports text frames (small, 16-bit, and 64-bit lengths), ping/pong, and close.
 */
import crypto from "node:crypto";

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

export function encodeFrame(text) {
  const payload = Buffer.from(text, "utf8");
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

export function attachWebSocket(httpServer, onConnection) {
  httpServer.on("upgrade", (req, socket) => {
    const key = req.headers["sec-websocket-key"];
    if (!key) {
      socket.destroy();
      return;
    }
    const accept = crypto.createHash("sha1").update(key + GUID).digest("base64");
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\n" +
        "Upgrade: websocket\r\n" +
        "Connection: Upgrade\r\n" +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    const listeners = { message: [], close: [] };
    let buf = Buffer.alloc(0);

    const client = {
      send(obj) {
        if (socket.destroyed) return;
        const text = typeof obj === "string" ? obj : JSON.stringify(obj);
        socket.write(encodeFrame(text));
      },
      on(ev, fn) {
        if (listeners[ev]) listeners[ev].push(fn);
      },
      close() {
        socket.end();
      },
    };

    socket.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 2) {
        const opcode = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f;
        let offset = 2;
        if (len === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          offset = 4;
        } else if (len === 127) {
          if (buf.length < 10) return;
          len = Number(buf.readBigUInt64BE(2));
          offset = 10;
        }
        const maskLen = masked ? 4 : 0;
        if (buf.length < offset + maskLen + len) return;

        const mask = masked ? buf.subarray(offset, offset + 4) : null;
        const payload = Buffer.from(buf.subarray(offset + maskLen, offset + maskLen + len));
        buf = buf.subarray(offset + maskLen + len);

        if (masked && mask) {
          for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
        }

        if (opcode === 0x08) {
          socket.end();
          return;
        }
        if (opcode === 0x09) {
          // Pong
          socket.write(Buffer.from([0x8a, 0x00]));
          continue;
        }
        if (opcode === 0x01) {
          const text = payload.toString("utf8");
          for (const fn of listeners.message) fn(text);
        }
      }
    });

    socket.on("close", () => {
      for (const fn of listeners.close) fn();
    });
    socket.on("error", () => {});

    onConnection(client, req);
  });
}
