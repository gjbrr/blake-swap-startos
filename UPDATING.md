# Updating the upstream version

Upstream is the Python engine in [blake-swap](https://github.com/gjbrr/blake-swap),
vendored under `upstream-project/`. It is not a git submodule. The image copies
`src/*.py`, `requirements.txt`, and the operator scripts the Dockerfile names.
StartOS actions call `/opt/blake-swap/src/swap_v2.py` with `PYTHONPATH` set to
that directory. The package does not install the Python wheel.

## Current pin

| | |
| --- | --- |
| Repository | `https://github.com/gjbrr/blake-swap` |
| Branch | `dev` |
| Commit | `6ade47a590e30d9b0591a2109494e9fee7c0c394` |
| StartOS version | `1.0.0:1` |
| Python project version | `0.2.0` (`upstream-project/pyproject.toml`) |

`1.0.0` is this package's established upstream component. It was already
released as `1.0.0:0`. The Python project version `0.2.0` sorts below that, so
using it as the StartOS version would not be an upgrade. Further engine syncs
increment the downstream revision (`1.0.0:2`, and so on) until blake-swap
publishes a version that sorts above `1.0.0`. Record that version here when it
exists, and keep the git commit next to it.

The version string lives in `startos/versions/current.ts`. It is a quoted
literal. `startos/manifest/index.ts` and `package.json` do not carry it.

## Applying the bump

1. Clone `blake-swap` at the commit you intend to vendor.
2. Copy the managed files:

   ```bash
   BLAKE_SWAP_CANONICAL=/path/to/blake-swap ./scripts/sync-startos-engine
   ./scripts/check-startos-engine
   ```

   The managed set is the Python engine modules, `requirements.txt`,
   `pyproject.toml`, `scripts/blake`, `scripts/blake-swap`,
   `scripts/mainnet-preflight`, and the top-level `tests/*.py` snapshot.
   `install_reconcile.py` left `src/` upstream; do not vendor it back into
   `src/`, or the image will ship a module the engine no longer imports.

3. If the engine gained a module, a script, or a dependency, add it to those
   two scripts and to the `Dockerfile` `COPY` lines. `src/*.py` is copied as a
   glob. A new script is not.
4. Bump `version` and `releaseNotes` in `startos/versions/current.ts`. The
   current migration is empty, so edit that file in place. Move it to a
   historical version file only when its `up` migration starts converting data.
5. Mainnet commands refuse to run unless the matching opt-in is `1`:
   `BLAKE_SWAP_MAINNET_DISCOVERY`, `BLAKE_SWAP_MAINNET_PUBLICATION`,
   `BLAKE_SWAP_MAINNET_NEGOTIATION`, and `BLAKE_SWAP_MAINNET_BLAKE_FOR_BTC`.
   The actions that already set `BLAKE_SWAP_BLAKE_NETWORK=main` set all four.
   Publication also requires `--request-id` (32 hex characters) and
   `--journal-dir` (this package uses `/data/publication-journal`).
6. When the CLI basename is `btc-rpc-cli` or `blake-rpc-cli`, pending funding
   observation calls `scan-mempool-address`. That command is implemented in
   `adapters/rpc_cli.py`. An argument longer than the engine's argv limit is
   passed with bitcoin-cli `-stdin`; the adapter accepts that too.
