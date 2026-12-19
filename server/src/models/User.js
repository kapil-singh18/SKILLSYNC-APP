import mongoose from 'mongoose';

export const SKILL_LEVELS = ['beginner', 'intermediate', 'advanced'];
export const AVAILABILITY_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const AVAILABILITY_SLOTS = ['morning', 'afternoon', 'evening', 'night'];

const profileSkillSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    key: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 60,
    },
    level: {
      type: String,
      enum: SKILL_LEVELS,
      default: 'beginner',
    },
    verified: {
      type: Boolean,
      default: false,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false },
);

const availabilitySlotSchema = new mongoose.Schema(
  {
    day: {
      type: String,
      enum: AVAILABILITY_DAYS,
      required: true,
    },
    slot: {
      type: String,
      enum: AVAILABILITY_SLOTS,
      required: true,
    },
  },
  { _id: false },
);

const educationSchema = new mongoose.Schema(
  {
    institution: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    fieldOfStudy: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    graduationYear: {
      type: Number,
      min: 1980,
      max: 2100,
      default: null,
    },
  },
  { _id: false },
);

const linksSchema = new mongoose.Schema(
  {
    github: {
      type: String,
      trim: true,
      default: '',
    },
    linkedin: {
      type: String,
      trim: true,
      default: '',
    },
    portfolio: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false },
);

const avatarSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      trim: true,
      default: '',
    },
    publicId: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false },
);

const mentorSchema = new mongoose.Schema(
  {
    expertise: {
      type: [String],
      default: [],
    },
    yearsOfExperience: {
      type: Number,
      min: 0,
      max: 50,
      default: null,
    },
    statement: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    acceptingMentees: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false },
);

const profileSchema = new mongoose.Schema(
  {
    headline: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 600,
      default: '',
    },
    location: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    timezone: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    education: {
      type: educationSchema,
      default: () => ({}),
    },
    skills: {
      type: [profileSkillSchema],
      default: [],
    },
    interests: {
      type: [String],
      default: [],
    },
    learningGoals: {
      type: [String],
      default: [],
    },
    availability: {
      type: [availabilitySlotSchema],
      default: [],
    },
    links: {
      type: linksSchema,
      default: () => ({}),
    },
    avatar: {
      type: avatarSchema,
      default: () => ({}),
    },
    isDiscoverable: {
      type: Boolean,
      default: true,
    },
    mentor: {
      type: mentorSchema,
      default: () => ({}),
    },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['learner', 'mentor', 'admin'],
      default: 'learner',
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationTokenHash: {
      type: String,
      select: false,
    },
    emailVerificationExpires: {
      type: Date,
      select: false,
    },
    passwordResetTokenHash: {
      type: String,
      select: false,
    },
    passwordResetExpires: {
      type: Date,
      select: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockUntil: {
      type: Date,
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    lastVerificationEmailAt: {
      type: Date,
      default: null,
    },
    lastPasswordResetEmailAt: {
      type: Date,
      default: null,
    },
    profile: {
      type: profileSchema,
      default: () => ({}),
    },
    onboarding: {
      type: new mongoose.Schema(
        {
          status: {
            type: String,
            enum: ['pending', 'completed', 'skipped'],
            default: 'completed',
          },
          step: {
            type: Number,
            min: 0,
            max: 10,
            default: 0,
          },
        },
        { _id: false },
      ),
      default: () => ({ status: 'completed', step: 0 }),
    },
  },
  {
    timestamps: true,
  },
);

userSchema.index({ role: 1, isActive: 1, emailVerified: 1 });
userSchema.index({ name: 1 });
userSchema.index({ 'profile.skills.key': 1 });
userSchema.index({ 'profile.isDiscoverable': 1 });

userSchema.methods.toSafeJSON = function toSafeJSON() {
  const onboarding = this.onboarding || {};
  const status =
    onboarding.status === 'pending' ||
    onboarding.status === 'completed' ||
    onboarding.status === 'skipped'
      ? onboarding.status
      : 'completed';
  const rawStep = typeof onboarding.step === 'number' ? onboarding.step : 0;
  const step = Math.min(10, Math.max(0, Math.round(rawStep)));

  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    emailVerified: this.emailVerified,
    isActive: this.isActive,
    avatarUrl: this.profile?.avatar?.url || '',
    onboarding: { status, step },
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

/**
 * Returns a strict whitelist of publicly visible profile fields.
 * Never exposes email, auth secrets, tokenVersion, avatar.publicId,
 * isDiscoverable, or mentor settings when the user's role is not "mentor".
 */
userSchema.methods.toPublicJSON = function toPublicJSON() {
  const profile = this.profile || {};
  const education = profile.education || {};
  const links = profile.links || {};
  const avatar = profile.avatar || {};

  const publicProfile = {
    headline: profile.headline || '',
    bio: profile.bio || '',
    location: profile.location || '',
    timezone: profile.timezone || '',
    education: {
      institution: education.institution || '',
      fieldOfStudy: education.fieldOfStudy || '',
      graduationYear: education.graduationYear ?? null,
    },
    skills: Array.isArray(profile.skills)
      ? profile.skills.map((skill) => ({
          name: skill.name,
          key: skill.key,
          level: skill.level,
          verified: Boolean(skill.verified),
          verifiedAt: skill.verifiedAt || null,
        }))
      : [],
    interests: Array.isArray(profile.interests) ? [...profile.interests] : [],
    learningGoals: Array.isArray(profile.learningGoals)
      ? [...profile.learningGoals]
      : [],
    availability: Array.isArray(profile.availability)
      ? profile.availability.map((item) => ({
          day: item.day,
          slot: item.slot,
        }))
      : [],
    links: {
      github: links.github || '',
      linkedin: links.linkedin || '',
      portfolio: links.portfolio || '',
    },
    avatar: {
      url: avatar.url || '',
    },
  };

  if (this.role === 'mentor') {
    const mentor = profile.mentor || {};
    publicProfile.mentor = {
      expertise: Array.isArray(mentor.expertise) ? [...mentor.expertise] : [],
      yearsOfExperience: mentor.yearsOfExperience ?? null,
      statement: mentor.statement || '',
      acceptingMentees:
        typeof mentor.acceptingMentees === 'boolean'
          ? mentor.acceptingMentees
          : true,
    };
  }

  return {
    id: this._id.toString(),
    name: this.name,
    role: this.role,
    createdAt: this.createdAt,
    profile: publicProfile,
  };
};

const User = mongoose.model('User', userSchema);

export default User;

