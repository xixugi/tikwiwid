# Tikwiwid Backend - Technical Decisions
**Tanggal Dibuat:** 9 Desember 2024  
**Last Updated:** 9 Desember 2024

---

## 📋 Decision Log Format

**Decision ID:** [ID]
**Date:** [YYYY-MM-DD]
**Status:** [Proposed | Approved | Implemented | Deprecated]
**Context:** [Problem statement]
**Decision:** [Chosen solution]
**Alternatives Considered:** [Other options]
**Consequences:** [Implications]
**Related Decisions:** [Links to other decisions]

---

## 🏗️ Architecture Decisions

### **Decision ID:** ARCH-001
**Date:** 2024-12-09
**Status:** Approved (Already Implemented)
**Context:** Need a backend framework for API server
**Decision:** Use **Fastify** instead of Express
**Alternatives Considered:**
1. Express.js - More common but slower
2. Koa.js - Modern but less middleware ecosystem
3. Nest.js - Too heavyweight for this project
**Consequences:**
- ✅ Better performance (2x faster than Express)
- ✅ Built-in validation & serialization
- ✅ Better TypeScript support
- ⚠️ Learning curve for team less familiar with Fastify
**Related Decisions:** None

---

### **Decision ID:** ARCH-002  
**Date:** 2024-12-09
**Status:** Approved (Already Implemented)
**Context:** Need database for persistent storage
**Decision:** Use **SQLite** with **Drizzle ORM**
**Alternatives Considered:**
1. PostgreSQL - More features but requires separate service
2. MongoDB - Document-based, not ideal for relational data
3. Prisma - More complex, heavier than Drizzle
**Consequences:**
- ✅ Zero setup - file-based database
- ✅ Good for single-user application
- ✅ Drizzle provides type-safety with less overhead
- ⚠️ Limited to single connection (sufficient for this use case)
**Related Decisions:** None

---

### **Decision ID:** ARCH-003
**Date:** 2024-12-09
**Status:** Approved (Already Implemented)
**Context:** Need real-time communication for dashboard & overlay
**Decision:** Use **native WebSocket (ws library)** instead of Socket.IO
**Alternatives Considered:**
1. Socket.IO - More features (rooms, namespaces) but heavier
2. SSE (Server-Sent Events) - Only server→client, not bidirectional
3. WebRTC - Overkill for this use case
**Consequences:**
- ✅ Lower latency
- ✅ Less overhead
- ✅ Simpler implementation
- ⚠️ Need to implement reconnection logic manually
**Related Decisions:** None

---

## 🔌 Connector Decisions

### **Decision ID:** CONN-001
**Date:** 2024-12-09
**Status:** Proposed
**Context:** Need to connect to TikTok LIVE for stream events
**Decision:** Use **`tiktok-live-connector`** library with adapter interface
**Alternatives Considered:**
1. Official TikTok API - Not available for LIVE events
2. Web scraping - Unreliable and against ToS
3. Different unofficial library - Less maintained
**Consequences:**
- ✅ Most popular unofficial library
- ✅ Active maintenance (check before implementation)
- ⚠️ Unofficial, could break anytime
- ⚠️ Need adapter interface for easy replacement
**Mitigation Strategy:**
- Wrap in `LiveSource` adapter interface
- Implement fallback mechanisms
- Monitor library updates regularly
**Related Decisions:** ARCH-001 (Fastify for error handling)

---

### **Decision ID:** CONN-002
**Date:** 2024-12-09
**Status:** Proposed
**Context:** Need to control OBS Studio
**Decision:** Use **`obs-websocket-js` v5** for OBS Studio 28+
**Alternatives Considered:**
1. obs-websocket v4 - Older, less features
2. OBS CLI - Limited functionality
3. Direct OBS API - Too low-level
**Consequences:**
- ✅ Official obs-websocket protocol
- ✅ TypeScript support
- ✅ Supports OBS Studio 28+ (current stable)
- ⚠️ Requires OBS with obs-websocket plugin installed
**Related Decisions:** None

---

## 🎯 Rule Engine Decisions

### **Decision ID:** RULE-001
**Date:** 2024-12-09
**Status:** Proposed
**Context:** Need rule evaluation system (if event → then action)
**Decision:** Implement **custom rule engine** with JSON-based condition evaluation
**Alternatives Considered:**
1. JSON Logic - Standard but complex for users
2. Custom DSL - Too much work, learning curve
3. Third-party rule engine (like Nools) - Heavy dependency
**Consequences:**
- ✅ Full control over features
- ✅ Can optimize for streaming use case
- ✅ Simpler UI for rule building
- ⚠️ Need to implement from scratch
**Design:**
```typescript
interface Rule {
  trigger: EventTypeFilter;
  conditions: Condition[]; // AND/OR logic
  actions: Action[];
  cooldown: number;
  priority: number;
}
```
**Related Decisions:** None

---

### **Decision ID:** RULE-002
**Date:** 2024-12-09
**Status:** Proposed
**Context:** Need action execution system
**Decision:** Implement **modular action system** with plugin architecture
**Alternatives Considered:**
1. Hardcoded actions - Not extensible
2. Script execution (JavaScript) - Security risk
**Consequences:**
- ✅ Easy to add new action types
- ✅ Type-safe action definitions
- ✅ Can disable unsafe actions
**Action Types Planned:**
1. OBS actions (scene change, source toggle, etc.)
2. Overlay commands (show alert, update widget)
3. Sound playback
4. TTS (Text-to-Speech)
5. HTTP webhook calls
**Related Decisions:** CONN-002 (OBS integration)

