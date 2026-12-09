# Tikwiwid - Backend Development Plan
**Tanggal Dibuat:** 9 Desember 2024  
**Versi:** 1.0  
**Status:** Planning Phase

---

## 1. Overview Backend Tikwiwid

Backend Tikwiwid bertugas sebagai **central nervous system** dari stream toolkit, menangani:
- Event processing dari berbagai sources (TikTok, donasi, dll)
- Rule engine execution
- Realtime communication via WebSocket
- Data persistence
- External integrations (OBS, TTS, dll)

**Tech Stack:** Node.js + Fastify + TypeScript + SQLite + Drizzle ORM + WebSocket

---

## 2. Current State Analysis (9 Des 2024)

### ✅ **Sudah Implementasi:**
1. **Fastify Server** - port 3000
2. **Event Bus System** - pub/sub dengan TypeScript typing
3. **WebSocket Hub** - channel-based dengan authentication
4. **Database Layer** - SQLite + Drizzle ORM
5. **Basic API Endpoints:**
   - `GET /health`
   - `GET /api/events` (history)
   - `POST /api/events/publish`
6. **Shared Types** - Zod schema validation

### 📊 **Metrics Current Codebase:**
- Total files: 9
- Total lines: ~340
- Test coverage: 2 test files (event-bus & db)

---

## 3. Phase Development Plan

### **PHASE 1: Core Infrastructure Enhancement** *(Target: 9-11 Des 2024)*
#### **Status:** NOT STARTED
#### **Tujuan:** Strengthen foundation sebelum tambah kompleksitas

**Tasks:**
1. [ ] Enhanced error handling & logging system
2. [ ] Configuration management (env validation)
3. [ ] Database migration setup (Drizzle Kit)
4. [ ] Health monitoring endpoints
5. [ ] Rate limiting & security middleware

**Dependencies:** None

### **PHASE 2: Connectors Implementation** *(Target: 12-15 Des 2024)*
#### **Status:** NOT STARTED  
#### **Tujuan:** Connect to external data sources

**2.1 TikTok LIVE Connector:**
- [ ] Research `tiktok-live-connector` library
- [ ] Create adapter interface `LiveSource`
- [ ] Implement event normalization
- [ ] Auto-reconnect dengan exponential backoff
- [ ] Status monitoring & error handling

**2.2 OBS Websocket Connector:**
- [ ] Implement `obs-websocket-js` v5
- [ ] Scene/source listing API
- [ ] Connection status management
- [ ] Action command interface

**2.3 Donation Adapters:**
- [ ] Research Saweria webhook API
- [ ] Generic webhook adapter
- [ ] Event normalization untuk donations
- [ ] Test dengan simulator

**Dependencies:** Phase 1 completion

### **PHASE 3: Rule Engine Development** *(Target: 16-19 Des 2024)*
#### **Status:** NOT STARTED
#### **Tujuan:** Implement trigger → action system

**3.1 Core Engine:**
- [ ] Rule data model & database schema
- [ ] Rule evaluator (conditions checking)
- [ ] Action dispatcher
- [ ] Cooldown & priority system

**3.2 Action Types:**
- [ ] OBS actions (scene change, source toggle, text update)
- [ ] Overlay commands (show alert, update widget)
- [ ] Sound/TTS playback
- [ ] HTTP webhook calls

**3.3 Rule Builder API:**
- [ ] CRUD endpoints untuk rules
- [ ] Rule testing endpoint
- [ ] Import/export functionality

**Dependencies:** Phase 2 completion (need connectors for actions)

### **PHASE 4: Extended Database & APIs** *(Target: 20-23 Des 2024)*
#### **Status:** NOT STARTED
#### **Tujuan:** Complete data model & management APIs

**4.1 Database Schema:**
- [ ] `connections` table
- [ ] `rules` table
- [ ] `widgets` table
- [ ] `sounds` table
- [ ] `stats_session` table
- [ ] `goals` table

**4.2 Management APIs:**
- [ ] Connections CRUD
- [ ] Widgets CRUD
- [ ] Soundboard management
- [ ] Statistics endpoints
- [ ] Goals tracking

