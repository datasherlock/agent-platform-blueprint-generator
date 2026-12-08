// @ts-check
/**
 * @typedef {'adk'|'langgraph'|'langchain'|'llamaindex'|'ag2'|'custom'} Framework
 * @typedef {'runtime'|'cloudrun'|'gke'|'other'} Host
 * @typedef {'trying'|'production'} Env
 * @typedef {'app'|'ge'|'agents'|'jobs'} Callers
 * @typedef {'public'|'internal'|'personal'|'regulated'} Sensitivity
 * @typedef {'identity'|'gatewayIn'|'gatewayOut'|'registry'|'access'|'armor'|'governance'|'auth'|'telemetry'} PartId
 * @typedef {'gatewayIn'|'gatewayOut'|'armor'|'governance'} HavePart
 * @typedef {'auto'|'on'|'off'} Override
 *
 * @typedef {Object} Inputs
 * @property {Framework} framework
 * @property {Host} host
 * @property {string} region            one of fields.REGIONS
 * @property {Env} env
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
 * @property {boolean} allowPreview
 * @property {boolean} vpcsc
 * @property {boolean} cmek
 * @property {boolean} hipaa
 * @property {string} project
 * @property {string} agent
 * @property {Override} ov_identity
 * @property {Override} ov_gatewayIn
 * @property {Override} ov_gatewayOut
 * @property {Override} ov_registry
 * @property {Override} ov_armor
 * @property {Override} ov_governance
 * @property {Override} ov_auth
 * @property {Override} ov_telemetry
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
 * @property {SourceId[]} disagrees      the other side, where two pages disagree (5.1); usually empty
 *
 * @typedef {Object} Decision
 * @property {PartId} part
 * @property {Status} auto               what the tool decides with this part's override on 'auto'
 * @property {Status} status             after the override
 * @property {boolean} included          in the plan
 * @property {Override} override         always 'auto' for access
 * @property {Basis} basis
 * @property {string} rule               rule id from SPEC section 5, e.g. 'W-OUT-1', 'D-GW-ID', 'F-REG-1'
 * @property {string} why                one or two plain sentences with live values
 * @property {SourceId[]} sources        never empty
 * @property {Availability} availability
 * @property {InputKey[]} decidedBy      inputs shown under "Change it here"
 * @property {PartId[]} needs            parts this one requires
 * @property {PartId[]} neededBy         included parts that require this one
 * @property {boolean} have              ticked "already set up" (HavePart only)
 *
 * @typedef {'model'|'mcp'|'agent'|'api'|'google'|'platform'|'blocked'} DestKind
 * @typedef {'caller'|'agent'|'identity'|'auth'|'gatewayIn'|'armorIn'|'gatewayOut'|'access'|'registry'|'armorOut'|'governance'|'telemetry'
 *   |'dest:model'|'dest:mcp'|'dest:agent'|'dest:api'|'dest:google'|'dest:platform'|'dest:blocked'} NodeId
 * @typedef {'sign-in'|'in-door'|'in-screen'|'run'|'model-ask'|'gov-check'|'as-itself'|'credential'|'out-check'|'out-screen'|'answer'|'reply-screen'|'record'} HopId
 * @typedef {Object} Hop
 * @property {HopId} id
 * @property {NodeId[]} nodes            nodes to emphasise, in order; only nodes drawn in this plan
 * @property {PartId | null} part        the part that acts on this hop, if any
 * @property {boolean} active            false: that part is not in the plan (or cannot read this traffic)
 * @property {string} title              at most 4 words
 * @property {string} text               one sentence, already chosen for active or not
 * @property {SourceId[]} sources        may be empty only for hop 'sign-in' when callers is not 'app'
 *
 * @typedef {'yes'|'partly'|'no'|'na'} Mark
 * @typedef {{ mark: Mark, text: string, sources: SourceId[] }} Cover
 * @typedef {Object} Destination
 * @property {DestKind} kind
 * @property {number} count              1 for model, google, platform, blocked
 * @property {string} label
 * @property {{ allowed: Cover, screened: Cover, judged: Cover }} covers
 * @property {SourceId[]} sources
 *
 * @typedef {Object} Plan
 * @property {Inputs} inputs
 * @property {Record<PartId, Decision>} decisions
 * @property {{ in: boolean, mcp: boolean, a2a: boolean, model: boolean, any: boolean }} screenable
 * @property {{ in: boolean, out: boolean }} armorOn
 * @property {{ needed: boolean, why: string, sources: SourceId[] }} network
 * @property {boolean} watchOnly
 * @property {Hop[]} flow                in request order
 * @property {Destination[]} destinations
 * @property {number} destinationCount   tool servers + agents + APIs + outside model
 * @property {{ needed: number, optional: number, notNeeded: number, unavailable: number, preview: number, fixed: number }} counts
 *
 * @typedef {'apis'|'roles'|'network'|'armor-template'|'gateway-out'|'gateway-in'|'armor-attach'|'auth-provider'|'agent-roles'|'telemetry'|'deploy'|'register'|'auth-binding'|'access-policy'|'grant-data'|'governance-engine'|'governance-policy'|'publish-ge'|'verify'|'enforce'} StepId
 * @typedef {Object} Command
 * @property {'gcloud'|'file'|'python'|'rest'|'none'} tool
 * @property {string} [file]             for 'file': the name of the file the here-document writes
 * @property {string} code               placeholders already substituted; for 'none', the sentence to print
 * @property {SourceId[]} sources        the facts the template is built from; never empty
 * @property {string} url                the documentation page for this command
 * @typedef {Object} Step
 * @property {StepId} id
 * @property {PartId[]} parts            parts this step serves; empty for apis, roles, deploy, verify
 * @property {string} title
 * @property {string} why
 * @property {'project'|'agent'} scope
 * @property {StepId[]} after            only ids present in this plan
 * @property {boolean} done
 * @property {boolean} fixedAtCreate
 * @property {Command[]} commands        never empty
 * @property {string[]} terraform        Terraform resource names the documentation gives for this step; may be empty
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
 * @property {{ label: string, patch: Partial<Inputs> }[]} fixes   first is the main fix; may be empty
 *
 * @typedef {Object} Evaluation
 * @property {Inputs} inputs
 * @property {Plan} plan
 * @property {Step[]} steps
 * @property {Check[]} checks            sorted error, warn, info
 *
 * @typedef {'framework'|'host'|'callers'|'destinations'|'sensitivity'|'actions'} BlankId
 * @typedef {{ text: string, blank?: BlankId }} SentencePart
 * @typedef {{ title: string, detail: string, parts: PartId[], inputs: InputKey[], sources: SourceId[] }} DerivationStep
 * @typedef {{ text: string, tab?: InspectorTab, level?: Level }} StatusSegment
 * @typedef {{ id: 'script'|'deploy'|'checklist', label: string, language: 'bash'|'python'|'markdown', code: string }} Export
 * @typedef {{ found: { part: PartId, line: string }[], findings: Check[], unread: string[] }} ImportResult
 * @typedef {{ key: InputKey, code: string, type: 'choice'|'integer'|'boolean'|'text'|'parts', label: string, help: string, group: string, choices?: { value: string, label: string }[], min?: number, max?: number, pattern?: string, sources: SourceId[] }} Field
 *
 * @typedef {'plan'|'explain'|'checks'|'setup'} InspectorTab
 * @typedef {Object} Ui
 * @property {NodeId | null} selected    the node being explained
 * @property {InspectorTab} tab
 * @property {'closed'|'open'|'docked'} inputs
 * @property {'picture'|'details'|'inputs'} pane   small screens
 * @property {number | null} hop         index into plan.flow while following a request, else null
 * @property {boolean} skipDone          commands dialog: leave out steps already set up
 * @property {Export['id']} exportId
 *
 * @typedef {Object} Model
 * @property {Evaluation} now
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
 * @property {(node: NodeId | null) => void} select         explain a node (switches to the Explain tab); null clears
 * @property {(node: NodeId | null) => void} highlight      light up without selecting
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
 *
 * @typedef {{ el: HTMLElement, update: (model: Model) => void }} View
 */
export {};
