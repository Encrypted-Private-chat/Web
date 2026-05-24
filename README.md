# 👻 GhostChat

Temporary, **end-to-end encrypted, peer-to-peer** chat. No backend, no
database, no message history. You pick a name, an age, and a colorful avatar,
get a link, and chat directly with one other person. Close the tab and the
conversation is gone forever.

Built with **React + Vite + Tailwind CSS**, deployable to **GitHub Pages**.

---

## How it works

```
 You (browser) ⇄  WebRTC DataChannel (direct, encrypted)  ⇄  Friend (browser)
        \                                                     /
         \----- PeerJS public broker (handshake only) -------/
```

1. **Onboarding** — enter name, age, and pick 1 of 30 colorful avatars. This
   lives only in the tab's `sessionStorage`, never on a server.
2. **Lobby** — two choices:
   - **Start a new chat** → you become the host. The app creates a room and
     shows an invite link to share.
   - **Join someone's chat** → paste the invite link they sent you.
3. **Chat** — messages flow directly browser-to-browser over WebRTC. When
   either person leaves, the connection drops and everything disappears.

### "Backend-less" — the honest version

A browser genuinely **cannot** start a WebRTC peer connection with zero
infrastructure: the two browsers must first exchange connection details
(IP/port candidates, session description). That step is called **signaling**.

GhostChat uses the **free public [PeerJS](https://peerjs.com) broker** purely
for that handshake. Once the two browsers find each other, all messages travel
**directly between them** — the broker never sees message content. There is no
server you have to run, host, or pay for.

### Encryption

- WebRTC data channels are already encrypted in transit (DTLS).
- On top of that, GhostChat adds an **AES-256-GCM** end-to-end layer
  (Web Crypto API). The host generates a random key and puts it in the invite
  link's **URL fragment** (the part after `#`), which browsers **never send to
  any server**. So even the signaling broker or a TURN relay can't read your
  messages — only the two people holding the link can.

> ⚠️ Anyone who has the invite link can join and decrypt the chat. Treat the
> link like a password: share it over a channel you trust, with one person.

### What is *not* stored

- No messages are written to disk or any database — they live in memory only.
- Your identity is in `sessionStorage` (cleared when the tab closes).
- Refreshing the page ends the live connection (the chat is ephemeral by design).

---

## Run locally

```bash
npm install
npm run dev
```

Open the printed URL. To try a real chat, open the invite link in a **second
browser or an incognito window** (two tabs in the same window also works).

```bash
npm run build     # production build into dist/
npm run preview   # preview the production build
```

### Test from your phone / another device on the LAN

The dev server binds to your whole network (`host: true`), so Vite prints a
**Network:** URL like `https://192.168.1.19:5173/` — open that on any device on
the same Wi-Fi.

It must be **HTTPS**: the chat uses the Web Crypto API (`crypto.subtle`), which
browsers only expose in a *secure context* (HTTPS or `localhost`). Plain
`http://<LAN-IP>` would silently break encryption. So generate a one-time
self-signed dev cert:

```bash
npm run gen-cert   # needs openssl; writes certs/ (git-ignored)
npm run dev
```

The cert is self-signed, so each device shows a one-time browser warning —
click **Advanced → Proceed**. After that it's a secure context and everything
works. (If `certs/` is absent, dev falls back to HTTP, which only works on
`localhost`.)

---

## Deploy to GitHub Pages

This repo includes a GitHub Actions workflow at
`.github/workflows/deploy.yml` that builds and publishes automatically.

1. Create a GitHub repo and push this project to the **`main`** branch.
2. In the repo, go to **Settings → Pages → Build and deployment** and set
   **Source = GitHub Actions**.
3. Push to `main` (or run the workflow manually). When it finishes, your site
   is live at `https://<your-username>.github.io/<repo-name>/`.

`vite.config.js` uses `base: './'`, so it works under any repo name without
extra configuration. WebRTC requires HTTPS, which GitHub Pages provides.

---

## Tech

| Concern        | Choice                              |
| -------------- | ----------------------------------- |
| UI             | React 18 + Vite 6                   |
| Styling        | Tailwind CSS v4 (`@tailwindcss/vite`) |
| Routing        | React Router (HashRouter)           |
| P2P transport  | PeerJS (WebRTC data channels)       |
| Encryption     | Web Crypto API (AES-256-GCM)        |
| Avatars        | 30 emoji                            |

## Project structure

```
src/
├── main.jsx              app entry (HashRouter + context)
├── App.jsx              routes
├── context/AppContext.jsx  ephemeral identity state
├── lib/
│   ├── crypto.js         AES-GCM encrypt/decrypt + key helpers
│   ├── usePeerChat.js    PeerJS lifecycle + encrypted messaging hook
│   └── icons.js          the 30 avatars
├── components/ui.jsx     shared UI bits
└── pages/
    ├── Onboarding.jsx    name / age / avatar
    ├── Lobby.jsx         start or join a chat
    ├── JoinEntry.jsx     handles invite links
    └── Chat.jsx          the chat room
```

---

## Limitations & notes

- **1-to-1 only.** A second guest to the same link is rejected.
- Some strict/symmetric NATs need a **TURN relay** to connect; the free PeerJS
  broker doesn't provide one, so a small fraction of networks may fail to
  connect. (You can plug in your own TURN/ICE servers in `usePeerChat.js`.)
- If the host closes their tab, the room and link stop working.