**Dependencies:** Phase 3 completion

### **PHASE 5: Performance & Scaling** *(Target: 24-27 Des 2024)*
#### **Status:** NOT STARTED
#### **Tujuan:** Optimize for production use

**5.1 Performance:**
- [ ] Event queue system (FIFO + priority)
- [ ] WebSocket connection pooling
- [ ] Database query optimization
- [ ] Memory leak prevention

**5.2 Monitoring:**
- [ ] Performance metrics endpoint
- [ ] Connection statistics
- [ ] Error tracking & reporting

**5.3 Documentation:**
- [ ] API documentation (OpenAPI/Swagger)
- [ ] Deployment guide
- [ ] Troubleshooting guide

**Dependencies:** Phase 4 completion

---

## 4. Technical Architecture Details

### **4.1 Event Processing Flow**
```
External Source → Connector → Normalizer → Event Bus → Rule Engine → Action Executors
      ↑                              ↓                   ↓               ↓
    Raw Event                   WebSocket Hub        Database        External Systems
      ↓                              ↓                   ↓               ↓
  (TikTok, OBS,            Dashboard & Overlay       Event Log      OBS, Overlay,
   Donations, etc.)                                   Storage        Sound, HTTP
```

### **4.2 Database Schema Design**
```sql
-- connections table
CREATE TABLE connections (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL, -- 'tiktok', 'obs', 'donation_saweria', etc.
  name TEXT NOT NULL,
  config TEXT NOT NULL, -- JSON config
  enabled BOOLEAN DEFAULT TRUE,
  last_status TEXT, -- 'connected', 'disconnected', 'error'
  last_checked INTEGER
);

-- rules table  
CREATE TABLE rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  enabled BOOLEAN DEFAULT TRUE,
  trigger TEXT NOT NULL, -- JSON trigger definition
  conditions TEXT NOT NULL, -- JSON conditions
  actions TEXT NOT NULL, -- JSON actions array
  cooldown_ms INTEGER DEFAULT 0,
  priority INTEGER DEFAULT 0,
  exec_count INTEGER DEFAULT 0,
  last_executed INTEGER
);

-- widgets table
CREATE TABLE widgets (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL, -- 'alert', 'chat', 'goal', 'leaderboard'
  name TEXT NOT NULL,
  config TEXT NOT NULL, -- JSON configuration
  token TEXT UNIQUE NOT NULL, -- access token for overlay
  created_at INTEGER NOT NULL
);
```

### **4.3 API Endpoints Plan**

**Connections API:**
- `GET /api/connections` - List all connections
- `POST /api/connections` - Create new connection
- `GET /api/connections/:id` - Get connection details
- `PUT /api/connections/:id` - Update connection
- `DELETE /api/connections/:id` - Delete connection
- `POST /api/connections/:id/test` - Test connection

**Rules API:**
- `GET /api/rules` - List rules with pagination
- `POST /api/rules` - Create rule
- `POST /api/rules/test` - Test rule without saving
- `PUT /api/rules/:id` - Update rule
- `DELETE /api/rules/:id` - Delete rule
- `POST /api/rules/:id/trigger` - Manually trigger rule

**Widgets API:**
- `GET /api/widgets` - List widgets
- `POST /api/widgets` - Create widget
- `GET /api/widgets/:id` - Get widget config
- `PUT /api/widgets/:id` - Update widget
- `DELETE /api/widgets/:id` - Delete widget
- `POST /api/widgets/:id/regenerate-token` - Regenerate access token

**Statistics API:**
- `GET /api/stats/session` - Current session stats
- `GET /api/stats/history` - Historical stats
- `GET /api/stats/connections` - Connection statistics

---

## 5. Risk Assessment & Mitigation

### **High Risk:**
1. **TikTok Connector Stability**
   - **Risk:** `tiktok-live-connector` library unofficial, bisa break anytime
   - **Mitigation:** 
     - Wrap dengan adapter interface
     - Fallback mechanism
     - Regular library updates monitoring

