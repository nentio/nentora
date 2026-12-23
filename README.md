# Nentora

Nentora is the planning space of Nentio Lab. It has two parts:

- **Personal**: a private daily planner with an inbox, scheduling, deadlines, recurring tasks, and subtasks.
- **Nentio Lab**: shared projects with milestones and high-level items, from first idea to completed work.

It ships as one binary that serves the web interface and stores everything in one SQLite file. It never contacts other services.

## Development

You need Rust 1.99, Node.js 24, and pnpm 12.

```sh
pnpm install
cargo run --manifest-path backend/Cargo.toml -- create-admin --username ada --display-name "Ada"
pnpm dev
```

Open http://localhost:5173. The development database is `data/nentora.db`.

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
- `frontend/` is a React application organized by feature. Its API types are generated from `backend/openapi.json`, and a backend test fails when that file is out of date.

## Deployment

```sh
docker build -t nentora .
docker run --rm -it -v nentora:/data nentora create-admin --username ada --display-name "Ada"
docker run -d -p 8080:8080 -v nentora:/data -e NENTORA_PUBLIC_URL=https://nentora.example.com nentora
```

Put a reverse proxy that terminates TLS in front of it. `GET /healthz` reports whether the application and its database respond.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NENTORA_PUBLIC_URL` | `http://localhost:8080` | Origin that users open. With `https`, cookies are `Secure` and HSTS is sent. Requests that change data must come from this origin. |
| `NENTORA_LISTEN` | `127.0.0.1:8080` | Listen address; `0.0.0.0:8080` in the container |
| `NENTORA_DATABASE` | `data/nentora.db` | Database file; `/data/nentora.db` in the container |
| `NENTORA_TRUST_PROXY` | `false` | Set to `true` behind a reverse proxy so that rate limits use the last `X-Forwarded-For` address. Leave it off when clients connect directly. |
| `NENTORA_LOG` | `info,sqlx=warn` | Log filter |

### Backups

The database uses write-ahead logging, so do not copy the file while Nentora runs. Use SQLite's own backup:

```sh
sqlite3 nentora.db ".backup nentora-backup.db"
```

The database holds password hashes and two-factor secrets. Protect it and its backups accordingly.

### Accounts

There is no registration. Administrators create accounts and pass on a temporary password that must be replaced at first sign-in. They can also reset passwords and turn off two-factor authentication for someone who lost access. If every administrator is locked out, run `create-admin` again with a new username.
