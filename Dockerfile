FROM node:24-slim AS frontend
WORKDIR /build
RUN npm install --global pnpm@12.26.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json frontend/
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY frontend frontend
RUN pnpm --filter nentora-frontend build

FROM rust:1.99-slim-trixie AS backend
WORKDIR /build
RUN apt-get update && apt-get install --yes --no-install-recommends gcc libc6-dev && mkdir /data
COPY backend backend
COPY --from=frontend /build/frontend/dist frontend/dist
RUN cargo build --release --locked --manifest-path backend/Cargo.toml

FROM gcr.io/distroless/cc-debian13:nonroot
COPY --from=backend /build/backend/target/release/nentora /usr/local/bin/nentora
COPY --from=backend --chown=nonroot:nonroot /data /data
ENV NENTORA_DATABASE=/data/nentora.db NENTORA_LISTEN=0.0.0.0:8080
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/nentora"]
CMD ["serve"]
