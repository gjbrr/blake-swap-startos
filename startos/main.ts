import { sdk } from './sdk'
import { walletMapping } from './file-models/walletMapping'
import { btcFeePolicy } from './file-models/btcFeePolicy'
import {
  DEFAULT_COOKIE,
  DEFAULT_SETTINGS,
  publisherSettings,
  type ChainPublisher,
} from './file-models/publisher'

export const main = sdk.setupMain(async ({ effects }) => {
  console.info('Starting BLAKE Swap alpha service')

  const savedWalletMapping = await walletMapping.read().const(effects)

  const blakeWallet = savedWalletMapping?.blakeWallet.trim() ?? ''

  const btcWallet = savedWalletMapping?.btcWallet.trim() ?? ''

  const savedBtcFeePolicy = await btcFeePolicy.read().const(effects)

  const btcFeeRateSatVb = savedBtcFeePolicy?.feeRateSatVb?.trim() ?? ''

  if (!blakeWallet || !btcWallet) {
    throw new Error(
      'Both BLAKE and BTC wallets must be explicitly configured before the BLAKE Swap runtime can start',
    )
  }

  const blakeRpcAddr = await sdk.host
    .getBridgeAddress(effects, {
      packageId: 'bitcoind',
      hostId: 'rpc',
      internalPort: 8332,
      ssl: false,
    })
    .once()

  if (!blakeRpcAddr) {
    throw new Error('BLAKE RPC bridge is unavailable')
  }

  const mounts = sdk.Mounts.of()
    .mountVolume({
      volumeId: 'main',
      subpath: null,
      mountpoint: '/data',
      readonly: false,
    })
    .mountDependency({
      dependencyId: 'bitcoind',
      volumeId: 'main',
      subpath: null,
      mountpoint: '/mnt/bitcoind',
      readonly: true,
    })

  const swapSubcontainer = sdk.SubContainer.of(
    effects,
    { imageId: 'blake-swap' },
    mounts,
    'blake-swap-subcontainer',
  )

  const identityResult = await swapSubcontainer.exec([
    'python3',
    '-c',
    `
import os
from pathlib import Path
from coincurve import PrivateKey

path = Path("/data/participant.key")

try:
    fd = os.open(
        path,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL,
        0o600,
    )
except FileExistsError:
    pass
else:
    try:
        key = PrivateKey().secret.hex() + "\\n"
        os.write(fd, key.encode())
        os.fsync(fd)
    finally:
        os.close(fd)

os.chmod(path, 0o600)

raw = path.read_text().strip()

try:
    key_bytes = bytes.fromhex(raw)
    PrivateKey(key_bytes)
except Exception as exc:
    raise RuntimeError(
        "Persistent participant identity key is invalid"
    ) from exc
`,
  ])

  if (identityResult.exitCode !== 0) {
    throw new Error(
      `Could not initialize persistent participant identity: ${identityResult.stderr.toString()}`,
    )
  }
  //
  // The publisher settings decide which of the chain-facing daemons exist. The swap
  // engine below is unconditional: it is this package's original job and its actions
  // depend on the service having run.
  //
  const saved = await publisherSettings.read().const(effects)

  const settings = saved ?? DEFAULT_SETTINGS

  const relay = settings.relay

  //
  // Two identities, and they are different jobs. The gateway key is the one a relay
  // policy names for kind 30333 (the announcement); the publisher key is the one it
  // names for kind 3050 (the filter batches). One key for both would work at the relay
  // and would make the two roles indistinguishable in a policy, which is why they are
  // separate.
  //
  const identity = await swapSubcontainer.exec([
    'sh',
    '-c',
    "umask 077; test -s /data/filters/identity.key || od -An -tx1 -N32 /dev/urandom | tr -d ' \\n' > /data/filters/identity.key; mkdir -p /data/gateway /data/filters",
  ])

  if (identity.exitCode !== 0) {
    throw new Error(
      `Could not create the publisher identity: ${identity.stderr.toString()}`,
    )
  }

  //
  // The SDK types a daemon set as the union of the ids added to it, which is the right
  // type for a fixed topology and the wrong one for a package whose chain-facing
  // daemons depend on runtime settings: the set is decided by config, so the union is
  // widened here and nowhere else. The entries are still checked one by one, because
  // each call is typechecked against its options before the result is widened.
  //
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let daemons: any = sdk.Daemons.of(effects).addDaemon('blake-swap', {
    subcontainer: swapSubcontainer,

    // Intentionally inert.
    //
    // Alpha-0 proves that the real swap engine can be installed and kept
    // available inside StartOS.  It does NOT run next, run, fund, resume,
    // wallet RPC, blockchain RPC, or Nostr coordination automatically.
    exec: {
      command: ['python3', '-c', 'import time; time.sleep(1000000000)'],
      env: {
        PYTHONPATH: '/opt/blake-swap/src',
        BLAKE_SWAP_STATE_DIR: '/data/swaps',
        BLAKE_SWAP_MESSAGE_DIR: '/data/messages',
        BLAKE_SWAP_NOSTR_KEY_DIR: '/data/nostr',
        BLAKE_SWAP_PARTICIPANT_KEY_FILE: '/data/participant.key',

        // Private RPC adapters used only by the packaged swap engine.
        BLAKE_SWAP_BLAKE_CLI: '/opt/blake-swap/adapters/blake-rpc-cli',
        BLAKE_SWAP_BTC_CLI: '/opt/blake-swap/adapters/btc-rpc-cli',

        // The adapters provide transport configuration, so the engine
        // must not add host filesystem datadir arguments.
        BLAKE_SWAP_BLAKE_DATADIR: '',
        BLAKE_SWAP_BTC_DATADIR: '',

        // Production integrations never synthesize confirmations.
        BLAKE_SWAP_AUTO_MINE: '0',
        BLAKE_SWAP_BLAKE_NETWORK: 'main',
        // The engine refuses mainnet commands unless each allowlist is
        // opted in. These match the actions this package already runs.
        BLAKE_SWAP_MAINNET_DISCOVERY: '1',
        BLAKE_SWAP_MAINNET_PUBLICATION: '1',
        BLAKE_SWAP_MAINNET_NEGOTIATION: '1',
        BLAKE_SWAP_MAINNET_BLAKE_FOR_BTC: '1',

        // BLAKE uses StartOS's dynamic internal bridge + dependency
        // cookie. BTC credentials remain solely in /data/config.
        BLAKE_SWAP_BLAKE_RPC_URL: `http://${blakeRpcAddr}/`,
        BLAKE_SWAP_BLAKE_COOKIE_PATH: '/mnt/bitcoind/.cookie',
        BLAKE_SWAP_BTC_PROVIDER_CONFIG: '/data/config/btc-provider.json',

        // Never permit the packaged engine to fall back to its legacy
        // participant-role wallet defaults in production.
        BLAKE_SWAP_BLAKE_WALLET: blakeWallet,
        BLAKE_SWAP_BTC_WALLET: btcWallet,
        ...(btcFeeRateSatVb
          ? {
              BLAKE_SWAP_BTC_SPEND_FEE_RATE_SAT_VB: btcFeeRateSatVb,
            }
          : {}),
      },
    },

    ready: {
      display: null,
      fn: async () => {
        const result = await swapSubcontainer.exec([
          'python3',
          '-c',
          'import swap_v2; print("BLAKE Swap engine import OK")',
        ])

        if (result.exitCode !== 0) {
          return {
            result: 'failure',
            message: `BLAKE Swap engine import failed: ${result.stderr.toString()}`,
          }
        }

        return {
          result: 'success',
          message: 'BLAKE Swap engine is installed',
        }
      },
    },

    requires: [],
  })

  if (settings.gateway.enabled) {
    const command: [string, ...string[]] = [
      'nostrino-bridge',
      '-relay',
      relay,
      '-data',
      '/data/gateway',
      '-health-listen',
      '127.0.0.1:3340',
      '-v',
    ]

    let chains = 0

    for (const chain of ['blake', 'btc'] as const) {
      const cfg = settings.gateway.chains[chain]

      if (!cfg.enabled) {
        continue
      }

      if (!cfg.p2p) {
        throw new Error(
          `The gateway is enabled for ${chain} but no peer-to-peer address is set. ` +
            'A gateway needs the node wire protocol, not its RPC.',
        )
      }

      //
      // `blake` is the application's name for the fork; the chain profile behind it
      // is the one nostrino calls xbt, and the alias resolves inside the gateway.
      //
      command.push('-node', `${chain === 'blake' ? 'blake' : 'btc'}=${cfg.p2p}`)

      chains++
    }

    if (chains > 0) {
      daemons = daemons.addDaemon('gateway', {
        subcontainer: swapSubcontainer,
        exec: { command, env: {} },

        ready: {
          display: null,
          fn: async () => {
            const result = await swapSubcontainer.exec([
              'nostrino-bridge',
              '-pubkey',
              '-data',
              '/data/gateway',
            ])

            if (result.exitCode !== 0) {
              return {
                result: 'failure',
                message: `The gateway identity is unreadable: ${result.stderr.toString()}`,
              }
            }

            return {
              result: 'success',
              message: `Gateway identity ${result.stdout.toString().trim()}, ${chains} chain(s)`,
            }
          },
        },

        requires: [],
      })
    }
  }

  if (settings.filters.enabled) {
    for (const chain of ['blake', 'btc'] as const) {
      const cfg = settings.filters.chains[chain]

      if (!cfg.enabled) {
        continue
      }

      const rpc = resolveRPC(chain, cfg, blakeRpcAddr)

      const command: [string, ...string[]] = [
        'nostrino-filtercache',
        '-chain',
        chain,
        '-data',
        `/data/filters/${chain}`,
        '-key',
        '/data/filters/identity.key',
        '-node',
        rpc,
        '-relay',
        relay,
      ]

      if (cfg.fromHeight > 0) {
        command.push('-from', String(cfg.fromHeight))
      }

      const cookie = chain === 'blake' ? DEFAULT_COOKIE : cfg.rpc ? '' : DEFAULT_COOKIE

      if (cookie) {
        command.push('-cookie', cookie)
      }

      daemons = daemons.addDaemon(`filters-${chain}`, {
        subcontainer: swapSubcontainer,
        exec: { command, env: {} },

        ready: {
          display: null,
          fn: async () => {
            const result = await swapSubcontainer.exec([
              'nostrino-filtercache',
              '-chain',
              chain,
              '-data',
              `/data/filters/${chain}`,
              '-status',
            ])

            if (result.exitCode !== 0) {
              return {
                result: 'failure',
                message: `Could not read ${chain} coverage: ${result.stderr.toString()}`,
              }
            }

            const status = JSON.parse(result.stdout.toString()) as {
              start?: unknown
              published_to?: unknown
              covered_blocks?: unknown
            }

            const covered =
              typeof status.covered_blocks === 'number' ? status.covered_blocks : 0

            if (covered <= 0) {
              return {
                result: 'failure',
                message: `${chain} has published nothing yet (start ${String(status.start)}, published to ${String(status.published_to)})`,
              }
            }

            return {
              result: 'success',
              message: `${chain} published ${covered} filters up to ${String(status.published_to)}`,
            }
          },
        },

        requires: [],
      })
    }
  }

  return daemons
})

// resolveRPC is the JSON-RPC endpoint one chain's publisher reads: the operator's own
// URL when they gave one, otherwise the dependency bridge that was resolved at start.
function resolveRPC(chain: string, cfg: ChainPublisher, bridge: string | null): string {
  if (cfg.rpc) {
    return cfg.rpc
  }

  if (!bridge) {
    throw new Error(
      `${chain} filters are enabled but have no RPC URL and the bitcoind bridge is unavailable`,
    )
  }

  return `http://${bridge}/`
}
