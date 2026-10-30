---
title: "UI/UX Design Document"
subtitle: "Student Tutoring and Networking Platform (Phase 1 / MVP)"
---

# 1. Design Vision

**Positioning:** The most trusted and effortless way for students to learn from each other and trade course materials.

**Design promise:** *Find the right student tutor for your exact course in under a minute, and book with confidence.*

Most peer-tutoring and classifieds products feel like bulletin boards: cluttered, anonymous, and risky. We stand out by being **course-first, trust-first, and effortless on a phone**.

## 1.1 What Makes This Product Stand Out

| Differentiator | What users see | Why it works |
|---|---|---|
| **Course-first search** | A hero search that starts with "University + Course", not a generic keyword box | Matches how students actually think ("I need help with Calculus II at my university") |
| **Trust everywhere** | University badge, rating with review count, response time, completed classes, "Money-back protected" label | Strangers become credible; reduces booking anxiety |
| **Escrow made visible** | A calm reassurance line and a payment timeline: Paid, Held safely, Released after class | Turns a hidden mechanism into a reason to book on-platform |
| **Tutor and book cross-links** | On a tutor page: "Need the textbook for this course?" On a book page: "Need a tutor for this course?" | Connects the two features through the one thing they share: the course |
| **Booking in three taps** | Slide-up booking sheet with prefilled course, price, and time suggestions | Fewer steps, higher conversion |
| **Guest-friendly, login-light** | Browse everything freely; auth appears as a sheet at the moment of action and returns the user to where they were | Removes the walls that make people leave |
| **Visible progress for tutors** | Ad quality meter and profile completeness ring | Motivates better listings and more supply |
| **Delight at the right moments** | A satisfying confirmation after booking and a one-tap rating prompt after class | Peak-end rule: people remember the last step |

# 2. Users and Their Jobs

| Persona | Primary job | Emotional need | Design response |
|---|---|---|---|
| **Learner (Sara, 20)** | Find a trustworthy tutor for one course before an exam | Reassurance and speed | Instant results, visible ratings, safe payment |
| **Tutor (Omid, 23)** | Earn money from a strong subject without hassle | Feeling professional and fairly paid | Easy ad creation, clear earnings, fair reputation |
| **Book seller / buyer (Mina, 21)** | Sell last term's book, or find a cheap copy | Simplicity and trust | Photo-first listing, condition chips, safe checkout |
| **Guest** | Explore before committing | Low friction | Everything readable without an account |
| **Admin** | Keep the marketplace clean | Control and clarity | Queue-based moderation tools |

# 3. UX Principles Applied

| Principle | How we apply it |
|---|---|
| **Hick's Law** (fewer choices, faster decisions) | Search results show 4 key facts per card; filters hide behind one button; booking asks only for time and hours |
| **Fitts's Law** | Primary actions are large, placed in the thumb zone at the bottom of the screen |
| **Jakob's Law** | Familiar patterns: bottom tab bar, star ratings, card lists, standard checkout |
| **Miller's Law** | Chunk forms into short steps of 3 to 5 fields; ad creation is a 4-step flow |
| **Progressive disclosure** | Show essentials first; extra details expand on demand |
| **Aesthetic-usability effect** | Clean, warm visual style increases perceived trustworthiness |
| **Von Restorff (isolation) effect** | One accent action per screen (Request Class, Pay, Buy) |
| **Peak-end rule** | Invest in the booking confirmation and post-class rating moments |
| **Zeigarnik effect** | Progress rings for profile and ad completeness encourage completion |
| **Doherty threshold** | Skeleton screens and optimistic updates keep response under 400 ms perceived |
| **Postel's Law** | Search tolerates typos, spacing, and different spellings; forms accept flexible input |
| **Recognition over recall** | Searchable pickers for university and course; recent searches saved |
| **Error prevention** | Disable invalid actions, confirm destructive ones, validate inline as the user types |
| **Social proof** | Reviews with star distribution, number of classes taught, verified badges |

# 4. Information Architecture

