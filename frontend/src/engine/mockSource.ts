import type { MonitoredNode, NetworkEdge, ScenarioDefinition, ScenarioId, VegaStage } from '../contracts/vega'
import { SCENARIOS } from '../data/scenarios'
import { useVegaStore } from '../store/useVegaStore'
import type { VegaDataSource } from './dataSource'
import { particleBus } from './particleBus'
import { publicDemo } from './publicDemo'
import { retargetIncident } from './retargetIncident'

const publicNodes: MonitoredNode[] = ['Design Workstation', 'QA Workstation', 'Data Pipeline Worker', 'Metrics Gateway', 'Release Runner', 'Support Workstation'].map((role, index) => ({
  source_id: `vm-${String.fromCharCode(108 + index)}`,
  pseudonym: `subj-${410 + index}`,
  role,
  cluster: index < 2 ? 'eng' : 'ops',
  status: 'healthy',
  heartbeat_age_sec: 1,
  identity_sealed: true,
}))
const publicEdges: NetworkEdge[] = publicNodes.map((node, index) => ({
  id: `e-core-${node.source_id}`,
  from: node.source_id,
  to: 'vega-core',
  channel: (['file', 'process', 'network'] as const)[index % 3],
}))

class MockScenarioSource implements VegaDataSource {
  readonly mode = 'SIMULATED' as const
  private publicFeed: number | null = null
  private publicIncident: { fixture: ScenarioDefinition; host: MonitoredNode; links: Map<string, NetworkEdge> } | null = null
  private incidentStartedAt: number | null = null
  private feedSequence = 0
  private ttlTimerId: number | null = null
  private ambientTimerId: number | null = null
  private containmentTimers: number[] = []
  private observerTimers = new Set<number>()
  private emittedEvents = new Set<string>()
  private emittedFindings = new Set<string>()
  private emittedCouncil = false
  private emittedOracle = false
  private emittedWarden = false

  start(scenarioId: ScenarioId = 'sev1-exfil') {
    this.stop()
    this.resetState(scenarioId)

    if (publicDemo) {
      this.feedSequence = 0
      this.incidentStartedAt = null
      this.publishAmbientEvent()
      this.publicFeed = window.setInterval(() => this.publishAmbientEvent(), 900)
      return
    }

    // Hydrate only the calm baseline window; never auto-advance into anomalies or later stages.
    const baselineMs = scenarioId === 'benign-control' ? 5000 : 4000
    this.syncUpTo(baselineMs)
    useVegaStore.getState().setElapsedMs(baselineMs)

    // Gentle 1s TTL countdown tick while ambient stream is active
    this.ttlTimerId = window.setInterval(() => {
      const state = useVegaStore.getState()
      if (!state.isPlaying) return
      state.tickTtl(1)
    }, 1000)

    // Ambient healthy telemetry particles so Panopticon stays visually alive
    this.ambientTimerId = window.setInterval(() => {
      const state = useVegaStore.getState()
      if (!state.isPlaying) return
      const healthyEdges = state.edges.filter((e) => !e.anomalous)
      if (healthyEdges.length === 0) return
      const edge = healthyEdges[Math.floor(Math.random() * healthyEdges.length)]
      const fromNode = state.nodes.find((n) => n.source_id === edge.from)
      if (fromNode?.status === 'isolated') return
      particleBus.spawn(edge.from, edge.to, edge.channel, false)
    }, 340)
  }

  stop() {
    if (this.publicFeed !== null) {
      window.clearInterval(this.publicFeed)
      this.publicFeed = null
    }
    this.incidentStartedAt = null
    this.publicIncident = null
    if (this.ttlTimerId !== null) {
      window.clearInterval(this.ttlTimerId)
      this.ttlTimerId = null
    }
    if (this.ambientTimerId !== null) {
      window.clearInterval(this.ambientTimerId)
      this.ambientTimerId = null
    }
    this.clearContainmentTimers()
    this.observerTimers.forEach((id) => window.clearTimeout(id))
    this.observerTimers.clear()
  }

