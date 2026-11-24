# Transactional email setup

This project sends Persian transactional email from a single sender domain.
The code path is the same in development and production; only the transport
changes.

## Sender configuration

Copy the email block from `api/.env.example` into `api/.env` and set:

| Variable | Purpose | Local default |
| --- | --- | --- |
| `MAIL_TRANSPORT` | `console` (local mailbox) or `smtp` | `console` |
| `MAIL_FROM` | Envelope/From address on the verified domain | `no-reply@hamclass.local` |
| `MAIL_FROM_NAME` | Display name | `هم‌کلاس` |
| `MAIL_REPLY_TO` | Human support mailbox | `support@hamclass.local` |
| `MAIL_SENDER_DOMAIN` | Domain used for Message-ID and DNS setup | `hamclass.local` |
| `SMTP_URL` or `SMTP_HOST`/`SMTP_PORT` | SMTP endpoint for `smtp` mode | unset |
| `SMTP_USER`/`SMTP_PASS` | SMTP credentials (never commit them) | unset |
| `EMAIL_WEBHOOK_SECRET` | Shared secret for bounce/complaint webhook | dev value |

`console` mode writes one JSON line per message to `api/.dev-outbox.log`
(git-ignored). The smoke test reads verification and reset links from that
file, so no mail server is required for the course demo. The file is a local
mailbox: in production it must not be used and the transport must be `smtp`.

## Verified sender domain and DNS authentication

Before production, point the sender domain at the SMTP provider and publish
the records the provider issues. The shape is:

```dns
; SPF: only the mail provider may send as this domain
hamclass.example.            TXT  "v=spf1 include:mail-provider.example -all"

; DKIM: provider selector and public key (values come from the provider)
mail-provider-selector._domainkey.hamclass.example. TXT "v=DKIM1; k=rsa; p=<provider-public-key>"

; DMARC: quarantine/reject unauthenticated mail and send aggregate reports
_dmarc.hamclass.example.     TXT  "v=DMARC1; p=quarantine; rua=mailto:dmarc@hamclass.example; adkim=s; aspf=s"
```

Checklist:

1. Verify the domain in the provider console and wait for **Verified**.
2. Publish SPF, DKIM, and DMARC records above; confirm with the provider's DNS
   checker and `dig`/`Resolve-DnsName`.
3. Send a test message to a mailbox you control and inspect the
   `Authentication-Results` header: `spf=pass`, `dkim=pass`, `dmarc=pass`.
4. Set `MAIL_TRANSPORT=smtp`, keep credentials only in the environment/secret
   manager, and restart the API.
5. Register the bounce/complaint webhook:
   `POST /api/v1/email-events/bounce` (and `/complaint`) with header
   `x-email-webhook-secret: $EMAIL_WEBHOOK_SECRET`.
6. Check `GET /api/v1/admin/outbox` for failures and the dead-letter count.

This repository cannot publish real DNS records and has no provider account.
The sender configuration, DNS instructions, webhook, suppression list, and
delivery code are implemented and tested locally; **actual DNS verification
and SMTP delivery remain an operator step**.

## Templates

All templates are Persian, RTL, HTML + plain text, and share one layout. They
escape every interpolated value, show dates in the Jalali calendar in
`Asia/Tehran`, and show money in toman (1 toman = 10 rials).

| Template | Essential? | Trigger |
| --- | --- | --- |
| `email-verification` | yes | registration / resend |
| `password-reset` | yes | forgot password |
| `booking-update` | yes | request, accept, counter-proposal, decline |
| `payment-receipt` | yes | class/resource payment or refund |
| `class-reminder` | yes | paid class reminder |
| `booking-cancellation` | yes | cancellation and refund outcome |
| `session-update` | yes | tutor updates session details |
| `payment-release` | yes | tutor/seller share released |
| `dispute-update` | yes | dispute opened/reviewed |
| `review-reminder` | **no** | optional reminder after class |
| `resource-delivery` | yes | purchased resource is ready |
| `report-update` | yes | report received/resolved |
| `payout-update` | yes | payout request status |
| `security-alert` | yes | password change, suspension, security event |

Only `review-reminder` can be disabled from notification settings. Account,
security, payment, booking, resource, report, and payout mail cannot be
unsubscribed. Hard bounces and complaints suppress all future mail to that
address.

## Preview

```bash
pnpm --filter api preview:email
# or one template
pnpm --filter api exec ts-node scripts/preview-email.ts email-verification
```

Output: `api/email-previews/<template>.html` (git-ignored).

## Mailpit (optional local SMTP)

```bash
docker compose --profile extras up -d mailpit
```

Then set `MAIL_TRANSPORT=smtp`, `SMTP_HOST=127.0.0.1`, `SMTP_PORT=1025`, and
open <http://localhost:8025>.
