import mongoose, { Schema, Document } from 'mongoose';

export interface IProctoringConfig extends Document {
  examId: string;
  enrollmentNumbers: string[];
  snapshotIntervalSec: number;
  obstructionThresholdSec: number;
  createdBy: string;
}

const ProctoringConfigSchema = new Schema<IProctoringConfig>({
  examId: { type: String, required: true, index: true },
  enrollmentNumbers: [{ type: String, index: true }],
  snapshotIntervalSec: { type: Number, default: 90 },
  obstructionThresholdSec: { type: Number, default: 4 },
  createdBy: { type: String },
}, { timestamps: true });

export interface IProctoringSession extends Document {
  examId: string;
  studentId: string;
  enrollmentNumber: string;
  status: 'active' | 'frozen' | 'terminated';
  freezeHistory: { startedAt: Date; endedAt?: Date }[];
  totalFrozenMs: number;
  snapshots: { publicId: string; timestamp: Date }[];
  violations: { type: 'phone_detected' | 'tab_switch' | 'manual_flag'; timestamp: Date; evidencePublicId?: string }[];
  autoSubmitted: boolean;
  restoredAt?: Date;
  restoredBy?: string;
}

const ProctoringSessionSchema = new Schema<IProctoringSession>({
  examId: { type: String, required: true },
  studentId: { type: String, required: true },
  enrollmentNumber: { type: String, required: true, index: true },
  status: { type: String, enum: ['active', 'frozen', 'terminated'], default: 'active' },
  freezeHistory: [{ startedAt: Date, endedAt: Date }],
  totalFrozenMs: { type: Number, default: 0 },
  snapshots: [{
    publicId: String,
    timestamp: Date,
  }],
  violations: [{
    type: { type: String, enum: ['phone_detected', 'tab_switch', 'manual_flag'] },
    timestamp: Date,
    evidencePublicId: String,
  }],
  autoSubmitted: { type: Boolean, default: false },
  restoredAt: Date,
  restoredBy: { type: String }, // Schema.Types.ObjectId in spec, but String used for IDs in this project
}, { timestamps: true });

export const ProctoringConfig = mongoose.model<IProctoringConfig>('ProctoringConfig', ProctoringConfigSchema);
export const ProctoringSession = mongoose.model<IProctoringSession>('ProctoringSession', ProctoringSessionSchema);