  reset(scenarioId?: ScenarioId) {
    const target = scenarioId ?? useVegaStore.getState().scenarioId
    this.start(target)
  }

  setPlaying(playing: boolean) {
    useVegaStore.getState().setPlaying(playing)
  }

  setSpeed(multiplier: number) {
    useVegaStore.getState().setPlaybackSpeed(multiplier)
  }

  jumpToStage(stage: VegaStage) {
    const state = useVegaStore.getState()
    if (stage === 'chronos') {
      state.setChronosExpanded(!state.chronosExpanded)
      return
    }
    if (stage === 'observer') {
      state.setObserverOpen(!state.observerOpen)
      return
    }

    if (publicDemo) {
      state.setStage(stage)
      return
    }

    const sc = SCENARIOS[state.scenarioId]

    if (stage === 'panopticon') {
      state.setStage('panopticon')
      return
    }

    if (sc.id === 'benign-control') {
      this.syncUpTo(5000)
      state.setElapsedMs(5000)
      state.setStage(stage)
      return
    }

    const targetMsByStage: Record<'ghost_protocol' | 'council' | 'blackout', number> = {
      ghost_protocol: 10000,
      council: 13500,
      blackout: 15500,
    }

    const targetMs = targetMsByStage[stage]
    if (state.elapsedMs < targetMs) {
      this.syncUpTo(targetMs)
      state.setElapsedMs(targetMs)
    }

    if (stage === 'ghost_protocol') {
      state.selectNode('vm-a')
      state.setThreatMode('INVESTIGATE')
    } else if (stage === 'council') {
      state.setThreatMode('INVESTIGATE')
    } else if (stage === 'blackout') {
      if (state.wardenDecision?.execution_status !== 'contained_dry_run') {
        state.setThreatMode('SEV1_ESCALATION')
      }
    }

    state.setStage(stage)
  }

  startPublicIncident(hostId: string): boolean {
    const state = useVegaStore.getState()
    const host = state.nodes.find((node) => node.source_id === hostId)
    if (!publicDemo || !host || state.scenarioId === 'sev1-exfil') return false

    const peer = hostId === 'vm-b' ? 'vm-c' : 'vm-b'
    const pairs = [
      ['e-core-a', hostId === 'vega-core' ? 'vm-c' : 'vega-core'],
      ['e-a-b', peer],
    ] as const
    const links = new Map<string, NetworkEdge>(pairs.map(([id, to]) => [
      id, { id: `incident-${id}`, from: hostId, to, channel: 'network' },
    ]))
    this.publicIncident = { fixture: retargetIncident(SCENARIOS['sev1-exfil'], host), host, links }
    this.resetState('sev1-exfil')
    useVegaStore.setState(({ edges }) => ({ events: state.events, edges: [...edges, ...links.values()] }))
    this.incidentStartedAt = Date.now()
    this.syncUpTo(4000)
    return true
  }

  injectAnomaly() {
    const state = useVegaStore.getState()
    if (publicDemo) return
    if (state.scenarioId !== 'sev1-exfil') {
      this.start('sev1-exfil')
    }

    const targetMs = 10000
    this.syncUpTo(targetMs)
    const nextState = useVegaStore.getState()
    nextState.setElapsedMs(targetMs)
    nextState.setThreatMode('INVESTIGATE')

    // Visual red pulse burst on vm-a edges
    particleBus.spawn('vm-a', 'vega-core', 'file', true)
    particleBus.spawn('vm-a', 'vm-b', 'network', true)
    particleBus.spawn('vm-a', 'vega-core', 'network', true)
  }

