# VEGA

VEGA is an autonomous, multi-agent cybersecurity intelligence system that continuously monitors organizational activity to detect insider threats and cyberattacks in real time. Through specialized AI agents (**Sentinel**, **Oracle**, and **Warden**), VEGA identifies suspicious behavior, investigates threats using organizational context, and coordinates policy-gated containment before incidents escalate.

## Monorepo Layout

```text
code/
├── frontend/   # Vite + React + TypeScript + Tailwind v4 command center UI
└── backend/    # Python FastAPI + Redis Streams + Gemini Swarm (in progress)
```

## Frontend Quickstart (Runs Standalone with Simulated Telemetry)

```bash
cd frontend
npm install
npm run dev
```

### Demo Controls
- **Demo walkthrough:** Click **Load demo**, then **Show sample incident**. Pick a row in the incident queue to focus the topology and open Evidence. Open **Timeline** in the flight recorder to scrub captured events, or choose **Latest** to resume following the feed.
- **Navigation:** Click any endpoint to inspect its telemetry, continue to Council or Warden from the panels, or open **Observer** (`Cmd/Ctrl + K`). Drag the globe or use the arrow keys to bring rear endpoints into view. Hold Shift to pan. Click the VEGA wordmark to recenter the topology.
- **`Shift + D`:** Toggle **Manual Cues** (`Next Cue`, `+1 Event`, `Inject Anomaly`, `Council`, `Blackout`, `Benign`, `Reset`, `Ambient`).
- **`Cmd/Ctrl + K`:** Toggle **The Observer** conversational evidence drawer.

## Public Demo (Docker + Traefik)

The public build starts with synthetic telemetry and guides visitors from a routine activity baseline through an alert, investigation, and approval-gated **simulated** containment. The container serves static assets only: no backend, Redis, VM collectors, or API keys. Normal local builds still default to LIVE mode.

To deploy on an existing Traefik host with the Docker provider enabled:

1. Route `vega.looosid.com` to your Traefik instance using your existing DNS setup.
2. On the server, check out the demo release and run these from the repo root. Replace `proxy` and `letsencrypt` with the **existing** Docker network and certificate resolver names from your Traefik config. Set `TRAEFIK_HTTPS_ENTRYPOINT` if your HTTPS entrypoint isn't `websecure`.

   ```bash
   export TRAEFIK_NETWORK=proxy
   export TRAEFIK_CERT_RESOLVER=letsencrypt
   docker compose -f compose.demo.yml config --quiet
   docker compose -f compose.demo.yml up -d --build
   ```

   Traefik and the demo must share that network. The demo does not publish a host port. If TLS certificates come from Traefik's file provider instead of a resolver, omit the `tls.certresolver` label in `compose.demo.yml` and the corresponding export. To use a different hostname, set `VEGA_DEMO_HOST`.

3. Open `https://vega.looosid.com`, click **Start demo**, and walk through the alert and dry-run approval. Alternatively, select **vm-a** in Panopticon, click **Open vm-a demo shell**, and type `ls` or `./malicious-script`. The latter loads the same synthetic incident; no SSH connection is made and no script is executed. **Reset demo** resets only that visitor's browser session.

To preview without Docker, run `VITE_PUBLIC_DEMO=true npm run build && npm run preview` from `frontend/` after installing dependencies.

## Parallel Agent Ownership Map

- **Contracts & State Machine:** `frontend/src/contracts/vega.ts`, `frontend/src/store/useVegaStore.ts`, `frontend/src/engine/`
- **01 Panopticon & 02 Ghost Protocol:** `frontend/src/components/stages/PanopticonCanvas.tsx`, `GhostProtocolPanel.tsx`
- **03 The Council:** `frontend/src/components/stages/CouncilView.tsx`
- **04 Chronos:** `frontend/src/components/overlays/ChronosScrubber.tsx`
- **05 Blackout (Warden Gate):** `frontend/src/components/stages/BlackoutOverlay.tsx`
- **06 The Observer:** `frontend/src/components/overlays/ObserverDrawer.tsx`
- **Backend Integration:** Implement `VegaDataSource` (`frontend/src/engine/dataSource.ts`) against `backend/` endpoints without modifying UI components.
