# Microservizio: `mar-dashboard`

**Console web operatore** (Next.js 14): video stereo, radar LiDAR, fusion panel, teleoperazione e E-STOP.

Specifica di sistema (WS, MQTT, lock, auth): [`../ARCHITECTURE.md`](../ARCHITECTURE.md) §5.7 §11 §15.  
Accessi: [`../CREDENTIALS.md`](../CREDENTIALS.md).

---

## Ruolo

1. Mostra stream MJPEG (proxy `/api/video/{left|right}` verso `mar-vision-service` su **8443** / NodePort **30080**).
2. Consuma telemetria live dal WebSocket di `mar-gateway` (`hooks/useGatewayLive.ts`).
3. Gestisce autenticazione **JWT** locale (Prisma + Postgres) e **control lock** (TTL heartbeat **35 s**).
4. Invia comandi di moto / E-STOP sul WebSocket (`MOTION_CMD`, `ESTOP`).
5. `POST /api/rover/command` registra audit su DB e **non** muove i motori da solo.
6. Espone settings e gestione utenti (admin).

---

## Stack

- Next.js 14 (App Router), React, TypeScript, Tailwind
- Prisma + PostgreSQL
- JWT (HS256) / bcrypt

Configura `JWT_SECRET` nel secret del deployment prima di avviare il dashboard. Usa un valore casuale dedicato di almeno 32 caratteri. I valori di esempio e il vecchio fallback non sono accettati. Dopo una rotazione, le sessioni precedenti richiedono un nuovo accesso.

---

## Pagine e componenti

| Area | Path / componenti |
| :--- | :--- |
| Cockpit | `app/page.tsx` — camera, radar, movement, fusion, thought, telemetry |
| Settings | `app/settings` — URL gateway/video, utenti, lock admin |
| Auth | `AuthScreen`, `/api/auth/login`, `/api/auth/me` |
| Live | `useGatewayLive` — WS + opzionale Web Serial LoRa |
| UI | `Navbar`, `CameraView`, `LidarRadar`, `FusionPanel`, `MovementPanel`, `LineOfThoughtPanel`, `SensorsTelemetryPanel` |

---

## Connessioni

| Canale | Endpoint tipico |
| :--- | :--- |
| Ground Station (campo) | `ws://192.168.42.1:8765` — LoRa primary sul lato GS |
| Rover diretto (LAN/Tailscale) | `ws://<host>:30765` → gateway 8765 |
| Tunnel | `wss://mar-gateway.gianlucamorello.it` |
| Video | `/api/video/left` · `/api/video/right` (proxy server-side) |

Messaggi WS verso il gateway:

```json
{"type":"MOTION_CMD","data":{"cmd":"FORWARD","param":"50"}}
{"type":"ESTOP"}
{"type":"PING"}
```

Il controllo manuale richiede lock acquisito **oppure** bypass LoRa attivo lato client (`isLoraActive`), come da logica UI.

---

## Autenticazione e control lock

### JWT dashboard

- `POST /api/auth/login` → `{ token, user }`
- Bootstrap: se DB utenti vuoto, il codice può creare un admin locale (vedi `app/api/auth/login/route.ts`)

### Control lock

| Voce | Valore |
| :--- | :--- |
| TTL | 35 s senza heartbeat |
| Heartbeat UI | ~10 s |
| API | `GET/POST/DELETE /api/control-lock` |
| Azioni POST | acquire, `heartbeat`, `release` (+ `force` admin) |
| Negato | `403 CONTROL_LOCK_DENIED` |

Altre API: `/api/rover/status`, `/api/rover/video`, `/api/rover/thought`, `/api/settings`, `/api/users`.

---

## Avvio

```bash
# Compose
docker compose up -d mar-dashboard

# Dev locale
npm install
npx prisma generate
npm run dev   # http://localhost:3000
```

K8s: Service NodePort **30000** → 3000. In campo si accede dalla rete dell’hotspot via Ground Station.

### Verifica

1. Login OK.
2. WS live: badge MQTT / telemetria FSM e LiDAR.
3. Acquisire lock → `FORWARD` / `STOP` / `ESTOP`.
4. Stream `/api/video/left` non vuoto (vision up).
