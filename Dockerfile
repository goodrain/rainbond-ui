FROM node:22.23.5-bookworm@sha256:452a97b71465cc1dfb61eddf8e5f3b6f156bab7de21f37d25d8a61eaccc24844 AS compile
WORKDIR /app
COPY package.json yarn.lock .npmrc ./
RUN yarn install --network-timeout 10000000
COPY . /app
RUN NODE_OPTIONS=--openssl-legacy-provider yarn run build

# Asset carrier consumed by Console COPY --from=ui /dist; it does not run a service.
FROM scratch
COPY --from=compile /app/dist /dist