```
Home
 |-- Find Tutors  (search, filters, results, tutor ad detail)
 |-- Resources    (search, filters, results, resource detail)
 |-- Login / Sign up
 `-- My Space (logged in)
      |-- Dashboard       (upcoming classes, requests, earnings)
      |-- My Ads          (tutoring ads, create/edit)
      |-- My Classes      (as learner and as tutor)
      |-- My Resources    (listings, purchases)
      |-- Wallet          (balance, transactions, payouts)
      |-- Profile         (bio, university, public view)
      `-- Settings
Admin (separate)
```

**Navigation model**

- **Mobile:** bottom tab bar with five items: Home, Tutors, Resources, Classes, Profile. A prominent Create button (plus icon) opens "Post a tutoring ad" or "Sell a resource".
- **Desktop:** top bar with logo, search, Tutors, Resources, and the user menu; left sidebar inside My Space.
- Guests see the same bar; Classes and Profile are replaced by a Log in button.

# 5. Key User Flows

## 5.1 Learner: Find and Book

1. **Home:** choose university, type the course name, tap Search.
2. **Results:** scan cards, optionally filter, tap one.
3. **Tutor ad page:** read ratings, price, availability. Tap **Request class**.
4. **If guest:** a login sheet slides up. After login the user lands back on the same page with the booking sheet open.
5. **Booking sheet:** choose date/time, hours, optional message. Total price shown. Tap **Send request**.
6. **Pending state:** clear message "Waiting for Omid, usually replies within 2 hours."
7. **Accepted:** push or email notice, then **Pay** button with price breakdown and protection explanation.
8. **Confirmed:** celebratory confirmation, add to calendar, session link or location.
9. **After class:** one-tap star rating card with optional comment.

## 5.2 Tutor: Post an Ad

Four short steps with a visible progress bar and live preview:

1. **Course and university** (required, searchable pickers)
2. **Price and format** (price per hour with suggested range, online / in person / both)
3. **About your teaching** (short description, topics, availability)
4. **Review and publish** (preview of the ad card as learners will see it)

An **ad quality meter** suggests improvements: add a description, set availability, add a photo.

## 5.3 Resource Seller

Photo first: add photos, then title, course, condition chips (New, Like new, Good, Worn), price, and delivery method. The course picker connects the listing to tutors for the same course.

## 5.4 Buyer

Search, open listing, tap **Buy**, log in if needed, pay, then download the file or arrange handover with a clear status tracker.

# 6. Visual Language

## 6.1 Brand Personality

**Warm, trustworthy, energetic, and student-native.** Not corporate, not childish. Friendly rounded shapes, generous whitespace, confident indigo, and warm amber highlights for reputation.

## 6.2 Color Tokens

| Token | Light mode | Dark mode | Use |
|---|---|---|---|
| `primary` | #4338CA | #A5B4FC | Primary buttons, links, active states |
| `primary-strong` | #3730A3 | #C7D2FE | Pressed and hover states |
| `primary-tint` | #EEF2FF | #1E1B4B | Selected chips, soft backgrounds |
| `accent-star` | #F59E0B | #FBBF24 | Ratings and highlights |
| `success` | #15803D | #4ADE80 | Confirmed, paid, released |
| `warning-text` / `warning-bg` | #92400E / #FEF3C7 | #FCD34D / #422006 | Pending and caution notes |
| `danger` | #B91C1C | #F87171 | Errors, destructive actions |
| `text` | #111827 | #E5E7EB | Body and headings |
| `text-secondary` | #4B5563 | #CBD5E1 | Supporting text |
| `text-muted` | #6B7280 | #9CA3AF | Hints and metadata |
| `surface` | #FFFFFF | #111827 | Cards |
| `background` | #F9FAFB | #0F172A | Page background |
| `border` | #E5E7EB | #334155 | Dividers and inputs |

**Verified contrast ratios (WCAG):** white on `primary` 7.9:1; `text` on white 17.7:1; `text-secondary` on white 7.6:1; `text-muted` on white 4.8:1; white on `success` 5.0:1; white on `danger` 6.5:1; dark text on `accent-star` 8.3:1; dark-mode `primary` on background 9.0:1; dark-mode `text-muted` on background 7.0:1. All meet AA for normal text. Dark mode secondary and status values should be re-checked in the final build.