---

## 🗄️ Database Decisions

### **Decision ID:** DB-001
**Date:** 2024-12-09
**Status:** Proposed
**Context:** Need database migration system
**Decision:** Use **Drizzle Kit** for migrations
**Alternatives Considered:**
1. Manual SQL migrations - Error prone
2. Other migration tools (like Flyway) - Java-based, heavy
**Consequences:**
- ✅ Integrated with Drizzle ORM
- ✅ Type-safe migrations
- ✅ Can generate migrations from schema changes
**Related Decisions:** ARCH-002 (Drizzle ORM)

---

### **Decision ID:** DB-002
**Date:** 2024-12-09
**Status:** Proposed
**Context:** Need to store connection configurations securely
**Decision:** Encrypt sensitive fields (passwords, tokens) in `connections` table
**Alternatives Considered:**
1. Store plaintext - Security risk
2. External secret manager - Overkill for local app
**Consequences:**
- ✅ Basic security for local use
- ✅ Simple implementation with Node.js crypto
- ⚠️ Encryption key management needed
**Implementation:**
- Use AES-256-GCM for encryption
- Store encryption key in environment variable
- Fallback to file-based key with permissions
**Related Decisions:** None

---

## 🔐 Security Decisions

### **Decision ID:** SEC-001
**Date:** 2024-12-09
**Status:** Approved (Partially Implemented)
**Context:** Need WebSocket authentication for overlay
**Decision:** Use **token-based authentication** with timing-safe comparison
**Alternatives Considered:**
1. No authentication - Security risk
2. Password-based - Overkill for local overlay
3. JWT - Heavy for simple token check
**Consequences:**
- ✅ Already implemented in `WsHub.ts`
- ✅ Timing-safe equal prevents timing attacks
- ✅ Simple token regeneration
**Related Decisions:** ARCH-003 (WebSocket implementation)

---

### **Decision ID:** SEC-002
**Date:** 2024-12-09
**Status:** Proposed
**Context:** Need API rate limiting
**Decision:** Implement **sliding window rate limiting** per IP
**Alternatives Considered:**
1. Fixed window - Less accurate
2. Token bucket - More complex
**Consequences:**
- ✅ Prevents abuse
- ✅ Fair for legitimate users
- ⚠️ Need to store request counts
**Implementation:** Use Redis or in-memory store for distributed tracking
**Related Decisions:** None

---

## 🚀 Performance Decisions

### **Decision ID:** PERF-001
**Date:** 2024-12-09
**Status:** Proposed
**Context:** Need to handle burst of events from TikTok LIVE
**Decision:** Implement **event queue with priority system**
**Alternatives Considered:**
1. Process events synchronously - Could block
2. Simple FIFO queue - No priority handling
**Consequences:**
- ✅ Can handle event bursts
- ✅ Priority for important events (gifts, donations)
- ✅ Configurable queue limits
**Design:**
```typescript
interface EventQueue {
  enqueue(event: AppEvent, priority: number): void;
  process(handler: EventHandler): void;
}
```
**Related Decisions:** RULE-001 (Rule engine)

---

### **Decision ID:** PERF-002
**Date:** 2024-12-09
**Status:** Proposed
**Context:** Need efficient WebSocket broadcasting
**Decision:** Use **direct iteration** over connected sockets instead of rooms
**Alternatives Considered:**
1. Socket.IO rooms - More overhead
2. Redis Pub/Sub - Distributed but unnecessary for single instance
**Consequences:**
- ✅ Simple implementation
- ✅ Low latency
- ⚠️ O(n) complexity for broadcast (acceptable for < 100 connections)
**Related Decisions:** ARCH-003 (WebSocket)

---

## 📁 Folder Structure Decisions

### **Decision ID:** STRUCT-001
**Date:** 2024-12-09
**Status:** Proposed
**Context:** Need organized codebase structure
**Decision:** Adopt **feature-based folder structure** within `apps/server/src/`
**Structure:**
```
src/
├── connectors/          # External integrations
├── rules/              # Rule engine
├── actions/            # Action executors  
├── db/                 # Database layer (existing)
├── core/               # Core systems (existing)
├── routes/             # API routes
├── lib/                # Utilities
└── types/              # Type definitions
```
**Alternatives Considered:**
1. Layer-based (controllers, services, models) - Less cohesive
2. File-type based (all TS files together) - Hard to navigate
**Consequences:**
- ✅ Related code stays together
- ✅ Easy to find features
- ✅ Scales well with new features
**Related Decisions:** None

---

## 🔄 Update Log

### **9 Desember 2024:**
- Initial technical decisions document created
- Documented existing architecture decisions
- Proposed decisions for upcoming development

---

## 📝 Notes

### **Decision Making Process:**
1. Document problem context
2. List alternatives with pros/cons
3. Choose based on project constraints
4. Document consequences and mitigation

### **Review Process:**
- Major decisions reviewed before implementation
- Decisions can be revisited if new information emerges
- Deprecated decisions marked and alternatives suggested

### **Status Legend:**
- 🔴 **Proposed** - Under discussion
- 🟡 **Approved** - Ready for implementation
- 🟢 **Implemented** - In codebase
- ⚫ **Deprecated** - Replaced by new decision
