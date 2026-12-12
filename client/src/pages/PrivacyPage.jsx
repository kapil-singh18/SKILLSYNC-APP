export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-16 sm:py-24 flex flex-col gap-6">
      <div className="flex flex-col gap-2 border-b border-border-subtle pb-6">
        <span className="text-xs font-medium text-accent-text">Legal</span>
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
          Privacy Policy
        </h1>
      </div>
      <div className="flex flex-col gap-4 text-sm sm:text-base text-muted leading-relaxed">
        <p>
          SkillSync stores only your locally selected theme and navigation layout
          preferences in this release. No personal data is collected or tracked
          on public pages.
        </p>
        <p>
          Full account data handling and privacy disclosures will be published
          alongside authentication in Module 2.
        </p>
      </div>
    </div>
  );
}