Rule: color never carries meaning alone. Status always pairs color with an icon and a label.

## 6.3 Typography

| Role | Latin | Persian / Arabic (RTL) |
|---|---|---|
| Family | Inter | Vazirmatn (or another well-hinted Persian font) |
| Display | 32 / 40, semibold | 32 / 44, semibold |
| H1 | 24 / 32, semibold | 24 / 36 |
| H2 | 20 / 28, semibold | 20 / 32 |
| Body | 16 / 24, regular | 16 / 28 |
| Small | 14 / 20 | 14 / 24 |
| Caption | 12 / 16 | 12 / 20 |

Body text never below 16 px on mobile inputs (prevents zoom on iOS). Persian numerals option for prices and dates, tabular figures for amounts.

## 6.4 Spacing, Shape, Elevation

- **Grid:** 4 px base unit; common spacings 8, 12, 16, 24, 32.
- **Layout:** 4-column mobile, 8-column tablet, 12-column desktop, max content width 1200 px.
- **Radius:** 8 px inputs, 16 px cards, 24 px sheets, full radius for chips and avatars.
- **Elevation:** three levels only: flat (border), raised (soft shadow for cards on hover), overlay (sheets and modals with scrim).
- **Touch targets:** at least 44 by 44 px.

## 6.5 Iconography and Imagery

Rounded 1.5 px stroke icon set (Lucide). Avatars are circular with initials fallback in tinted colors. Illustrations only in empty states, friendly and simple, never stock photography of fake students.

## 6.6 Motion

| Moment | Motion | Duration |
|---|---|---|
| Sheet open and close | Slide up with ease-out | 250 ms |
| Button press | Subtle scale to 0.98 | 100 ms |
| Card hover (desktop) | Lift 2 px, shadow increase | 150 ms |
| Booking success | Check mark draw with soft confetti | 600 ms, once |
| Star selection | Fill sweep and small bounce | 200 ms |
| Skeleton loading | Soft shimmer | Loop |

Respect `prefers-reduced-motion`: replace animation with instant state changes.

# 7. Core Components

| Component | Specification |
|---|---|
| **Tutor card** | Avatar, name, university badge, course title, star rating with review count, price per hour, mode chip (Online / In person), "Replies in about 2h". Whole card is tappable. |
| **Search bar** | Two-field hero (university picker, course input) with suggestions, recent searches, typo tolerance; collapses to one field in the header on scroll. |
| **Filter sheet** | One Filters button with active-count badge; bottom sheet on mobile with university, mode, price slider, minimum rating; sticky Apply button showing result count. |
| **Rating display** | Large average, star distribution bars, review count, sort by newest or most helpful. |
| **Rating input** | Five large tappable stars, optional text, appears after class as a card in My Classes and by email. |
| **Booking sheet** | Date and time chips (next available), hour stepper, message field, live total, primary Send request button. |
| **Price breakdown** | Rows: Class price, Platform fee (if charged to buyer), Total. Beneath: shield icon and "Your payment is held safely until your class is completed." |
| **Status stepper** | Requested, Accepted, Paid, Completed with current step highlighted and timestamps. |
| **Resource card** | Photo first, title, course chip, condition chip, price, seller university. "Sold" state is visually muted with a clear label. |
| **University badge** | Small pill with university name; later a checkmark when verification arrives in Phase 2. |
| **Auth sheet** | Compact sheet with Sign up and Log in tabs, preserved context, minimal fields. |
| **Empty states** | Illustration, one-line explanation, one clear next action. |
| **Toasts and banners** | Short, specific, dismissible, with Undo where possible. |
| **Skeletons** | Placeholder card shapes matching final layout to avoid layout shift. |

# 8. Screen Blueprints

## 8.1 Home (mobile)

