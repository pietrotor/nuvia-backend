import { Injectable } from '@nestjs/common';

import {
  PasswordChangedCopyInput,
  VerificationCodeCopyInput,
  VerificationCodeCopyPort,
  EmailCopy,
} from '@domain/auth/ports/verification-code-copy.port';
import { VerificationPurpose } from '@domain/auth/value-objects/verification-purpose.vo';

@Injectable()
export class VerificationCodeCopyAdapter implements VerificationCodeCopyPort {
  renderEmail(input: VerificationCodeCopyInput): EmailCopy {
    if (input.purpose !== VerificationPurpose.PASSWORD_RESET) {
      throw new Error(`Unsupported verification purpose: ${input.purpose}`);
    }

    const subject = 'Tu código para recuperar la contraseña en Nuvi';
    const greeting = input.recipientName
      ? `Hola ${input.recipientName},`
      : 'Hola,';
    const text = [
      greeting,
      '',
      `Tu código para restablecer la contraseña es: ${input.code}`,
      `Vence en ${input.expiresInMinutes} minutos.`,
      '',
      'Si no pediste este código, ignorá este mensaje.',
      '',
      '— Nuvi',
    ].join('\n');

    const html = [
      `<p>${escapeHtml(greeting)}</p>`,
      `<p>Tu código para restablecer la contraseña es:</p>`,
      `<p style="font-size:28px;letter-spacing:6px;font-weight:700">${escapeHtml(input.code)}</p>`,
      `<p>Vence en ${input.expiresInMinutes} minutos.</p>`,
      `<p>Si no pediste este código, ignorá este mensaje.</p>`,
      `<p>— Nuvi</p>`,
    ].join('');

    return { subject, html, text };
  }

  renderPasswordChangedEmail(input: PasswordChangedCopyInput): EmailCopy {
    const subject = 'Tu contraseña de Nuvi fue actualizada';
    const greeting = input.recipientName
      ? `Hola ${input.recipientName},`
      : 'Hola,';
    const text = [
      greeting,
      '',
      'Tu contraseña de Nuvi se actualizó correctamente.',
      'Si no fuiste vos, pedí recuperar el acceso de inmediato.',
      '',
      '— Nuvi',
    ].join('\n');

    const html = [
      `<p>${escapeHtml(greeting)}</p>`,
      `<p>Tu contraseña de Nuvi se actualizó correctamente.</p>`,
      `<p>Si no fuiste vos, pedí recuperar el acceso de inmediato.</p>`,
      `<p>— Nuvi</p>`,
    ].join('');

    return { subject, html, text };
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
