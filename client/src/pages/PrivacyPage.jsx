import { LEGAL_DRAFT_NOTICE, LEGAL_EFFECTIVE_DATE } from '../lib/legal';

export default function PrivacyPage() {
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
          Privacy Policy
        </h1>
        <p className="text-xs text-muted">
          Last updated: {LEGAL_EFFECTIVE_DATE}
        </p>
      </div>

      <div className="flex flex-col gap-6 text-sm sm:text-base text-muted leading-relaxed">
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            1. Data we collect
          </h2>
          <p>
            When you create and use an account, SkillSync stores your name,
            email address, hashed password, role, profile details (headline,
            bio, skills, timezone, links, discoverability toggle, and optional
            mentor fields), uploaded avatar and resume files, assessment
            attempts, roadmaps, connections, blocks, chat messages, study room
            memberships, project boards, saved jobs, applications, session
            bookings, notifications, and admin audit logs for moderation actions.
          </p>
          <p>
            We do not sell your personal data, and we do not use third-party
            advertising trackers. Browser storage holds your theme preference
            and active authentication token.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            2. AI processing and third-party processors
          </h2>
          <p>SkillSync relies on the following external processors:</p>
          <ul className="list-disc pl-5 flex flex-col gap-1.5">
            <li>
              <strong className="text-foreground">Google Gemini</strong> —
              generates assessments, roadmaps, match explanations, resume
              analysis, and job-fit explanations. Before resume text is sent to
              Gemini, detected emails, phone numbers, URLs, and street
              addresses are redacted.
            </li>
            <li>
              <strong className="text-foreground">Cloudinary</strong> — stores
              uploaded profile avatars and private resume PDF/DOCX files.
              Resume downloads use short-lived signed URLs.
            </li>
            <li>
              <strong className="text-foreground">Brevo</strong> — delivers
              account verification, password reset, security notice,
              notification, unread-message reminder, and session reminder
              emails.
            </li>
            <li>
              <strong className="text-foreground">Adzuna</strong> — supplies
              live job search results based on your search query and selected
              country.
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            3. Retention
          </h2>
          <p>
            In-app notifications automatically expire after 90 days via a
            database TTL index. Cached job search results expire after 3 days.
            Admin audit logs are retained for 365 days. Account records remain
            stored until manually removed by a database administrator; there is
            not yet a self-service account deletion or data export tool.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            4. Emails and controls
          </h2>
          <p>
            Essential security and verification emails cannot be disabled.
            Optional notification and reminder emails follow your notification
            preferences, respect a daily cap of 10 emails per user, and include
            one-click unsubscribe links.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-foreground">
            5. Visibility and resume sharing
          </h2>
          <p>
            You can hide your profile from discovery via the discoverability
            toggle, and blocked users cannot match, message, or search you.
            Uploaded resumes are private to you unless you explicitly attach
            one to a mentor-posted opportunity application, in which case the
            opportunity poster receives temporary access logged in our access
            audit table.
          </p>
        </section>
      </div>
    </div>
  );
}
