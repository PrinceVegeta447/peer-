import { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ProficiencyLevel, Skill, SkillSelectionPayload } from "@/types/profile";

interface SkillPickerProps {
  skills: Skill[];
  selected: SkillSelectionPayload[];
  onChange: (next: SkillSelectionPayload[]) => void;
  onSuggestSkill?: (name: string, category: string) => Promise<Skill>;
  showProficiency?: boolean;
  emptyLabel?: string;
}

const proficiencyOptions: Array<{ value: ProficiencyLevel; label: string }> = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

export function SkillPicker({
  skills,
  selected,
  onChange,
  onSuggestSkill,
  showProficiency = false,
  emptyLabel = "No skills selected yet.",
}: SkillPickerProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [suggestName, setSuggestName] = useState("");
  const [suggestCategory, setSuggestCategory] = useState("General");
  const [suggesting, setSuggesting] = useState(false);
  const [suggestError, setSuggestError] = useState<string | null>(null);

  const selectedMap = useMemo(() => {
    const map = new Map<string, ProficiencyLevel>();
    for (const item of selected) {
      map.set(item.skill_id, item.proficiency_level);
    }
    return map;
  }, [selected]);

  const skillById = useMemo(() => {
    const map = new Map<string, Skill>();
    for (const s of skills) map.set(s.id, s);
    return map;
  }, [skills]);

  const categories = useMemo(() => {
    const set = new Set<string>(skills.map((s) => s.category));
    return ["All", ...Array.from(set).sort()];
  }, [skills]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return skills.filter((s) => {
      if (category !== "All" && s.category !== category) return false;
      if (q && !s.name.toLowerCase().includes(q) && !s.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [skills, query, category]);

  const toggleSkill = (skillId: string) => {
    if (selectedMap.has(skillId)) {
      onChange(selected.filter((item) => item.skill_id !== skillId));
    } else {
      onChange([...selected, { skill_id: skillId, proficiency_level: "intermediate" }]);
    }
  };

  const updateProficiency = (skillId: string, level: ProficiencyLevel) => {
    onChange(
      selected.map((item) =>
        item.skill_id === skillId ? { ...item, proficiency_level: level } : item
      )
    );
  };

  const handleSuggest = async () => {
    if (!onSuggestSkill) return;
    const trimmed = suggestName.trim();
    if (trimmed.length < 2) {
      setSuggestError("Enter at least 2 characters.");
      return;
    }
    setSuggestError(null);
    setSuggesting(true);
    try {
      const created = await onSuggestSkill(trimmed, suggestCategory);
      if (!selectedMap.has(created.id)) {
        onChange([...selected, { skill_id: created.id, proficiency_level: "intermediate" }]);
      }
      setSuggestName("");
    } catch (err) {
      setSuggestError(err instanceof Error ? err.message : "Could not add skill.");
    } finally {
      setSuggesting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Selected skills */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/40 p-4">
        <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--muted-fg)]">
          Selected ({selected.length})
        </p>
        {selected.length === 0 ? (
          <p className="text-xs text-[var(--muted-fg)]">{emptyLabel}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {selected.map((item) => {
              const skill = skillById.get(item.skill_id);
              if (!skill) return null;
              return (
                <div
                  key={item.skill_id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--primary)]/25 bg-[var(--accent-soft)] py-1 pl-3 pr-1.5 text-xs font-medium text-[var(--primary)]"
                >
                  <span>{skill.name}</span>
                  {showProficiency && (
                    <select
                      aria-label={`${skill.name} proficiency`}
                      value={item.proficiency_level}
                      onChange={(e) =>
                        updateProficiency(item.skill_id, e.target.value as ProficiencyLevel)
                      }
                      className="rounded-full border border-[var(--primary)]/20 bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--fg)] focus:outline-none"
                    >
                      {proficiencyOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleSkill(item.skill_id)}
                    aria-label={`Remove ${skill.name}`}
                    className="rounded-full p-0.5 hover:bg-[var(--primary)]/15 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Search & Category filter */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-fg)]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search skills (e.g., Python, Figma, Calculus)..."
            className="pl-9"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Available skill chips */}
      <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        {filtered.length === 0 ? (
          <p className="text-xs text-[var(--muted-fg)]">
            No matching skills found. Add a custom skill below!
          </p>
        ) : (
          filtered.map((skill) => {
            const active = selectedMap.has(skill.id);
            return (
              <button
                key={skill.id}
                type="button"
                onClick={() => toggleSkill(skill.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer",
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)] text-white shadow-xs"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] hover:border-[var(--primary)]/50 hover:bg-[var(--surface-muted)]"
                )}
              >
                <span>{skill.name}</span>
                {!active && <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">{skill.category}</Badge>}
              </button>
            );
          })
        )}
      </div>

      {/* Suggest custom skill */}
      {onSuggestSkill && (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-4">
          <p className="mb-2 text-xs font-semibold text-[var(--fg)]">
            Can’t find your skill? Suggest a custom one
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={suggestName}
              onChange={(e) => setSuggestName(e.target.value)}
              placeholder="e.g., Rust, Blender, Public Speaking"
              className="flex-1"
            />
            <select
              value={suggestCategory}
              onChange={(e) => setSuggestCategory(e.target.value)}
              className="h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
            >
              <option value="General">General</option>
              <option value="Programming">Programming</option>
              <option value="Design">Design</option>
              <option value="Data & AI">Data & AI</option>
              <option value="Computer Science">Computer Science</option>
              <option value="Mathematics">Mathematics</option>
              <option value="Business">Business</option>
              <option value="Communication">Communication</option>
              <option value="Languages">Languages</option>
            </select>
            <Button type="button" variant="outline" onClick={handleSuggest} isLoading={suggesting}>
              <Plus className="h-4 w-4" />
              Add
            </Button>
          </div>
          {suggestError && <p className="mt-1.5 text-xs text-[var(--destructive)]">{suggestError}</p>}
        </div>
      )}
    </div>
  );
}
