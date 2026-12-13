import { z } from 'zod';
import {
  EXPLORE_PROJECTS_DEFAULT_LIMIT,
  EXPLORE_PROJECTS_MAX_LIMIT,
  PROJECT_DEFAULT_MAX_MEMBERS,
  PROJECT_DESCRIPTION_MAX,
  PROJECT_INVITE_MESSAGE_MAX,
  PROJECT_LOOKING_FOR_MAX_LEN,
  PROJECT_MAX_LOOKING_FOR,
  PROJECT_MAX_MEMBERS_CAP,
  PROJECT_MIN_MEMBERS,
  PROJECT_STATUSES,
  PROJECT_TITLE_MAX,
  PROJECT_TITLE_MIN,
  PROJECT_VISIBILITIES,
  TASK_COLUMNS,
  TASK_DESCRIPTION_MAX,
  TASK_LABEL_MAX_LEN,
  TASK_MAX_LABELS,
  TASK_PRIORITIES,
  TASK_TITLE_MAX,
  TASK_TITLE_MIN,
} from '../config/projects.js';
import { sanitizeMultilineText, sanitizeText } from '../utils/sanitize.js';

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

const lookingForSchema = z
  .array(
    z.preprocess(
      (v) => (typeof v === 'string' ? sanitizeText(v) : v),
      z
        .string()
        .min(1, 'Skill name cannot be empty.')
        .max(
          PROJECT_LOOKING_FOR_MAX_LEN,
          `Skill name cannot exceed ${PROJECT_LOOKING_FOR_MAX_LEN} characters.`,
        ),
    ),
  )
  .max(
    PROJECT_MAX_LOOKING_FOR,
    `Maximum ${PROJECT_MAX_LOOKING_FOR} skills allowed in lookingFor.`,
  );

const taskLabelsSchema = z
  .array(
    z.preprocess(
      (v) => (typeof v === 'string' ? sanitizeText(v) : v),
      z
        .string()
        .min(1, 'Label cannot be empty.')
        .max(
          TASK_LABEL_MAX_LEN,
          `Label cannot exceed ${TASK_LABEL_MAX_LEN} characters.`,
        ),
    ),
  )
  .max(TASK_MAX_LABELS, `Maximum ${TASK_MAX_LABELS} labels allowed per task.`);

const dueDateSchema = z.preprocess(
  (val) => {
    if (val === '' || val === undefined) return null;
    if (val === null) return null;
    return val;
  },
  z
    .union([
      z.null(),
      z
        .string()
        .trim()
        .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid due date.'),
    ])
    .optional(),
);

export const projectIdParamSchema = z.object({
  params: z
    .object({
      id: objectIdString,
    })
    .strict(),
});

export const inviteIdParamSchema = z.object({
  params: z
    .object({
      inviteId: objectIdString,
    })
    .strict(),
});

export const projectMemberParamsSchema = z.object({
  params: z
    .object({
      id: objectIdString,
      userId: objectIdString,
    })
    .strict(),
});

export const taskParamsSchema = z.object({
  params: z
    .object({
      id: objectIdString,
      taskId: objectIdString,
    })
    .strict(),
});

export const listMyProjectsSchema = z.object({
  query: z
    .object({
      status: z
        .enum([...PROJECT_STATUSES, 'all'])
        .optional()
        .default('active'),
    })
    .strict(),
});

export const exploreProjectsSchema = z.object({
  query: z
    .object({
      q: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v).slice(0, 80) : ''),
          z.string().max(80),
        )
        .default(''),
      skill: z
        .preprocess(
          (v) =>
            typeof v === 'string'
              ? sanitizeText(v).slice(0, PROJECT_LOOKING_FOR_MAX_LEN)
              : '',
          z.string().max(PROJECT_LOOKING_FOR_MAX_LEN),
        )
        .default(''),
      page: optionalPositiveInt(1, 500),
      limit: optionalPositiveInt(
        EXPLORE_PROJECTS_DEFAULT_LIMIT,
        EXPLORE_PROJECTS_MAX_LIMIT,
      ),
    })
    .strict(),
});

export const createProjectSchema = z.object({
  body: z
    .object({
      title: z.preprocess(
        (v) => (typeof v === 'string' ? sanitizeText(v) : v),
        z
          .string({ required_error: 'Project title is required' })
          .min(
            PROJECT_TITLE_MIN,
            `Title must be at least ${PROJECT_TITLE_MIN} characters.`,
          )
          .max(
            PROJECT_TITLE_MAX,
            `Title cannot exceed ${PROJECT_TITLE_MAX} characters.`,
          ),
      ),
      description: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : ''),
          z
            .string()
            .max(
              PROJECT_DESCRIPTION_MAX,
              `Description cannot exceed ${PROJECT_DESCRIPTION_MAX} characters.`,
            ),
        )
        .default(''),
      visibility: z.enum(PROJECT_VISIBILITIES).default('private'),
      lookingFor: lookingForSchema.default([]),
      maxMembers: z
        .number()
        .int()
        .min(PROJECT_MIN_MEMBERS)
        .max(PROJECT_MAX_MEMBERS_CAP)
        .default(PROJECT_DEFAULT_MAX_MEMBERS),
    })
    .strict(),
});

