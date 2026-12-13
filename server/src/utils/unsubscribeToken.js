import crypto from 'node:crypto';
import mongoose from 'mongoose';
import config from '../config/env.js';
import { UNSUBSCRIBE_TOKEN_MAX_AGE_SECONDS } from '../config/notifications.js';

const UNSUBSCRIBE_PURPOSE = 'skillsync:purpose:unsubscribe:v1';

function deriveUnsubscribeKey() {
  return crypto
    .createHmac('sha256', config.JWT_SECRET)
    .update(UNSUBSCRIBE_PURPOSE)
    .digest();
}

function signPayload(payloadB64) {
  return crypto
    .createHmac('sha256', deriveUnsubscribeKey())
    .update(payloadB64)
    .digest('base64url');
}

export function createUnsubscribeToken(userId, nowMs = Date.now()) {
  const payload = {
    sub: userId.toString(),
    iat: Math.floor(nowMs / 1000),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = signPayload(payloadB64);
  return `${payloadB64}.${sigB64}`;
}

export function verifyUnsubscribeToken(rawToken, nowMs = Date.now()) {
  if (typeof rawToken !== 'string') {
    return { valid: false };
  }
  const trimmed = rawToken.trim();
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1 || trimmed.indexOf('.', dotIdx + 1) !== -1) {
    return { valid: false };
  }

  const payloadB64 = trimmed.slice(0, dotIdx);
  const sigB64 = trimmed.slice(dotIdx + 1);

  const expectedSigB64 = signPayload(payloadB64);
  const actualBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');

  if (actualBuf.length !== expectedBuf.length) {
    return { valid: false };
  }
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return { valid: false };
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return { valid: false };
  }

  if (
    !parsed ||
    typeof parsed.sub !== 'string' ||
    !mongoose.Types.ObjectId.isValid(parsed.sub) ||
    typeof parsed.iat !== 'number' ||
    !Number.isFinite(parsed.iat)
  ) {
    return { valid: false };
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (parsed.iat > nowSec + 60 || nowSec - parsed.iat > UNSUBSCRIBE_TOKEN_MAX_AGE_SECONDS) {
    return { valid: false };
  }

  return {
    valid: true,
    userId: parsed.sub,
    issuedAt: parsed.iat,
  };
}
