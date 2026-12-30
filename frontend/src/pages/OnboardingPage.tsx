import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles, Upload } from "lucide-react";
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
import {
  DAYS_OF_WEEK,
  type AvailabilitySlot,
  type LearningMode,
  type LearningStyle,
  type Skill,
  type SkillSelectionPayload,
} from "@/types/profile";

const STEPS = [
  { id: 1, label: "Personal Info" },
  { id: 2, label: "Can Teach" },
  { id: 3, label: "Want to Learn" },
  { id: 4, label: "Preferences" },
  { id: 5, label: "Confirm" },
] as const;

export function OnboardingPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { supabaseUser, refreshBackendUser } = useAuthStore();

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [localSkills, setLocalSkills] = useState<Skill[]>([]);

  // Form state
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
  const [learningStyle, setLearningStyle] = useState<LearningStyle>("hands_on");
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(5);
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);

  const profileQuery = useQuery({
    queryKey: ["my-profile"],
    queryFn: api.getMyProfile,
    retry: false,
  });

  const skillsQuery = useQuery({
    queryKey: ["skills-catalog"],
    queryFn: () => api.listSkills(),
    retry: false,
  });

  useEffect(() => {
    if (skillsQuery.data) setLocalSkills(skillsQuery.data);
  }, [skillsQuery.data]);

  useEffect(() => {
    const p = profileQuery.data;
    if (p) {
      setFullName(p.full_name || (supabaseUser?.user_metadata?.full_name as string) || "");
      setAvatarUrl(p.avatar_url || "");
      setCollege(p.college || "");
      setCourseBranch(p.course_branch || "");
      setAcademicYear(p.academic_year || "");
      setLocation(p.location || "");
      setBio(p.bio || "");
      setPreferredLanguage(p.preferred_language || "English");
      setLearningMode(p.learning_mode);
      setLearningStyle(p.learning_style);
      setWeeklyGoalHours(p.weekly_goal_hours);
      setAvailability(p.availability || []);
      setTeachSkills(
        p.teach_skills.map((s) => ({ skill_id: s.skill_id, proficiency_level: s.proficiency_level }))
      );
      setLearnSkills(
        p.learn_skills.map((s) => ({ skill_id: s.skill_id, proficiency_level: s.proficiency_level }))
      );
    } else if (supabaseUser?.user_metadata?.full_name) {
      setFullName(String(supabaseUser.user_metadata.full_name));
    }
  }, [profileQuery.data, supabaseUser]);

  const estimatedCompletion = useMemo(() => {
    let score = 0;
    if (fullName.trim().length >= 2) score += 10;
    if (college.trim()) score += 10;
    if (courseBranch.trim()) score += 10;
    if (academicYear.trim()) score += 5;
    if (location.trim()) score += 5;
    if (bio.trim().length >= 15) score += 15;
    if (avatarUrl.trim()) score += 5;
    if (teachSkills.length >= 1) score += 15;
    if (learnSkills.length >= 1) score += 15;
    if (availability.length >= 1) score += 10;
    return score;
  }, [
    fullName,
    college,
    courseBranch,
    academicYear,
    location,
    bio,
    avatarUrl,
    teachSkills.length,
    learnSkills.length,
    availability.length,
  ]);

  const skillNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of localSkills) map.set(s.id, s.name);
    return map;
  }, [localSkills]);

  const handleSuggestSkill = async (name: string, category: string): Promise<Skill> => {
    const created = await api.suggestSkill({ name, category });
    setLocalSkills((prev) => (prev.some((s) => s.id === created.id) ? prev : [...prev, created]));
    queryClient.invalidateQueries({ queryKey: ["skills-catalog"] });
    toast.success(`Added "${created.name}" to the skills catalog.`);
    return created;
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !supabaseUser) return;
    setUploadingAvatar(true);
    try {
      const publicUrl = await uploadProfileAvatar(supabaseUser.id, file);
      setAvatarUrl(publicUrl);
      toast.success("Profile photo uploaded!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Avatar upload failed.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const canProceed = () => {
    if (step === 1 && fullName.trim().length < 2) {
      toast.error("Please enter your full name to continue.");
      return false;
    }
    return true;
  };

  const handleFinish = async () => {
    if (fullName.trim().length < 2) {
      toast.error("Full name is required.");
      setStep(1);
      return;
    }
    setSaving(true);
    try {
      await api.updateMySkills({ teach: teachSkills, learn: learnSkills });
      await api.updateMyProfile({
        full_name: fullName.trim(),
        avatar_url: avatarUrl.trim() || null,
        college: college.trim() || null,
        course_branch: courseBranch.trim() || null,
        academic_year: academicYear.trim() || null,
        location: location.trim() || null,
        bio: bio.trim() || null,
        preferred_language: preferredLanguage.trim() || "English",
        learning_mode: learningMode,
        learning_style: learningStyle,
        weekly_goal_hours: Number(weeklyGoalHours) || 0,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        availability,
        complete_onboarding: true,
      });
      await queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      await refreshBackendUser();
      toast.success(
        estimatedCompletion === 100
          ? "Profile saved! +20 XP awarded for 100% completion."
          : "Welcome to PeerLoop! Your profile is ready."
      );
      navigate("/dashboard", { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  };

  if (profileQuery.isLoading || skillsQuery.isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge className="mb-2">
            <Sparkles className="h-3.5 w-3.5" />
            Step {step} of 5
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)] sm:text-3xl">
            Set up your PeerLoop profile
          </h1>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">
            Better profile details power sharper Skill Exchange and Study Together matches.
          </p>
        </div>
        <div className="w-full sm:w-52">
          <ProfileCompletionBar percentage={estimatedCompletion} showHint={false} />
        </div>
      </div>

      {/* Progress Stepper */}
      <div className="grid grid-cols-5 gap-2">
        {STEPS.map((item) => {
          const active = item.id === step;
          const done = item.id < step;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => item.id <= step && setStep(item.id)}
              className={cn(
                "flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer",
                active
                  ? "border-[var(--primary)] bg-[var(--accent-soft)]"
                  : done
                    ? "border-emerald-500/30 bg-emerald-500/5"
                    : "border-[var(--border)] bg-[var(--surface)] opacity-70"
              )}
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted-fg)]">
                {done ? "Done" : `Step ${item.id}`}
              </span>
              <span className="truncate text-xs font-semibold text-[var(--fg)]">{item.label}</span>
            </button>
          );
        })}
      </div>

      {(profileQuery.isError || skillsQuery.isError) && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-300">
          Could not load backend profile/skills data. Verify the FastAPI server and PostgreSQL{" "}
          <code className="font-mono">DATABASE_URL</code> are running and migrations are applied.
        </div>
      )}

      <Card className="p-6 sm:p-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.18 }}
          >
            {step === 1 && (
              <div className="space-y-5">
                <h2 className="text-lg font-semibold text-[var(--fg)]">Personal Information</h2>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-lg font-bold text-[var(--primary)]">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="Avatar preview" className="h-full w-full object-cover" />
                    ) : (
                      getInitials(fullName)
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <Label htmlFor="avatarUrl">Profile picture URL (or upload)</Label>
                    <div className="flex gap-2">
                      <Input
                        id="avatarUrl"
                        value={avatarUrl}
                        onChange={(e) => setAvatarUrl(e.target.value)}
                        placeholder="https://..."
                      />
                      <label className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-muted)] cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingAvatar ? "Uploading..." : "Upload"}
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
                    <Label htmlFor="fullName">Full name *</Label>
                    <Input
                      id="fullName"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Maya Patel"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="college">College / University</Label>
                    <Input
                      id="college"
                      value={college}
                      onChange={(e) => setCollege(e.target.value)}
                      placeholder="State University of Technology"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="courseBranch">Course / Branch</Label>
                    <Input
                      id="courseBranch"
                      value={courseBranch}
                      onChange={(e) => setCourseBranch(e.target.value)}
                      placeholder="B.Tech Computer Science"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="academicYear">Academic year</Label>
                    <Input
                      id="academicYear"
                      value={academicYear}
                      onChange={(e) => setAcademicYear(e.target.value)}
                      placeholder="3rd Year / Junior"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="location">Location</Label>
                    <Input
                      id="location"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Bengaluru, India"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="bio">Short introduction</Label>
                    <textarea
                      id="bio"
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Tell peers what you enjoy building, studying, and teaching..."
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--fg)] placeholder:text-[var(--muted-fg)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--fg)]">Skills I Can Teach</h2>
                  <p className="mt-1 text-sm text-[var(--muted-fg)]">
                    Select skills you feel comfortable explaining or tutoring to other students.
                  </p>
                </div>
                <SkillPicker
                  skills={localSkills}
                  selected={teachSkills}
                  onChange={setTeachSkills}
                  onSuggestSkill={handleSuggestSkill}
                  showProficiency
                  emptyLabel="Select at least one skill you can share."
                />
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--fg)]">Skills I Want to Learn</h2>
                  <p className="mt-1 text-sm text-[var(--muted-fg)]">
                    Choose the skills you are actively trying to learn next.
                  </p>
                </div>
                <SkillPicker
                  skills={localSkills}
                  selected={learnSkills}
                  onChange={setLearnSkills}
                  onSuggestSkill={handleSuggestSkill}
                  emptyLabel="Select at least one skill you want to learn."
                />
              </div>
            )}

            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--fg)]">Learning Preferences</h2>
                  <p className="mt-1 text-sm text-[var(--muted-fg)]">
                    These preferences determine availability and study style compatibility.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="lang">Preferred language</Label>
                    <Input
                      id="lang"
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value)}
                      placeholder="English"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="goal">Weekly learning goal (hours)</Label>
                    <Input
                      id="goal"
                      type="number"
                      min={0}
                      max={80}
                      value={weeklyGoalHours}
                      onChange={(e) => setWeeklyGoalHours(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mode">Preferred mode</Label>
                    <select
                      id="mode"
                      value={learningMode}
                      onChange={(e) => setLearningMode(e.target.value as LearningMode)}
                      className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                    >
                      <option value="online">Online</option>
                      <option value="offline">Offline / In-Person</option>
                      <option value="both">Both Online & Offline</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="style">Learning style</Label>
                    <select
                      id="style"
                      value={learningStyle}
                      onChange={(e) => setLearningStyle(e.target.value as LearningStyle)}
                      className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                    >
                      <option value="hands_on">Hands-on / Building Together</option>
                      <option value="visual">Visual / Diagrams & Slides</option>
                      <option value="discussion">Discussion / Q&A</option>
                      <option value="structured">Structured Lessons</option>
                      <option value="mixed">Mixed</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Weekly availability</Label>
                  <p className="text-xs text-[var(--muted-fg)]">
                    Toggle the day and time slots when you are usually free for peer sessions.
                  </p>
                  <AvailabilityPicker value={availability} onChange={setAvailability} />
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--fg)]">Confirm Your Profile</h2>
                  <p className="mt-1 text-sm text-[var(--muted-fg)]">
                    Review how other students will see you before saving.
                  </p>
                </div>

                <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-5 space-y-4">
                  <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--accent-soft)] text-base font-bold text-[var(--primary)]">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt={fullName} className="h-full w-full object-cover" />
                      ) : (
                        getInitials(fullName)
                      )}
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[var(--fg)]">
                        {fullName || "Your Name"}
                      </h3>
                      <p className="text-xs text-[var(--muted-fg)]">
                        {[college, courseBranch, academicYear].filter(Boolean).join(" • ") ||
                          "Add college & course to help classmates find you"}
                      </p>
                      {location && (
                        <p className="text-xs text-[var(--muted-fg)]">{location}</p>
                      )}
                    </div>
                  </div>

                  {bio && <p className="text-sm text-[var(--fg)]/85">{bio}</p>}

                  <div className="grid gap-4 border-t border-[var(--border)] pt-4 sm:grid-cols-2">
                    <div>
                      <p className="mb-2 text-xs font-semibold text-[var(--muted-fg)]">Can Teach</p>
                      <div className="flex flex-wrap gap-1.5">
                        {teachSkills.length ? (
                          teachSkills.map((s) => (
                            <Badge key={s.skill_id}>{skillNameById.get(s.skill_id) || "Skill"}</Badge>
                          ))
                        ) : (
                          <span className="text-xs text-[var(--muted-fg)]">None selected</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="mb-2 text-xs font-semibold text-[var(--muted-fg)]">
                        Want to Learn
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {learnSkills.length ? (
                          learnSkills.map((s) => (
                            <Badge key={s.skill_id} variant="outline">
                              {skillNameById.get(s.skill_id) || "Skill"}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-[var(--muted-fg)]">None selected</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[var(--border)] pt-3 text-xs text-[var(--muted-fg)]">
                    <span className="font-medium text-[var(--fg)]">{preferredLanguage}</span> •{" "}
                    {learningMode} • {learningStyle.replace("_", " ")} • {weeklyGoalHours}h/week •{" "}
                    {availability.length} slot(s) selected
                    {availability.length > 0 && (
                      <span className="ml-1">
                        (
                        {Array.from(
                          new Set(
                            availability.map(
                              (a) => DAYS_OF_WEEK.find((d) => d.value === a.day_of_week)?.label
                            )
                          )
                        ).join(", ")}
                        )
                      </span>
                    )}
                  </div>
                </div>

                <ProfileCompletionBar percentage={estimatedCompletion} />
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Wizard Controls */}
        <div className="mt-8 flex items-center justify-between border-t border-[var(--border)] pt-5">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1 || saving}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>

          {step < 5 ? (
            <Button
              type="button"
              onClick={() => {
                if (canProceed()) setStep((s) => Math.min(5, s + 1));
              }}
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button type="button" onClick={handleFinish} isLoading={saving}>
              <CheckCircle2 className="h-4 w-4" />
              Save Profile & Finish
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
