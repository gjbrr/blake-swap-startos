# BLAKE Swap

This build does not run the BLAKE Swap engine yet. There are no swap actions or
node-connection settings available. Do not supply credentials or use it for swaps.
The setup instructions below are unfinished placeholders.

<!--
TODO: Write user-facing instructions per the packaging guide:
  start-technologies/projects/start-sdk/docs/src/writing-instructions.md

This is shown on the Instructions tab in StartOS, for the person running the service —
not for developers. Start from "I just installed this — now what?", reference real
actions and interfaces, and link (don't duplicate) upstream docs. Remove these comments.
-->

## Documentation

<!-- TODO: link the upstream documentation URLs, each with a few words of context. -->

## What you get on StartOS

<!-- TODO: the interfaces it exposes, the data it manages, what this package adds. -->

## Getting set up

<!-- TODO: numbered steps from first launch to a usable state. -->

## The gateway and the filter publisher

Two of the services in this package speak to the chain and to a Nostr relay:

- The **gateway** holds the tunnel a browser wallet uses for headers, filters,
  blocks and broadcast. It announces itself with kind 30333, and the relay policy
  must authorise the gateway key for that kind.
- The **filter publisher** writes verified BIP157 filter batches as kind 3050, so
  a wallet can scan a chain without asking a peer for one filter per block. The
  relay policy must authorise the publisher key for that kind.

Publisher Status shows both keys and the heights each chain has published. Both
are configured in `config/publisher.json`; a chain with no peer-to-peer address has
no gateway, because a gateway with no node is an announcement for a tunnel that
cannot open, and Bitcoin is off by default until you name a node that serves it.