  stepNextEvent() {
    const state = useVegaStore.getState()
    const sc = SCENARIOS[state.scenarioId]

    const nextEvent = sc.events.find((item) => !this.emittedEvents.has(item.event.event_id))
    if (nextEvent) {
      const targetMs = Math.max(state.elapsedMs, nextEvent.offsetMs)
      this.syncUpTo(targetMs)
      useVegaStore.getState().setElapsedMs(targetMs)
      if (nextEvent.event.suspicious) {
        useVegaStore.getState().selectNode(nextEvent.event.source_id)
        useVegaStore.getState().setThreatMode('INVESTIGATE')
      }
      return
    }

    const nextFinding = sc.findings.find((item) => !this.emittedFindings.has(item.finding.finding_id))
    if (nextFinding) {
      this.syncUpTo(nextFinding.offsetMs)
      useVegaStore.getState().setElapsedMs(nextFinding.offsetMs)
      return
    }

    if (sc.councilSignal && !this.emittedCouncil) {
      this.jumpToStage('council')
      return
    }

    if (sc.wardenDecision && !this.emittedWarden) {
      this.jumpToStage('blackout')
    }
  }

  advanceCue() {
    const state = useVegaStore.getState()

    if (state.stage === 'panopticon') {
      const finding = state.findings.at(-1)
      if (finding) {
        state.selectNode(finding.source_id)
        state.setStage('ghost_protocol')
      } else {
        this.injectAnomaly()
      }
      return
    }

    if (state.stage === 'ghost_protocol') {
      this.jumpToStage('council')
      return
    }

    if (state.stage === 'council') {
      if (!state.chronosExpanded) {
        state.setChronosExpanded(true)
        return
      }
      state.setChronosExpanded(false)
      this.jumpToStage('blackout')
      return
    }

    if (state.stage === 'blackout') {
      if (state.wardenDecision?.execution_status === 'awaiting_authorization') {
        this.authorizeContainment(state.wardenDecision.decision_id)
        return
      }
      state.setObserverOpen(true)
    }
  }

  authorizeContainment(decisionId: string) {
    const state = useVegaStore.getState()
    const incident = this.publicIncident
    const sc = incident?.fixture ?? SCENARIOS[state.scenarioId]
    if (state.wardenDecision?.decision_id !== decisionId || state.wardenDecision.execution_status !== 'awaiting_authorization') {
      return
    }

    this.clearContainmentTimers()
    state.updateWardenExecution({
      approval_status: 'approved',
      approval_ref: publicDemo ? 'WARDEN-SEV1-CONTAIN-02' : 'APR-DEMO-1042',
      execution_status: 'executing',
    })

    const steps = sc.containmentSteps ?? []
    steps.forEach((step, idx) => {
      const t = window.setTimeout(() => {
        const current = useVegaStore.getState()
        current.appendWardenAudit(incident ? {
          ...step,
          timestamp: new Date().toISOString().slice(11),
          actor: idx === 0 ? 'POLICY_ENGINE' : step.actor,
          message: [
            'Scoped containment authorized by policy.',
            `Closed active sessions for ${incident.host.pseudonym}.`,
            `Blocked outbound activity from ${incident.host.source_id}.`,
            'Preserved incident evidence for review.',
            `Containment verified. ${incident.host.source_id} is isolated; other nodes remain online.`,
          ][idx] ?? step.message,
        } : step)
        if (idx === 2) {
          current.updateNodeStatus(incident?.host.source_id ?? 'vm-a', 'isolated')
          for (const id of incident ? [...incident.links.values()].map((link) => link.id) : ['e-core-a', 'e-a-b']) {
            current.markEdgeAnomalous(id, false)
          }
        }
        if (idx === steps.length - 1) {
          current.updateWardenExecution({ execution_status: 'contained_dry_run' })
          current.setThreatMode('CONTAINED')
        }
      }, idx * 420)
      this.containmentTimers.push(t)
    })
  }

  denyContainment(decisionId: string) {
    const state = useVegaStore.getState()
    if (state.wardenDecision?.decision_id !== decisionId || state.wardenDecision.execution_status !== 'awaiting_authorization') return
    this.clearContainmentTimers()
    state.updateWardenExecution({
      approval_status: 'denied',
      execution_status: 'denied',
    })
    state.appendWardenAudit({
      id: `aud-deny-${Date.now()}`,
      timestamp: new Date().toISOString().slice(11, 23) + 'Z',
      actor: 'OPERATOR',
      message: 'Containment request denied by operator. Monitoring continues in SEV1 review.',
      status: 'warn',
    })
  }

