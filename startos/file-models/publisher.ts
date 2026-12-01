import { FileHelper } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

// The relay the gateway announces on and the publisher writes batches to. One relay
// for both because they are the same audience: a wallet reads trade events and filter
// batches from the place it is already connected to.
export const DEFAULT_RELAY = 'wss://swaprelay.smesh.lol'

// The cookie path inside the node provider's volume. The package mounts that volume
// read only at /mnt/bitcoind, and the cookie is the only thing it reads from it.
export const DEFAULT_COOKIE = '/mnt/bitcoind/.cookie'

export type ChainPublisher = {
  // enabled decides whether this chain has a filter daemon at all.
  enabled: boolean
  // p2p is the node's peer-to-peer address, host:port, which is what the gateway
  // dials. It is not the RPC port: a gateway is a P2P proxy and the node's RPC does
  // not speak the wire protocol.
  p2p: string
  // rpc is the node's JSON-RPC endpoint, which is what the filter publisher reads.
  // Empty means the dependency bridge.
  rpc: string
  // fromHeight is the first height to publish. Zero means the profile's checkpoint,
  // which is the lowest height a light client can verify.
  fromHeight: number
}

export type PublisherSettings = {
  relay: string
  gateway: {
    enabled: boolean
    chains: { blake: ChainPublisher; btc: ChainPublisher }
  }
  filters: {
    enabled: boolean
    chains: { blake: ChainPublisher; btc: ChainPublisher }
  }
}

function chain(value: unknown, name: string): ChainPublisher {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`settings for ${name} must be an object`)
  }

  const record = value as Record<string, unknown>

  if (typeof record.enabled !== 'boolean') {
    throw new Error(`settings for ${name} must say whether it is enabled`)
  }

  for (const key of ['p2p', 'rpc'] as const) {
    if (typeof record[key] !== 'string') {
      throw new Error(`settings for ${name} field ${key} must be a string`)
    }
  }

  if (
    typeof record.fromHeight !== 'number' ||
    !Number.isInteger(record.fromHeight) ||
    record.fromHeight < 0
  ) {
    throw new Error(`settings for ${name} field fromHeight must be a whole height`)
  }

  return {
    enabled: record.enabled,
    p2p: (record.p2p as string).trim(),
    rpc: (record.rpc as string).trim(),
    fromHeight: record.fromHeight,
  }
}

function section(value: unknown, name: string): PublisherSettings['gateway'] {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${name} settings must be an object`)
  }

  const record = value as Record<string, unknown>

  if (typeof record.enabled !== 'boolean') {
    throw new Error(`${name} settings must say whether it is enabled`)
  }

  if (
    typeof record.chains !== 'object' ||
    record.chains === null ||
    Array.isArray(record.chains)
  ) {
    throw new Error(`${name} settings need a chains object`)
  }

  const chains = record.chains as Record<string, unknown>

  return {
    enabled: record.enabled,
    chains: {
      blake: chain(chains.blake, `${name}.blake`),
      btc: chain(chains.btc, `${name}.btc`),
    },
  }
}

export function validateSettings(value: unknown): PublisherSettings {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('publisher settings must be an object')
  }

  const record = value as Record<string, unknown>

  if (typeof record.relay !== 'string' || record.relay.trim() === '') {
    throw new Error('publisher settings need a relay URL')
  }

  return {
    relay: record.relay.trim(),
    gateway: section(record.gateway, 'gateway'),
    filters: section(record.filters, 'filters'),
  }
}

// The defaults are the shape a single StartOS box with the fork's node installed can
// run today: BLAKE through the dependency bridge, Bitcoin off until an operator names
// a node that serves it. A chain with no P2P address has no gateway daemon, because a
// gateway with no node is a listing for a tunnel that cannot open.
export const DEFAULT_SETTINGS: PublisherSettings = {
  relay: DEFAULT_RELAY,
  gateway: {
    enabled: true,
    chains: {
      blake: { enabled: true, p2p: '127.0.0.1:8333', rpc: '', fromHeight: 0 },
      btc: { enabled: false, p2p: '', rpc: '', fromHeight: 0 },
    },
  },
  filters: {
    enabled: true,
    chains: {
      blake: { enabled: true, p2p: '', rpc: '', fromHeight: 0 },
      btc: { enabled: false, p2p: '', rpc: '', fromHeight: 0 },
    },
  },
}

export const publisherSettings = FileHelper.raw<PublisherSettings>(
  {
    base: sdk.volumes.main,
    subpath: 'config/publisher.json',
  },
  (data) => `${JSON.stringify(data, null, 2)}\n`,
  (raw) => JSON.parse(raw),
  validateSettings,
)