```
+--------------------------------+
|  Logo                 [Log in] |
|                                |
|  Learn from students           |
|  who aced your course.         |
|                                |
|  [ University          v ]     |
|  [ Course name...        ]     |
|  [      Find a tutor      ]    |
|                                |
|  Popular this week             |
|  (Calculus) (Physics) (Stats)  |
|                                |
|  Top rated tutors  ->          |
|  [card] [card] [card] ...      |
|                                |
|  Course books, from students   |
|  [book][book][book]  ->        |
|                                |
|  How it works: Search - Book - |
|  Pay safely - Rate             |
+--------------------------------+
| Home  Tutors  (+)  Classes  Me |
+--------------------------------+
```

## 8.2 Search Results

- Sticky header with the search summary ("Calculus II, University of X") and Filters button with active-count badge.
- Sort control: Best match, Cheapest, Top rated, Newest.
- Cards in a single column on mobile, two or three columns on desktop.
- Empty state: "No tutors yet for this course. Be the first, or get notified when one appears." with a Notify me action and a Post an ad action.

## 8.3 Tutor Ad Detail (mobile)

```
+--------------------------------+
|  <  Calculus II        [share] |
|  (avatar) Omid K.              |
|  [University of X]  4.9 (38)   |
|  Replies ~2h  |  62 classes    |
|--------------------------------|
|  About this tutor              |
|  Short bio, topics covered...  |
|                                |
|  Availability  (Mon Wed Fri)   |
|  Format: Online / In person    |
|                                |
|  Reviews  4.9                  |
|  5 ||||||||||  90%             |
|  4 ||                8%        |
|  [review] [review]  see all    |
|                                |
|  Need the book for this course?|
|  [book card] [book card]       |
|--------------------------------|
|  $12/hour   [ Request class ]  |  <- sticky bar
+--------------------------------+
```

## 8.4 Booking and Payment

- **Booking sheet:** date chips, hours stepper, message, total, Send request.
- **After tutor accepts:** a Pay screen with summary, price breakdown, shield reassurance, and a single Pay button leading to the gateway's secure page.
- **Confirmation:** check animation, "You're booked", calendar add, session link or location, and a "What happens next" mini timeline.

## 8.5 My Space Dashboard

- **Top:** greeting and next upcoming class card with a Join or Details button.
- **Needs your attention:** requests to answer, classes to rate, payments to complete.
- **Tutor section:** earnings this month, pending vs available balance, ad performance (views and requests).
- **Profile completeness ring** with next suggested step.

## 8.6 Create Ad

Four-step flow with progress bar, live ad-card preview pinned at the top on mobile and at the side on desktop, and the ad quality meter.

## 8.7 Marketplace

- Photo-first grid, condition and type chips, course and university filters.
- Resource detail: image carousel, price, condition, seller card with rating, **Buy** sticky button, and cross-link "Need a tutor for this course?".

## 8.8 Profile

Public view: avatar, name, username, university, biography, active ads, reviews, resources. Edit mode: inline edit of the biography with live character counter, photo upload with crop, university picker.

## 8.9 Admin (minimal)

Queue-based layout: Reports, Ads, Reviews, Payouts. Each item shows context, a decision button row (Approve, Hide, Delete, Warn), and an action log.

# 9. Microcopy Guidelines

**Tone:** friendly, clear, calm, never pushy.

| Situation | Weak | Better |
|---|---|---|
| Primary CTA | Submit | Request class |
| Empty results | No results found | No tutors for this course yet. Want us to tell you when one joins? |
| Payment note | Pay now | Pay securely. Your money is held until the class is done. |
| Error | Invalid input | Price must be between 5 and 100. |
| Pending | Pending | Waiting for Omid. Usually replies within 2 hours. |
| Success | Done | You're booked! Add it to your calendar. |
| Rating prompt | Rate this | How was your class with Omid? |

Rules: lead with the benefit, say what happens next, use the user's words (course, class, tutor), and keep errors specific and kind.

# 10. Trust and Safety in the Interface

- University name is always visible on tutor ads and cards.
- Ratings come only from paid classes; show a "Verified class" label on each review.
- Platform protection explained at the moment of payment, not in a hidden policy page.
- Contact details are hidden until payment to protect both sides and the platform.
- Clear Report option on every ad, review, and resource, with a short two-tap flow.
- Cancellation and refund policy summarized in plain language on the booking and payment screens.