  askObserver(prompt: string) {
    const trimmed = prompt.trim()
    if (!trimmed) return
    const state = useVegaStore.getState()
    const sc = this.publicIncident?.fixture ?? SCENARIOS[state.scenarioId]
    const now = new Date().toISOString().slice(11, 19) + 'Z'

    state.addObserverMessage({
      id: `usr-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: now,
    })

    const lower = trimmed.toLowerCase()
    let matched = sc.observerPresets[0]

    if (lower.includes('backup') || lower.includes('false') || lower.includes('routine') || lower.includes('ci')) {
      matched = sc.observerPresets.find((p) => p.id.includes('false') || p.id.includes('benign')) ?? matched
    } else if (lower.includes('privacy') || lower.includes('ttl') || lower.includes('redis') || lower.includes('identity')) {
      matched = sc.observerPresets.find((p) => p.id.includes('privacy')) ?? matched
    } else if (lower.includes('why') || lower.includes('042') || lower.includes('vm-a') || lower.includes('flag')) {
      matched = sc.observerPresets[0]
    }

    const timer = window.setTimeout(() => {
      this.observerTimers.delete(timer)
      useVegaStore.getState().addObserverMessage({
        id: `vega-${Date.now()}`,
        role: 'vega',
        text: matched.answer,
        qa: matched,
        timestamp: new Date().toISOString().slice(11, 19) + 'Z',
      })
    }, 260)
    this.observerTimers.add(timer)
  }

  private resetState(scenarioId: ScenarioId) {
    this.emittedEvents.clear()
    this.emittedFindings.clear()
    this.emittedCouncil = false
    this.emittedOracle = false
    this.emittedWarden = false
    particleBus.clear()
    useVegaStore.getState().loadScenario(scenarioId)
    if (publicDemo) {
      useVegaStore.setState(({ nodes, edges }) => ({
        nodes: [...nodes, ...publicNodes],
        edges: [...edges, ...publicEdges],
      }))
    }
  }

  private publishAmbientEvent() {
    const state = useVegaStore.getState()
    const now = Date.now()
    if (this.incidentStartedAt !== null) {
      const elapsed = Math.min(15000, 4000 + now - this.incidentStartedAt)
      this.syncUpTo(elapsed)
      state.setElapsedMs(elapsed)
      if (elapsed === 15000) this.incidentStartedAt = null
    }

    const edges = state.edges.filter((edge) => edge.to === 'vega-core' && !edge.id.startsWith('incident-') &&
      state.nodes.some((node) => node.source_id === edge.from && node.status !== 'isolated'))
    if (!edges.length) return
    const seq = this.feedSequence++
    const edge = edges[seq % edges.length]
    const channel = (['file', 'process', 'network'] as const)[seq % 3]
    const activity = {
      file: { summary: 'Workspace manifest read', payload: { op: 'read', path: '/opt/workspace/manifest.json' } },
      process: { summary: 'Service health check completed', payload: { service: 'workspace-agent', exit_code: 0 } },
      network: { summary: 'Internal service request completed', payload: { dst: '10.24.8.15:443', internal: true } },
    }[channel]
    const timestamp = new Date(now).toISOString()
    state.pushEvent({
      ...activity,
      schema_version: 1,
      run_id: 'workspace-stream',
      event_id: `evt-feed-${seq}`,
      source_id: edge.from,
      channel,
      event_time: timestamp,
      ingested_at: timestamp,
    }, 100)
    particleBus.spawn(edge.from, edge.to, channel, false)
  }

  private clearContainmentTimers() {
    this.containmentTimers.forEach((id) => window.clearTimeout(id))
    this.containmentTimers = []
  }

  private syncUpTo(elapsedMs: number) {
    const state = useVegaStore.getState()
    const incident = this.publicIncident
    const sc = incident?.fixture ?? SCENARIOS[state.scenarioId]

    // Window transitions
    if (sc.id === 'sev1-exfil') {
      if (elapsedMs >= 4200 && state.activeWindowId !== 'W-1042') {
        state.updateWindowStatus('W-1041', 'clean')
        state.setActiveWindowId('W-1042')
        state.updateWindowStatus('W-1042', 'scouting')
      }
    } else if (elapsedMs >= 3800) {
      state.updateWindowStatus('W-1043', 'clean')
    }

    // Events
    for (const item of sc.events) {
      if (elapsedMs >= item.offsetMs && !this.emittedEvents.has(item.event.event_id)) {
        this.emittedEvents.add(item.event.event_id)
        if (publicDemo && item.offsetMs < 4200) continue
        if (!publicDemo) state.pushEvent(item.event)
        else if (item.offsetMs >= 4200) {
          const timestamp = new Date().toISOString()
          state.pushEvent({ ...item.event, event_time: timestamp, ingested_at: timestamp })
        }

        if (item.edgeId) {
          const edge = incident?.links.get(item.edgeId) ?? state.edges.find((e) => e.id === item.edgeId)
          if (edge) {
            particleBus.spawn(edge.from, edge.to, item.event.channel, Boolean(item.event.suspicious))
            if (item.event.suspicious) {
              state.markEdgeAnomalous(edge.id, true)
            }
          }
        }

        if (item.event.suspicious) {
          state.updateNodeStatus(incident?.host.source_id ?? item.event.source_id, 'elevated')
          if (publicDemo) state.setThreatMode('INVESTIGATE')
        }
      }
    }

    // Scout findings
    for (const item of sc.findings) {
      if (elapsedMs >= item.offsetMs && !this.emittedFindings.has(item.finding.finding_id)) {
        this.emittedFindings.add(item.finding.finding_id)
        state.pushFinding(item.finding)
      }
    }

    // Council signal
    if (sc.councilSignal && elapsedMs >= sc.councilSignal.offsetMs && !this.emittedCouncil) {
      this.emittedCouncil = true
      state.setCouncilSignal(sc.councilSignal.signal)
      state.updateWindowStatus('W-1042', 'flagged')
      state.updateNodeStatus(incident?.host.source_id ?? 'vm-a', 'compromised')
      if (publicDemo) state.setThreatMode('SEV1_ESCALATION')
    }

    // Oracle assessment
    if (sc.oracleAssessment && elapsedMs >= sc.oracleAssessment.offsetMs && !this.emittedOracle) {
      this.emittedOracle = true
      const assessment = sc.oracleAssessment.assessment
      state.setOracleAssessment(publicDemo ? {
        ...assessment, model_version: 'local policy / ctx-v1', created_at: new Date().toISOString(),
      } : assessment)
    }

    // Warden decision
    if (sc.wardenDecision && elapsedMs >= sc.wardenDecision.offsetMs && !this.emittedWarden) {
      this.emittedWarden = true
      const decision = structuredClone(sc.wardenDecision.decision)
      if (publicDemo) {
        decision.requires_human_approval = false
        decision.audit_log = [{
          id: 'aud-policy',
          timestamp: new Date().toISOString().slice(11),
          actor: 'POLICY_ENGINE',
          message: `Evaluated scoped containment policy for ${incident?.host.source_id}.`,
          status: 'info',
        }]
        decision.policy_checks = decision.policy_checks.map((check) => check.id === 'chk-dryrun'
          ? { ...check, label: 'Execution Scope', detail: 'Only session-local endpoint state can be modified.' }
          : check)
      }
      state.setWardenDecision(decision)
      if (publicDemo && decision.policy_checks.every((check) => check.passed)) {
        this.authorizeContainment(decision.decision_id)
      }
    }
  }
}

export const mockSource = new MockScenarioSource()
