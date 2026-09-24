import mongoose, { Schema, Document } from 'mongoose';


export interface IUser extends Document {
  role: 'student';
  name: string;
  enrollment_number?: string;
  password?: string;
  batch?: string;
  department?: string;
  division?: string;
  isBlocked?: boolean;
}

const UserSchema = new Schema<IUser>({
  role: { type: String, enum: ['student'], required: true },
  name: { type: String, required: true },
  enrollment_number: { type: String },
  password: { type: String },
  batch: { type: String },
  department: { type: String },
  division: { type: String },
  isBlocked: { type: Boolean, default: false }
});
UserSchema.index({ enrollment_number: 1 });

export interface IAdmin extends Document {
  role: 'admin' | string | any;
  name: string;
  email: string;
  password?: string;
}

const AdminSchema = new Schema<IAdmin>({
  role: { type: Schema.Types.Mixed, required: true, default: 'admin' },
  name: { type: String, required: true },
  email: { type: String, required: true },
  password: { type: String }
});
AdminSchema.index({ email: 1 });

export interface IQuestion extends Document {
  exam_id: string;
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: 'A' | 'B' | 'C' | 'D';
  marks: number;
}

const QuestionSchema = new Schema<IQuestion>({
  exam_id: { type: String, required: true },
  question_text: { type: String, required: true },
  option_a: { type: String, required: true },
  option_b: { type: String, required: true },
  option_c: { type: String, required: true },
  option_d: { type: String, required: true },
  correct_option: { type: String, enum: ['A', 'B', 'C', 'D'], required: true },
  marks: { type: Number, required: true, default: 1 }
});
QuestionSchema.index({ exam_id: 1 });

export interface IExam extends Document {
  title: string;
  subject: string;
  faculty_name?: string;
  description: string;
  duration_minutes: number;
  total_marks: number;
  negative_marking_value: number;
  start_time: string;
  end_time: string;
  status: 'scheduled' | 'active' | 'completed';
  created_at: string;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  randomize_per_user: boolean;
  results_published?: boolean;
}

const ExamSchema = new Schema<IExam>({
  title: { type: String, required: true },
  subject: { type: String, required: true },
  faculty_name: { type: String },
  description: { type: String, required: true },
  duration_minutes: { type: Number, required: true },
  total_marks: { type: Number, required: true },
  negative_marking_value: { type: Number, required: true, default: 0 },
  start_time: { type: String, required: true },
  end_time: { type: String, required: true },
  status: { type: String, enum: ['scheduled', 'active', 'completed'], default: 'scheduled' },
  created_at: { type: String, required: true },
  shuffle_questions: { type: Boolean, default: true },
  shuffle_options: { type: Boolean, default: true },
  randomize_per_user: { type: Boolean, default: true },
  results_published: { type: Boolean, default: false }
});

export interface IExamAssignment extends Document {
  exam_id: string;
  student_id: string;
}

const ExamAssignmentSchema = new Schema<IExamAssignment>({
  exam_id: { type: String, required: true },
  student_id: { type: String, required: true }
});
ExamAssignmentSchema.index({ exam_id: 1, student_id: 1 }, { unique: true });

export interface IAttempt extends Document {
  exam_id: string;
  exam_title?: string;
  exam_name?: string;
  student_id: string;
  started_at: string;
  submitted_at: string | null;
  status: 'in_progress' | 'submitted' | 'auto_submitted' | 'exposed';
  score: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  violation_count: number;
  deadlineExtensionMs?: number;
}

const AttemptSchema = new Schema<IAttempt>({
  exam_id: { type: String, required: true },
  exam_title: { type: String },
  exam_name: { type: String },
  student_id: { type: String, required: true },
  started_at: { type: String, required: true },
  submitted_at: { type: String, default: null },
  status: { type: String, enum: ['in_progress', 'submitted', 'auto_submitted', 'exposed'], required: true },
  score: { type: Number, default: 0 },
  correct_count: { type: Number, default: 0 },
  wrong_count: { type: Number, default: 0 },
  unattempted_count: { type: Number, default: 0 },
  violation_count: { type: Number, default: 0 },
  deadlineExtensionMs: { type: Number, default: 0 }
});
AttemptSchema.index({ exam_id: 1, student_id: 1 }, { unique: true });
AttemptSchema.index({ status: 1 });

export interface IAnswerResponse extends Document {
  attempt_id: string;
  question_id: string;
  selected_option: 'A' | 'B' | 'C' | 'D' | null;
}

