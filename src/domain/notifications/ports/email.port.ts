export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  tags?: string[];
}

export interface EmailPort {
  send(input: SendEmailInput): Promise<void>;
}

export const EMAIL_PORT = 'EmailPort';
