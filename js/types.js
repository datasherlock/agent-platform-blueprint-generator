// @ts-check
/**
 * Frozen v3 TypeScript JSDoc module contracts (SPEC-v3 section 7).
 * @typedef {'adk'|'langgraph'|'langchain'|'crewai'|'llamaindex'|'ag2'|'custom'} Framework
 * @typedef {'runtime'|'cloudrun'|'gke'|'other'} Host
 * @typedef {'tier3'|'tier2'|'tier1'} Criticality
 * @typedef {'auto'|'single'|'multi'} MultiRegionMode
 * @typedef {'app'|'ge'|'agents'|'jobs'} Callers
 * @typedef {'public'|'internal'|'personal'|'regulated'} Sensitivity
 * @typedef {'gemini-payg'|'gemini-pt'|'gemini-global'|'model-garden-3p'|'external-llm'} ModelMode
 * @typedef {'stateless'|'sessions'|'memory-bank'|'external-dr'} MemoryMode
 * @typedef {'none'|'vertex-ai-search'|'rag-engine'|'google-search'|'byo-vector'|'byo-vector-external'} RagMode
 * @typedef {'manual'|'offline'|'online-offline'} EvalMode
 * @typedef {'google-managed'|'cmek'|'ekm'} EncryptionMode
 * @typedef {'gcp-native'|'hashicorp-vault'} SecretsStack
 * @typedef {'gcp-iam'|'byo-idp'} IdpStack
 * @typedef {'cloud-native'|'byo-siem'} SiemStack
 * @typedef {'gcp-native'|'byo-oss-eval'|'hybrid-eval'} EvalStack
 * @typedef {'agent-rbac'|'user-obo'|'hitl-policy'} AuthzModel
 * @typedef {'direct'|'apigee-proxy'|'apigee-checks'} ToolAccess
 *
 * @typedef {'deploy'|'model'|'identity'|'secrets'|'gateway'|'guardrails'|'memory'|'tools'|'eval'|'resilience'} PillarId
 * @typedef {'auto'|'opt1'|'opt2'|'opt3'|'defer'} PillarOverride
 * @typedef {'recommended'|'defer'} PillarVerdict
 *
 * @typedef {'caller'|'idp-byo'|'cloud-armor'|'global-alb'|'gke-mcg'|'apigee-edge'|'cloudrun-facade'
 *   |'gateway-in'|'gateway-out'|'access-uap'|'model-armor'|'semantic-gov'
 *   |'compute'|'identity'|'auth-manager'|'secret-manager'|'hashicorp-vault'|'kms-ekm'
 *   |'sessions'|'memory-bank'|'spanner-dr'|'rag-grounding'|'tools-mcp'|'dest:a2a'|'dest:api'|'sandbox-exec'|'catalog'
 *   |'model-endpoint'|'dest:data'|'eval-engine'|'cloud-trace-log'|'log-router-pubsub'|'external-siem'} ComponentId
 *
 * @typedef {'identity'|'gatewayIn'|'gatewayOut'|'registry'|'access'|'armor'|'governance'|'auth'|'telemetry'} PartId
 * @typedef {'gatewayIn'|'gatewayOut'|'armor'|'governance'} HavePart
 *
 * @typedef {Object} Inputs
 * @property {Criticality} criticality
 * @property {MultiRegionMode} multiRegion
 * @property {Callers} callers
 * @property {Framework} framework
 * @property {Host} host
 * @property {string} region
 * @property {ModelMode} modelMode
 * @property {MemoryMode} memoryMode
 * @property {RagMode} ragMode
 * @property {EvalMode} evalMode
 * @property {number} mcpServers
 * @property {number} otherAgents
 * @property {number} apis
 * @property {ToolAccess} toolAccess
 * @property {boolean} googleData
 * @property {boolean} sandbox
 * @property {boolean} privateDest
 * @property {'none'|'own'|'user'} creds
 * @property {'read'|'write'} actions
 * @property {Sensitivity} sensitivity
 * @property {boolean} untrusted
 * @property {boolean} vpcsc
 * @property {EncryptionMode} encryption
 * @property {boolean} hipaa
 * @property {boolean} dataResidency
 * @property {AuthzModel} authzModel
 * @property {boolean} enableGovernance
 * @property {boolean} allowPreview
 * @property {SecretsStack} secretsStack
 * @property {IdpStack} idpStack
 * @property {SiemStack} siemStack
 * @property {EvalStack} evalStack
 * @property {string} project
 * @property {string} agent
 * @property {PillarOverride} ov_identity
 * @property {PillarOverride} ov_secrets
 * @property {PillarOverride} ov_gateway
 * @property {PillarOverride} ov_guardrails
 * @property {PillarOverride} ov_memory
 * @property {PillarOverride} ov_tools
 * @property {PillarOverride} ov_eval
 * @property {HavePart[]} have
 * @typedef {keyof Inputs} InputKey
 *
 * @typedef {string} SourceId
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
 * @property {Stage} stage
 * @property {Blocked} blocked
 * @property {string} text
 * @property {SourceId[]} sources
 * @property {SourceId[]} disagrees
 *
 * @typedef {Object} Decision
 * @property {PartId} part
 * @property {Status} auto
 * @property {Status} status
 * @property {boolean} included
 * @property {'auto'|'on'|'off'} override
 * @property {Basis} basis
 * @property {string} rule
 * @property {string} why
 * @property {SourceId[]} sources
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
 * @property {Partial<Inputs>} [selectPatch]   present on deploy, model, and resilience options to patch host, modelMode, or multiRegion directly
 *
 * @typedef {Object} PillarGuide
 * @property {string} provides
 * @property {string} whenToUse
 * @property {string} whenNotToUse
 * @property {SourceId[]} sources
 *
 * @typedef {Object} PillarAutoAdjusted
 * @property {InputKey} inputKey
 * @property {string} inputLabel
 * @property {'promoted'|'fallback'} kind
 * @property {string} reason
 * @property {string} [checkId]
 *
 * @typedef {Object} PillarRecommendation
 * @property {PillarId} pillar
 * @property {string} title
 * @property {PillarVerdict} verdict
 * @property {string} deferTrigger
 * @property {PillarOverride} override         always 'auto' for deploy, model, and resilience
 * @property {PillarAutoAdjusted} [autoAdjusted]  set when override='auto' promotes or falls back away from an explicit user input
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
 * @property {string} shortSla
 * @property {string} drGapNote
 * @property {SourceId[]} sources
 *
 * @typedef {Object} ComponentInfo
 * @property {ComponentId} id
 * @property {PillarId} pillar
 * @property {string} title
 * @property {string} product
 * @property {string} role
 * @property {string} summary
 * @property {SourceId[]} sources
 *
 * @typedef {'model'|'mcp'|'agent'|'api'|'google'|'ext-rag'|'platform'|'blocked'} DestKind
 * @typedef {'sign-in'|'in-door'|'in-screen'|'run'|'model-ask'|'gov-check'|'as-itself'|'credential'|'out-check'|'out-screen'|'apigee-hop'|'answer'|'reply-screen'|'record'} HopId
 *
 * @typedef {Object} Hop
 * @property {HopId} id
 * @property {ComponentId[]} nodes             unique ComponentIds rendered & highlighted for this hop
 * @property {PillarId | null} pillar
 * @property {PartId | null} part
 * @property {boolean} active
 * @property {string} title                    at most 4 words
 * @property {string} text
 * @property {SourceId[]} sources
 *
 * @typedef {'yes'|'partly'|'no'|'na'} Mark
 * @typedef {{ mark: Mark, text: string, sources: SourceId[] }} Cover
 * @typedef {'global'|'multi-region'|'regional'|'external'} LocationScopeKind
 * @typedef {'native-sla'|'multi-region-no-sla'|'regional-convention'|'external'} ResilienceBasis
 * @typedef {Object} ComponentScope
 * @property {LocationScopeKind} kind
 * @property {string} locationLabel
 * @property {boolean} needsStandbyCopy
 * @property {ResilienceBasis} resilienceBasis
 * @property {string} scopeReason
 * @property {SourceId[]} sources
 * @property {boolean} available
 * @property {string} [unavailableReason]
 * @property {string | null} [firestoreConfig]
 * @property {string | null} [spannerConfigs]
 * @property {string | null} [residencyNote]
 * @typedef {Object} Destination
 * @property {DestKind} kind
 * @property {number} count
 * @property {string} label
 * @property {{ allowed: Cover, screened: Cover, judged: Cover }} covers
 * @property {SourceId[]} sources
 *
 * @typedef {Object} ComponentCardFacts
 * @property {string} scopeLabel
 * @property {'Preview'|'Limited'|null} stageBadge
 * @property {string | null} slaLabel
 * @property {boolean} needsStandbyCopy
 * @property {string} shortSub
 * @property {boolean} available
 * @property {string} [unavailableReason]
 *
 * @typedef {Object} Plan
 * @property {Inputs} inputs
 * @property {Record<PartId, Decision>} decisions
 * @property {Record<PillarId, PillarRecommendation>} pillars
 * @property {ResilienceProfile} resilience
 * @property {boolean} apigeeExtProc
 * @property {boolean} apigeeInPath
 * @property {boolean} apigeeEdgeAtIngress
 * @property {boolean} multiRegionActive
 * @property {'us'|'eu'|null} multiRegionJurisdiction
 * @property {Record<ComponentId, ComponentScope>} scopes
 * @property {Readonly<Record<ComponentId, boolean>>} activeComponents
 * @property {Readonly<Record<ComponentId, Stage>>} componentStages
 * @property {Readonly<Record<ComponentId, ComponentCardFacts>>} cardFacts
 * @property {string | null} secondaryRegion
 * @property {{ in: boolean, mcp: boolean, a2a: boolean, model: boolean, any: boolean }} screenable
 * @property {{ in: boolean, out: boolean }} armorOn
 * @property {{ needed: boolean, why: string, sources: SourceId[] }} network
 * @property {boolean} watchOnly
 * @property {Hop[]} flow                      in request order
 * @property {Destination[]} destinations
 * @property {number} destinationCount
 * @property {{ recommended: number, defer: number, needed: number, optional: number, notNeeded: number, unavailable: number, preview: number, fixed: number }} counts
 *
 * @typedef {'apis'|'roles'|'network'|'armor-template'|'gateway-out'|'gateway-in'|'armor-attach'|'auth-provider'|'agent-roles'|'telemetry'|'deploy'|'register'|'auth-binding'|'access-policy'|'grant-data'|'governance-engine'|'governance-policy'|'publish-ge'|'verify'|'enforce'
 *   |'cloudrun-deploy'|'alb-armor-ingress'|'swp-egress'|'gke-ha-ingress'|'apigee-gateway'|'secret-manager'|'direct-armor'|'otlp-telemetry'|'genai-eval'|'wif-external'
 *   |'kms-ekm-key'|'hashicorp-vault'|'byo-idp-federation'|'provisioned-throughput'|'memory-sessions'|'rag-grounding'|'sandbox-env'|'byo-siem-export'|'oss-eval-ci'|'vpcsc-perimeter'|'multiregion-failover'} StepId
 *
 * @typedef {Object} Command
 * @property {'gcloud'|'file'|'python'|'rest'|'none'} tool
 * @property {string} [file]
 * @property {string} code
 * @property {SourceId[]} sources
 * @property {string} url
 *
 * @typedef {Object} Step
 * @property {StepId} id
 * @property {PartId[]} parts
 * @property {PillarId[]} pillars
 * @property {string} title
 * @property {string} why
 * @property {'project'|'agent'} scope
 * @property {'once'|'per-region'} [locationScope]
 * @property {StepId[]} after
 * @property {boolean} done
 * @property {boolean} fixedAtCreate
 * @property {Command[]} commands              never empty
 * @property {string[]} terraform
 * @property {SourceId[]} sources
 *
 * @typedef {'error'|'warn'|'info'} Level
 * @typedef {Object} Check
 * @property {string} id
 * @property {Level} level
 * @property {string} title
 * @property {string} text
 * @property {SourceId[]} sources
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
 * @property {Check[]} checks
 *
 * @typedef {Object} EvaluationDiff
 * @property {{ key: InputKey, label: string, from: string, to: string }[]} changedInputs
 * @property {{ pillar: PillarId, title: string, fromVerdict: PillarVerdict, toVerdict: PillarVerdict, fromOptionId: string, toOptionId: string, fromOptionName: string, toOptionName: string, reason: string }[]} pillarChanges
 * @property {{ field: string, from: string, to: string }[]} resilienceChanges
 * @property {Check[]} addedChecks
 * @property {Check[]} resolvedChecks
 * @property {{ added: StepId[], removed: StepId[], fromCount: number, toCount: number }} stepsDelta
 *
 * @typedef {{ title: string, detail: string, pillars: PillarId[], parts: PartId[], inputs: InputKey[], sources: SourceId[] }} DerivationStep
 * @typedef {{ text: string, tab?: InspectorTab, level?: Level }} StatusSegment
 * @typedef {'script'|'deploy'|'checklist'|'brief'} ExportId
 * @typedef {{ id: ExportId, label: string, language: 'bash'|'python'|'markdown', code: string }} Export
 * @typedef {{ found: { part: PartId, line: string }[], findings: Check[], unread: string[] }} ImportResult
 * @typedef {Object} Field
 * @property {InputKey} key
 * @property {string} code
 * @property {'choice'|'integer'|'boolean'|'text'|'parts'} type
 * @property {string} label
 * @property {string} help
 * @property {string} group
 * @property {{ value: string, label: string }[]} [choices]
 * @property {number} [min]
 * @property {number} [max]
 * @property {string} [pattern]
 * @property {boolean} [wide]
 * @property {boolean} [optional]
 * @property {SourceId[]} sources
 *
 * @typedef {Object} AppliedFix
 * @property {string} id
 * @property {string} checkId
 * @property {string} checkTitle
 * @property {string} fixLabel
 * @property {string} summary
 * @property {PillarId} [pillar]
 * @property {InputKey[]} affectedFields
 * @property {Partial<Inputs>} before
 * @property {Partial<Inputs>} after
 * @property {InputKey[]} [conflictFields]
 *
 * @typedef {'blueprint'|'explain'|'compare'|'checks'|'setup'} InspectorTab
 * @typedef {Object} Ui
 * @property {ComponentId | PillarId | null} selected
 * @property {InspectorTab} tab
 * @property {boolean} leftOpen
 * @property {boolean} rightOpen
 * @property {boolean} present
 * @property {'inputs'|'picture'|'details'} pane
 * @property {number | null} hop
 * @property {boolean} skipDone
 * @property {ExportId} exportId
 * @property {number} zoom
 * @property {AppliedFix[]} appliedFixes
 *
 * @typedef {Object} Model
 * @property {Evaluation} now
 * @property {Evaluation | null} baseline
 * @property {EvaluationDiff | null} diff
 * @property {{ canUndo: boolean, canRedo: boolean, undoLabel: string, redoLabel: string }} history
 * @property {boolean} isDefault
 * @property {ReadonlySet<InputKey>} userTouched
 * @property {InputKey[]} lastCoupled
 * @property {Ui} ui
 *
 * @typedef {Object} Actions
 * @property {(patch: Partial<Inputs>, options?: { label?: string, mergeKey?: string, flash?: boolean, couple?: boolean, appliedFrom?: { checkId: string, checkTitle: string } }) => void} change
 * @property {(id: string, force?: boolean) => void} revertFix
 * @property {(id: string) => void} dismissFix
 * @property {() => void} undo
 * @property {() => void} redo
 * @property {() => void} reset
 * @property {(patch: Partial<Ui>) => void} setUi
 * @property {(id: ComponentId | PillarId | null) => void} select
 * @property {(id: ComponentId | PillarId | null) => void} highlight
 * @property {(present?: boolean) => void} togglePresent
 * @property {() => void} toggleLeft
 * @property {() => void} toggleRight
 * @property {(zoom: number) => void} setZoom
 * @property {() => void} zoomFit
 * @property {() => void} zoomReset
 * @property {(group?: string, keys?: InputKey[]) => void} openInputs
 * @property {() => void} openCommands
 * @property {() => void} openImport               invoked by the top-bar "Check Config" button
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
 * @property {() => void} downloadDrawio
 * @property {() => void} downloadDendrite
 * @property {() => void} openDrawio
 * @property {() => void} openDendrite
 *
 * @typedef {{ el: HTMLElement, update: (model: Model) => void }} View
 */
export {};
