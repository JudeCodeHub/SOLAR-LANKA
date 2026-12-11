import { randomUUID } from 'node:crypto';
import {
  closeSync,
  globSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeSync,
} from 'node:fs';
import { resolve } from 'node:path';

import nodemailer from 'nodemailer';

const DEFAULT_SINK_DIR = resolve(process.cwd(), 'storage', 'mail');

export interface Mail {
  to: string;
  subject: string;
  body: string;
}

export interface MailSender {
  send(mail: Mail): Promise<void>;
}

/** Reject anything that could inject headers or send an empty message. */
export function checkMail(mail: Mail): void {
  for (const value of [mail.to, mail.subject]) {
    if (!value.trim() || value.includes('\r') || value.includes('\n')) {
      throw new Error('Invalid mail header');
    }
  }
  if (!mail.to.includes('@') || !mail.body.trim()) {
    throw new Error('Invalid mail');
  }
}

/** Writes each message as a private JSON file so development mail can be inspected. */
export class SinkMailSender implements MailSender {
  readonly sender: string;
  readonly directory: string;

  constructor(sender: string, directory: string = DEFAULT_SINK_DIR) {
    this.sender = sender;
    this.directory = directory;
    mkdirSync(directory, { recursive: true, mode: 0o700 });
  }

  async send(mail: Mail): Promise<void> {
    checkMail(mail);
    const record = {
      from: this.sender,
      to: mail.to,
      subject: mail.subject,
      body: mail.body,
      writtenAt: new Date().toISOString(),
    };
    const path = resolve(
      this.directory,
      `${randomUUID().replaceAll('-', '')}.json`,
    );
    const fd = openSync(path, 'wx', 0o600);
    try {
      writeSync(fd, JSON.stringify(record));
    } finally {
      closeSync(fd);
    }
  }

  messages(): Array<Record<string, unknown>> {
    const files = globSync(resolve(this.directory, '*.json')).sort();
    const records = files.map(
      (path) =>
        JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>,
    );
    return records.sort((a, b) =>
      String(a.writtenAt).localeCompare(String(b.writtenAt)),
    );
  }
}

export interface SmtpSettings {
  host: string;
  port: number;
  username?: string;
  password?: string;
  starttls: boolean;
  from: string;
}

export class SmtpMailSender implements MailSender {
  private readonly transport: ReturnType<typeof nodemailer.createTransport>;
  private readonly from: string;

  constructor(settings: SmtpSettings) {
    this.from = settings.from;
    this.transport = nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: false,
      requireTLS: settings.starttls,
      auth:
        settings.username && settings.password
          ? { user: settings.username, pass: settings.password }
          : undefined,
      connectionTimeout: 10_000,
    });
  }

  async send(mail: Mail): Promise<void> {
    checkMail(mail);
    await this.transport.sendMail({
      from: this.from,
      to: mail.to,
      subject: mail.subject,
      text: mail.body,
    });
  }
}

export interface MailConfig {
  mailBackend: 'sink' | 'smtp';
  mailFrom: string;
  environment: string;
  smtpHost?: string;
  smtpPort: number;
  smtpUsername?: string;
  smtpPassword?: string;
  smtpStarttls: boolean;
}

export function createMailSender(
  config: MailConfig,
  directory: string = DEFAULT_SINK_DIR,
): MailSender {
  if (config.mailBackend === 'smtp') {
    if (!config.smtpHost) {
      throw new Error('SOLAR_SMTP_HOST is required for smtp mail');
    }
    return new SmtpMailSender({
      host: config.smtpHost,
      port: config.smtpPort,
      username: config.smtpUsername,
      password: config.smtpPassword,
      starttls: config.smtpStarttls,
      from: config.mailFrom,
    });
  }
  if (config.environment === 'production') {
    throw new Error('Production mail requires SOLAR_MAIL_BACKEND=smtp');
  }
  return new SinkMailSender(config.mailFrom, directory);
}
