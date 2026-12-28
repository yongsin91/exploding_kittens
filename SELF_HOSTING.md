# Self-hosting Exploding Kittens

The public demo at <https://yongsin91.github.io/exploding_kittens/> has no server,
so online play is not available there. To play online, run the game server on
your own machine and share the link it gives you with your friends.

The server hosts the game page and the real-time connection on one port
(default `8080`). There is nothing to configure on the players' side — they
just open the link.

## Quickstart (Docker)

Assuming Docker is installed, three commands get you a playable link:

```bash
# 1. Run the game server — only reachable from this machine
docker run --rm -p 127.0.0.1:8080:8080 ghcr.io/yongsin91/ek-server:latest

# 2. Expose it through a tunnel (ngrok; one-time setup below)
ngrok http --url=<your-static-domain> 8080

# 3. Share the HTTPS link ngrok prints
```

Friends open the link, one of them hosts a game, and the others join with the
four-letter room code.

If you have the repository checked out, `docker compose up -d` does step 1 with
the hardened settings baked in.

### Why `127.0.0.1`?

`-p 127.0.0.1:8080:8080` binds the container to your machine's loopback
interface. Nothing on your local network can reach the game; only the tunnel
process running on the same machine can talk to it. The game is exposed to the
internet solely through the HTTPS tunnel URL.

### Hardened variant

The same server, with the safety rails from the deployment plan:

```bash
docker run --rm -p 127.0.0.1:8080:8080 \
  --cap-drop=ALL --security-opt=no-new-privileges \
  --read-only --tmpfs /tmp \
  --memory=256m --cpus=0.5 --pids-limit=64 \
  ghcr.io/yongsin91/ek-server:latest
```

No Linux capabilities, no writable disk except `/tmp`, 256 MB of RAM, half a
CPU, 64 processes. If the server is ever compromised, the damage stays inside
that container.

## Tunnel setup (ngrok, free tier)

1. Create a free account at <https://ngrok.com>.
2. In the ngrok dashboard, claim your free **static domain**.
3. Install ngrok, then authenticate once:

    ```bash
    ngrok config add-authtoken <your-token>
    ```

4. Start the tunnel with your static domain:

    ```bash
    ngrok http --url=<your-static-domain> 8080
    ```

The static domain means the shared URL stays the same across restarts — you can
stop the game and start it again and the same link keeps working. Any other
tunnel that forwards HTTPS to `127.0.0.1:8080` works too.

## Without Docker

You need Node.js 18 or newer. The only runtime dependency is `socket.io`.

```bash
git clone https://github.com/yongsin91/exploding_kittens
cd exploding_kittens
npm ci
PORT=8080 npm start
```

`npm start` runs `node packages/server/src/index.js`. Open
<http://localhost:8080> to check it, or point ngrok at port `8080` as above.

If you do not want the published image, you can also build it locally from the
repository root:

```bash
docker build -t ek-server .
docker run --rm -p 127.0.0.1:8080:8080 ek-server
```

The server package is **not** published to npm, so `npx @ek/server` does not
work — use one of the two paths above.

## How to play online

1. Open the shared link (or `http://localhost:8080` locally).
2. Choose **Online** on the setup screen.
3. One player clicks **Host Game** and reads out the four-letter room code.
4. The others enter the code and click **Join**.
5. The host may add AI players to fill empty seats, then clicks **Start Game**.
6. After a game ends, the host can start another round and everyone returns to
   the lobby — the same link and room code keep working.

If a player loses their connection, they have 60 seconds to reconnect (the
Rejoin button) before the AI takes over their seat. The room is in memory only:
restarting the server ends all games, but the tunnel URL stays the same.

## Environment variables

All optional — the defaults are fine for friends-only play.

| Variable              | Default   | What it does                                               |
| --------------------- | --------- | ---------------------------------------------------------- |
| `PORT`                | `8080`    | Port the server listens on                                 |
| `EK_RECONNECT_MS`     | `60000`   | Reconnect grace period before AI takes a disconnected seat |
| `EK_ROOM_IDLE_MS`     | `7200000` | How long an inactive room lives (2 hours)                  |
| `EK_ROOM_SWEEP_MS`    | `60000`   | How often idle rooms are checked                           |
| `EK_MAX_ROOMS_PER_IP` | `5`       | Maximum rooms a single IP may create                       |
| `EK_E2E`              | unset     | Test-only cheat intents — **never enable in production**   |
