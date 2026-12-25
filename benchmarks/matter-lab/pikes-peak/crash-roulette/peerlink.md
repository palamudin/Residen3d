# Pikes Peak 09 · peer free drive

For peer free drive, upload the single game HTML to HTTPS, or serve it on localhost for testing. Open multiplayer and use the same room name on all devices with the same game version. Joining starts discovery. Players can leave in any order. This mode has no central game server. Other modes may use separate server software.

## What crosses the network

- Tabs on the same origin and browser storage partition can communicate directly over [BroadcastChannel](https://developer.mozilla.org/en-US/docs/Web/API/BroadcastChannel). Local tab messages stay in that browser.
- For different devices, the default discovery service is [EMQX’s public test broker](https://www.emqx.com/en/mqtt/public-mqtt5-broker). WebSocket MQTT carries encrypted presence, session descriptions and ICE candidates. Gameplay uses reliable, ordered WebRTC data channels between each pair of players. If discovery drops, existing data channels continue while discovery retries. Late joins require discovery.
- Public discovery is intended for testing and can be unavailable or blocked. The broker sees network metadata, the derived room topic and timing. Google STUN helps discover network addresses. Peers may learn each other's public IP addresses. Anyone with the room name can join or impersonate a participant. Use a fresh, long, unpredictable room name shared only with trusted people. Avoid sensitive data, real passwords and personally identifiable names. This mode provides no account authentication or anti-cheat protection.
- The room name is trimmed, normalised to NFC and fed to Web Crypto PBKDF2-SHA256, using a fixed protocol namespace and 180,000 iterations. The derived bytes supply a 256-bit AES-GCM key and a separate 128-bit discovery topic identifier. Each signalling message has a random 96-bit IV. Receivers reject invalid tags, recent duplicate IVs and timestamps outside a three-minute window. Keep device clocks reasonably synchronised. [Web Crypto reference](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey)
- A restrictive NAT or firewall can require a [TURN relay](https://webrtc.org/getting-started/peer-connections). No TURN credentials are included. On a web host with a restrictive Content Security Policy, permit the selected secure WebSocket endpoint in connect-src.

## Optional configuration

Set `globalThis.PEAK_LINK` before joining. Set it to `{broker:false}` to limit discovery to same-browser tabs offline. To change providers, supply your own WSS MQTT 3.1.1 endpoint with anonymous clean-session access and your ICE configuration. Use short-lived TURN credentials issued at runtime. Never embed permanent secrets in the HTML.

```js
globalThis.PEAK_LINK = {
  broker: 'wss://broker.emqx.io:8084/mqtt',
  iceServers: [{urls: 'stun:stun.l.google.com:19302'}],
  iceTransportPolicy: 'all',
  local: true,
  maxPeers: 7
}
```

## Transport API and checks

`peakLink(room, {up,down,receive,status,error,config})` returns a random 12-hex-character `key`, `send(peerKey, data)` and `close()` synchronously. The optional config object overrides global settings. Readiness triggers `up(peerKey)`, disconnection triggers `down(peerKey)` and payloads trigger `receive(peerKey, data)`. Status and error callbacks receive strings. A successful send means the data was queued. A false result means disconnected, backpressured or unsupported. Retry important updates. Messages are strings or Uint8Array values up to 64 KiB, with a 256 KiB queue cap per peer.

Run `node peerlink-test.cjs` from the tests folder with Node 22 or newer. The default test uses real Web Crypto and BroadcastChannel with simulated peer connections and a mock MQTT broker. It checks local play, congestion, a three-peer mesh, isolation, duplicate and damaged envelopes, broker reconnection and player turnover. For real browser data channels, set BROWSER=1 and run the same test with Playwright and Chromium installed. That mode still intercepts WSS and uses no external ICE server. Neither test verifies public broker uptime or NAT traversal between real devices.