export const updateProjectSchema = z.object({
  params: projectIdParamSchema.shape.params,
  body: z
    .object({
      version: z.number().int().min(1),
      title: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : v),
          z.string().min(PROJECT_TITLE_MIN).max(PROJECT_TITLE_MAX),
        )
        .optional(),
      description: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
          z.string().max(PROJECT_DESCRIPTION_MAX),
        )
        .optional(),
      visibility: z.enum(PROJECT_VISIBILITIES).optional(),
      lookingFor: lookingForSchema.optional(),
      maxMembers: z
        .number()
        .int()
        .min(PROJECT_MIN_MEMBERS)
        .max(PROJECT_MAX_MEMBERS_CAP)
        .optional(),
    })
    .strict()
    .refine(
      (data) =>
        Object.keys(data).some((k) => k !== 'version'),
      'At least one project field must be provided.',
    ),
});

export const updateProjectStatusSchema = z.object({
  params: projectIdParamSchema.shape.params,
  body: z
    .object({
      status: z.enum(PROJECT_STATUSES),
    })
    .strict(),
});

export const transferProjectSchema = z.object({
  params: projectIdParamSchema.shape.params,
  body: z
    .object({
      userId: objectIdString,
    })
    .strict(),
});

export const deleteProjectSchema = z.object({
  params: projectIdParamSchema.shape.params,
  body: z
    .object({
      confirmTitle: z
        .string({ required_error: 'Confirmation title is required' })
        .trim()
        .min(1, 'Please type the project title to confirm deletion.')
        .max(PROJECT_TITLE_MAX + 20),
    })
    .strict(),
});

export const createJoinRequestSchema = z.object({
  params: projectIdParamSchema.shape.params,
  body: z
    .object({
      message: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : ''),
          z.string().max(PROJECT_INVITE_MESSAGE_MAX),
        )
        .default(''),
    })
    .strict()
    .default({ message: '' }),
});

export const createProjectInviteSchema = z.object({
  params: projectIdParamSchema.shape.params,
  body: z
    .object({
      userId: objectIdString,
      message: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : ''),
          z.string().max(PROJECT_INVITE_MESSAGE_MAX),
        )
        .default(''),
    })
    .strict(),
});

export const createTaskSchema = z.object({
  params: projectIdParamSchema.shape.params,
  body: z
    .object({
      title: z.preprocess(
        (v) => (typeof v === 'string' ? sanitizeText(v) : v),
        z
          .string({ required_error: 'Task title is required' })
          .min(
            TASK_TITLE_MIN,
            `Title must be at least ${TASK_TITLE_MIN} characters.`,
          )
          .max(
            TASK_TITLE_MAX,
            `Title cannot exceed ${TASK_TITLE_MAX} characters.`,
          ),
      ),
      description: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : ''),
          z.string().max(TASK_DESCRIPTION_MAX),
        )
        .default(''),
      column: z.enum(TASK_COLUMNS).default('todo'),
      priority: z.enum(TASK_PRIORITIES).default('medium'),
      assignee: z
        .union([z.null(), objectIdString])
        .optional()
        .default(null),
      labels: taskLabelsSchema.default([]),
      dueDate: dueDateSchema,
    })
    .strict(),
});

export const updateTaskSchema = z.object({
  params: taskParamsSchema.shape.params,
  body: z
    .object({
      version: z.number().int().min(1),
      title: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeText(v) : v),
          z.string().min(TASK_TITLE_MIN).max(TASK_TITLE_MAX),
        )
        .optional(),
      description: z
        .preprocess(
          (v) => (typeof v === 'string' ? sanitizeMultilineText(v) : v),
          z.string().max(TASK_DESCRIPTION_MAX),
        )
        .optional(),
      column: z.enum(TASK_COLUMNS).optional(),
      priority: z.enum(TASK_PRIORITIES).optional(),
      assignee: z.union([z.null(), objectIdString]).optional(),
      labels: taskLabelsSchema.optional(),
      dueDate: dueDateSchema,
    })
    .strict()
    .refine(
      (data) => Object.keys(data).some((k) => k !== 'version'),
      'At least one task field must be provided.',
    ),
});

export const moveTaskSchema = z.object({
  params: taskParamsSchema.shape.params,
  body: z
    .object({
      column: z.enum(TASK_COLUMNS),
      beforeTaskId: objectIdString.nullable().optional(),
      afterTaskId: objectIdString.nullable().optional(),
      version: z.number().int().min(1),
    })
    .strict(),
});

export const socketProjectChannelSchema = z
  .object({
    projectId: objectIdString,
  })
  .strict();
