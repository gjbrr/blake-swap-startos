# The gateway and the filter publisher are one Go binary each, built from the
# nostrino repository at a pinned commit: the same code the relay's cache is read
# with, so the encoder and the decoder cannot drift. The commit is pinned because a
# filter batch is a wire format two implementations agree on.
FROM golang:1.25-bookworm AS nostrino

ARG NOSTRINO_COMMIT=a94483a

ENV CGO_ENABLED=0
ENV GOFLAGS=-trimpath

RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /src

RUN git clone https://git.smesh.lol/nostrino.git . \
    && git checkout "${NOSTRINO_COMMIT}"

RUN go build -ldflags="-s -w" -o /out/nostrino-bridge ./cmd/nostrino-bridge \
    && go build -ldflags="-s -w" -o /out/nostrino-filtercache ./cmd/nostrino-filtercache

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PYTHONPATH=/opt/blake-swap/src

WORKDIR /opt/blake-swap

COPY upstream-project/requirements.txt ./requirements.txt

RUN pip install --no-cache-dir -r requirements.txt

COPY upstream-project/src/*.py ./src/
COPY upstream-project/scripts/blake ./scripts/blake
COPY upstream-project/scripts/blake-swap ./scripts/blake-swap
COPY upstream-project/scripts/mainnet-preflight ./scripts/mainnet-preflight
COPY adapters ./adapters

COPY --from=nostrino /out/nostrino-bridge /usr/local/bin/nostrino-bridge
COPY --from=nostrino /out/nostrino-filtercache /usr/local/bin/nostrino-filtercache

RUN chmod +x \
        ./scripts/blake \
        ./scripts/blake-swap \
        ./scripts/mainnet-preflight \
        ./adapters/blake-rpc-cli \
        ./adapters/btc-rpc-cli \
    && mkdir -p /data


# Alpha-0 deliberately performs no swap, wallet, node, or Nostr action.
# StartOS actions will invoke the CLI explicitly in later milestones.
CMD ["python3", "-c", "import time; time.sleep(1000000000)"]
