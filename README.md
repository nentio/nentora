# Nentora

Nentora is the planning space of Nentio Lab. It has two parts:

- **Personal**: a private daily planner with an inbox, scheduling, deadlines, recurring tasks, and subtasks, and private projects whose items can be broken into those tasks.
- **Nentio Lab**: shared projects with milestones and high-level items, from first idea to completed work.

It ships as one binary that serves the web interface and stores everything in one SQLite file. It never contacts other services.

## Development

You need Rust 1.99, Node.js 24, and pnpm 12.

```sh
pnpm install
NENTORA_ADMIN_USERNAME=ada NENTORA_ADMIN_PASSWORD='<password>' pnpm dev
```

Open http://localhost:5173 and sign in. The administrator is stored in the database, so later runs only need `pnpm dev`. The development database is `data/nentora.db`.

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Run the backend and the Vite development server |
| `pnpm lint` | Check formatting, types, and lints; also runs before each commit |
| `pnpm test` | Run backend and frontend tests |
| `pnpm e2e` | Build the interface and test the whole application in Google Chrome |
| `pnpm generate:api` | Regenerate the OpenAPI document and TypeScript types after an API change |
| `pnpm build` | Build `backend/target/release/nentora` with the interface embedded |

## Architecture

- `backend/` is a modular monolith on Axum and SQLx. Each feature (`auth`, `users`, `tasks`, `projects`) holds its handlers, services, and models. Migrations in `backend/migrations` run at startup.
- Personal and Nentio Lab projects share their tables, services, and views. A project with an `owner_id` is personal: only that user can reach it, and everyone else, administrators included, gets the same answer as for a project that does not exist. `/projects` lists shared projects and `/personal/projects` lists your own; every other project operation finds its scope from the resource. A task can link to one item of its owner's personal projects, which database triggers also enforce.
- `frontend/` is a React application organized by feature. Its API types are generated from `backend/openapi.json`, and a backend test fails when that file is out of date.

## Deployment

Each push to `main` publishes `ghcr.io/nentio/nentora` once every check has passed. The workflow summary shows the digest of the published image. Deploy that digest rather than `latest`:

```sh
docker run -d -p 127.0.0.1:8080:8080 -v nentora:/data \
  --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
  -e NENTORA_PUBLIC_URL=https://nentora.example.com \
  -e NENTORA_TRUST_PROXY=true \
  -e NENTORA_ADMIN_USERNAME=ada \
  -e NENTORA_ADMIN_PASSWORD='<password>' \
  ghcr.io/nentio/nentora@sha256:<digest>
```

To build the image yourself, run `docker build -t nentora .` and use `nentora` as the image.

Put a reverse proxy that terminates TLS and sets `X-Forwarded-For` in front of it, and do not expose the port to clients directly. `GET /healthz` reports whether the application and its database respond.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NENTORA_PUBLIC_URL` | `http://localhost:8080` | Origin that users open. With `https`, cookies are `Secure` and HSTS is sent. Requests that change data must come from this origin. |
| `NENTORA_ADMIN_USERNAME` | | Administrator to create at startup. If the username exists, that account is left unchanged. |
| `NENTORA_ADMIN_PASSWORD` | | Password for that administrator, 12 to 128 characters and without the username. Set both variables or neither. |
| `NENTORA_LISTEN` | `127.0.0.1:8080` | Listen address; `0.0.0.0:8080` in the container |
| `NENTORA_DATABASE` | `data/nentora.db` | Database file; `/data/nentora.db` in the container |
| `NENTORA_TRUST_PROXY` | `false` | Set to `true` behind a reverse proxy so that rate limits use the last `X-Forwarded-For` address. Leave it off when clients connect directly. |
| `NENTORA_LOG` | `info,sqlx=warn` | Log filter |

### Backups

The database uses write-ahead logging, so do not copy the file while Nentora runs. Use SQLite's own backup:

```sh
sqlite3 nentora.db ".backup nentora-backup.db"
```

The image has no `sqlite3`. Run it from another container that mounts the volume as user 65532, or stop Nentora and copy the volume.

The database holds password hashes and unencrypted two-factor secrets. Restrict access to the volume and encrypt its backups. Restoring a backup also brings back the passwords, two-factor settings, and sessions it contains, including any that were revoked since.

### Vulnerability checks

Trivy scans the image, `Cargo.lock`, and `pnpm-lock.yaml` before an image is published and reports everything it finds. A vulnerability of high or critical severity that has a fix blocks publication. If one does not apply to Nentora, add its ID to `.trivyignore` with an expiry date, such as `CVE-2026-0001 exp:2026-12-31`, below a comment that explains why.

### Accounts

There is no registration. The first administrator comes from `NENTORA_ADMIN_USERNAME` and `NENTORA_ADMIN_PASSWORD`. Once it exists, change its password in Settings; changing the variable has no effect. Then remove both variables, because `docker inspect` shows them. Administrators create further accounts and pass on a temporary password that must be replaced at first sign-in. They can also reset passwords and turn off two-factor authentication for someone who lost access. Changing a password or two-factor authentication signs out every other device of that account. If every administrator is locked out, restart with both variables set and a new username.
