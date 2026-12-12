import {
  Briefcase,
  Compass,
  FolderKanban,
  GraduationCap,
  Layers,
  MessageSquare,
  Route,
  ShieldCheck,
  Users,
} from 'lucide-react';

export const PERSONAS = [
  {
    id: 'student',
    label: 'Student',
    icon: GraduationCap,
    cards: [
      {
        id: 'student-verify',
        title: 'Verify what you know',
        caption:
          'Take focused skill checks and turn self-taught practice into verified fundamentals.',
        tone: 'accent',
        visualType: 'assessment',
      },
      {
        id: 'student-roadmap',
        title: 'Follow a clear roadmap',
        caption:
          'Break big topics into weekly milestones tailored to your current level and goals.',
        tone: 'indigo',
        visualType: 'roadmap',
      },
      {
        id: 'student-rooms',
        title: 'Study with peers',
        caption:
          'Join focused study rooms, ship group projects, and stay consistent together.',
        tone: 'amber',
        visualType: 'room',
      },
    ],
  },
  {
    id: 'mentor',
    label: 'Mentor',
    icon: Compass,
    cards: [
      {
        id: 'mentor-match',
        title: 'Guide motivated learners',
        caption:
          'Connect with students whose goals and learning tracks align with your craft.',
        tone: 'accent',
        visualType: 'matching',
      },
      {
        id: 'mentor-sessions',
        title: 'Host structured sessions',
        caption:
          'Share office hours, review real project boards, and give feedback that sticks.',
        tone: 'amber',
        visualType: 'sessions',
      },
      {
        id: 'mentor-opps',
        title: 'Share real opportunities',
        caption:
          'Post internships, apprenticeships, and referrals directly to prepared learners.',
        tone: 'indigo',
        visualType: 'opportunities',
      },
    ],
  },
  {
    id: 'job-seeker',
    label: 'Job seeker',
    icon: Briefcase,
    cards: [
      {
        id: 'job-resume',
        title: 'Refine your resume',
        caption:
          'Spot missing evidence against target roles and sharpen how you present your work.',
        tone: 'indigo',
        visualType: 'resume',
      },
      {
        id: 'job-fit',
        title: 'See your skill gaps',
        caption:
          'Compare live job requirements against your verified skills before you apply.',
        tone: 'accent',
        visualType: 'fit',
      },
      {
        id: 'job-track',
        title: 'Track every application',
        caption:
          'Keep interviews, follow-ups, and mentor referrals organized in one calm pipeline.',
        tone: 'amber',
        visualType: 'tracker',
      },
    ],
  },
];

export const FEATURE_SECTIONS = [
  {
    id: 'connect',
    eyebrow: 'Connect',
    icon: Users,
    headlinePrefix: 'Find peers who match your',
    headlineAccent: 'pace',
    description:
      'Discover study partners and mentors based on shared skills, availability, and goals instead of noisy social feeds.',
    urlLabel: 'skillsync.app/network',
    visual: 'connect',
  },
  {
    id: 'learn',
    eyebrow: 'Learn',
    icon: Route,
    headlinePrefix: 'Follow roadmaps built for',
    headlineAccent: 'mastery',
    description:
      'Pair short skill assessments with structured milestones so every study session moves you forward with clarity.',
    urlLabel: 'skillsync.app/roadmaps',
    visual: 'learn',
  },
  {
    id: 'build',
    eyebrow: 'Build',
    icon: FolderKanban,
    headlinePrefix: 'Ship real projects in',
    headlineAccent: 'study rooms',
    description:
      'Collaborate in real-time rooms with shared Kanban boards to turn coursework into concrete portfolio work.',
    urlLabel: 'skillsync.app/projects',
    visual: 'build',
  },
  {
    id: 'work',
    eyebrow: 'Work',
    icon: Briefcase,
    headlinePrefix: 'Turn verified skills into',
    headlineAccent: 'offers',
    description:
      'Inspect role alignment, close targeted skill gaps, and manage applications alongside mentor-shared openings.',
    urlLabel: 'skillsync.app/careers',
    visual: 'work',
  },
];

export const WORKSPACE_CAPABILITIES = [
  { icon: ShieldCheck, label: 'Skill checks' },
  { icon: Route, label: 'Study roadmaps' },
  { icon: MessageSquare, label: 'Study rooms' },
  { icon: FolderKanban, label: 'Project boards' },
  { icon: Layers, label: 'Resume review' },
  { icon: Briefcase, label: 'Career tracker' },
];
