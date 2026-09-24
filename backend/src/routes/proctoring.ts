import express from 'express';
import mongoose from 'mongoose';
import { PROCTORING_ENABLED } from '../config/proctoring.js';
import { ProctoringConfig, ProctoringSession } from '../db/proctoringModels.js';
import { Attempt } from '../db/models.js';
import cloudinary from '../utils/cloudinary.js';
import { PERMISSIONS } from '../constants/permissions.js';

// In-memory proctoring sessions fallback store
const inMemoryProctoringSessions = new Map<string, any>();
const inMemoryProctoringConfigs = new Map<string, any>();

export function createProctoringRoutes(submitExamAttempt: any, requirePermission: any) {
  const proctoringRoutes = express.Router();

  proctoringRoutes.get('/status/:examId', async (req: any, res) => {
    if (!PROCTORING_ENABLED) return res.json({ proctored: false });
    try {
      const examId = req.params.examId;

      let config: any = null;
      if (mongoose.connection.readyState === 1) {
        config = await ProctoringConfig.findOne({ examId }).lean();
        if (!config) {
          // Check if exam document has proctoring config
          const examDoc = await mongoose.model('Exam').findById(examId).lean() as any;
          if (examDoc?.proctoring_config) {
            config = examDoc.proctoring_config;
          }
        }
      } else {
        config = inMemoryProctoringConfigs.get(examId);
      }

      if (!config) {
        config = {
          examId,
          enrollmentNumbers: [],
          snapshotIntervalSec: 60,
          obstructionThresholdSec: 2
        };
      }

      const list: string[] = Array.isArray(config.enrollmentNumbers) ? config.enrollmentNumbers : [];
      
      // If list is empty, no students are targeted for proctoring
      if (list.length === 0) {
        return res.json({ proctored: false, config });
      }

      const cleanList = list.map(e => String(e).trim().toUpperCase());
      if (cleanList.includes('*') || cleanList.includes('ALL')) {
        return res.json({ proctored: true, config });
      }

      // Check current student's enrollment number from all available sources
      let userEnrollment = req.headers['x-enrollment-number'] || req.query.enrollment || req.user?.enrollment_number;
      if (!userEnrollment) {
        const userId = req.user?.id || req.user?._id;
        if (userId && mongoose.connection.readyState === 1) {
          const isObjId = String(userId).length === 24;
          const userDoc = await mongoose.model('User').findOne({
            $or: [
              ...(isObjId ? [{ _id: userId }] : []),
              { id: userId },
              { enrollment_number: userId },
              ...(req.user?.email ? [{ email: req.user.email }] : [])
            ]
          }).lean() as any;
          userEnrollment = userDoc?.enrollment_number || userDoc?.id;
        }
      }

      const cleanUserEnr = String(userEnrollment || '').trim().toUpperCase();
      if (cleanUserEnr) {
        const isMatched = cleanList.some(target => {
          const cleanTarget = target.trim().toUpperCase();
          return cleanTarget === cleanUserEnr || 
                 cleanTarget.replace(/[^A-Z0-9]/g, '') === cleanUserEnr.replace(/[^A-Z0-9]/g, '');
        });

        if (isMatched) {
          return res.json({ proctored: true, config });
        }
      }

      return res.json({ proctored: false, config });
    } catch (e) {
      console.error("Proctoring status error:", e);
      return res.json({
        proctored: false,
        config: {
          examId: req.params.examId,
          snapshotIntervalSec: 60,
          obstructionThresholdSec: 2
        }
      });
    }
  });

  proctoringRoutes.post('/session/start', async (req: any, res) => {
    if (!PROCTORING_ENABLED) return res.json({ success: false });
    try {
      const { examId } = req.body;
      const studentId = req.user?.id;

      if (mongoose.connection.readyState === 1) {
        let session = await ProctoringSession.findOne({ examId, studentId });
        if (!session) {
          const userDoc = await mongoose.model('User').findById(studentId) as any;
          session = new ProctoringSession({
            examId,
            studentId,
            enrollmentNumber: userDoc?.enrollment_number || req.user?.enrollment_number,
            status: 'active'
          });
          await session.save();
        }
        return res.json(session);
      }

      // In-memory mode
      const sessionKey = `${examId}_${studentId}`;
      let session = inMemoryProctoringSessions.get(sessionKey);
      if (!session) {
        session = {
          id: 'proc_sess_' + Date.now(),
          examId,
          studentId,
          enrollmentNumber: req.user?.enrollment_number || 'STU',
          status: 'active',
          snapshots: [],
          violations: [],
          totalFrozenMs: 0,
          freezeHistory: [],
          autoSubmitted: false
        };
        inMemoryProctoringSessions.set(sessionKey, session);
      }
      return res.json(session);
    } catch (e) {
      res.status(500).json({ error: 'Failed to start session' });
    }
  });

  proctoringRoutes.post('/snapshot', express.json({ limit: '10mb' }), async (req: any, res) => {
    if (!PROCTORING_ENABLED) return res.json({ success: false });
    try {
      const { examId, imageBase64 } = req.body;
      const studentId = req.user?.id;

      if (mongoose.connection.readyState === 1) {
        try {
          const uploadResult = await cloudinary.uploader.upload(imageBase64, {
            folder: `proctoring/${examId}/${studentId}`,
            type: 'authenticated',
            resource_type: 'image',
          });

          await ProctoringSession.updateOne(
            { examId, studentId, status: { $ne: 'terminated' } },
            { $push: { snapshots: { publicId: uploadResult.public_id, timestamp: new Date() } } }
          );
        } catch (cloudErr) {
          // Fallback if cloudinary credentials are not configured
          await ProctoringSession.updateOne(
            { examId, studentId, status: { $ne: 'terminated' } },
            { $push: { snapshots: { publicId: 'local_snap', timestamp: new Date() } } }
          );
        }
        return res.json({ success: true });
      }

      const sessionKey = `${examId}_${studentId}`;
      const session = inMemoryProctoringSessions.get(sessionKey);
      if (session) {
        session.snapshots.push({ timestamp: new Date().toISOString() });
      }
      res.json({ success: true });
    } catch (e) {
      res.json({ success: true });
    }
  });

  const freezeRateLimit: any = {};
  proctoringRoutes.post('/freeze', express.json(), async (req: any, res) => {
    if (!PROCTORING_ENABLED) return res.json({ success: false });
    const key = `${req.user?.id}-${req.body.examId}`;
    if (freezeRateLimit[key] && Date.now() - freezeRateLimit[key] < 1500) return res.json({ success: true });
    freezeRateLimit[key] = Date.now();

    try {
      const { examId } = req.body;
      const studentId = req.user?.id;

      if (mongoose.connection.readyState === 1) {
        await ProctoringSession.updateOne(
          { examId, studentId },
          { 
            $set: { status: 'frozen' },
            $push: { freezeHistory: { startedAt: new Date() } }
          }
        );
      } else {
        const session = inMemoryProctoringSessions.get(`${examId}_${studentId}`);
        if (session) {
          session.status = 'frozen';
          session.freezeHistory.push({ startedAt: new Date().toISOString() });
        }
      }
      res.json({ success: true });
    } catch (e) {
      res.json({ success: true });
    }
  });

  proctoringRoutes.post('/resume', express.json(), async (req: any, res) => {
    if (!PROCTORING_ENABLED) return res.json({ success: false });
    const key = `${req.user?.id}-${req.body.examId}`;
    if (freezeRateLimit[key] && Date.now() - freezeRateLimit[key] < 1500) return res.json({ success: true });
    freezeRateLimit[key] = Date.now();

    try {
      const { examId } = req.body;
      const studentId = req.user?.id;

      if (mongoose.connection.readyState === 1) {
        const session = await ProctoringSession.findOne({ examId, studentId });
        if (session && session.status === 'frozen') {
          const lastFreeze = session.freezeHistory[session.freezeHistory.length - 1];
          if (lastFreeze && !lastFreeze.endedAt) {
            lastFreeze.endedAt = new Date();
            const frozenMs = lastFreeze.endedAt.getTime() - lastFreeze.startedAt.getTime();
            session.totalFrozenMs += frozenMs;
            session.status = 'active';
            await session.save();

            const isValidId = mongoose.isValidObjectId(examId);
            const query = isValidId ? { exam_id: examId, student_id: studentId } : { id: examId, student_id: studentId };
            await Attempt.updateOne(
              query,
              { $inc: { deadlineExtensionMs: frozenMs } }
            );
          }
        }
      } else {
        const session = inMemoryProctoringSessions.get(`${examId}_${studentId}`);
        if (session && session.status === 'frozen') {
          const lastFreeze = session.freezeHistory[session.freezeHistory.length - 1];
          if (lastFreeze && !lastFreeze.endedAt) {
            lastFreeze.endedAt = new Date().toISOString();
            const frozenMs = new Date(lastFreeze.endedAt).getTime() - new Date(lastFreeze.startedAt).getTime();
            session.totalFrozenMs += frozenMs;
            session.status = 'active';
          }
        }
      }
      res.json({ success: true });
    } catch (e) {
      res.json({ success: true });
    }
  });

  const violationRateLimit: any = {};
  proctoringRoutes.post('/violation', express.json({ limit: '10mb' }), async (req: any, res) => {
    if (!PROCTORING_ENABLED) return res.json({ success: false });
    const key = `${req.user?.id}-${req.body.examId}-${req.body.type}`;
    if (violationRateLimit[key] && Date.now() - violationRateLimit[key] < 3000) {
      return res.json({ success: true, status: 'submitted' });
    }
    violationRateLimit[key] = Date.now();

    try {
      const { examId, type, evidenceSnapshot } = req.body;
      const studentId = req.user?.id;

      let evidencePublicId = null;
      if (evidenceSnapshot && mongoose.connection.readyState === 1) {
        try {
          const result = await cloudinary.uploader.upload(evidenceSnapshot, {
            folder: `proctoring/${examId}/${studentId}/violations`,
            type: 'authenticated',
            resource_type: 'image',
          });
          evidencePublicId = result.public_id;
        } catch (uploadErr) {
          evidencePublicId = 'evidence_saved_local';
        }
      }

      if (mongoose.connection.readyState === 1) {
        await ProctoringSession.updateOne(
          { examId, studentId },
          {
            $set: { status: 'terminated', autoSubmitted: true },
            $push: { violations: { type, timestamp: new Date(), evidencePublicId } }
          }
        );
      } else {
        const sessionKey = `${examId}_${studentId}`;
        const session = inMemoryProctoringSessions.get(sessionKey);
        if (session) {
          session.status = 'terminated';
          session.autoSubmitted = true;
          session.violations.push({ type, timestamp: new Date().toISOString(), evidencePublicId });
        }
      }

      if (typeof submitExamAttempt === 'function') {
        await submitExamAttempt(studentId, examId, { reason: `proctoring_violation_${type}`, flagged: true });
      }

      res.json({ status: 'submitted', reason: type, success: true });
    } catch (e) {
      console.error("Violation processing error:", e);
      // Even if error occurs, attempt auto-submission
      if (typeof submitExamAttempt === 'function') {
        try {
          await submitExamAttempt(req.user?.id, req.body.examId, { reason: 'violation', flagged: true });
        } catch(subErr) {}
      }
      res.json({ status: 'submitted', reason: req.body?.type || 'violation', success: true });
    }
  });

  // Admin Endpoints
  proctoringRoutes.get('/admin/config/:examId', async (req: any, res) => {
    try {
      const { examId } = req.params;
      if (mongoose.connection.readyState === 1) {
        let config = await ProctoringConfig.findOne({ examId }).lean();
        if (!config) {
          config = {
            examId,
            enrollmentNumbers: [],
            snapshotIntervalSec: 60,
            obstructionThresholdSec: 2
          } as any;
        }
        return res.json(config);
      }

      const config = inMemoryProctoringConfigs.get(examId) || {
        examId,
        enrollmentNumbers: [],
        snapshotIntervalSec: 60,
        obstructionThresholdSec: 2
      };
      return res.json(config);
    } catch (e) {
      res.status(500).json({ error: 'Failed to fetch proctoring config' });
    }
  });

  proctoringRoutes.post('/admin/config', express.json(), async (req: any, res) => {
    try {
      const { examId, enrollmentNumbers, snapshotIntervalSec, obstructionThresholdSec } = req.body;
      if (!examId) return res.status(400).json({ error: 'examId is required' });

      const cleanedEnrollments: string[] = Array.isArray(enrollmentNumbers)
        ? enrollmentNumbers.map((e: any) => String(e).trim()).filter(Boolean)
        : [];

      const interval = Number(snapshotIntervalSec) || 60;
      const threshold = Number(obstructionThresholdSec) || 2;

      if (mongoose.connection.readyState === 1) {
        const updated = await ProctoringConfig.findOneAndUpdate(
          { examId },
          {
            $set: {
              examId,
              enrollmentNumbers: cleanedEnrollments,
              snapshotIntervalSec: interval,
              obstructionThresholdSec: threshold
            }
          },
          { upsert: true, new: true }
        );
        return res.json({ success: true, config: updated });
      }

      const config = {
        examId,
        enrollmentNumbers: cleanedEnrollments,
        snapshotIntervalSec: interval,
        obstructionThresholdSec: threshold
      };
      inMemoryProctoringConfigs.set(examId, config);
      return res.json({ success: true, config });
    } catch (e) {
      console.error('Error saving proctoring config:', e);
      res.status(500).json({ error: 'Failed to save proctoring config' });
    }
  });

  proctoringRoutes.get('/admin/session/:examId/:studentId', async (req: any, res) => {
    try {
      const { examId, studentId } = req.params;
      if (mongoose.connection.readyState === 1) {
        const session = await ProctoringSession.findOne({ examId, studentId }).lean();
        return res.json(session || null);
      }
      const session = inMemoryProctoringSessions.get(`${examId}_${studentId}`);
      return res.json(session || null);
    } catch (e) {
      res.status(500).json({ error: 'Failed to fetch proctoring session' });
    }
  });

  proctoringRoutes.post('/admin/restore/:sessionId', async (req: any, res) => {
    try {
      const { sessionId } = req.params;
      if (mongoose.connection.readyState === 1) {
        const session = await ProctoringSession.findById(sessionId);
        if (session) {
          session.status = 'active';
          session.autoSubmitted = false;
          await session.save();

          await Attempt.updateOne(
            { exam_id: session.examId, student_id: session.studentId },
            { $set: { status: 'in_progress' } }
          );
        }
        return res.json({ success: true });
      }

      for (const [, session] of inMemoryProctoringSessions.entries()) {
        if (session.id === sessionId || session._id === sessionId) {
          session.status = 'active';
          session.autoSubmitted = false;
          break;
        }
      }
      return res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Failed to restore proctoring session' });
    }
  });

  return proctoringRoutes;
}

export default createProctoringRoutes;
