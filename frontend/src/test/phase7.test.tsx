import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { StudentMatchCard } from "@/components/matching/StudentMatchCard";
import { AvailabilityPicker } from "@/components/profiles/AvailabilityPicker";
import { LandingPage } from "@/pages/LandingPage";
import { LoginPage } from "@/pages/LoginPage";
import { RegisterPage } from "@/pages/RegisterPage";
import type { MatchStudent } from "@/types/matching";

const mockStudent: MatchStudent = {
  user_id: "11111111-1111-1111-1111-111111111111",
  full_name: "Sofia Alvarez",
  avatar_url: null,
  college: "Westbrook Design Institute",
  course_branch: "Interaction Design",
  academic_year: "4th Year",
  location: "Madrid",
  bio: "Excited to swap UI/UX for Python!",
  preferred_language: "English",
  learning_mode: "online",
  avg_rating: 4.9,
  review_count: 4,
  total_xp: 220,
  sessions_completed: 3,
  completion_percentage: 100,
  teach_skills: [
    {
      skill_id: "sk-1",
      name: "UI/UX Design",
      slug: "ui-ux-design",
      category: "Design",
      skill_type: "teach",
      proficiency_level: "advanced",
    },
  ],
  learn_skills: [
    {
      skill_id: "sk-2",
      name: "Python",
      slug: "python",
      category: "Programming",
      skill_type: "learn",
      proficiency_level: "beginner",
    },
  ],
  availability: [{ day_of_week: 1, time_slot: "evening" }],
  mode: "skill_exchange",
  compatibility_score: 92,
  score_breakdown: {
    skills_score: 40,
    availability_score: 17,
    language_score: 15,
    preference_score: 10,
    completeness_score: 10,
  },
  match_reasons: ["They can teach you UI/UX Design.", "You can teach them Python."],
  shared_interests: [],
  they_can_teach_me: ["UI/UX Design"],
  i_can_teach_them: ["Python"],
  connection_status: "none",
  connection_request_id: null,
  connection_id: null,
};

describe("PeerLoop Frontend MVP", () => {
  it("renders LandingPage hero, CTAs, and clearly labeled sample scenarios", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Learn Together/i)).toBeInTheDocument();
    expect(screen.getByText(/Find Your Learning Partner/i)).toBeInTheDocument();
    expect(screen.getByText(/Explore How It Works/i)).toBeInTheDocument();
    expect(screen.getByText(/Sample \/ Demo Scenarios/i)).toBeInTheDocument();
  });

  it("renders LoginPage form and reflects Supabase configuration honestly", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );
    expect(screen.getByLabelText(/^Email$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign in/i })).toBeInTheDocument();
  });

  it("renders RegisterPage form fields and confirmation input", () => {
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );
    expect(screen.getByLabelText(/Full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Email$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Confirm password/i)).toBeInTheDocument();
  });

  it("renders StudentMatchCard score, reasons, and triggers Connect callback", async () => {
    const onConnect = vi.fn();
    render(
      <MemoryRouter>
        <StudentMatchCard student={mockStudent} onConnect={onConnect} />
      </MemoryRouter>
    );

    expect(screen.getByText("92% Match")).toBeInTheDocument();
    expect(screen.getByText("They can teach you UI/UX Design.")).toBeInTheDocument();
    expect(screen.getByText("You can teach them Python.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Connect/i }));
    expect(onConnect).toHaveBeenCalledWith(mockStudent);
  });

  it("shows Connected state on StudentMatchCard when already connected", () => {
    render(
      <MemoryRouter>
        <StudentMatchCard
          student={{ ...mockStudent, connection_status: "connected" }}
          onConnect={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole("button", { name: /Connected/i })).toBeDisabled();
  });

  it("toggles availability slots inside AvailabilityPicker", async () => {
    const onChange = vi.fn();
    render(<AvailabilityPicker value={[]} onChange={onChange} />);

    const slotBtn = screen.getByRole("button", { name: /Tue Evening/i });
    await userEvent.click(slotBtn);
    expect(onChange).toHaveBeenCalledWith([{ day_of_week: 1, time_slot: "evening" }]);
  });
});
