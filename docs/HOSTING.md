# Hosting Arc on a web address

`electrical-engineer ui` is for one person on their own computer. To let students open Arc from a
link, run the hosted server (`ui_server/hosted.py`) from the `Dockerfile`.

## What a visitor gets

- No sign-in. Each browser gets a random cookie, and its runs, studio sessions and lesson progress
  are saved in its own folder on the server. Nobody else sees them.
- Clearing cookies, or using another device, starts an empty workspace.
- Adding documents, connecting a coding agent and opening your own folders work only in the local or
  desktop version, and the pages say so.

## The Bhawan board

`GET /api/bhawans` lists the student Bhawans with their number of motor fixes and fastest time.
`POST /api/bhawans` with `{"bhawan": "Rajiv Bhawan", "seconds": 23}` counts one. It is kept in
`bhawans.json` on the disk, with nothing about who did it. Without accounts the times cannot be
proved: a determined student can post made-up ones, slowly. Times under five seconds are refused.

To reset a Bhawan, stop the server, set its row in `bhawans.json` to
`{"fixes": 0, "best_s": null}`, and start it again. The board is held in memory, so an edit made
while it runs is overwritten by the next fix.

## Several short-lived copies (Vercel)

A host like Vercel runs the Dockerfile as several copies that start and stop with traffic, each with
an empty disk. Saved work then vanishes between requests unless the copies share a store. Give the
server a Redis with the Upstash REST interface and it keeps each visitor's folder and the Bhawan
board there. Vercel's Upstash integration sets the first two variables itself.

| Variable | Meaning |
|---|---|
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | The store. `UPSTASH_REDIS_REST_URL` and `_TOKEN` also work. |
| `ARC_STORE_PREFIX` | Start of every key, `arc` by default. Give previews their own. |
| `ARC_STORE_DAYS` | How long unused work stays in the store, 7 by default. |

If two copies change the same file at the same moment, the last one wins. While the store cannot be
read, changes are refused with a 503 so that older work is not saved over newer. Live updates between
two open pages still need both to reach the same copy. To reset the board in
the store, delete the Bhawan's field from `arc:board:fixes` and `arc:board:best`.

## What the server needs

| Need | Why |
|------|-----|
| One container that stays running | Studio pages are updated through memory, so do not run two copies |
| A disk mounted at `/data` | Without it every visitor's work is lost at each restart or update |
| HTTPS in front | Normal on hosting platforms. The cookie is then marked `Secure` |

A serverless platform does not fit: it has no lasting disk and may run many copies.

```bash
docker build -t arc --build-arg VITE_PUBLIC_URL=https://arc.example.org .
docker run -p 8080:8080 -v arc-data:/data -e ARC_HOSTS=arc.example.org arc
```

The disk must be writable by user `10001`. A new Docker volume already is.

## Settings

| Variable | Default | Meaning |
|----------|---------|---------|
| `ARC_HOSTS` | the platform's own name on Render, Railway and Fly.io | The addresses students use, comma separated. Others are refused |
| `ARC_DATA` | `/data` | Where visitors' folders are kept |
| `ARC_KEEP_DAYS` | 60 | A folder nobody has used for this long is deleted |
| `ARC_QUOTA_MB` | 25 | Most one visitor can store |
| `PORT` | 8080 | Port to listen on |

`GET /healthz` answers `ok` for the platform's health check.

## Limits built in

Each browser may make 300 changes a minute. One network address may start 600 new workspaces an
hour, which leaves room for a campus that shares an address. Request bodies stop at 2 MB.

One browser solves two things at a time and everyone together 24; the rest wait up to ten seconds and
are then asked to try again. One simulation may run for 15 seconds.

After the first deployment, look at the `X-Forwarded-For` header the server receives. Its last entry is
taken as the visitor's address. If the platform adds a proxy of its own there, everyone seems to share
one address and new visitors stop at 600 an hour.

Allow about 200 MB of memory for the 128 visitors whose apps are kept ready, on top of the solvers.

These are not a defence against a determined flood. For that, put the site behind the platform's or
a CDN's protection.

## Not yet tried

A real public deployment, and many students at once.
