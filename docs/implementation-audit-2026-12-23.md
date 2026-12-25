# Tikwiwid Implementation Audit and Matrix

This matrix records the observed repository state for the 1266-line full functional specification. It distinguishes implemented product surfaces, partial implementations, and integrations that require external credentials/services.

| Module | Existing functionality | Missing/partial | Required frontend | Required backend/database | Dependencies | Acceptance criteria |
|---|---|---|---|---|---|---|
| Studio | Frontend workspace shell, scene/source selection, preview, mixer/status UI | No OBS-backed real preview/status; limited source transforms | Full OBS status and real preview | OBS scene/source/stat APIs | OBS WebSocket | Real scene/source/status reflected; no fake live state |
| Scenes | Frontend CRUD-ish page and Studio scene selection | Persistence, reorder, duplicate/import/export, OBS sync | Complete scene manager | Scene/source persistence, OBS sync | Database, OBS | Scene CRUD and activation persist/reproduce |
| Sources | Frontend source list/editor | Persistence/transforms and browser capture limits | Complete source inspector | Source asset/settings API | OBS/browser permissions | Sources persist and OBS/browser limitations are explicit |
| Widget Library | Functional asset list/search/grid/list and browser preview | Instances/presets/import/export/add-to-scene | Editor integration | Widget instance/preset models/routes | Database, overlay token | Widget CRUD/preset/URL persist |
| Alert Box | Config/preview and rules alert action | Independent alert types, full queue lifecycle | Alert queue controls | Alert config/queue/activity | Event engine | Alerts validate, queue, play, recover |
| Overlay Editor | Local canvas mock/editor | Draft/publish, real layers/transforms/history | Full editor | Overlay projects/layers/tokens | Database | Draft/publish and browser-source output |
| Animation Studio | Local timeline mock | Engine/keyframes/tracks/presets | Timeline/keyframe UI | Animation models/routes | Animation engine | Keyframes produce real output |
| Audio Mixer | Frontend mixer; OBS controls partly exist | Actual Web Audio meters/routing/OBS mixer sync | Channel meters/controls | Audio state APIs/OBS | OBS/Web Audio | Meters from real signals; no random values |
| Stream Chat | Frontend local chat | Platform real chat/moderation/history | Live/search/filter UI | Platform adapters/API | Platform credentials | Only authenticated platform messages appear |
| Event Activity | Frontend sample table | Persistent central feed/detail/replay/export | Feed/detail | Event log/activity API | Central event engine | Supported replay, dedupe, test isolation |
| Media Library | Placeholder/media page; backend uploads absent | Upload/DAM/metadata/references/storage | Complete DAM | Upload validation/storage/metadata | Storage, MIME tooling | Assets validate and references prevent deletion |
| Analytics | Sample frontend metrics/chart | Persisted metrics/export/accuracy | Analytics views | Aggregation APIs | Event/session persistence | Spec-defined metrics, unavailable not zero |
| Settings | Session UI now fetches/saves server settings | Categories/import/export/security/layout | Full settings categories | Persisted typed settings | Database | Restart persistence |
| Koneksi | Existing connection UI/backend | Full Twitch/YouTube/provider flows | Status/diagnostics | Secure credentials/adapters | Provider APIs/credentials | Explicit prerequisites and actual states |
| Aturan | Existing rule editor/engine | End-to-end actions/logging/loop prevention | Rule builder/logs | Rule engine/actions | Central event engine | Rules execute actual actions |
| Soundboard | Local collection UI | Real audio pads/assets/playback/mixer integration | Pads/waveforms/shortcuts | Assets/playback state | Media storage/Web Audio | Actual audio and controls |
| Simulator | Existing simulator | Sequences/burst/error/pipeline/test isolation | Test console | Test event route/logging | Central event engine | Test events excluded from production |

## Central event and settings phase

The repository already has a typed Event Bus and SQLite settings. Phase 1 work in this pass:

- The Event Bus suppresses duplicate event IDs.
- Application settings have a server API and the Settings page loads/saves them.
- Database foundation tables exist for the planned modules.
- A full central event envelope/activity/analytics pipeline is not yet implemented.

## Known non-goals for this pass

- Provider integrations that require credentials/accounts/API authorization.
- Native desktop capture and game capture inside browser code.
- Arbitrary full editor/media engine implementation without a separate media/session architecture.
- Claims of successful OBS/TikTok/donation connections without live validation.
