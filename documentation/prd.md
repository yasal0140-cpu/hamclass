PRD: Student Tutoring and Networking Platform (Phase 1 / MVP)
Version: 0.1 (draft) · Status: For review · Product type: Web application
1. Product Summary
A student-to-student platform where students offer private tutoring for university courses (in person or online), book and pay for classes, rate and review tutors, and buy and sell course resources such as books and notes. The platform takes a percentage commission on every class payment.
2. Problem and Opportunity
• Students who need a tutor for a specific university course usually rely on messaging groups and scattered ads. A tutor's credibility cannot be measured.
• Students who excel at a course have no trusted way to earn money from their knowledge.
• Buying and selling used or shared course resources happens informally, without structure or trust.
3. Phase 1 Goals
1. Launch the complete loop: post an ad, search, request a class, pay, rate.
2. Build basic trust by requiring a university name on every tutoring ad.
3. Launch a minimal course-resource marketplace.
4. Activate the percentage-commission revenue model.
Success Metrics (proposed)
Metric
Target after 3 months
Active tutoring ads
200+
Ad view to class request conversion
5% or higher
Paid classes that receive a rating
40% or higher
Successful transactions per month
100+
Average time to post an ad
Under 3 minutes
Targets should be finalized based on market size and the chosen universities.
4. Target Users (Personas)
• Tutor (student offering lessons): A mid- or late-degree student who has mastered a course and wants to earn income.
• Learner (student requesting lessons): A student who needs help in a specific course.
• Guest (not logged in): A visitor who can only browse ads and resources.
• Platform admin: Manages users, ads, reports, and transactions.
One user can be both a tutor and a learner. There is no separate role at signup.
5. Phase 1 Scope
In Scope
Authentication, profile and biography, tutoring ads, browsing and search, class requests and booking, in-app payment with commission, ratings and reviews, course-resource marketplace, and a minimal admin panel.
Out of Scope
Built-in video calling (in Phase 1 the tutor simply provides a session link), in-app real-time chat, native mobile apps, automated university identity verification, discount and coupon systems, and multi-person group classes with complex capacity management.
6. Functional Requirements
6.1 Authentication and Accounts
ID
Requirement
Priority
AUTH-1
Sign up and log in with name, email, and username
Must
AUTH-2
Username must be unique; email must be unique and verified (confirmation link)
Must
AUTH-3
Login method: password or one-time email link/code (final decision in Open Questions)
Must
AUTH-4
Password recovery and logout
Must
AUTH-5
Guests have read-only access; any action that creates data redirects to login and returns the user to the same step afterward
Must
6.2 Profile and Biography
• PRF-1: Every user can write and edit a biography (free text, up to about 500 characters) in their panel.
• PRF-2: Profile fields: name, username, photo (optional), university, major (optional), biography.
• PRF-3: A public profile page shows the biography, active ads, average rating, and reviews.
• PRF-4: The user panel includes: My Ads, Requests Sent/Received, My Classes, My Resources, Transactions.
6.3 Tutoring Ads
ID
Requirement
Priority
AD-1
Only logged-in users can post an ad
Must
AD-2
Required fields: university name, course title, price per hour, delivery mode (online / in person / both)
Must
AD-3
Optional fields: description, syllabus topics, city (for in-person), availability, level (bachelor/master)
Should
AD-4
University is chosen from a searchable list to avoid inconsistent spellings; if missing, users can suggest a new one, subject to admin approval
Must
AD-5
The owner can edit, pause, or delete an ad
Must
AD-6
Currency and min/max price are configurable by admin
Should
AD-7
Admin can hide or delete inappropriate ads
Must
6.4 Browsing and Search (all users)
• BR-1: The list of tutoring ads is visible to guests and logged-in users.
• BR-2: Text search by course name, tolerant of typos and normalizing equivalent character forms and digit styles.
• BR-3: Filters: university, delivery mode, price range, minimum rating.
• BR-4: Sorting: newest, cheapest, highest rated.
• BR-5: Ad detail page with tutor info, price, university, ratings, and reviews.
• BR-6: Search and filters also exist in the resources marketplace.
6.5 Class Requests and Booking
ID
Requirement
Priority
BK-1
Requesting a class requires login
Must
BK-2
The learner proposes a date/time, number of hours, and an optional message
Must
BK-3
The tutor accepts, declines, or proposes an alternative time
Must
BK-4
Users cannot request a class on their own ad
Must
BK-5
After the tutor accepts, the learner pays; the class becomes confirmed only after payment
Must
BK-6
For online classes, the tutor adds the session link, shown to the learner after payment
Should
BK-7
Statuses: Pending, Accepted, Paid, Completed, Cancelled, Declined
Must
BK-8
Email notification on every status change
Must
BK-9
Cancellation and refund policy (details in Open Questions)
Must
6.6 In-App Payment and Commission
• PAY-1: Class payment happens through an integrated payment gateway inside the web app.
• PAY-2: Amount = price per hour × number of hours. The platform deducts a commission percentage and the rest goes to the tutor. The percentage is configurable by the admin.
• PAY-3: Before paying, show a transparent breakdown (class price and any fee added to the buyer).
• PAY-4: Escrow: funds are held by the platform after payment and released to the tutor's wallet after the class takes place (learner confirmation, or N hours without a dispute).
• PAY-5: Tutor wallet with pending and withdrawable balances, plus a payout request flow.
• PAY-6: Transaction history for every user and a financial report for admins.
• PAY-7: Handling of failed payments, duplicate payments, and refunds.
• PAY-8: Card details are never stored on the platform; payment happens on the gateway's secure page.
6.7 Ratings and Reviews
ID
Requirement
Priority
RT-1
1 to 5 star rating with an optional written review
Must
RT-2
Only a learner with a paid or completed class can rate (prevents fake ratings)
Must
RT-3
One rating per class; editable for 7 days after posting
Should
RT-4
The rating belongs to the course/ad; the tutor's overall average is also computed and shown on their profile
Must
RT-5
Tutors can reply to a review
Could
RT-6
Reporting of inappropriate reviews, with removal by an admin
Must
6.8 Course Resource Marketplace
ID
Requirement
Priority
MK-1
Logged-in users can list a resource for sale: title, course, university (optional), type (physical book / digital notes), condition (new / used), price, photos, description
Must
MK-2
Browsing and search are open to everyone; buying requires login
Must
MK-3
Purchase through the same payment gateway with commission (a separate commission rate is configurable)
Should
MK-4
Digital resources: a download link becomes available to the buyer after payment
Should
MK-5
Physical resources: record the handover method (in person / shipping) and buyer confirmation of receipt
Should
MK-6
Stock quantity and a Sold status
Must
MK-7
Content rules: no selling copyright-infringing material; listings can be reported
Must
6.9 Admin Panel (minimal)
User management (suspension), ad and resource moderation, reports, review moderation, university list, commission settings, transaction view, and payout requests.
7. Core User Flows
Tutor flow: Sign up, verify email, complete profile, post an ad (with university), receive a request, accept it, get paid after the class.
Learner flow: Browse or search for a course (no login), choose an ad, click Request Class, log in, submit the request, tutor accepts, pay, attend the class, leave a rating.
Resource purchase flow: Search for a resource, open the listing, click Buy, log in, pay, receive the download link or arrange handover, confirm receipt.
8. Data Model (high level)
• User: name, email, username, university, major, bio, avatar, status
• University: name, city/country, approval status
• TutorAd: tutor, university, course, description, hourly price, delivery mode, status
• BookingRequest: ad, learner, time, hours, status, session link
• Payment / Transaction: total, commission, tutor share, status, gateway reference, type (class / resource)
• Wallet / Payout: pending balance, withdrawable balance, payout requests
• Review: booking, rating 1 to 5, comment, date
• ResourceListing: seller, title, course, type, condition, price, stock
• ResourceOrder: buyer, listing, status, payment
• Report: reporter, target (ad / review / user / resource), reason
9. Non-Functional Requirements
• Security: hashed passwords (bcrypt/argon2), HTTPS, protection against CSRF, XSS, and SQL injection, rate limiting, server-side access control.
• Privacy: show minimal public data; never expose a user's email publicly; comply with data-protection laws of the target market.
• Performance: list pages load in under 2 seconds; search responds in under 500 ms.
• Responsiveness: mobile-first, since most students use phones.
• Language and layout: design for localization from day one (RTL support if needed), with configurable date formats.
• SEO and accessibility: ad and resource pages must be indexable (server-side rendering or pre-rendering).
• Reliability: daily backups and immutable logs for financial transactions.
10. Suggested Technical Architecture (open for discussion)
• Frontend: Next.js or similar, with SSR support
• Backend: Node.js (NestJS/Express) or Django, exposing a REST API
• Database: PostgreSQL, with full-text search in the MVP and Elasticsearch or Meilisearch as it scales
• File storage: S3-compatible object storage
• Email: a transactional email service
• Payment gateway: depends on the target market (see Open Questions)
11. Risks and Considerations
Risk
Suggested mitigation
Tutor and learner bypass the platform to avoid the commission
Hide contact details until payment; add value through ratings, escrow, and support
Fake university names (no identity verification)
Phase 1 collects the name only; Phase 2 verifies via university email or student ID and shows a verified badge
Fake ratings
Limit ratings to paid classes
Copyright infringement in resource sales
Content rules, reporting, and fast takedown
Legal and tax issues around payments and holding funds
Get legal advice; choose a gateway that supports split payments
Chicken-and-egg problem (supply vs. demand)
Launch at one or a few specific universities and recruit initial tutors manually
12. Suggested Roadmap
• Phase 1 (MVP, about 8 to 12 weeks): All Must items above, then Should items.
• Phase 2: University identity verification, in-app chat, notifications (push/SMS), group classes.
• Phase 3: Mobile apps, built-in video calls, coupons and referrals, smart recommendations.
13. Open Questions (decisions needed)
1. Target market and payment gateway: Which country and universities? This determines the gateway, currency, regulations, and language.
2. Commission rate: What percentage, and who pays it (tutor, learner, or both)?
3. Cancellation and refund policy: How many hours before class is cancellation free?
4. Login method: Password, email magic link, or Google sign-in?
5. Class completion: Must the learner confirm, or is automatic release of funds after N hours enough?
6. Resources: Digital only, physical only, or both in Phase 1? Who handles shipping?
7. University list: Pre-loaded from the start, or added by users?
8. Minimum age, terms of service, and privacy policy requirements.
14. Phase 1 Acceptance Criteria
• A guest can view and search ads and resources, but is redirected to login for requesting or buying.
• An ad cannot be posted without a university name.
• A successful class payment computes the commission correctly and records it in transactions.
• Only learners with a paid class can leave a rating.
• An admin can moderate inappropriate content and change the commission percentage.