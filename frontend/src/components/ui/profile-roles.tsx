import type { AppRole } from "@/lib/api";

const descriptions: Record<string, string> = {
  BLIND: "Zapisuje preferencję dla osób niewidomych i słabowidzących. Lista barier jest dostępna z klawiatury.",
  WHEELCHAIR: "Zapisuje preferencję dotyczącą mobilności. Na liście możesz sprawdzić informacje o zgłoszonych barierach.",
  VOLUNTEER:
    "Profil wolontariusza / audytora — możesz potwierdzać, odrzucać i zamykać zgłoszenia barier.",
};

export function ProfileRoles({ roles, value, onChange, disabled }: {
  roles: AppRole[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="grid gap-3" disabled={disabled}>
      <legend className="mb-2 text-sm font-medium">Profil dostępności</legend>
      {roles.map((role) => (
        <label key={role.id} className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border border-input bg-card p-4 has-checked:border-primary has-checked:bg-primary/5">
          <input type="radio" name="profile" value={role.code} checked={value === role.code}
            onChange={() => onChange(role.code)} required className="mt-1 size-5 shrink-0 accent-primary"
            aria-labelledby={"profile-name-" + role.id} aria-describedby={descriptions[role.code] ? 'profile-description-' + role.id : undefined} />
          <span>
            <span id={"profile-name-" + role.id} className="block font-medium">{role.name}</span>
            {descriptions[role.code] && (
              <span
                id={"profile-description-" + role.id}
                className="mt-1 block text-sm text-foreground/85"
              >
                {descriptions[role.code]}
              </span>
            )}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
