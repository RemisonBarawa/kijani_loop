# Kijani Loop — Navigation and Capability Roadmap

## Product Direction

Kijani Loop should evolve from a household-facing pickup MVP into a **role-aware circular-economy operating system**. The next release should preserve the simple citizen journey while creating purposeful workspaces for collectors, recyclers, county officers, and administrators. The guiding principle is that users see only the actions and data that help them complete their current job.

> **Navigation rule:** keep the citizen’s main actions within one thumb-friendly tab bar, then reveal specialist workspaces through account and role access rather than mixing every operational tool into the primary navigation.

## Target Navigation Architecture

| Navigation layer | Audience | Destinations | Purpose |
| --- | --- | --- | --- |
| **Primary tab bar** | Citizens and households | Home, Activity, Market, Rewards | Makes pickup requests, tracking, prices, and reward balance immediately available. |
| **Contextual detail routes** | Citizens and collectors | Pickup detail, request pickup, material listing, redemption detail | Keeps users focused on one request or transaction without adding permanent tabs. |
| **Account and access hub** | All roles | Preferences, USSD help, support, role switcher, linked workspaces | Provides a stable place to reach less-frequent actions and role-specific tools. |
| **Collector workspace** | Verified collectors | Route queue, active stop, proof of collection, earnings, availability | Supports a start-to-finish collection shift. |
| **Recycler workspace** | Verified recyclers | Demand board, price offers, inbound inventory, purchase orders | Lets recyclers publish demand and convert collected material into transactions. |
| **County and admin workspace** | County officers and platform staff | Coverage map, hotspots, service levels, compliance, user operations | Separates public-sector monitoring and operational governance from consumer flows. |

The current navigation update introduces the first part of this structure. **Activity** is now a clear home for request history and active tracking, while **Collector routes** and future **County insights** live behind the Account & Access hub instead of competing with everyday household actions.

## Delivery Sequence

| Phase | Primary objective | Core capabilities | Essential technical work | Completion signal |
| --- | --- | --- | --- | --- |
| **0. Operational foundation** | Make data, access, and events reliable. | Phone/email sign-in, role registration, household and collector profiles, consent, notification preferences, audit events. | PostgreSQL/PostGIS schema, JWT or managed session auth, role-based access control, offline queue and sync conflict policy. | A user can sign in, change role-appropriate profile data, and recover their history on a second device. |
| **1. Verified pickup operations** | Run a real collection pilot safely. | Address capture, pickup scheduling, collector assignment, status timeline, collector availability, proof photo, verified weight, cancellation and support flows. | Maps and geocoding provider, object storage, push/SMS notifications, dispatch rules, human-override console. | A request is assigned, collected, verified, and visible in an audit trail without manual spreadsheet tracking. |
| **2. Marketplace and rewards** | Turn recovered materials into economic value. | Recycler onboarding, live buy prices, material listings, matching, offer acceptance, settlement ledger, reward catalogue and redemption rules. | Price and inventory ledger, mobile-money integration adapter, transaction state machine, reconciliation and dispute workflow. | A verified collection creates a traceable material record, user reward, and recycler supply opportunity. |
| **3. Logistics intelligence** | Improve service coverage and collector efficiency. | Batch route planning, live driver location with explicit consent, stop sequencing, capacity alerts, missed-pickup recovery, waste-volume forecasting. | GIS engine, route-optimization service, asynchronous jobs, telemetry retention policy, operational alerting. | Dispatchers can compare planned versus completed routes and reliably intervene when a stop is at risk. |
| **4. Environmental and county intelligence** | Support oversight, compliance, and programme investment. | Service coverage dashboard, waste hotspot reporting, illegal-dumping case workflow, diversion metrics, county exports, recycler compliance records. | Aggregated analytics store, map tiles, anonymization rules, report scheduler, data-sharing agreements. | County officers can view trustworthy, privacy-aware performance metrics without access to household-level operational data by default. |
| **5. Ecosystem scale** | Extend the platform without losing operational control. | USSD/SMS production gateway, multilingual content management, smart-bin/IoT ingestion, carbon methodology support, partner APIs, fraud controls. | API gateway, webhook verification, device registry, feature flags, monitoring, incident management, partner sandbox. | New partners can integrate through documented interfaces while core pickup and settlement flows remain stable. |

## Complex Features That Need Deliberate Design

| Feature area | Why it is complex | Recommended approach |
| --- | --- | --- |
| **Role-based access** | A citizen, collector, recycler, county officer, and administrator need different data scopes and actions. | Model permissions by capability, not merely by UI role. Test every API and screen against role and organization boundaries. |
| **Location and mapping** | Addresses may be informal, GPS may be inaccurate, and continuous tracking affects privacy and battery life. | Start with captured pickup pins and neighborhood labels; require explicit collector consent for live tracking; retain location history only for a documented period. |
| **Dispatch and route optimization** | The optimal route depends on time windows, collector capacity, material type, road conditions, and last-minute cancellations. | Begin with transparent rule-based matching plus dispatcher override; add optimization only after collecting reliable operational history. |
| **Payments and rewards** | Material weight, dynamic price, mobile money, fraud, refunds, and incentives must reconcile correctly. | Maintain an immutable transaction ledger and separate “estimated,” “verified,” “payable,” and “settled” states. |
| **Marketplace matching** | Supply quality and recycler demand change rapidly and are not a simple fixed-price catalogue. | Use time-bound offers, quality grades, clear minimum quantities, and a dispute path before automated matching. |
| **Environmental analytics** | Hotspot maps and diversion claims can influence public policy, so poor data quality is risky. | Separate raw operational events from validated aggregate reporting; show confidence and data coverage with every public-sector metric. |
| **USSD and low connectivity** | Requests must work on basic phones and during intermittent data coverage. | Define one concise transaction grammar shared by the app, SMS, and USSD; queue mobile updates locally and make status conflicts visible. |

## Recommended Data Domains

The current local models should be expanded gradually, using a shared vocabulary across every workspace.

| Domain | Key entities | Notes |
| --- | --- | --- |
| Identity and access | User, RoleAssignment, Organization, ConsentRecord, DeviceSession | Supports multi-role users and county/recycler organizational boundaries. |
| Collection operations | Address, PickupRequest, Assignment, CollectionProof, WeightRecord, ExceptionCase | Keep request status and collector evidence as separate, auditable entities. |
| Circular marketplace | MaterialGrade, RecyclerOffer, MaterialLot, PurchaseOrder, Settlement, Dispute | Avoid representing all material as a single “waste type”; grade and quality affect price. |
| Rewards and payments | RewardLedgerEntry, RewardCampaign, Redemption, PaymentIntent, Payout | Use a ledger rather than a mutable balance for reconciliation. |
| Logistics and intelligence | RoutePlan, RouteStop, LocationPing, ServiceArea, HotspotSignal, Forecast | Apply retention and aggregation rules before analytics consumption. |
| Governance | AuditEvent, ComplianceRecord, ReportDefinition, DataExport | Gives administrators and county teams traceability without exposing unnecessary personal data. |

## Immediate Next Build Increment

The highest-value next increment is **Phase 0 plus the first slice of Phase 1**. It should add authentication, role selection, stored profiles, structured pickup addresses, server-backed pickup records, and collector assignment status. This creates the trustworthy operational record required before integrating payments, pricing automation, live tracking, or predictive analytics.

After that increment is stable, the next sprint should implement collector proof of collection and verified weight. Only then should rewards, M-Pesa settlement, and recycler matching be switched from demonstration states to real economic transactions.
