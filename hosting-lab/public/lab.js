const select = (selector) => document.querySelector(selector);
const layers = [
  [
    "Browser",
    "A relative URL keeps the page and API on the same origin. The browser measures the entire round trip. Select any result to inspect its request ID.",
    "/lab.js",
  ],
  [
    "Nginx",
    "Only the edge publishes a port. For /api/ping, each peer gets two requests per second plus two burst slots. An idle peer can send three immediately. A 429 stops here. Behind a proxy, visitors can share one bucket.",
    "/source/nginx.conf",
  ],
  [
    "Bun + Hono",
    "The API opens a TCP socket to redis using Docker DNS. The RESP frame means one array item, a four-byte string called PING. The API waits up to one second for +PONG. Redis time includes opening the connection.",
    "/source/server.ts",
  ],
  [
    "Go Redis",
    "Your Go server handles PING with no arguments and returns a simple string. It listens only inside the back network. Follow the link to the pinned submodule revision.",
    "/source/connection.go",
    "https://github.com/mattcattb/go-redis/blob/ac84738c4a65230f9db246f1acb4dd3e09c513bb/redis/connection.go",
  ],
  [
    "Build the images",
    "Each FROM starts a stage. The Go compiler stays in the builder. Only its executable goes into the scratch image. Compose selects the redis, api and edge targets.",
    "/source/Dockerfile",
  ],
  [
    "Connect the containers",
    "The API joins both networks. Nginx can reach the API, but has no route to Redis on the back network. The host publishes just port 3000. Redis storage disappears when stopped.",
    "/source/compose.yaml",
  ],
  [
    "Check a commit",
    "GitHub Actions builds an isolated copy and checks the HTTP responses. The runner goes away after the test. The machine serving this page runs its own copy of Compose.",
    "/source/hosting-lab.yml",
  ],
];
async function inspect(index) {
  const [title, lesson, path, link] = layers[index];
  document
    .querySelectorAll("[data-layer]")
    .forEach((el) =>
      el.setAttribute("aria-pressed", el.dataset.layer == index),
    );
  select("#label").textContent =
    index < 4 ? "LAYER 0" + (Number(index) + 1) : "DELIVERY";
  select("h2").textContent = title;
  select("#lesson").textContent = lesson;
  const file = select("#file");
  file.href = link || path;
  file.textContent = path.split("/").pop() + " →";
  const pre = select("pre");
  pre.textContent = "Loading…";
  const source = await fetch(path)
    .then((r) => (r.ok ? r.text() : "Source unavailable"))
    .catch(() => "Offline");
  if (select("h2").textContent === title) {
    pre.textContent = source;
    pre.scrollTo(0, 0);
  }
}
document
  .querySelectorAll("[data-layer]")
  .forEach((el) => (el.onclick = () => inspect(el.dataset.layer)));
inspect(1);

async function ping() {
  const start = performance.now();
  try {
    const response = await fetch("/api/ping", {
      signal: AbortSignal.timeout(6000),
    });
    const body = await response.json().catch(() => ({}));
    const ms = (performance.now() - start).toFixed(1);
    const id = response.headers.get("X-Request-ID") || body.id || "unknown";
    const detail =
      response.status === 429
        ? "Stopped at Nginx"
        : body.reply
          ? "PONG · Redis " + body.redisMs + " ms"
          : body.error || "Check upstream";
    return {
      status: response.status,
      text: detail + " · total " + ms + " ms · ID " + id,
    };
  } catch {
    return { status: "Error", text: "No response received" };
  }
}
async function run(count) {
  const results = select("#results");
  results.textContent = "Waiting for replies…";
  select("#one").disabled = select("#burst").disabled = true;
  const rows = await Promise.all(Array.from({ length: count }, ping));
  const detail = document.createElement("div");
  results.replaceChildren();
  for (const row of rows) {
    const button = document.createElement("button");
    button.textContent = row.status;
    if (row.status !== 200) button.className = "blocked";
    button.onclick = () => {
      detail.textContent = row.text;
      for (const item of results.querySelectorAll("button"))
        item.setAttribute("aria-pressed", item === button);
    };
    results.append(button);
  }
  results.append(detail);
  results.firstChild.click();
  select("#one").disabled = select("#burst").disabled = false;
}
select("#one").onclick = () => run(1);
select("#burst").onclick = () => run(6);
