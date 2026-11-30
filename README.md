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

## Parallel Agent Ownership Map

- **Contracts & State Machine:** `frontend/src/contracts/vega.ts`, `frontend/src/store/useVegaStore.ts`, `frontend/src/engine/`
- **01 Panopticon & 02 Ghost Protocol:** `frontend/src/components/stages/PanopticonCanvas.tsx`, `GhostProtocolPanel.tsx`
- **03 The Council:** `frontend/src/components/stages/CouncilView.tsx`
- **04 Chronos:** `frontend/src/components/overlays/ChronosScrubber.tsx`
- **05 Blackout (Warden Gate):** `frontend/src/components/stages/BlackoutOverlay.tsx`
- **06 The Observer:** `frontend/src/components/overlays/ObserverDrawer.tsx`
- **Backend Integration:** Implement `VegaDataSource` (`frontend/src/engine/dataSource.ts`) against `backend/` endpoints without modifying UI components.
