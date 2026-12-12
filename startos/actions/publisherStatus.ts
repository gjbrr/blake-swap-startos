import { sdk } from '../sdk'
import { i18n } from '../i18n'
import { DEFAULT_SETTINGS, publisherSettings } from '../file-models/publisher'

// The two identities are the facts an operator cannot derive: a relay policy names
// the gateway for kind 30333 and the publisher for kind 3050, and a policy that names
// neither refuses the announcement and the batches with a sentence about
// authentication that says nothing about which key was missing.
type Detail = {
  name: string | null
  description: string | null
  text: string
  copyable: boolean
}

type ChainStatus = {
  chain?: unknown
  start?: unknown
  published_to?: unknown
  covered_blocks?: unknown
  batches?: unknown
}

export const publisherStatus = sdk.Action.withoutInput(
  'publisher-status',

  async () => ({
    name: i18n('Publisher Status'),
    description: i18n(
      'Report the keys a relay policy has to authorise and the heights each chain has published.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
    access: 'user',
  }),

  async ({ effects }) => {
    const saved = await publisherSettings.read().const(effects)

    const settings = saved ?? DEFAULT_SETTINGS

    const mounts = sdk.Mounts.of().mountVolume({
      volumeId: 'main',
      subpath: null,
      mountpoint: '/data',
      readonly: false,
    })

    const container = sdk.SubContainer.of(
      effects,
      { imageId: 'blake-swap' },
      mounts,
      'publisher-status',
    )

    const details: Detail[] = [
      { name: i18n('Relay'), description: null, text: settings.relay, copyable: true },
    ]

    const gateway = await container.exec([
      'nostrino-bridge',
      '-pubkey',
      '-data',
      '/data/gateway',
    ])

    if (gateway.exitCode === 0) {
      details.push({
        name: i18n('Gateway Key'),
        description: i18n('Authorise this key for kind 30333 on the relay.'),
        text: gateway.stdout.toString().trim(),
        copyable: true,
      })
    } else {
      details.push({
        name: i18n('Gateway Key'),
        description: i18n('The gateway identity is unreadable.'),
        text: gateway.stderr.toString().trim(),
        copyable: false,
      })
    }

    const publisher = await container.exec([
      'nostrino-filtercache',
      '-pubkey',
      '-key',
      '/data/filters/identity.key',
    ])

    if (publisher.exitCode === 0) {
      details.push({
        name: i18n('Publisher Key'),
        description: i18n('Authorise this key for kind 3050 on the relay.'),
        text: publisher.stdout.toString().trim(),
        copyable: true,
      })
    } else {
      details.push({
        name: i18n('Publisher Key'),
        description: i18n('The publisher identity is unreadable.'),
        text: publisher.stderr.toString().trim(),
        copyable: false,
      })
    }

    for (const chain of ['blake', 'btc'] as const) {
      const cfg = settings.filters.chains[chain]

      if (!settings.filters.enabled || !cfg.enabled) {
        continue
      }

      const result = await container.exec([
        'nostrino-filtercache',
        '-chain',
        chain,
        '-data',
        `/data/filters/${chain}`,
        '-status',
      ])

      if (result.exitCode !== 0) {
        details.push({
          name: i18n('Chain'),
          description: chain,
          text: result.stderr.toString().trim(),
          copyable: false,
        })

        continue
      }

      const status = JSON.parse(result.stdout.toString()) as ChainStatus

      details.push({
        name: i18n('Chain'),
        description: chain,
        text:
          `start ${String(status.start)}, published to ${String(status.published_to)}, ` +
          `${String(status.covered_blocks)} blocks in ${String(status.batches)} batches`,
        copyable: false,
      })
    }

    return {
      version: '1' as const,
      title: i18n('Publisher Status'),
      message: i18n('Published'),
      details,
      result: null,
    }
  },
)
