import { z } from 'zod';
import {
  CHAT_CLIENT_ID_MAX_LENGTH,
  CHAT_MESSAGE_MAX_LENGTH,
  CHAT_MESSAGE_MIN_LENGTH,
  CHAT_MESSAGES_DEFAULT_LIMIT,
  CHAT_MESSAGES_MAX_LIMIT,
  PRESENCE_MAX_IDS,
  ROOM_BROWSE_DEFAULT_LIMIT,
  ROOM_BROWSE_MAX_LIMIT,
  ROOM_DEFAULT_MAX_MEMBERS,
  ROOM_INVITE_CODE_LENGTH,
  ROOM_MAX_MEMBERS_CAP,
  ROOM_MAX_TAGS,
  ROOM_MIN_MEMBERS,
  ROOM_NAME_MAX,
  ROOM_NAME_MIN,
  ROOM_TAG_MAX,
  ROOM_TOPIC_MAX,
  ROOM_VISIBILITIES,
} from '../config/chat.js';
import { sanitizePlainMessageText, sanitizeText } from '../utils/sanitize.js';

export const objectIdString = z
  .string({ required_error: 'Identifier is required' })
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

const optionalPositiveInt = (defaultVal, maxVal) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === '') return defaultVal;
      const num = Number(val);
      return Number.isNaN(num) ? val : num;
    },
    z.number().int().min(1).max(maxVal),
  );

const messageTextSchema = z.preprocess(
  (val) => (typeof val === 'string' ? sanitizePlainMessageText(val) : val),
  z
    .string({ required_error: 'Message text is required' })
    .min(CHAT_MESSAGE_MIN_LENGTH, 'Message cannot be empty.')
    .max(
      CHAT_MESSAGE_MAX_LENGTH,
      `Message cannot exceed ${CHAT_MESSAGE_MAX_LENGTH} characters.`,
    ),
);

const clientIdSchema = z
  .string({ required_error: 'clientId is required' })
  .trim()
  .min(1, 'clientId is required')
  .max(
    CHAT_CLIENT_ID_MAX_LENGTH,
    `clientId cannot exceed ${CHAT_CLIENT_ID_MAX_LENGTH} characters.`,
  );

const tagsSchema = z
  .array(
    z.preprocess(
      (v) => (typeof v === 'string' ? sanitizeText(v) : v),
      z
        .string()
        .min(1, 'Tag cannot be empty.')
        .max(ROOM_TAG_MAX, `Tag cannot exceed ${ROOM_TAG_MAX} characters.`),
    ),
  )
  .max(ROOM_MAX_TAGS, `Maximum ${ROOM_MAX_TAGS} tags allowed.`);

// REST validators

export const userIdParamSchema = z.object({
  params: z
    .object({
      userId: objectIdString,
    })
    .strict(),
});

export const roomIdParamSchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
});

export const roomMemberParamsSchema = z.object({
  params: z
    .object({
      id: objectIdString,
      userId: objectIdString,
    })
    .strict(),
});

export const messageIdParamSchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
});

export const messagesCursorQuerySchema = z.object({
  query: z
    .object({
      before: z
        .preprocess(
          (val) => (val === '' || val === undefined ? undefined : val),
          objectIdString.optional(),
        )
        .optional(),
      limit: optionalPositiveInt(
        CHAT_MESSAGES_DEFAULT_LIMIT,
        CHAT_MESSAGES_MAX_LIMIT,
      ),
    })
    .strict(),
});

export const dmMessagesSchema = z.object({
  params: userIdParamSchema.shape.params,
  query: messagesCursorQuerySchema.shape.query,
});

export const roomMessagesSchema = z.object({
  params: roomIdParamSchema.shape.params,
  query: messagesCursorQuerySchema.shape.query,
});

export const browseRoomsSchema = z.object({
  query: z
    .object({
      q: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v).slice(0, 80) : ''),
          z.string().max(80),
        )
        .default(''),
      tag: z
        .preprocess(
          (v) =>
            typeof v === 'string'
              ? sanitizeText(v).slice(0, ROOM_TAG_MAX)
              : '',
          z.string().max(ROOM_TAG_MAX),
        )
        .default(''),
      page: optionalPositiveInt(1, 500),
      limit: optionalPositiveInt(
        ROOM_BROWSE_DEFAULT_LIMIT,
        ROOM_BROWSE_MAX_LIMIT,
      ),
    })
    .strict(),
});

