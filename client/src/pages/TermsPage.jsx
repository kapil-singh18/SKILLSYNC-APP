export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16 sm:py-24 flex flex-col gap-6">
      <div className="flex flex-col gap-2 border-b border-border-subtle pb-6">
        <span className="text-xs font-medium text-accent-text">Legal</span>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
          Terms of Service
        </h1>
      </div>
      <div className="flex flex-col gap-4 text-sm sm:text-base text-muted leading-relaxed">
        <p>
          SkillSync provides a collaborative peer learning, mentorship, and
          career readiness workspace. By using the platform, you agree to
          treat fellow learners and mentors respectfully and represent your
          skills honestly.
        </p>
        <p>
          Full legal terms will be published alongside user account registration
          in the next release module.
        </p>
      </div>
    </div>
  );
}