# 11. Accessibility

- Contrast meets WCAG AA (see section 6.2); focus rings are always visible and high contrast.
- Everything is keyboard operable with logical focus order; sheets trap focus and return it on close.
- Semantic HTML, labeled form fields, error messages linked with `aria-describedby`.
- Star ratings are usable as radio buttons with text labels ("4 out of 5").
- Touch targets at least 44 px; no hover-only interactions.
- Support text zoom up to 200 percent without loss of content.
- Reduced-motion and dark-mode support.
- Full RTL mirroring: layout, icons with direction (arrows, chevrons), progress bars, and carousels.

# 12. Responsive and RTL Strategy

| Breakpoint | Behavior |
|---|---|
| Under 640 px | Single column, bottom tab bar, sheets for filters and booking |
| 640 to 1024 px | Two-column grids, side sheet for filters |
| Over 1024 px | Three-column grids, persistent filter sidebar, sticky booking card on the tutor page |

Use CSS logical properties (`margin-inline-start`, `padding-inline-end`) so RTL works without separate stylesheets. Mixed-direction text (English course codes inside Persian sentences) must be tested.

# 13. Performance as UX

- Skeletons instead of spinners; layout never jumps.
- Optimistic UI for saving, requesting, and rating.
- Images lazy loaded with fixed aspect ratios and responsive sizes.
- Perceived response under 400 ms for common actions; server-rendered first paint under 2 seconds on mid-range phones.
- Debounced, cached search suggestions.

# 14. Design System Deliverables

1. **Foundations:** color, type, spacing, radius, elevation, motion tokens (light, dark, LTR, RTL).
2. **Component library** in Figma with variants and states (default, hover, focus, pressed, disabled, loading, error).
3. **Pattern library:** forms, lists, sheets, empty states, status flows.
4. **Prototype:** clickable flows for Learner Booking, Tutor Ad Creation, and Resource Purchase.
5. **Handoff:** design tokens exported to Tailwind configuration, annotated specs, and a Storybook mirror of components.

# 15. Validation and Metrics

## 15.1 Research Plan

| Stage | Method | Sample | Goal |
|---|---|---|---|
| Discovery | 8 to 10 student interviews | Learners and would-be tutors | Confirm needs, price expectations, trust triggers |
| Concept | 5-second tests on home and tutor card | 15 to 20 | Is the value clear and credible? |
| Prototype | Moderated usability tests on key flows | 5 per round, 2 rounds | Find friction in booking and ad creation |
| Pre-launch | Beta with one university | 50 to 100 users | Measure real behavior |
| Post-launch | Analytics, session recordings, surveys | All users | Continuous improvement |

## 15.2 UX Success Metrics

| Metric | Target |
|---|---|
| Time from landing to first search result | Under 20 seconds |
| Booking request completion rate | 70 percent or higher of started requests |
| Time to post an ad | Under 3 minutes |
| System Usability Scale (SUS) | 80 or higher |
| Rating completion after class | 40 percent or higher |
| Drop-off at login sheet | Under 25 percent |
| Task success in usability tests | 90 percent or higher |

# 16. Design Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Looks like every other marketplace | Course-first search, trust components, and cross-links form a recognizable identity |
| Too much information per card | Strict hierarchy of four key facts; details on the next screen |
| Users bypass the platform | Show platform benefits in the flow (protection, ratings, calendar, reminders) |
| Empty marketplace at launch looks dead | Strong empty states with Notify me and Post an ad actions; seed content; launch per university |
| RTL and mixed-language bugs | Logical CSS, early RTL testing, mixed-direction test cases |
| Payment anxiety | Reassurance copy, clear breakdown, visible refund policy |

# 17. Next Steps

1. Validate personas and the course-first search concept with 8 to 10 student interviews.
2. Produce low-fidelity wireframes for the 12 core screens.
3. Build the foundations and component library in Figma with light, dark, and RTL variants.
4. Create a clickable prototype of the Learner Booking flow and test with 5 users.
5. Iterate, then hand off tokens and components to engineering.