const AnswerResponseSchema = new Schema<IAnswerResponse>({
  attempt_id: { type: String, required: true },
  question_id: { type: String, required: true },
  selected_option: { type: String, enum: ['A', 'B', 'C', 'D', null], default: null }
});
AnswerResponseSchema.index({ attempt_id: 1 });
AnswerResponseSchema.index({ attempt_id: 1, question_id: 1 }, { unique: true });

export interface IViolationLog extends Document {
  attempt_id: string;
  type: string;
  timestamp: string;
}

const ViolationLogSchema = new Schema<IViolationLog>({
  attempt_id: { type: String, required: true },
  type: { type: String, required: true },
  timestamp: { type: String, required: true }
});

export const User = mongoose.model<IUser>('User', UserSchema);
export const Admin = mongoose.model<IAdmin>('Admin', AdminSchema);
export const Question = mongoose.model<IQuestion>('Question', QuestionSchema);
export const Exam = mongoose.model<IExam>('Exam', ExamSchema);
export const ExamAssignment = mongoose.model<IExamAssignment>('ExamAssignment', ExamAssignmentSchema);
export const Attempt = mongoose.model<IAttempt>('Attempt', AttemptSchema);
export const AnswerResponse = mongoose.model<IAnswerResponse>('AnswerResponse', AnswerResponseSchema);

export interface IAttemptRandomization extends Document {
  attempt_id: string;
  user_id: string;
  random_seed: string;
  question_order: string[];
  option_orders: Map<string, string[]>;
}

const AttemptRandomizationSchema = new Schema<IAttemptRandomization>({
  attempt_id: { type: String, required: true, unique: true },
  user_id: { type: String, required: true },
  random_seed: { type: String, required: true },
  question_order: [{ type: String }],
  option_orders: { type: Map, of: [String] }
});

export const AttemptRandomization = mongoose.model<IAttemptRandomization>('AttemptRandomization', AttemptRandomizationSchema);

export const ViolationLog = mongoose.model<IViolationLog>('ViolationLog', ViolationLogSchema);

export interface IDivisionConfig {
  name: string;
  isActive: boolean;
  autoEnableTime?: Date;
  autoDisableTime?: Date;
}

export interface IDepartment extends Document {
  name: string;
  code: string;
  isActive: boolean;
  autoEnableTime?: Date;
  autoDisableTime?: Date;
  scheduleType?: 'whole_department' | 'division_wise';
  divisions?: IDivisionConfig[];
}

const DivisionConfigSchema = new Schema<IDivisionConfig>({
  name: { type: String, required: true },
  isActive: { type: Boolean, default: true },
  autoEnableTime: { type: Date },
  autoDisableTime: { type: Date }
}, { _id: false });

const DepartmentSchema = new Schema<IDepartment>({
  name: { type: String, required: true, unique: true },
  code: { type: String, required: true, unique: true },
  isActive: { type: Boolean, default: true },
  autoEnableTime: { type: Date },
  autoDisableTime: { type: Date },
  scheduleType: { type: String, enum: ['whole_department', 'division_wise'], default: 'whole_department' },
  divisions: [DivisionConfigSchema]
}, { timestamps: true });
export const Department = mongoose.model<IDepartment>('Department', DepartmentSchema);

export interface IBlockedStudent extends Document {
  enrollment_number: string;
  reason?: string;
}

const BlockedStudentSchema = new Schema<IBlockedStudent>({
  enrollment_number: { type: String, required: true, unique: true },
  reason: { type: String }
});

export const BlockedStudent = mongoose.model<IBlockedStudent>('BlockedStudent', BlockedStudentSchema);

export interface ISystemConfig extends Document {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedBy: string;
  updatedAt: Date;
}

const SystemConfigSchema = new Schema<ISystemConfig>({
  maintenanceMode: { type: Boolean, default: false },
  maintenanceMessage: { type: String, default: 'System is under maintenance. Please check back shortly.' },
  updatedBy: { type: String },
  updatedAt: { type: Date, default: Date.now }
});

export const SystemConfig = mongoose.model<ISystemConfig>('SystemConfig', SystemConfigSchema);

export interface IRole extends Document {
  name: string;
  permissions: string[];
}
const RoleSchema = new Schema<IRole>({
  name: { type: String, required: true, unique: true },
  permissions: [{ type: String }]
});
export const Role = mongoose.model<IRole>('Role', RoleSchema);
