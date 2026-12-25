FROM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS frontend
WORKDIR /build
RUN npm install --global pnpm@12.26.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json frontend/
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY frontend frontend
RUN pnpm --filter nentora-frontend build

FROM rust:1.99-slim-trixie@sha256:f6c4a35d21dbb3c89d7a8d056c193e94fc09037f2b58dd858b09c39a47dd02d7 AS backend
WORKDIR /build
RUN mkdir /data
COPY backend backend
COPY --from=frontend /build/frontend/dist frontend/dist
RUN cargo build --release --locked --manifest-path backend/Cargo.toml

FROM gcr.io/distroless/cc-debian13:nonroot@sha256:147226966a55b5d45e282d5c504872f2b0abcc2ef2a3a7eba44f8e175f872bdd
COPY --from=backend /build/backend/target/release/nentora /usr/local/bin/nentora
COPY --from=backend --chown=nonroot:nonroot /data /data
ENV NENTORA_DATABASE=/data/nentora.db NENTORA_LISTEN=0.0.0.0:8080
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/nentora"]
CMD ["serve"]
