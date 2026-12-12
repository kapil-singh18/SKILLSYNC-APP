import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Button } from '../components/ui';
import {
  FEATURE_SECTIONS,
  PERSONAS,
  WORKSPACE_CAPABILITIES,
} from '../features/landing/landingContent';
import {
  FeatureStudioVisual,
  PersonaCardVisual,
} from '../features/landing/LandingVisuals';
import { useRevealOnScroll } from '../hooks/useRevealOnScroll';

function RevealSection({ id, className = '', children }) {
  const { ref, visible } = useRevealOnScroll();

  return (
    <section
      id={id}
      ref={ref}
      className={`transition-[opacity,transform] duration-300 ease-out ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
      } ${className}`}
    >
      {children}
    </section>
  );
}

export default function LandingPage() {
  const [selectedPersonaId, setSelectedPersonaId] = useState(PERSONAS[0].id);
  const navigate = useNavigate();

  const activePersona =
    PERSONAS.find((persona) => persona.id === selectedPersonaId) || PERSONAS[0];

  return (
    <div className="w-full">
      {/* Hero + Persona Get Started Row */}
      <section className="relative overflow-hidden studio-grid-bg">
        <div className="studio-hero-glow">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-16 sm:pt-24 pb-16 sm:pb-24">
            <div className="mx-auto max-w-3xl text-center flex flex-col items-center gap-5">
              <h1
                className="font-display font-bold tracking-tight text-foreground"
                style={{ fontSize: 'var(--text-display)', lineHeight: 1.08 }}
              >
                Learn together.{' '}
                <span className="text-accent-text">Grow faster.</span>
              </h1>
              <p className="text-base sm:text-lg text-muted max-w-xl leading-relaxed">
                A calm workspace for peer study rooms, verified skills, and
                mentorship built around real career growth.
              </p>

              {/* Persona chips */}
              <div
                role="group"
                aria-label="Choose your role"
                className="pt-3 flex flex-wrap items-center justify-center gap-2.5"
              >
                {PERSONAS.map((persona) => {
                  const Icon = persona.icon;
                  const isActive = persona.id === activePersona.id;
                  return (
                    <button
                      key={persona.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setSelectedPersonaId(persona.id)}
                      className={`inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-full border text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                        isActive
                          ? 'bg-accent-subtle border-accent text-foreground'
                          : 'bg-surface-raised border-border text-muted hover:text-foreground hover:border-muted/60'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? 'text-accent-text' : 'text-muted'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{persona.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Get Started Card Row */}
            <div className="mt-14 sm:mt-16">
              <div className="flex items-center justify-between gap-4 mb-5">
                <h2 className="font-display text-lg sm:text-xl font-semibold text-foreground tracking-tight">
                  Get started
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {activePersona.cards.map((card) => (
                  <Link
                    key={card.id}
                    to="/register"
                    className="group rounded-xl bg-surface border border-border p-4 flex flex-col gap-3.5 hover:border-muted/60 transition-colors duration-150"
                  >
                    <PersonaCardVisual
                      visualType={card.visualType}
                      tone={card.tone}
                    />
                    <div className="px-1 pb-1 flex flex-col gap-1">
                      <h3 className="font-display text-base font-semibold text-foreground group-hover:text-accent-text transition-colors duration-150">
                        {card.title}
                      </h3>
                      <p className="text-sm text-muted leading-relaxed">
                        {card.caption}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Sections: Connect, Learn, Build, Work */}
      {FEATURE_SECTIONS.map((feature, index) => {
        const EyebrowIcon = feature.icon;
        const isReversed = index % 2 === 1;

        return (
          <RevealSection
            key={feature.id}
            id={feature.id}
            className="border-t border-border-subtle py-20 sm:py-28"
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div
                className={`lg:col-span-5 flex flex-col gap-4 max-w-lg ${
                  isReversed ? 'lg:order-2' : ''
                }`}
              >
                <div className="inline-flex items-center gap-2 text-xs font-medium text-muted tracking-wide">
                  <EyebrowIcon
                    className="h-4 w-4 text-accent-text shrink-0"
                    aria-hidden="true"
                  />
                  <span>{feature.eyebrow}</span>
                </div>
                <h2
                  className="font-display font-bold tracking-tight text-foreground"
                  style={{ fontSize: 'var(--text-h1)', lineHeight: 1.12 }}
                >
                  {feature.headlinePrefix}{' '}
                  <span className="text-accent-text">
                    {feature.headlineAccent}
                  </span>
                </h2>
                <p className="text-base text-muted leading-relaxed">
                  {feature.description}
                </p>
              </div>

              <div
                className={`lg:col-span-7 ${
                  isReversed ? 'lg:order-1' : ''
                }`}
              >
                <FeatureStudioVisual
                  visual={feature.visual}
                  urlLabel={feature.urlLabel}
                />
              </div>
            </div>
          </RevealSection>
        );
      })}

      {/* Calm Studio Capabilities Grid */}
      <RevealSection className="border-t border-border-subtle py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-5 flex flex-col gap-4 max-w-lg">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-muted tracking-wide">
              <Sparkles
                className="h-4 w-4 text-accent-text shrink-0"
                aria-hidden="true"
              />
              <span>Workspace</span>
            </div>
            <h2
              className="font-display font-bold tracking-tight text-foreground"
              style={{ fontSize: 'var(--text-h1)', lineHeight: 1.12 }}
            >
              SkillSync adapts to your pace, and grows with{' '}
              <span className="text-accent-text">you</span>
            </h2>
            <p className="text-base text-muted leading-relaxed">
              Every capability lives in one quiet workspace, so you move from
              learning to shipped work without juggling scattered tools.
            </p>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {WORKSPACE_CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="rounded-lg bg-surface border border-border p-5 flex flex-col justify-between gap-6 min-h-[124px]"
                >
                  <Icon
                    className="h-5 w-5 text-muted shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-display text-sm font-semibold text-foreground">
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </RevealSection>

      {/* Closing CTA */}
      <RevealSection className="border-t border-border-subtle studio-grid-bg">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-24 sm:py-32 text-center flex flex-col items-center gap-6">
          <h2
            className="font-display font-bold tracking-tight text-foreground"
            style={{ fontSize: 'var(--text-display)', lineHeight: 1.1 }}
          >
            Ready to <span className="text-accent-text">grow</span>?
          </h2>
          <Button
            size="lg"
            onClick={() => navigate('/register')}
          >
            <span>Get started</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          <p className="text-xs text-muted tracking-wide">
            Free for students.
          </p>
        </div>
      </RevealSection>
    </div>
  );
}