export const createRoomSchema = z.object({
  body: z
    .object({
      name: z.preprocess(
        (v) => (typeof v === 'string' ? sanitizeText(v) : v),
        z
          .string({ required_error: 'Room name is required' })
          .min(
            ROOM_NAME_MIN,
            `Room name must be at least ${ROOM_NAME_MIN} characters.`,
          )
          .max(
            ROOM_NAME_MAX,
            `Room name cannot exceed ${ROOM_NAME_MAX} characters.`,
          ),
      ),
      topic: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : ''),
          z
            .string()
            .max(
              ROOM_TOPIC_MAX,
              `Topic cannot exceed ${ROOM_TOPIC_MAX} characters.`,
            ),
        )
        .default(''),
      tags: tagsSchema.default([]),
      visibility: z.enum(ROOM_VISIBILITIES).default('public'),
      maxMembers: z
        .number()
        .int()
        .min(ROOM_MIN_MEMBERS)
        .max(ROOM_MAX_MEMBERS_CAP)
        .default(ROOM_DEFAULT_MAX_MEMBERS),
    })
    .strict(),
});

export const updateRoomSchema = z.object({
  params: roomIdParamSchema.shape.params,
  body: z
    .object({
      name: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : v),
          z.string().min(ROOM_NAME_MIN).max(ROOM_NAME_MAX),
        )
        .optional(),
      topic: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : v),
          z.string().max(ROOM_TOPIC_MAX),
        )
        .optional(),
      tags: tagsSchema.optional(),
      visibility: z.enum(ROOM_VISIBILITIES).optional(),
      maxMembers: z
        .number()
        .int()
        .min(ROOM_MIN_MEMBERS)
        .max(ROOM_MAX_MEMBERS_CAP)
        .optional(),
    })
    .strict()
    .refine(
      (data) => Object.keys(data).length > 0,
      'At least one room field must be provided.',
    ),
});

export const joinByCodeSchema = z.object({
  body: z
    .object({
      code: z
        .string({ required_error: 'Invite code is required' })
        .trim()
        .min(1, 'Invite code is required')
        .max(ROOM_INVITE_CODE_LENGTH + 4),
    })
    .strict(),
});

export const transferRoomSchema = z.object({
  params: roomIdParamSchema.shape.params,
  body: z
    .object({
      userId: objectIdString,
    })
    .strict(),
});

export const markReadBodySchema = z
  .object({
    scope: z.enum(['dm', 'room']),
    targetId: objectIdString,
    lastMessageId: objectIdString.optional(),
  })
  .strict();

export const markReadRequestSchema = z.object({
  body: markReadBodySchema,
});

export const presenceQuerySchema = z.object({
  query: z
    .object({
      ids: z
        .string()
        .default('')
        .transform((raw) =>
          raw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        )
        .refine(
          (arr) => arr.length <= PRESENCE_MAX_IDS,
          `Maximum ${PRESENCE_MAX_IDS} ids allowed per request.`,
        )
        .refine(
          (arr) => arr.every((id) => /^[0-9a-fA-F]{24}$/.test(id)),
          'All presence ids must be valid identifiers.',
        ),
    })
    .strict(),
});

// Socket event payload validators

export const socketDmSendSchema = z
  .object({
    toUserId: objectIdString,
    text: messageTextSchema,
    clientId: clientIdSchema,
  })
  .strict();

export const socketRoomSendSchema = z
  .object({
    roomId: objectIdString,
    text: messageTextSchema,
    clientId: clientIdSchema,
  })
  .strict();

export const socketRoomChannelSchema = z
  .object({
    roomId: objectIdString,
  })
  .strict();

export const socketTypingSchema = z
  .object({
    scope: z.enum(['dm', 'room']),
    targetId: objectIdString,
    isTyping: z.boolean(),
  })
  .strict();

export const socketReadSchema = markReadBodySchema;
