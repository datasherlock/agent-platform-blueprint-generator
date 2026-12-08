// @ts-check
/**
 * @typedef {'adk'|'langgraph'|'langchain'|'crewai'|'llamaindex'|'ag2'|'custom'} Framework
 * @typedef {'runtime'|'cloudrun'|'gke'|'other'} Host
 * @typedef {'tier3'|'tier2'|'tier1'} Criticality
 * @typedef {'auto'|'single'|'multi'} MultiRegionMode
 * @typedef {'app'|'ge'|'agents'|'jobs'} Callers
 * @typedef {'public'|'internal'|'personal'|'regulated'} Sensitivity
 * @typedef {'deploy'|'identity'|'gateway'|'guardrails'|'tools'|'catalog'|'observe'|'resilience'} PillarId
 * @typedef {'auto'|'opt1'|'opt2'|'opt3'|'defer'} PillarOverride
 * @typedef {'recommended'|'defer'} PillarVerdict
 * @typedef {'identity'|'gatewayIn'|'gatewayOut'|'registry'|'access'|'armor'|'governance'|'auth'|'telemetry'} PartId
 * @typedef {'gatewayIn'|'gatewayOut'|'armor'|'governance'} HavePart
 *
 * @typedef {Object} Inputs
 * @property {Criticality} criticality
 * @property {MultiRegionMode} multiRegion
 * @property {Framework} framework
 * @property {Host} host
 * @property {string} region            one of fields.REGIONS
 * @property {Callers} callers
 * @property {'google'|'external'} model
 * @property {number} mcpServers
 * @property {number} otherAgents
 * @property {number} apis
 * @property {boolean} googleData
 * @property {'none'|'own'|'user'} creds
 * @property {boolean} privateDest
 * @property {Sensitivity} sensitivity
 * @property {'read'|'write'} actions
 * @property {boolean} untrusted
 * @property {boolean} enableGovernance
 * @property {boolean} allowPreview
 * @property {boolean} vpcsc
 * @property {boolean} cmek
 * @property {boolean} hipaa
 * @property {string} project
 * @property {string} agent
 * @property {PillarOverride} ov_identity
 * @property {PillarOverride} ov_gateway
 * @property {PillarOverride} ov_guardrails
 * @property {PillarOverride} ov_tools
 * @property {PillarOverride} ov_catalog
 * @property {PillarOverride} ov_observe
 * @property {HavePart[]} have           sorted in PART_IDS order, no duplicates
 * @typedef {keyof Inputs} InputKey
 *
 * @typedef {string} SourceId            a fact id from docs/FACTS.md, or a c-* convention id
 * @typedef {{ kind: 'doc', id: SourceId, claim: string, quote: string, url: string, page: string, stage: 'GA'|'Preview'|'not stated', note: string, checked: string }} DocSource
 * @typedef {{ kind: 'none', id: SourceId, note: string }} NoneSource
 * @typedef {DocSource | NoneSource} Source
 *
 * @typedef {'needed'|'optional'|'notNeeded'|'unavailable'} Status
 * @typedef {'required'|'recommended'|'convention'|'chosen'} Basis
 * @typedef {'ga'|'preview'|'limited'|'unstated'} Stage
 * @typedef {null|'host'|'region'|'framework'|'gaOnly'|'needs'} Blocked
 *
 * @typedef {Object} Availability
 * @property {Stage} stage               launch stage with this host and region
 * @property {Blocked} blocked           null when the part can be used here
 * @property {string} text               one sentence: the stage, or why it is blocked
 * @property {SourceId[]} sources
 * @property {SourceId[]} disagrees      the other side, where two pages disagree; usually empty
 *
 * @typedef {Object} Decision
 * @property {PartId} part
 * @property {Status} auto               what the tool decides with this part's override on 'auto'
 * @property {Status} status
 * @property {boolean} included          in the plan
 * @property {'auto'|'on'|'off'} override
 * @property {Basis} basis
 * @property {string} rule
 * @property {string} why
 * @property {SourceId[]} sources        never empty
 * @property {Availability} availability
 * @property {InputKey[]} decidedBy
 * @property {PartId[]} needs
 * @property {PartId[]} neededBy
 * @property {boolean} have
 *
 * @typedef {Object} PillarOption
 * @property {string} id
 * @property {1|2|3} rank
 * @property {string} name
 * @property {string} shortName
 * @property {string} summary
 * @property {Stage} stage
 * @property {boolean} available
 * @property {string} [unavailableReason]
 * @property {string} sla
 * @property {string[]} pros
 * @property {string[]} cons
 * @property {SourceId[]} sources
 * @property {Partial<Inputs>} [selectPatch]   present on deploy and resilience #2/#3 to switch host or multiRegion directly
 *
 * @typedef {Object} PillarGuide
 * @property {string} provides
 * @property {string} whenToUse
 * @property {string} whenNotToUse
 * @property {SourceId[]} sources
 *
 * @typedef {Object} PillarRecommendation
 * @property {PillarId} pillar
 * @property {string} title
 * @property {PillarVerdict} verdict
 * @property {string} deferTrigger
 * @property {PillarOverride} override         always 'auto' for deploy and resilience
 * @property {PillarOption} selectedOption
 * @property {PillarOption[]} options          ranked #1, #2, (#3)
 * @property {PillarGuide} guide
 * @property {InputKey[]} decidedBy
 * @property {SourceId[]} sources
 *
 * @typedef {Object} ResilienceProfile
 * @property {Criticality} criticality
 * @property {string} criticalityLabel
 * @property {MultiRegionMode} multiRegionRequested
 * @property {boolean} multiRegionActive
 * @property {'native'|'customer-engineered'|'single-region'} haMode
 * @property {string} haLabel
 * @property {string} [compensatingPattern]
 * @property {string} primaryRegion
 * @property {string | null} secondaryRegion
 * @property {string} topologyLabel
 * @property {string} rpoTarget
 * @property {string} rtoTarget
 * @property {string} blueprintNote
 * @property {string} verifiedSla
 * @property {string} drGapNote
 * @property {SourceId[]} sources
 *
 * @typedef {PillarId | 'caller' | 'dest:model' | 'dest:mcp' | 'dest:agent' | 'dest:api' | 'dest:google'} SvgNodeId
 * @typedef {SvgNodeId} NodeId
 * @typedef {'model'|'mcp'|'agent'|'api'|'google'|'platform'|'blocked'} DestKind
 * @typedef {'sign-in'|'in-door'|'in-screen'|'run'|'model-ask'|'gov-check'|'as-itself'|'credential'|'out-check'|'out-screen'|'answer'|'reply-screen'|'record'} HopId
 *
 * @typedef {Object} Hop
 * @property {HopId} id
 * @property {SvgNodeId[]} nodes
 * @property {PillarId | null} pillar
 * @property {PartId | null} part
 * @property {boolean} active
 * @property {string} title              at most 4 words
 * @property {string} text
 * @property {SourceId[]} sources
 *
 * @typedef {'yes'|'partly'|'no'|'na'} Mark
 * @typedef {{ mark: Mark, text: string, sources: SourceId[] }} Cover
 * @typedef {Object} Destination
 * @property {DestKind} kind
 * @property {number} count
 * @property {string} label
 * @property {{ allowed: Cover, screened: Cover, judged: Cover }} covers
 * @property {SourceId[]} sources
 *
 * @typedef {Object} Plan
 * @property {Inputs} inputs
 * @property {Record<PartId, Decision>} decisions
 * @property {Record<PillarId, PillarRecommendation>} pillars
 * @property {ResilienceProfile} resilience
 * @property {boolean} apigeeExtProc
 * @property {boolean} multiRegionActive
 * @property {string | null} secondaryRegion
 * @property {{ in: boolean, mcp: boolean, a2a: boolean, model: boolean, any: boolean }} screenable
 * @property {{ in: boolean, out: boolean }} armorOn
 * @property {{ needed: boolean, why: string, sources: SourceId[] }} network
 * @property {boolean} watchOnly
 * @property {Hop[]} flow                in request order
 * @property {Destination[]} destinations
 * @property {number} destinationCount
 * @property {{ needed: number, optional: number, notNeeded: number, unavailable: number, preview: number, fixed: number }} counts
 *
 * @typedef {'apis'|'roles'|'network'|'armor-template'|'gateway-out'|'gateway-in'|'armor-attach'|'auth-provider'|'agent-roles'|'telemetry'|'deploy'|'register'|'auth-binding'|'access-policy'|'grant-data'|'governance-engine'|'governance-policy'|'publish-ge'|'verify'|'enforce'
 *   |'cloudrun-deploy'|'alb-armor-ingress'|'swp-egress'|'gke-ha-ingress'|'apigee-gateway'|'secret-manager'|'direct-armor'|'otlp-telemetry'|'genai-eval'|'wif-external'} StepId
 * @typedef {Object} Command
 * @property {'gcloud'|'file'|'python'|'rest'|'none'} tool
 * @property {string} [file]
 * @property {string} code
 * @property {SourceId[]} sources        never empty
 * @property {string} url
 *
 * @typedef {Object} Step
 * @property {StepId} id
 * @property {PartId[]} parts
 * @property {PillarId[]} [pillars]
 * @property {string} title
 * @property {string} why
 * @property {'project'|'agent'} scope
 * @property {StepId[]} after
 * @property {boolean} done
 * @property {boolean} fixedAtCreate
 * @property {Command[]} commands        never empty
 * @property {string[]} terraform
 * @property {SourceId[]} sources
 *
 * @typedef {'error'|'warn'|'info'} Level
 * @typedef {Object} Check
 * @property {string} id
 * @property {Level} level
 * @property {string} title
 * @property {string} text
 * @property {SourceId[]} sources        never empty
 * @property {PartId} [part]
 * @property {PillarId} [pillar]
 * @property {{ label: string, patch: Partial<Inputs> }[]} fixes
 *
 * @typedef {Object} Evaluation
 * @property {Inputs} inputs
 * @property {Plan} plan
 * @property {readonly PillarId[]} pillarOrder
 * @property {Record<PillarId, PillarRecommendation>} pillars
 * @property {ResilienceProfile} resilience
 * @property {Step[]} steps
 * @property {Check[]} checks            sorted error, warn, info
 *
 * @typedef {Object} EvaluationDiff
 * @property {{ key: InputKey, label: string, from: string, to: string }[]} changedInputs
 * @property {{ pillar: PillarId, title: string, fromVerdict: PillarVerdict, toVerdict: PillarVerdict, fromOptionId: string, toOptionId: string, fromOptionName: string, toOptionName: string, reason: string }[]} pillarChanges
 * @property {{ field: string, from: string, to: string }[]} resilienceChanges
 * @property {Check[]} addedChecks
 * @property {Check[]} resolvedChecks
 * @property {{ added: StepId[], removed: StepId[], fromCount: number, toCount: number }} stepsDelta
 *
 * @typedef {'criticality'|'framework'|'host'|'callers'|'destinations'|'sensitivity'|'actions'} BlankId
 * @typedef {{ text: string, blank?: BlankId }} SentencePart
 * @typedef {{ title: string, detail: string, pillars: PillarId[], parts: PartId[], inputs: InputKey[], sources: SourceId[] }} DerivationStep
 * @typedef {{ text: string, tab?: InspectorTab, level?: Level }} StatusSegment
 * @typedef {'script'|'deploy'|'checklist'|'brief'} ExportId
 * @typedef {{ id: ExportId, label: string, language: 'bash'|'python'|'markdown', code: string }} Export
 * @typedef {{ found: { part: PartId, line: string }[], findings: Check[], unread: string[] }} ImportResult
 * @typedef {{ key: InputKey, code: string, type: 'choice'|'integer'|'boolean'|'text'|'parts', label: string, help: string, group: string, choices?: { value: string, label: string }[], min?: number, max?: number, pattern?: string, sources: SourceId[] }} Field
 *
 * @typedef {'plan'|'explain'|'compare'|'checks'|'setup'} InspectorTab
 * @typedef {Object} Ui
 * @property {SvgNodeId | null} selected
 * @property {InspectorTab} tab
 * @property {'closed'|'open'|'docked'} inputs
 * @property {'picture'|'details'|'inputs'} pane
 * @property {number | null} hop
 * @property {boolean} skipDone
 * @property {ExportId} exportId
 *
 * @typedef {Object} Model
 * @property {Evaluation} now
 * @property {Evaluation | null} baseline
 * @property {EvaluationDiff | null} diff
 * @property {{ canUndo: boolean, canRedo: boolean, undoLabel: string, redoLabel: string }} history
 * @property {boolean} isDefault
 * @property {Ui} ui
 *
 * @typedef {Object} Actions
 * @property {(patch: Partial<Inputs>, options?: { label?: string, mergeKey?: string, flash?: boolean }) => void} change
 * @property {() => void} undo
 * @property {() => void} redo
 * @property {() => void} reset
 * @property {(patch: Partial<Ui>) => void} setUi
 * @property {(node: SvgNodeId | null) => void} select
 * @property {(node: SvgNodeId | null) => void} highlight
 * @property {(blank: BlankId, anchor: HTMLElement) => void} openBlank
 * @property {(group?: string, keys?: InputKey[]) => void} openInputs
 * @property {() => void} closeInputs
 * @property {() => void} openCommands
 * @property {() => void} openImport
 * @property {(id: string) => void} openTerm
 * @property {(anchor: HTMLElement, sources: SourceId[]) => void} showSources
 * @property {(text: string, message: string) => void} copy
 * @property {() => void} copyLink
 * @property {() => void} copySummary
 * @property {() => void} pinBaseline
 * @property {() => void} unpinBaseline
 * @property {() => void} restoreBaseline
 * @property {(patch: Partial<Inputs>, label: string) => void} runWhatIf
 * @property {() => void} downloadSvg
 * @property {() => void} downloadPng
 * @property {() => void} downloadBrief
 *
 * @typedef {{ el: HTMLElement, update: (model: Model) => void }} View
 */
export {};
