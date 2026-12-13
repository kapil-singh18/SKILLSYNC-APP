export const PROJECT_STATUSES = ['active', 'completed', 'archived'];
export const PROJECT_VISIBILITIES = ['private', 'public'];
export const PROJECT_MEMBER_ROLES = ['owner', 'member'];

export const TASK_COLUMNS = ['todo', 'in_progress', 'review', 'done'];
export const TASK_PRIORITIES = ['low', 'medium', 'high'];

export const PROJECT_INVITE_KINDS = ['invite', 'request'];
export const PROJECT_INVITE_STATUSES = ['pending', 'accepted', 'declined', 'cancelled'];

export const PROJECT_TITLE_MIN = 3;
export const PROJECT_TITLE_MAX = 80;
export const PROJECT_DESCRIPTION_MAX = 1000;
export const PROJECT_MIN_MEMBERS = 2;
export const PROJECT_MAX_MEMBERS_CAP = 20;
export const PROJECT_DEFAULT_MAX_MEMBERS = 8;
export const PROJECT_MAX_LOOKING_FOR = 8;
export const PROJECT_LOOKING_FOR_MAX_LEN = 40;

export const PROJECT_MAX_ACTIVE_MEMBER = 10;
export const PROJECT_MAX_OWNED_ACTIVE = 5;
export const PROJECT_MAX_DAILY_CREATE = 5;
export const PROJECT_MAX_TASKS = 200;
export const PROJECT_MAX_PENDING_REQUESTS_USER = 3;
export const PROJECT_DECLINE_COOLDOWN_DAYS = 7;

export const TASK_TITLE_MIN = 2;
export const TASK_TITLE_MAX = 120;
export const TASK_DESCRIPTION_MAX = 1000;
export const TASK_MAX_LABELS = 5;
export const TASK_LABEL_MAX_LEN = 24;

export const PROJECT_INVITE_MESSAGE_MAX = 300;

export const TASK_POSITION_STEP = 1024;
export const TASK_POSITION_EPSILON = 0.001;

export const EXPLORE_PROJECTS_DEFAULT_LIMIT = 12;
export const EXPLORE_PROJECTS_MAX_LIMIT = 30;
export const MY_TASKS_DEFAULT_LIMIT = 20;
export const MY_TASKS_MAX_LIMIT = 20;

export const PROJECT_READ_RATE_LIMIT = 240;
