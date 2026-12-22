import { Hono } from "hono";
import { createConnection } from "node:net";

// One socket per demo request so the entire exchange is easy to follow.
function ping() {
  return new Promise<void>((resolve, reject) => {
    const socket = createConnection({ host: "redis", port: 6479 });
    const deadline = setTimeout(
      () => socket.destroy(new Error("timeout")),
      1000,
    );
    let reply = "";
    socket.once("connect", () => socket.write("*1\r\n$4\r\nPING\r\n"));
    socket.on("data", (chunk) => {
      reply += chunk.toString();
      if (reply === "+PONG\r\n") {
        resolve();
        socket.destroy();
      } else if (!"+PONG\r\n".startsWith(reply)) {
        socket.destroy(new Error("unexpected reply"));
      }
    });
    socket.once("error", reject);
    socket.once("close", () => {
      clearTimeout(deadline);
      if (reply !== "+PONG\r\n") reject(new Error("incomplete reply"));
    });
  });
}

const app = new Hono();
app.get("/api/ping", async (c) => {
  const id = c.req.header("X-Request-ID");
  const start = performance.now();
  try {
    await ping();
    const redisMs = +(performance.now() - start).toFixed(2);
    console.log({ id, redisMs });
    return c.json({ id, reply: "PONG", redisMs });
  } catch (error) {
    console.error({ id, error });
    return c.json({ id, error: "Redis unavailable" }, 503);
  }
});

export default { port: 4000, fetch: app.fetch };