2. **Real-time Performance**
   - **Risk:** Event processing delay > 100ms
   - **Mitigation:**
     - Queue system dengan priority
     - Async non-blocking operations
     - Performance monitoring

### **Medium Risk:**
1. **OBS Version Compatibility**
   - **Risk:** obs-websocket v4 vs v5 differences
   - **Mitigation:** Version detection & adapter pattern

2. **Database Schema Changes**
   - **Risk:** Breaking changes during development
   - **Mitigation:** Drizzle migrations, backup strategy

### **Low Risk:**
1. **WebSocket Connection Limits**
   - **Risk:** Too many concurrent connections
   - **Mitigation:** Connection pooling, rate limiting

---

## 6. Testing Strategy

### **Unit Tests:**
- [ ] Connector interfaces
- [ ] Rule evaluator logic
- [ ] Event normalization
- [ ] Database operations

### **Integration Tests:**
- [ ] API endpoints
- [ ] WebSocket communication
- [ ] Rule execution flow

### **E2E Tests:**
- [ ] Full event processing pipeline
- [ ] OBS integration
- [ ] TikTok simulator

### **Performance Tests:**
- [ ] Event throughput
- [ ] WebSocket latency
- [ ] Memory usage under load

---

## 7. Deployment Considerations

### **Development:**
- Local SQLite database
- Auto-reload dengan bun --watch
- Environment: `.env` file

### **Production:**
- Database backup strategy
- Process monitoring (PM2/systemd)
- Log rotation
- Security hardening (CORS, rate limits)

### **Scaling:**
- Single instance cukup untuk 1 streamer
- Jika perlu multi-streamer: database migration ke PostgreSQL
- Horizontal scaling: Redis untuk shared state

---

## 8. Success Metrics

### **Technical Metrics:**
- [ ] Event processing < 50ms p95
- [ ] WebSocket latency < 20ms
- [ ] Memory usage < 200MB
- [ ] Uptime > 99.5%

### **Feature Metrics:**
- [ ] Support 5+ event sources
- [ ] 10+ action types
- [ ] Rule execution success rate > 99%
- [ ] API response time < 100ms

### **Quality Metrics:**
- [ ] Test coverage > 80%
- [ ] Zero critical bugs in production
- [ ] Documentation completeness

---

## 9. Team & Responsibilities

**Backend Lead:** [Your Name]  
**Primary Focus:** Architecture, core systems, connectors  
**Secondary Support:** Frontend integration, testing

**Communication:**
- Daily progress updates in plans/PROGRESS.md
- Weekly architecture review
- API changes communicated to frontend team

---

## 10. Timeline Summary

| Phase | Dates | Key Deliverables | Status |
|-------|-------|------------------|--------|
| Phase 1 | 9-11 Des | Enhanced infrastructure | NOT STARTED |
| Phase 2 | 12-15 Des | Connectors (TikTok, OBS, Donations) | NOT STARTED |
| Phase 3 | 16-19 Des | Rule Engine & Actions | NOT STARTED |
| Phase 4 | 20-23 Des | Extended DB & APIs | NOT STARTED |
| Phase 5 | 24-27 Des | Performance & Docs | NOT STARTED |

**Total Estimated Time:** ~18 days development time

---

## 11. Notes & Decisions

### **Key Decisions:**
1. **SQLite over PostgreSQL** - karena single-user application
2. **Fastify over Express** - better performance, built-in validation
3. **Drizzle ORM** - TypeScript-first, simpler than Prisma
4. **Native WebSocket** over Socket.IO - lower latency, less overhead

### **Open Questions:**
1. TikTok gift streak handling strategy?
2. OBS scene transition animation support?
3. Soundboard file format support limits?

### **Assumptions:**
1. Single streamer usage
2. Local network deployment (localhost)
3. OBS Studio 28+ with obs-websocket v5

---

*Dokumen ini akan diupdate secara berkala dengan progress dan perubahan plan.*
*Last Updated: 9 Desember 2024*
