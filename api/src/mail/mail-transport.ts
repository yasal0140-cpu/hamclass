import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { MailTemplateName } from './mail.types';

export type MailTransportConfig = {
  transport: 'console' | 'smtp';
  from: string;
  fromName: string;
  replyTo: string;
  senderDomain: string;
  smtpConfigured: boolean;
};

export type OutgoingMail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  template: MailTemplateName;
  headers?: Record<string, string>;
  /** Development-only fields used by the local mail catcher/smoke tests. */
  token?: string | null;
  url?: string | null;
};

export type SentMail = {
  messageId: string;
  transport: 'console' | 'smtp';
};

export interface MailTransport {
  readonly kind: 'console' | 'smtp';
  send(mail: OutgoingMail): Promise<SentMail>;
}

function findApiRoot(): string {
  let current = __dirname;
  for (let depth = 0; depth < 8; depth += 1) {
    if (fs.existsSync(path.join(current, 'prisma', 'schema.prisma'))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return process.cwd();
}

function devOutboxFile(): string {
  return process.env.DEV_OUTBOX_FILE || path.join(findApiRoot(), '.dev-outbox.log');
}

/**
 * Local development transport: appends one JSON line per message to
 * `api/.dev-outbox.log` (git-ignored). This is the local "mailbox" used by the
 * smoke script; production must select `smtp`.
 */
export class ConsoleMailTransport implements MailTransport {
  readonly kind = 'console' as const;

  async send(mail: OutgoingMail): Promise<SentMail> {
    const messageId = `<${randomUUID()}@${process.env.MAIL_SENDER_DOMAIN || 'hamclass.local'}>`;
    const line = {
      kind: mail.template,
      template: mail.template,
      to: mail.to,
      from: process.env.MAIL_FROM || 'no-reply@hamclass.local',
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      messageId,
      headers: mail.headers || {},
      // Dev-only convenience so smoke tests can follow verification/reset
      // links without a real mailbox. Never written when NODE_ENV=production.
      ...(process.env.NODE_ENV === 'production'
        ? {}
        : { token: mail.token || undefined, url: mail.url || undefined }),
      createdAt: new Date().toISOString(),
    };
    try {
      fs.appendFileSync(devOutboxFile(), `${JSON.stringify(line)}\n`, 'utf8');
    } catch (error) {
      console.error('Failed to append the development mail outbox', error);
    }
    console.log(`📧 [console-mail] ${mail.template} -> ${mail.to}: ${mail.subject}`);
    return { messageId, transport: 'console' };
  }
}

export class SmtpMailTransport implements MailTransport {
  readonly kind = 'smtp' as const;
  // Nodemailer has no bundled types in this project; keep the adapter typed
  // at the boundary so the rest of the code stays strict.
  private readonly transporter: any;

  constructor(config: MailTransportConfig) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const nodemailer = require('nodemailer');
    if (process.env.SMTP_URL) {
      this.transporter = nodemailer.createTransport(process.env.SMTP_URL);
    } else {
      const port = Number(process.env.SMTP_PORT || 587);
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: process.env.SMTP_SECURE === 'true' || port === 465,
        auth: process.env.SMTP_USER
          ? {
              user: process.env.SMTP_USER,
              pass: process.env.SMTP_PASS,
            }
          : undefined,
      });
    }
    void config;
  }

  async send(mail: OutgoingMail): Promise<SentMail> {
    const info = await this.transporter.sendMail({
      from: `"${process.env.MAIL_FROM_NAME || 'هم‌کلاس'}" <${
        process.env.MAIL_FROM || 'no-reply@hamclass.local'
      }>`,
      replyTo: process.env.MAIL_REPLY_TO || 'support@hamclass.local',
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      headers: mail.headers,
    });
    return { messageId: info.messageId, transport: 'smtp' };
  }
}

export function getMailTransportConfig(): MailTransportConfig {
  const transport: 'console' | 'smtp' =
    process.env.MAIL_TRANSPORT === 'smtp' ? 'smtp' : 'console';
  return {
    transport,
    from: process.env.MAIL_FROM || 'no-reply@hamclass.local',
    fromName: process.env.MAIL_FROM_NAME || 'هم‌کلاس',
    replyTo: process.env.MAIL_REPLY_TO || 'support@hamclass.local',
    senderDomain: process.env.MAIL_SENDER_DOMAIN || 'hamclass.local',
    smtpConfigured: Boolean(
      process.env.SMTP_URL || (process.env.SMTP_HOST && process.env.SMTP_PORT),
    ),
  };
}

export function createMailTransport(config = getMailTransportConfig()): MailTransport {
  if (config.transport === 'smtp') {
    if (!config.smtpConfigured) {
      throw new Error(
        'MAIL_TRANSPORT=smtp requires SMTP_URL or SMTP_HOST/SMTP_PORT',
      );
    }
    return new SmtpMailTransport(config);
  }
  return new ConsoleMailTransport();
}
