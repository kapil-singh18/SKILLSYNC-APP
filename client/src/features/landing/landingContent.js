import {
  Bell,
  Briefcase,
  CalendarClock,
  ClipboardList,
  Compass,
  FileText,
  FolderKanban,
  GraduationCap,
  MessageSquare,
  Route,
  ShieldCheck,
  Users,
} from 'lucide-react';

export const PERSONAS = [
  {
    id: 'learner',
    label: 'Learner',
    icon: GraduationCap,
    cards: [
      {
        id: 'learner-verify',
        title: 'Verify skills through assessments',
        caption:
          'Complete timed, structured assessments to earn verified skill badges on your profile.',
        tone: 'accent',
        visualType: 'assessment',
      },
      {
        id: 'learner-roadmap',
        title: 'Follow AI learning roadmaps',
        caption:
          'Generate phased weekly study plans tailored to your current level, goals, and weekly hours.',
        tone: 'indigo',
        visualType: 'roadmap',
      },
      {
        id: 'learner-rooms',
        title: 'Chat & build in study rooms',
        caption:
          'Message peers in real time, join topic-based study rooms, and collaborate on team Kanban boards.',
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
        title: 'AI peer & mentor matching',
        caption:
          'Connect with learners whose skills, goals, and availability align, complete with clear match explanations.',
        tone: 'accent',
        visualType: 'matching',
      },
      {
        id: 'mentor-sessions',
        title: 'Schedule mentor sessions',
        caption:
          'Publish weekly availability in your timezone, confirm 1-on-1 bookings, and send reminders with meeting links.',
        tone: 'amber',
        visualType: 'sessions',
      },
      {
        id: 'mentor-opps',
        title: 'Post mentor opportunities',
        caption:
          'Share internships, part-time roles, projects, or referrals and review learner applications directly.',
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
        title: 'AI resume analysis',
        caption:
          'Upload a PDF or DOCX resume to extract skills, strengths, gaps, role suggestions, and improvement tips.',
        tone: 'indigo',
        visualType: 'resume',
      },
      {
        id: 'job-fit',
        title: 'Live jobs with fit & skill gaps',
        caption:
          'Browse live listings with deterministic fit scores comparing each role against your profile and resume.',
        tone: 'accent',
        visualType: 'fit',
      },
      {
        id: 'job-track',
        title: 'Application tracker',
        caption:
          'Track external job applications and mentor-posted opportunity applications across one pipeline.',
        tone: 'amber',
        visualType: 'tracker',
      },
    ],
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Build your profile and verify skills',
    description:
      'Set your learner or mentor role, add skills and goals, upload your resume if you are job hunting, and run assessments to mark skills verified.',
  },
  {
    step: '02',
    title: 'Match, plan, and collaborate',
    description:
      'Review AI-explained peer and mentor matches, generate a phased learning roadmap, join real-time chat or study rooms, and work together on Kanban boards.',
  },
  {
    step: '03',
    title: 'Apply, book sessions, and track progress',
    description:
      'Compare live job suggestions against your skill gaps, apply to mentor opportunities, track applications, and book 1-on-1 sessions with email reminders.',
  },
];

export const FEATURE_SECTIONS = [
  {
    id: 'connect',
    eyebrow: 'Connect',
    icon: Users,
    headlinePrefix: 'Peer and mentor matching with',
    headlineAccent: 'clear explanations',
    description:
      'Discover peers and mentors ranked by shared skills, goals, and availability, paired with concise explanations for every match. Send connection or mentorship requests and manage blocks safely.',
    urlLabel: 'skillsync.app/network',
    visual: 'connect',
  },
  {
    id: 'learn',
    eyebrow: 'Learn',
    icon: Route,
    headlinePrefix: 'Verified skills and AI roadmaps built for',
    headlineAccent: 'steady progress',
    description:
      'Take structured skill assessments to verify what you know, then turn your target role and weekly schedule into a phased AI roadmap you can check off step by step.',
    urlLabel: 'skillsync.app/roadmaps',
    visual: 'learn',
  },
  {
    id: 'build',
    eyebrow: 'Build',
    icon: FolderKanban,
    headlinePrefix: 'Real-time chat, study rooms, and',
    headlineAccent: 'team Kanban boards',
    description:
      'Move straight from discussion to execution with direct messages, public or private study rooms, and collaborative projects featuring drag-and-drop Kanban boards and linked team chat.',
    urlLabel: 'skillsync.app/projects',
    visual: 'build',
  },
  {
    id: 'work',
    eyebrow: 'Work',
    icon: Briefcase,
    headlinePrefix: 'Resume analysis, live jobs, and',
    headlineAccent: 'mentor opportunities',
    description:
      'Analyze your PDF or DOCX resume (with contact details redacted before AI analysis), browse live job suggestions with fit scores and skill gaps, track external applications, and apply to mentor-posted openings.',
    urlLabel: 'skillsync.app/jobs',
    visual: 'work',
  },
];

export const WORKSPACE_CAPABILITIES = [
  { icon: ShieldCheck, label: 'Verified skill assessments' },
  { icon: Route, label: 'AI learning roadmaps' },
  { icon: MessageSquare, label: 'Real-time chat & rooms' },
  { icon: FolderKanban, label: 'Team Kanban projects' },
  { icon: FileText, label: 'AI resume analysis' },
  { icon: Briefcase, label: 'Live jobs & fit scores' },
  { icon: ClipboardList, label: 'Application tracking' },
  { icon: CalendarClock, label: 'Mentor sessions & reminders' },
  { icon: Bell, label: 'In-app & email notifications' },
];

export const FAQ_ITEMS = [
  {
    question: 'Is SkillSync free to use?',
    answer:
      'Yes. This project has no paid plans, subscriptions, or checkout flows. All built-in modules are available to verified accounts subject to fair-use rate limits.',
  },
  {
    question: 'How are skills verified?',
    answer:
      'Skills are marked verified on your profile when you pass a timed, structured SkillSync assessment for that skill. Assessment questions are AI-generated and can be flagged by users for review.',
  },
  {
    question: 'How is my data used with AI features?',
    answer:
      'SkillSync sends only the specific context needed for the feature you invoke (such as selected skill names, roadmap goals, or match summaries) to Google Gemini on the server. When analyzing resumes, emails, phone numbers, URLs, and street addresses are redacted before the text is sent to the AI model.',
  },
  {
    question: 'Who can see my resume?',
    answer:
      'Only you can view your uploaded resumes and AI analysis by default. If you attach a resume while applying to a mentor-posted opportunity inside SkillSync, that mentor can open a short-lived signed link to review your application, and every access is logged.',
  },
  {
    question: 'What happens to my data?',
    answer:
      'Account and workspace data is stored in MongoDB Atlas, uploaded avatars and resumes are stored in Cloudinary, transactional emails are delivered via Brevo, and live job listings come from Adzuna. Notifications auto-expire after 90 days and cached job searches expire after 3 days. Self-service account deletion and data export are not built yet.',
  },
  {
    question: 'How do mentors get verified as mentors?',
    answer:
      'Mentor status is currently self-declared plus profile completeness checks (expertise, experience, statement, and timezone) rather than external identity or employment verification. Admins can pause mentor intake or moderate reported opportunities.',
  },
  {
    question: 'What are the current limits?',
    answer:
      'To stay reliable on free-tier infrastructure, the app enforces rate limits across uploads, AI generations, and job searches. On sleeping free-tier servers, cold starts may briefly delay first requests and pause background email/session reminder sweeps until the server wakes up. Scanned image-only resumes are not supported (no OCR).',
  },
];
