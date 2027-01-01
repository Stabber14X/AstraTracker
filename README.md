# AstraTracker — Real-Time Orbital Mechanics & Space Domain Awareness Platform

[![AstraTracker CI & Container Build](https://github.com/Stabber14X/AstraTracker/actions/workflows/ci.yml/badge.svg)](https://github.com/Stabber14X/AstraTracker/actions/workflows/ci.yml)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Stabber14X/AstraTracker)

**AstraTracker** is a full-stack scientific Space Domain Awareness (SDA) observatory built with **Next.js 15 (App Router, TypeScript, Tailwind CSS)** on the frontend and **NestJS 11 (TypeScript, SGP4/SDP4, RabbitMQ AMQP, Socket.IO, SQLite WAL, Swagger OpenAPI)** on the backend.

It is engineered both as a **genuinely useful scientific tracking instrument** and a **complete showcase of production NestJS architecture**.

---

## Scientific Capabilities

1. **Real-Time NORAD SGP4 / SDP4 Orbital Propagation (`satellite.js` + Live CelesTrak TLEs)**
   - Ingests live Two-Line Element (TLE) orbital catalogs from **CelesTrak** (`stations`, `science`, `weather`, `gps-ops`, `starlink`, plus arbitrary live `CATNR` lookup by NORAD ID).
   - Computes real-time **Geodetic (Lat/Lon/Alt)**, **Earth-Centered Inertial (ECI X/Y/Z)** position & 3D velocity vectors, classical **Keplerian Elements** (inclination, eccentricity, RAAN, argument of perigee, semi-major axis, apogee/perigee, period, BSTAR drag), **horizon visibility footprint radius**, and cylindrical **Earth shadow illumination (`SUNLIT` / `PENUMBRA` / `ECLIPSED`)**.
   - Cross-validates live ISS propagation against the independent **WhereTheISSAt** telemetry API with real-time error residual ($\Delta\text{ km}$).
2. **2D Equirectangular Ground-Track Map & Interactive 3D Orbital Globe**
   - Live real-time **solar terminator day/night boundary** derived from astronomical Julian Date solar ephemeris.
   - Antimeridian-safe past & future orbital ground track curves, geodesic visibility footprint rings, and drag-to-rotate 3D orthographic globe view.
3. **Observer Topocentric Skyplot, RF Doppler Shift & Pass Prediction**
   - Real-time Azimuth, Elevation, Slant Range, Range Rate ($\dot{\rho}$), and classical **RF Doppler shift** ($\Delta f = -f_0 \dot{\rho}/c$) across VHF (`145.8 MHz`), UHF (`437.8 MHz`), and S-Band (`2200 MHz`).
   - 24-to-72 hour **AOS / TCA / LOS Pass Predictor** including optical twilight visibility detection.
   - Add and persist custom ground observer stations in SQLite, plus export live ephemerides as **CSV** or **NORAD TLE**.
4. **Space Situational Awareness (SSA) — 3D ECI Conjunction Screening**
   - Evaluates all pairwise orbital trajectories over a lookahead window in 3D ECI space to detect **Time of Closest Approach (TCA)**, minimum separation (km), and relative impact velocity (km/s), classifying risk (`NOMINAL`, `ADVISORY`, `WARNING`, `CRITICAL`) and emitting RabbitMQ alerts.
5. **NASA Open APIs Integration (NeoWs & DONKI)**
   - **NASA NeoWs**: Live Near-Earth Asteroid flybys enriched with spherical stony-body bulk mass ($\rho = 2600\text{ kg/m}^3$), **impact kinetic energy in Megatons of TNT**, and a composite Hazard Attention Index + interactive scatter chart.
   - **NASA DONKI**: Live Solar Flares (`FLR`), Coronal Mass Ejections (`CME`), and Geomagnetic Storms (`GST` / Kp index) converted into a **LEO Thermospheric Atmospheric Drag Advisory**.

---

## NestJS Architecture Showcase

Every core NestJS architectural pattern is integrated and observable live in the **NestJS & RabbitMQ** tab of the UI:

| Pattern | Implementation |
| --- | --- |
| **All Lifecycle Hooks** | `OnModuleInit`, `OnApplicationBootstrap`, `OnModuleDestroy`, `BeforeApplicationShutdown`, `OnApplicationShutdown` tracked live in `LifecycleRegistryService` |
| **Middleware** | `RequestContextMiddleware` (`X-Request-Id`, correlation tracking, pipeline stage recording) |
| **Guards** | Global `ThrottlerGuard` + `ApiKeyGuard` with `@Public()` decorator for read routes and `X-API-Key` enforcement on mutations/jobs |
| **Interceptors** | `TelemetryLoggingInterceptor` (pre/post handler metrics) + `ResponseEnvelopeInterceptor` (standardized scientific metadata envelope) |
| **Pipes & DTOs** | Global strict `ValidationPipe` (`class-validator` + `class-transformer`), custom `NoradIdPipe`, and `GeoCoordinatesPipe` |
| **Exception Filter** | Global `ScientificExceptionFilter` returning structured correlation-tagged error payloads |
| **All 3 DI Scopes** | `Scope.DEFAULT` (singletons), `Scope.REQUEST` (`RequestTelemetryContext`), and `Scope.TRANSIENT` (`TransientTraceTokenProvider`) — provable live in `/api/v1/diagnostics/overview` |
| **Dynamic Modules** | `BrokerModule.forRootAsync(...)` and `OrbitalModule.forRoot(...)` |
| **Event-Driven (`@OnEvent`)** | `EventEmitter2` decoupling scientific engines from RabbitMQ publishing & WebSocket broadcasting |
| **RabbitMQ AMQP** | Topic exchange (`astratracker.events`), Dead-Letter Exchange (`astratracker.dlx`), durable queues (`telemetry`, `alerts`, `jobs`), `@EventPattern`/`@MessagePattern` consumer controller, plus automatic resilient in-memory AMQP fallback when running locally without Docker |
| **Scheduled Tasks** | `@Interval` (2.5s SGP4 telemetry ticks) & `@Cron` (periodic SSA conjunction screening & 30m CelesTrak/NASA refresh) |
| **WebSockets** | Socket.IO `/telemetry` gateway with `OnGatewayInit`, `OnGatewayConnection`, `OnGatewayDisconnect` |
| **Persistence** | Native Node.js SQLite (`node:sqlite` in WAL mode) persisting TLE catalogs, ground stations, conjunction alerts, and AMQP audits |
| **OpenAPI Docs** | Interactive Swagger UI at `http://localhost:4000/api/docs` |

---

## Quick Start (Local Development — No Docker Required)

```bash
# 1. Install dependencies (root + backend + frontend)
npm install
npm run install:all

# 2. (Optional) Copy environment config
copy .env.example .env

# 3. Start both NestJS API (port 4000) and Next.js Frontend (port 3000)
npm run dev
```

- **Observatory Dashboard**: http://localhost:3000
- **NestJS REST API**: http://localhost:4000/api/v1/diagnostics/health
- **Swagger OpenAPI Docs**: http://localhost:4000/api/docs

### Running with Full RabbitMQ Container Stack (Docker Compose)

```bash
docker compose up --build
```
- **RabbitMQ Management UI**: http://localhost:15672 (`astra` / `astra_secret`)

### Running Tests & Production Builds

```bash
npm run test    # Jest unit + full NestJS E2E pipeline tests
npm run build   # Production NestJS + Next.js builds
```
