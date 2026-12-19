function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmailLayout({
  title,
  greetingName,
  bodyCopy,
  extraLines = [],
  ctaLabel,
  ctaUrl,
  expiryNote,
  footerNote,
  footerHtml,
}) {
  const safeName = escapeHtml(greetingName);
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(bodyCopy);
  const safeExtraHtml = Array.isArray(extraLines) && extraLines.length > 0
    ? extraLines
        .filter(Boolean)
        .map(
          (line) =>
            `<div style="margin-top: 6px; font-size: 14px; color: #111216;">${escapeHtml(line)}</div>`,
        )
        .join('')
    : '';
  const safeExpiry = expiryNote ? escapeHtml(expiryNote) : '';
  const resolvedFooter = footerHtml || escapeHtml(footerNote);
  const safeUrl = ctaUrl ? escapeHtml(ctaUrl) : '';
  const safeCtaLabel = ctaLabel ? escapeHtml(ctaLabel) : '';

  const buttonRow = ctaUrl
    ? `
      <tr>
        <td style="padding: 8px 0 24px 0;">
          <a
            href="${safeUrl}"
            style="display: inline-block; background-color: #0E7490; color: #FFFFFF; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 14px; font-weight: 600; text-decoration: none; padding: 12px 24px; border-radius: 8px;"
          >${safeCtaLabel}</a>
        </td>
      </tr>`
    : '';

  const expiryRow = safeExpiry
    ? `
      <tr>
        <td style="padding: 0 0 16px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 13px; line-height: 20px; color: #555C68;">
          ${safeExpiry}
        </td>
      </tr>`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #FAFAFC; color: #111216;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background-color: #FAFAFC; padding: 32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width: 560px; background-color: #FFFFFF; border: 1px solid #DFE3EA; border-radius: 12px; padding: 32px;">
            <tr>
              <td style="padding: 0 0 20px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 18px; font-weight: 700; color: #111216; letter-spacing: -0.02em;">
                SkillSync
              </td>
            </tr>
            <tr>
              <td style="padding: 0 0 12px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 20px; font-weight: 600; line-height: 28px; color: #111216;">
                ${safeTitle}
              </td>
            </tr>
            <tr>
              <td style="padding: 0 0 20px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 15px; line-height: 24px; color: #111216;">
                Hi ${safeName},<br /><br />${safeBody}${safeExtraHtml}
              </td>
            </tr>
            ${buttonRow}
            ${expiryRow}
            <tr>
              <td style="padding: 20px 0 0 0; border-top: 1px solid #ECEFF4; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 12px; line-height: 18px; color: #555C68;">
                ${resolvedFooter}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildNotificationFooterHtml({ manageSettingsUrl, unsubscribeUrl }) {
  const safeManageUrl = escapeHtml(manageSettingsUrl);
  const safeUnsubUrl = escapeHtml(unsubscribeUrl);
  return `You are receiving this because of your SkillSync notification settings.<br /><a href="${safeManageUrl}" style="color: #0E7490; text-decoration: underline;">Manage settings</a> &middot; <a href="${safeUnsubUrl}" style="color: #0E7490; text-decoration: underline;">Unsubscribe</a>`;
}

export function verificationTemplate({ name, verifyUrl }) {
  const subject = 'Verify your SkillSync email';
  const htmlContent = buildEmailLayout({
    title: 'Verify your email address',
    greetingName: name,
    bodyCopy:
      'Thanks for creating your SkillSync account. Please confirm your email address so you can sign in and access your workspace.',
    ctaLabel: 'Verify email',
    ctaUrl: verifyUrl,
    expiryNote: 'This verification link expires in 24 hours.',
    footerNote:
      "If you didn't request this, you can safely ignore this email.",
  });

  const textContent = [
    'SkillSync — Verify your email address',
    '',
    `Hi ${name},`,
    '',
    'Thanks for creating your SkillSync account. Confirm your email address using the link below:',
    verifyUrl,
    '',
    'This verification link expires in 24 hours.',
    "If you didn't request this, you can safely ignore this email.",
  ].join('\n');

  return { subject, htmlContent, textContent };
}

export function passwordResetTemplate({ name, resetUrl }) {
  const subject = 'Reset your SkillSync password';
  const htmlContent = buildEmailLayout({
    title: 'Reset your password',
    greetingName: name,
    bodyCopy:
      'We received a request to reset the password for your SkillSync account. Use the button below to choose a new password.',
    ctaLabel: 'Reset password',
    ctaUrl: resetUrl,
    expiryNote: 'This password reset link expires in 30 minutes.',
    footerNote:
      "If you didn't request this, you can safely ignore this email.",
  });

  const textContent = [
    'SkillSync — Reset your password',
    '',
    `Hi ${name},`,
    '',
    'We received a request to reset your SkillSync password. Choose a new password using the link below:',
    resetUrl,
    '',
    'This password reset link expires in 30 minutes.',
    "If you didn't request this, you can safely ignore this email.",
  ].join('\n');

  return { subject, htmlContent, textContent };
}

export function passwordChangedTemplate({ name, loginUrl }) {
  const subject = 'Your SkillSync password was changed';
  const htmlContent = buildEmailLayout({
    title: 'Password updated',
    greetingName: name,
    bodyCopy:
      'Your SkillSync account password was recently changed. Existing sessions have been signed out for your security.',
    ctaLabel: 'Sign in to SkillSync',
    ctaUrl: loginUrl,
    expiryNote:
      'If you did not make this change, reset your password immediately or contact support.',
    footerNote:
      'This is an automated security notice from SkillSync.',
  });

  const textContent = [
    'SkillSync — Your password was changed',
    '',
    `Hi ${name},`,
    '',
    'Your SkillSync account password was recently changed. Existing sessions have been signed out for your security.',
    `Sign in: ${loginUrl}`,
    '',
    'If you did not make this change, reset your password immediately.',
  ].join('\n');

  return { subject, htmlContent, textContent };
}

export function notificationEmailTemplate({
  name,
  title,
  body,
  extraLines = [],
  subject,
  ctaUrl,
  manageSettingsUrl,
  unsubscribeUrl,
}) {
  const resolvedSubject = subject || title || 'New notification on SkillSync';
  const cleanExtraLines = Array.isArray(extraLines)
    ? extraLines.filter(Boolean)
    : [];
  const htmlContent = buildEmailLayout({
    title: title || resolvedSubject,
    greetingName: name,
    bodyCopy: body,
    extraLines: cleanExtraLines,
    ctaLabel: 'View on SkillSync',
    ctaUrl,
    footerHtml: buildNotificationFooterHtml({
      manageSettingsUrl,
      unsubscribeUrl,
    }),
  });

  const textContent = [
    `SkillSync — ${title || resolvedSubject}`,
    '',
    `Hi ${name},`,
    '',
    body,
    ...(cleanExtraLines.length > 0 ? ['', ...cleanExtraLines] : []),
    '',
    `View on SkillSync: ${ctaUrl}`,
    '',
    'You are receiving this because of your SkillSync notification settings.',
    `Manage settings: ${manageSettingsUrl}`,
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join('\n');

  return { subject: resolvedSubject, htmlContent, textContent };
}

export function unreadMessagesReminderTemplate({
  name,
  senderFirstName,
  unreadCount,
  ctaUrl,
  manageSettingsUrl,
  unsubscribeUrl,
}) {
  const count = Math.max(1, Number(unreadCount) || 1);
  const firstName = String(senderFirstName || 'a connection').trim() || 'a connection';
  const noun = count === 1 ? 'unread message' : 'unread messages';
  const subject = `You have ${count} ${noun} from ${firstName} on SkillSync`;
  const bodyCopy = `You have ${count} ${noun} from ${firstName} waiting in your SkillSync inbox.`;

  const htmlContent = buildEmailLayout({
    title: `Unread messages from ${firstName}`,
    greetingName: name,
    bodyCopy,
    ctaLabel: 'Open Messages',
    ctaUrl,
    footerHtml: buildNotificationFooterHtml({
      manageSettingsUrl,
      unsubscribeUrl,
    }),
  });

  const textContent = [
    `SkillSync — Unread messages from ${firstName}`,
    '',
    `Hi ${name},`,
    '',
    bodyCopy,
    '',
    `Open Messages: ${ctaUrl}`,
    '',
    'You are receiving this because of your SkillSync notification settings.',
    `Manage settings: ${manageSettingsUrl}`,
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join('\n');

  return { subject, htmlContent, textContent };
}

export function accountSuspendedTemplate({ name }) {
  const subject = 'Notice: Your SkillSync account has been suspended';
  const bodyCopy =
    'Your SkillSync account has been suspended and active sessions have been signed out.';
  const htmlContent = buildEmailLayout({
    title: 'Account suspended',
    greetingName: name,
    bodyCopy,
    extraLines: [
      'If you believe this was a mistake, please contact support to review your account.',
    ],
    footerNote: 'This is an automated security notice from SkillSync.',
  });

  const textContent = [
    'SkillSync — Account suspended',
    '',
    `Hi ${name},`,
    '',
    bodyCopy,
    'If you believe this was a mistake, please contact support to review your account.',
  ].join('\n');

  return { subject, htmlContent, textContent };
}
