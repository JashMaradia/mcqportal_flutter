import mongoose, { Schema, Document } from 'mongoose';

export interface IExamTracking extends Document {
  examId: string;
  studentId: string;
  department: string;
  studentName: string;
  studentNumber: string;
  enteredAt: Date;
  submittedAt?: Date;
}

const ExamTrackingSchema = new Schema<IExamTracking>({
  examId: { type: String, required: true },
  studentId: { type: String, required: true },
  department: { type: String, required: true },
  studentName: { type: String, required: true },
  studentNumber: { type: String, required: true },
  enteredAt: { type: Date, required: true, default: Date.now },
  submittedAt: { type: Date }
});

ExamTrackingSchema.index({ examId: 1, studentId: 1 }, { unique: true });

export const ExamTracking = mongoose.model<IExamTracking>('ExamTracking', ExamTrackingSchema);
