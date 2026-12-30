import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Save, Upload } from "lucide-react";
import { toast } from "sonner";

import { AvailabilityPicker } from "@/components/profiles/AvailabilityPicker";
import { ProfileCompletionBar } from "@/components/profiles/ProfileCompletionBar";
import { SkillPicker } from "@/components/profiles/SkillPicker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uploadProfileAvatar } from "@/lib/storage";
import { cn, getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";
import type {
  AvailabilitySlot,
  LearningMode,
  LearningStyle,
  Skill,
  SkillSelectionPayload,
} from "@/types/profile";

type TabKey = "personal" | "skills" | "preferences";

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { supabaseUser, refreshBackendUser } = useAuthStore();
  const [tab, setTab] = useState<TabKey>("personal");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [localSkills, setLocalSkills] = useState<Skill[]>([]);

  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [college, setCollege] = useState("");
  const [courseBranch, setCourseBranch] = useState("");
  const [academicYear, setAcademicYear] = useState("");
  const [location, setLocation] = useState("");
  const [bio, setBio] = useState("");

  const [teachSkills, setTeachSkills] = useState<SkillSelectionPayload[]>([]);
  const [learnSkills, setLearnSkills] = useState<SkillSelectionPayload[]>([]);

  const [preferredLanguage, setPreferredLanguage] = useState("English");
  const [learningMode, setLearningMode] = useState<LearningMode>("online");
  const [learningStyle, setLearningStyle] = useState<LearningStyle>("mixed");
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(5);
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);

  const profileQuery = useQuery({
    queryKey: ["my-profile"],
    queryFn: api.getMyProfile,
  });

  const skillsQuery = useQuery({
    queryKey: ["skills-catalog"],
    queryFn: () => api.listSkills(),
  });

  useEffect(() => {
    if (skillsQuery.data) setLocalSkills(skillsQuery.data);
  }, [skillsQuery.data]);

  useEffect(() => {
    const p = profileQuery.data;
    if (!p) return;
    setFullName(p.full_name);
    setAvatarUrl(p.avatar_url || "");
    setCollege(p.college || "");
    setCourseBranch(p.course_branch || "");
    setAcademicYear(p.academic_year || "");
    setLocation(p.location || "");
    setBio(p.bio || "");
    setPreferredLanguage(p.preferred_language);
    setLearningMode(p.learning_mode);
    setLearningStyle(p.learning_style);
    setWeeklyGoalHours(p.weekly_goal_hours);
    setAvailability(p.availability);
    setTeachSkills(
      p.teach_skills.map((s) => ({ skill_id: s.skill_id, proficiency_level: s.proficiency_level }))
    );
    setLearnSkills(
      p.learn_skills.map((s) => ({ skill_id: s.skill_id, proficiency_level: s.proficiency_level }))
    );
  }, [profileQuery.data]);

  const handleSavePersonal = async () => {
    setSaving(true);
    try {
      await api.updateMyProfile({
        full_name: fullName.trim(),
        avatar_url: avatarUrl.trim() || null,
        college: college.trim() || null,
        course_branch: courseBranch.trim() || null,
        academic_year: academicYear.trim() || null,
        location: location.trim() || null,
        bio: bio.trim() || null,
      });
      await queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      await refreshBackendUser();
      toast.success("Personal information saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSkills = async () => {
    setSaving(true);
    try {
      await api.updateMySkills({ teach: teachSkills, learn: learnSkills });
      await queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      toast.success("Skills updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save skills.");
    } finally {
      setSaving(false);
    }
  };

  const handleSavePreferences = async () => {
    setSaving(true);
    try {
      await api.updateMyProfile({
        preferred_language: preferredLanguage.trim() || "English",
        learning_mode: learningMode,
        learning_style: learningStyle,
        weekly_goal_hours: Number(weeklyGoalHours) || 0,
        availability,
      });
      await queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      toast.success("Preferences and availability updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save preferences.");
    } finally {
      setSaving(false);
    }
  };

  const handleSuggestSkill = async (name: string, category: string): Promise<Skill> => {
    const created = await api.suggestSkill({ name, category });
    setLocalSkills((prev) => (prev.some((s) => s.id === created.id) ? prev : [...prev, created]));
    queryClient.invalidateQueries({ queryKey: ["skills-catalog"] });
    return created;
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !supabaseUser) return;
    setUploadingAvatar(true);
    try {
      const publicUrl = await uploadProfileAvatar(supabaseUser.id, file);
      setAvatarUrl(publicUrl);
      toast.success("Avatar uploaded. Click Save Changes to persist.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  if (profileQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="secondary" className="mb-2">
            Account & Profile
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)]">Account Settings</h1>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Keep your profile, teaching skills, and availability up to date for better matches.
          </p>
        </div>
        {profileQuery.data && (
          <div className="w-full sm:w-56">
            <ProfileCompletionBar percentage={profileQuery.data.completion_percentage} />
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[var(--border)]">
        {(
          [
            { id: "personal", label: "Personal Info" },
            { id: "skills", label: "Skills" },
            { id: "preferences", label: "Preferences & Availability" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "border-b-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer",
              tab === item.id
                ? "border-[var(--primary)] text-[var(--primary)]"
                : "border-transparent text-[var(--muted-fg)] hover:text-[var(--fg)]"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {profileQuery.isError && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-300">
          Unable to load profile from the API. Ensure FastAPI and PostgreSQL are configured and
          running.
        </div>
      )}

      <Card className="p-6">
        {tab === "personal" && (
          <div className="space-y-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-lg font-bold text-[var(--primary)]">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={fullName} className="h-full w-full object-cover" />
                ) : (
                  getInitials(fullName)
                )}
              </div>
              <div className="flex-1 space-y-2">
                <Label htmlFor="settingsAvatar">Avatar URL</Label>
                <div className="flex gap-2">
                  <Input
                    id="settingsAvatar"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                  />
                  <label className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-xs font-medium hover:bg-[var(--surface-muted)] cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingAvatar ? "..." : "Upload"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sName">Full name</Label>
                <Input id="sName" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sCollege">College / University</Label>
                <Input id="sCollege" value={college} onChange={(e) => setCollege(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sCourse">Course / Branch</Label>
                <Input
                  id="sCourse"
                  value={courseBranch}
                  onChange={(e) => setCourseBranch(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sYear">Academic year</Label>
                <Input
                  id="sYear"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sLoc">Location</Label>
                <Input id="sLoc" value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sBio">Bio</Label>
                <textarea
                  id="sBio"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button onClick={handleSavePersonal} isLoading={saving}>
                <Save className="h-4 w-4" />
                Save Changes
              </Button>
            </div>
          </div>
        )}

        {tab === "skills" && (
          <div className="space-y-8">
            <div className="space-y-3">
              <h2 className="text-base font-semibold text-[var(--fg)]">Skills I Can Teach</h2>
              <SkillPicker
                skills={localSkills}
                selected={teachSkills}
                onChange={setTeachSkills}
                onSuggestSkill={handleSuggestSkill}
                showProficiency
              />
            </div>
            <div className="space-y-3 border-t border-[var(--border)] pt-6">
              <h2 className="text-base font-semibold text-[var(--fg)]">Skills I Want to Learn</h2>
              <SkillPicker
                skills={localSkills}
                selected={learnSkills}
                onChange={setLearnSkills}
                onSuggestSkill={handleSuggestSkill}
              />
            </div>
            <div className="flex justify-end">
              <Button onClick={handleSaveSkills} isLoading={saving}>
                <Save className="h-4 w-4" />
                Save Skills
              </Button>
            </div>
          </div>
        )}

        {tab === "preferences" && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pLang">Preferred language</Label>
                <Input
                  id="pLang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pGoal">Weekly learning goal (hours)</Label>
                <Input
                  id="pGoal"
                  type="number"
                  min={0}
                  max={80}
                  value={weeklyGoalHours}
                  onChange={(e) => setWeeklyGoalHours(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pMode">Preferred mode</Label>
                <select
                  id="pMode"
                  value={learningMode}
                  onChange={(e) => setLearningMode(e.target.value as LearningMode)}
                  className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                >
                  <option value="online">Online</option>
                  <option value="offline">Offline</option>
                  <option value="both">Both</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pStyle">Learning style</Label>
                <select
                  id="pStyle"
                  value={learningStyle}
                  onChange={(e) => setLearningStyle(e.target.value as LearningStyle)}
                  className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                >
                  <option value="hands_on">Hands-on</option>
                  <option value="visual">Visual</option>
                  <option value="discussion">Discussion</option>
                  <option value="structured">Structured</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Weekly availability</Label>
              <AvailabilityPicker value={availability} onChange={setAvailability} />
            </div>

            <div className="flex justify-end">
              <Button onClick={handleSavePreferences} isLoading={saving}>
                <Save className="h-4 w-4" />
                Save Preferences
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
