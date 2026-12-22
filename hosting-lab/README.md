# Follow a request through Break My System

Why does a page still load when its database is down? Run this small version of the project, stop one container and look at which requests still work.

The [existing mock handler](../packages/server/src/systems/systems.controller.ts) can answer PING inside the API. Here, a dedicated Bun/Hono route has to get a reply from [your Go Redis server](https://github.com/mattcattb/go-redis/blob/ac84738c4a65230f9db246f1acb4dd3e09c513bb/redis/connection.go). The lab uses the same submodule and port as the full project. It skips login, Postgres, workspaces and the general-purpose command terminal. There is no user-supplied command.

## Run on your own machine

Use Git and Docker with Compose v2. The branch contains the lab. Git stores a pointer to a specific Redis revision, so initialize just that submodule.

```sh
git clone --branch hosting-lab https://github.com/mattcattb/break-my-system.git
cd break-my-system
git submodule update --init systems/go-redis
cd hosting-lab
docker compose up -d --build
bash smoke.sh
docker compose logs -f edge api redis
```

Open [localhost on port 3000](http://127.0.0.1:3000). Leave logs running and use another terminal in the same directory. On a remote Linux host the same commands work. Keep the loopback binding and use SSH forwarding from your laptop with `ssh -N -L 3000:127.0.0.1:3000 user@host`. No DNS or public database port is needed.

## Two paths through the same files

```mermaid
flowchart LR
  Git[GitHub commit] --> CI[Actions runner]
  CI --> Test[Temporary Compose smoke test]
  Git -->|operator checks out tested revision| Host[Docker host]
  Host -->|build and start| Edge
  subgraph Runtime
    Browser -->|HTTP 3000| Edge[Nginx]
    Edge -->|GET /api/ping| API[Bun and Hono]
    API -->|RESP over TCP 6479| Redis[Go Redis]
  end
```

**Delivery** happens when code changes. [Actions](../.github/workflows/hosting-lab.yml) checks out the repository on a disposable GitHub runner. The [Dockerfile](Dockerfile) gets base images from Docker Hub, downloads a Go module and installs Hono from npm using the lockfile. An optional build secret named ca supports hosts with a custom certificate authority. The Go compiler stays behind in the builder stage. The [smoke test](smoke.sh) exercises the built containers. The runner has no deployment credentials.

**Serving** happens on your host. [Compose](compose.yaml) creates the networks and starts the three containers. A push alone leaves the running host unchanged. To deploy an update from a clean checkout, fetch and check out the tested commit, update the submodule and run Compose again. Save the previous commit for rollback.

```sh
git rev-parse HEAD
git fetch origin
git switch --detach TESTED_COMMIT_SHA
git submodule update --init ../systems/go-redis
docker compose up -d --build
bash smoke.sh
```

Replace TESTED_COMMIT_SHA with the actual commit. Repeat with the previous SHA to roll back the code. Base image tags can change, so pin digests and preserve release images if you need byte-for-byte rollback. This lab has no durable data. Run `docker compose down` to remove it.

## Read one request from both ends

1. **Send PING** in the [browser](public/lab.js). Nginx serves the page itself. Only the API call needs the other containers.
2. [Nginx](nginx.conf) makes a request ID and applies limits. Docker DNS resolves api on the shared front network. Nginx forwards the ID, so you can search edge and API logs for the same value.
3. [Hono](server.ts) opens a TCP socket to redis on the back network. In `*1\\r\\n$4\\r\\nPING\\r\\n`, the star declares a one-element array and the dollar sign declares four bytes. The Go process sends `+PONG\\r\\n`. The API checks the reply and returns JSON. Redis logs the wire message without the HTTP ID. The Go server may log a read error after replying when the one-shot socket closes.
4. Compare the two timers. Redis time includes connection setup. Browser time also includes the trip to the host, proxy work and reading the response.

## Break one thing at a time

| Experiment | Evidence | What it tells you |
|---|---|---|
| Wait two seconds, then try six at once | Usually three 200s and three 429s. Timing changes the split. | An idle peer gets one request plus two burst slots. Each half second frees one slot. Rejected requests show upstream=- in the edge log. |
| Run `docker compose stop redis`, reload and send PING | Page loads, API returns 503 | The proxy and app work. The app could not get PONG. Restore with `docker compose start redis`. |
| Run `docker compose stop api` and retry | Page loads, proxy usually returns 502 | The proxy cannot reach the app. Run `docker compose start api` and allow a few seconds for DNS. |

Change the peer rate in nginx.conf, rebuild with `docker compose up -d --build edge` and predict the next burst. Restore the original settings before running the smoke test again.

## Where protection ends

The API has a peer limit, an aggregate 20 requests/second limit with ten burst slots, and a cap of 16 simultaneous active requests. The proxy also bounds body size and idle times. These settings demonstrate load shedding. They are uncalibrated for production. Static assets bypass the API limits. Docker forwarding or a shared proxy can make several visitors appear as one peer.

For public service, put DNS and HTTPS at a DDoS-filtering provider, restrict origin ingress to that provider and trust real client addresses only from verified proxy ranges. A firewall must also account for Docker's forwarding rules. A local limiter cannot recover bandwidth already saturated upstream. Monitor 429s, 5xx responses and latency before tuning limits. Keep the full command terminal private.
