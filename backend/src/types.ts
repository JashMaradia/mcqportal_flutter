export type Role = 'admin' | 'student';

export interface User {
  id: string;
  role: Role;
  name: string;
  email?: string;
  enrollment_number?: string;
  password?: string;
  batch?: string;
}

export interface Question {
  id: string;
  exam_id: string; // Or null if global question bank
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: 'A' | 'B' | 'C' | 'D';
  marks: number;
}

export interface Exam {
  id: string;
  title: string;
  subject: string;
  faculty_name?: string;
  description: string;
  duration_minutes: number;
  total_marks: number;
  negative_marking_value: number;
  start_time: string; // ISO
  end_time: string; // ISO
  status: 'scheduled' | 'active' | 'completed';
  created_at: string; // ISO
  shuffle_questions?: boolean;
  shuffle_options?: boolean;
  randomize_per_user?: boolean;
}

export interface ExamAssignment {
  id: string;
  exam_id: string;
  student_id: string;
}

export interface Attempt {
  id: string;
  exam_id: string;
  student_id: string;
  started_at: string;
  submitted_at: string | null;
  status: 'in_progress' | 'submitted' | 'auto_submitted';
  score: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  violation_count: number;
}

export interface AnswerResponse {
  id: string;
  attempt_id: string;
  question_id: string;
  selected_option: 'A' | 'B' | 'C' | 'D' | null;
}

export interface ViolationLog {
  id: string;
  attempt_id: string;
  type: string; // tab_switch, fullscreen_exit, etc.
  timestamp: string;
}
