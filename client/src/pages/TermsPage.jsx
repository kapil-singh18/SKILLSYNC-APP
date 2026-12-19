import { LEGAL_DRAFT_NOTICE, LEGAL_EFFECTIVE_DATE } from '../lib/legal';

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16 sm:py-24 flex flex-col gap-8">
      <div
        role="note"
        className="rounded-lg border border-warning bg-warning-subtle px-4 py-3 text-sm text-foreground"
      >
        {LEGAL_DRAFT_NOTICE}
      </div>

      <div className="flex flex-col gap-2 border-b border-border-subtle pb-6">
        <span className="text-xs font-medium text-accent-text">Legal</span>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
          Terms of Service
        </h1>
        <p className="text-xs text-muted">
          Last updated: {LEGAL_EFFECTIVE_DATE}
        </p>
      </div>

      <div className="flex flex-col gap-6 text-sm sm:text-base text-muted leading-relaxed">
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            1. What SkillSync provides
          </h2>
          <p>
            SkillSync is a collaborative learning, mentorship, and career
            workspace providing peer and mentor matching, skill assessments, AI
            learning roadmaps, real-time chat and study rooms, team projects
            with Kanban boards, resume analysis, live job suggestions,
            application tracking, mentor-posted opportunities, and 1-on-1
            session booking.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            2. Accounts and acceptable use
          </h2>
          <p>
            You must verify your email address before accessing protected
            workspace features and keep your password secure. You agree not to
            harass other users, post misleading opportunities, scrape job or
            user listings, attempt to bypass rate limits, or upload malicious
            files. Administrators may suspend accounts, revoke active sessions,
            pause mentor intake, or remove reported opportunities that violate
            these expectations.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            3. Mentors and external meetings
          </h2>
          <p>
            Mentor profiles are currently self-declared alongside profile
            completeness checks and are not externally identity-verified. Mentor
            sessions take place outside SkillSync via the HTTPS meeting link a
            mentor provides. SkillSync does not process payments or handle
            employment agreements.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            4. AI-generated content and third-party data
          </h2>
          <p>
            Skill assessments, learning roadmaps, match explanations, resume
            feedback, and job-fit explanations are generated with Google Gemini
            and may contain mistakes or omissions. Live job listings are
            retrieved from Adzuna and link out to third-party sites whose terms
            govern those postings.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            5. Availability and limits
          </h2>
          <p>
            This application is provided as-is without uptime guarantees. Rate
            limits apply to uploads, AI generations, searches, and email
            notifications. Features may be changed, suspended, or removed as
            the project evolves.
          </p>
        </section>
      </div>
    </div>
  );
}
