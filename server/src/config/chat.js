export const CHAT_MESSAGE_MIN_LENGTH = 1;
export const CHAT_MESSAGE_MAX_LENGTH = 2000;
export const CHAT_LAST_MESSAGE_PREVIEW_LENGTH = 120;
export const CHAT_CLIENT_ID_MAX_LENGTH = 64;
export const CHAT_MESSAGES_DEFAULT_LIMIT = 30;
export const CHAT_MESSAGES_MAX_LIMIT = 50;

export const ROOM_VISIBILITIES = ['public', 'private'];
export const ROOM_STATUSES = ['active', 'archived'];
export const ROOM_ROLES = ['owner', 'member'];
export const ROOM_NAME_MIN = 2;
export const ROOM_NAME_MAX = 60;
export const ROOM_TOPIC_MAX = 200;
export const ROOM_MAX_TAGS = 5;
export const ROOM_TAG_MAX = 30;
export const ROOM_MIN_MEMBERS = 2;
export const ROOM_MAX_MEMBERS_CAP = 50;
export const ROOM_DEFAULT_MAX_MEMBERS = 25;
export const ROOM_INVITE_CODE_LENGTH = 10;
export const ROOM_MAX_OWNED_PER_USER = 10;
export const ROOM_BROWSE_DEFAULT_LIMIT = 12;
export const ROOM_BROWSE_MAX_LIMIT = 30;
export const ROOM_JOIN_BY_CODE_LIMIT_HOUR = 10;

export const CHAT_READ_RATE_LIMIT = 120;
export const PRESENCE_MAX_IDS = 100;

export const SOCKET_MAX_CONNECTIONS_PER_USER = 5;
export const SOCKET_MSG_RATE_LIMIT_COUNT = 20;
export const SOCKET_MSG_RATE_LIMIT_WINDOW_MS = 10 * 1000;
export const SOCKET_MSG_RATE_LIMIT_MAX_VIOLATIONS = 5;
export const SOCKET_TOKEN_RECHECK_MS = 60 * 1000;
export const SOCKET_TYPING_THROTTLE_MS = 2 * 1000;
export const SOCKET_TYPING_TTL_MS = 6 * 1000;
export const SOCKET_MAX_HTTP_BUFFER_SIZE = 10 * 1024;
export const SOCKET_PING_INTERVAL = 25 * 1000;
export const SOCKET_PING_TIMEOUT = 20 * 1000;
