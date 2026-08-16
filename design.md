# Kijani Loop — Mobile Interface Design

## Product Intent

Kijani Loop is a compact, Android-first circular waste service for households and local collectors. The MVP prioritizes the two actions that must remain accessible on low-cost devices and in low-connectivity contexts: requesting a pickup and tracking the resulting reward. The experience uses short, plain-language labels with Swahili companion text and keeps each primary action within three taps.

## Portrait Layout Principles

The product is designed for a 9:16 portrait screen and one-handed use. Persistent navigation sits at the bottom, while the highest-value action is a large full-width button in the lower half of the Home screen. Tap targets are at least 44 points, cards use strong contrast, and status is conveyed by plain text plus a simple icon so the interface remains legible to people with varied literacy levels.

## Screen List

| Screen | Primary content and functionality | Key layout decisions |
| --- | --- | --- |
| Home | Greeting, active pickup status, reward balance, quick actions, local impact summary | Large request button above the bottom navigation; status card at top; four compact action tiles below. |
| Request Pickup | Waste type selector, estimated weight, preferred pickup window, location label, value/reward estimate, submit action | Single-column stepper in a bottom sheet; large selection chips and an always-visible estimate. |
| Pickup Detail | Request confirmation, assigned collector, ETA, collection progress, expected reward | Status timeline from Submitted to Collected, collector card, route preview, accessible contact action. |
| Marketplace | Current recycler buy prices and material demand | Filter chips above vertically stacked price cards; all prices identify their unit in a large type scale. |
| Rewards | Point balance, next incentive, activity history, reward redemption entry point | Hero balance panel, progress bar toward next reward, list of completed collection records. |
| Routes | Collector-oriented route queue and optimized stop order | Map-like route panel, route metrics, swipeable stops, clear Start route CTA. |
| Profile and Help | Language choice, phone/USSD fallback instructions, impact totals, notification preference | Grouped native settings list and a short USSD instruction card. |

## Core User Flows

| Flow | Steps |
| --- | --- |
| Request a household pickup | Home → Request pickup → choose material and weight → choose pickup window → review estimated value and points → Submit → Pickup Detail. |
| Track collection | Home active request card → Pickup Detail → inspect collector ETA and progress → collector marks collected → reward balance updates. |
| Check material prices | Marketplace → select material category → compare recycler price cards → tap a card to begin a sell enquiry. |
| View a collector route | Routes → review suggested stop order and route savings → Start route → mark a stop as complete. |
| Access low-connectivity help | Profile → USSD fallback → copy or remember the short request code and instructions. |

## Color Choices

| Token | Color | Purpose |
| --- | --- | --- |
| Leaf | `#176B4D` | Primary action, active states, environmental trust. |
| Lime | `#B7DE5E` | Reward progress and positive highlights. |
| Clay | `#E9A66B` | Organic-waste category and warm informative accents. |
| Sky | `#54A8C7` | Route and location cues. |
| Ink | `#13251F` | Primary text and iconography. |
| Mist | `#F4F7F3` | App background. |
| Paper | `#FFFFFF` | Raised cards and sheets. |
| Line | `#DCE5DD` | Subtle divisions and component borders. |

## MVP Data Vocabulary

The local MVP uses `WasteCategory`, `PickupRequest`, `CollectionStatus`, `RewardActivity`, `MarketOffer`, and `RouteStop` as shared concepts. All data remains device-local initially; live user accounts, M-Pesa payments, GPS tracking, external map services, and USSD gateway integration are represented as clearly-labelled future connection points rather than simulated transactions.

## Accessibility and Language

All key labels use English with compact Swahili assistance where useful (for example, “Request pickup / Omba uchukuzi”). The app must keep system feedback visible in text, avoid color-only status meaning, use clear sentence case, and expose high-contrast buttons against the Mist background.

## Collection Verification and Payout Extension

The pickup detail screen now becomes the audit record for the physical handoff. When an assigned collector taps **Complete collection**, the app opens a concise verification sheet. The collector takes a photo or selects one from the device library, records the measured kilograms from the scale, and reviews the recalculated KES value before submitting. The resulting photo, verified weight, value, actor, and time appear in the pickup timeline. The completion action remains disabled until both a proof photo and a positive measured weight are present.

The settlement ledger separates collection prompts from B2C disbursements. A verified collection may create an eligible payout for a citizen or recycler; the operator sees recipient, phone, amount, and a clear M-Pesa status. Server-held payout credentials are never displayed in the mobile interface. Administrators can only see a non-sensitive readiness state and the configured short code.

## Constrained Route Planning

The Routes screen gains an **Optimize route** action. It presents a compact planning summary above the ordered stops, including expected travel minutes, planned collection load, remaining carrying capacity, and deferred stops. A stop is included only when its estimated weight fits the collector’s capacity and its expected travel time fits the route budget. After a collector records a verified weight, the displayed capacity reserve is recalculated so the next stop can be reassessed.

| Extended screen | New content and functionality | Key layout decisions |
| --- | --- | --- |
| Pickup Detail | Proof thumbnail, verified kilograms, verified KES value, evidence event timeline, payout eligibility | Evidence card follows the status summary; collector completion action remains within thumb reach at the bottom. |
| Collection Verification | Camera/library source, image preview, verified-weight field, calculated value and review action | One-column sheet with photo first, a large numeric weight field second, and a single fixed primary action. |
| Settlements | Recipient role, payout direction, M-Pesa B2C status, receipt or review explanation | Ledger rows use plain-language state labels; payouts require an explicit review before initiation. |
| Routes | Optimize action, travel minutes, capacity reserve, ordered stops, deferred stop count | Route summary precedes the stop list; capacity warnings use Clay plus clear explanatory text. |

| Extended user flow | Steps |
| --- | --- |
| Verify a collection | Routes or Pickup Detail → Complete collection → take/select proof photo → enter scale weight → review value → submit verified record → pickup timeline and eligibility update. |
| Disburse verified value | Settlements → open eligible payout → confirm recipient and KES amount → send M-Pesa payout → observe initiated, confirmed, failed, or manual-review result. |
| Plan a constrained route | Routes → Optimize route → review ordered stops, capacity reserve, and travel time → start the route → verify each completed pickup to refresh available capacity. |
