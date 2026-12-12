import { Check, Circle } from 'lucide-react';
import { getPasswordRuleStatus } from './authSchemas';

export function PasswordRuleHints({ password = '', email = '', id }) {
  const rules = getPasswordRuleStatus(password, email);

  return (
    <ul
      id={id}
      aria-label="Password requirements"
      className="flex flex-col gap-1.5 pt-1"
    >
      {rules.map((rule) => (
        <li
          key={rule.id}
          className={`flex items-center gap-2 text-xs transition-colors duration-150 ${
            rule.met ? 'text-success-foreground' : 'text-muted'
          }`}
        >
          {rule.met ? (
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Circle className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
          )}
          <span>{rule.label}</span>
        </li>
      ))}
    </ul>
  );
}
