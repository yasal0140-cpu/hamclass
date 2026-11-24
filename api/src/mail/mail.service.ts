import { Injectable } from '@nestjs/common';
import { renderMailTemplate } from './mail-templates';
import {
  createMailTransport,
  getMailTransportConfig,
  type MailTransport,
  type SentMail,
} from './mail-transport';
import {
  MAIL_TEMPLATES,
  type MailTemplateData,
  type MailTemplateName,
  type RenderedMail,
} from './mail.types';

@Injectable()
export class MailService {
  private readonly transport: MailTransport;

  constructor() {
    this.transport = createMailTransport();
  }

  get transportKind(): 'console' | 'smtp' {
    return this.transport.kind;
  }

  get senderConfig() {
    return getMailTransportConfig();
  }

  render(template: MailTemplateName, data: MailTemplateData = {}): RenderedMail {
    return renderMailTemplate(template, data);
  }

  preview(template: MailTemplateName, data: MailTemplateData = {}) {
    const rendered = this.render(template, data);
    return {
      ...rendered,
      meta: MAIL_TEMPLATES[template],
      sender: this.senderConfig,
    };
  }

  listTemplates() {
    return Object.values(MAIL_TEMPLATES);
  }

  async sendNow(
    template: MailTemplateName,
    to: string,
    data: MailTemplateData = {},
    headers?: Record<string, string>,
  ): Promise<SentMail> {
    const rendered = this.render(template, data);
    return this.transport.send({
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      template,
      headers,
      token: data.token,
      url: data.actionUrl || data.url,
    });
  }
}
