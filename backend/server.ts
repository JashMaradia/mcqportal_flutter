process.env.TZ = 'Asia/Kolkata';

import { createProctoringRoutes } from './src/routes/proctoring.js';
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception thrown:', err);
});
import express from "express";
import path from "path";
import { createServer as createHttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { createServer as createViteServer } from "vite";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { connectDB } from "./src/db/mongoose";
import { PERMISSIONS } from "./src/constants/permissions.js";

import NodeCache from "node-cache";
import mongoose from "mongoose";

const JWT_SECRET = process.env.JWT_SECRET || "smart-exam-portal-secret-key-2026";



function seededRandom(seed: number) {
  let x = Math.sin(seed++) * 10000;
  return x - Math.floor(x);
}



async function getOrCreateRandomization(attemptId: string, userId: string, exam: any) {
  let rand;
  if (mongoose.connection.readyState === 1) {
    rand = await AttemptRandomization.findOne({ attempt_id: attemptId }).lean();
  } else {
    rand = db.attempt_randomizations.find((r: any) => r.attempt_id === attemptId);
  }

  if (rand) {
    let option_orders: Record<string, string[]> = {};
    if (rand.option_orders) {
        if (rand.option_orders instanceof Map) {
            for (const [k, v] of rand.option_orders.entries()) {
                option_orders[k] = v;
            }
        } else {
            option_orders = rand.option_orders;
        }
    }
    return {
      question_order: rand.question_order,
      option_orders
    };
  }

  const random_seed = crypto.randomBytes(8).toString('hex');
  
  let questions = [];
  if (mongoose.connection.readyState === 1) {
    questions = await Question.find({ exam_id: exam.id || exam._id }).lean();
  } else {
    questions = db.questions.filter(q => q.exam_id === (exam.id || exam._id));
  }

  const qSeed = getQuestionSeed(exam, userId, attemptId);
  const shuffledQs = shuffleArray(questions, qSeed);
  const question_order = shuffledQs.map(q => q._id ? q._id.toString() : q.id);

  const option_orders: Record<string, string[]> = {};
  for (const q of questions) {
    const qId = q._id ? q._id.toString() : q.id;
    const optSeed = getOptionSeed(exam, qId, userId, attemptId);
    const { mapping } = getShuffledOptions(q, optSeed);
    option_orders[qId] = [mapping['A'], mapping['B'], mapping['C'], mapping['D']];
  }

  const newRand = {
      attempt_id: attemptId,
      user_id: userId,
      random_seed: qSeed || random_seed,
      question_order,
      option_orders
  };

  if (mongoose.connection.readyState === 1) {
    await AttemptRandomization.create(newRand);
  } else {
    db.attempt_randomizations.push(newRand);
  }

  return { question_order, option_orders };
}

function getQuestionSeed(exam: any, userId: string, attemptId: string) {
  if (exam.shuffle_questions === false) return null;
  if (exam.randomize_per_user === false) {
    return crypto.createHash('sha256').update(`${exam._id || exam.id}:global_q`).digest('hex');
  }
  return crypto.createHash('sha256').update(`${userId}:${exam._id || exam.id}:${attemptId}`).digest('hex');
}

function getOptionSeed(exam: any, questionId: string, userId: string, attemptId: string) {
  if (exam.shuffle_options === false) return null;
  if (exam.randomize_per_user === false) {
    return crypto.createHash('sha256').update(`${questionId}:global_opt`).digest('hex');
  }
  return crypto.createHash('sha256').update(`${questionId}:${userId}:${attemptId}`).digest('hex');
}

function shuffleArray(array: any[], seedHex: string, shouldShuffle: boolean = true) {
  if (!shouldShuffle) return [...array];
  if (!seedHex) return [...array];
  let seed = parseInt(seedHex.substring(0, 8), 16);
  let shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    let j = Math.floor(seededRandom(seed++) * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function getShuffledOptions(q: any, seedHex: string, shouldShuffle: boolean = true) {
  let options = [
    { key: 'A', val: q.option_a },
    { key: 'B', val: q.option_b },
    { key: 'C', val: q.option_c },
    { key: 'D', val: q.option_d }
  ];
  options = shuffleArray(options, seedHex, shouldShuffle);
  return {
    option_a: options[0].val,
    option_b: options[1].val,
    option_c: options[2].val,
    option_d: options[3].val,
    mapping: { // what client sends -> original
      'A': options[0].key, 'B': options[1].key, 'C': options[2].key, 'D': options[3].key
    },
    reverseMapping: { // original -> what client sees
      [options[0].key]: 'A', [options[1].key]: 'B', [options[2].key]: 'C', [options[3].key]: 'D'
    }
  };
}

// In-memory Database

import { Role, Admin, User, Exam, Question, ExamAssignment, Attempt, AnswerResponse, ViolationLog, AttemptRandomization, SystemConfig, Department, BlockedStudent } from "./src/db/models.js";

const db = {
  attempt_randomizations: [] as any[],
  users: [
    { id: '1', role: 'admin', name: 'System Admin', email: 'admin@example.com', password: 'admin' },
    { id: 'admin2', role: 'admin', name: 'Demo Admin', email: 'Admin@gmail.com', password: 'admin12345' },
    { id: '2', role: 'student', name: 'John Doe', enrollment_number: 'STU001', password: 'password', department: 'Information Technology', division: 'A', batch: '2026' },
    { id: '3', role: 'student', name: 'Jane Smith', enrollment_number: 'STU002', password: 'password', department: 'Information Technology', division: 'B', batch: '2026' },
    { id: '4', role: 'student', name: 'Student AAA', enrollment_number: 'AAA', password: 'password', department: 'Information Technology', division: 'A', batch: '2026' },
  ] as any[],
  exams: [
    {
      id: 'exam1',
      title: 'Midterm Evaluation',
      subject: 'Information Technology',
      description: 'This is a demo exam to test the portal.',
      duration_minutes: 60,
      total_marks: 2,
      negative_marking_value: 0.25,
      start_time: new Date(Date.now() - 3600000).toISOString(),
      end_time: new Date(Date.now() + 86400000).toISOString(),
      status: 'scheduled',
      created_at: new Date().toISOString()
    }
  ] as any[],
  questions: [
    {
      id: 'q1',
      exam_id: 'exam1',
      question_text: 'What is 2 + 2?',
      option_a: '3',
      option_b: '4',
      option_c: '5',
      option_d: '6',
      correct_option: 'B',
      marks: 1
    },
    {
      id: 'q2',
      exam_id: 'exam1',
      question_text: 'Which language is used for React?',
      option_a: 'Java',
      option_b: 'Python',
      option_c: 'JavaScript',
      option_d: 'C++',
      correct_option: 'C',
      marks: 1
    }
  ] as any[],
  assignments: [
    {
      id: 'assign1',
      exam_id: 'exam1',
      student_id: '2' // The id of John Doe
    }
  ] as any[],
  attempts: [] as any[],
  responses: [] as any[],
  violations: [] as any[],
  departments: [
    {
      id: 'dep2',
      name: 'Information Technology',
      code: 'IT',
      isActive: true,
      scheduleType: 'whole_department',
      divisions: [{ name: 'A', isActive: true }, { name: 'B', isActive: true }]
    }
  ] as any[],
  blockedStudents: [] as any[],
};

// High-performance hash indexes for O(1) lookups during heavy concurrent load
const dbIndexes = {
  attempts: new Map<string, any>(),
  exams: new Map<string, any>(),
  questions: new Map<string, any>(),
  responses: new Map<string, any>()
};

function getAttemptIndexed(id: string) {
  if (dbIndexes.attempts.has(id)) return dbIndexes.attempts.get(id);
  const doc = db.attempts.find(x => x.id === id);
  if (doc) dbIndexes.attempts.set(id, doc);
  return doc;
}

function getExamIndexed(id: string) {
  if (dbIndexes.exams.has(id)) return dbIndexes.exams.get(id);
  const doc = db.exams.find(x => x.id === id);
  if (doc) dbIndexes.exams.set(id, doc);
  return doc;
}

function getQuestionIndexed(id: string) {
  if (dbIndexes.questions.has(id)) return dbIndexes.questions.get(id);
  const doc = db.questions.find(x => x.id === id);
  if (doc) dbIndexes.questions.set(id, doc);
  return doc;
}

function getResponseIndexed(attemptId: string, questionId: string) {
  const key = `${attemptId}_${questionId}`;
  if (dbIndexes.responses.has(key)) return dbIndexes.responses.get(key);
  const doc = db.responses.find(x => x.attempt_id === attemptId && x.question_id === questionId);
  if (doc) dbIndexes.responses.set(key, doc);
  return doc;
}

function setResponseIndexed(response: any) {
  dbIndexes.responses.set(`${response.attempt_id}_${response.question_id}`, response);
}

// Seed some data
db.exams.push({
  id: 'e1',
  title: 'React Fundamentals',
  subject: 'Frontend',
  description: 'A basic exam on React hooks and components.',
  duration_minutes: 30,
  total_marks: 20,
  negative_marking_value: 0.25,
  start_time: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // started yesterday
  end_time: new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString(), // ends tomorrow
  status: 'scheduled',
  created_at: new Date().toISOString(),
});

db.questions.push({
  id: 'q1',
  exam_id: 'e1',
  question_text: 'What hook is used to manage state in a functional component?',
  option_a: 'useEffect',
  option_b: 'useState',
  option_c: 'useContext',
  option_d: 'useReducer',
  correct_option: 'B',
  marks: 10,
});
db.questions.push({
  id: 'q2',
  exam_id: 'e1',
  question_text: 'What does JSX stand for?',
  option_a: 'JavaScript XML',
  option_b: 'Java Syntax Extension',
  option_c: 'JSON X',
  option_d: 'JavaScript Extension',
  correct_option: 'A',
  marks: 10,
});

db.assignments.push({ id: 'a1', exam_id: 'e1', student_id: '2' });

const generateId = () => Math.random().toString(36).substr(2, 9);


export async function submitExamAttempt(studentId: string, examId: string, options: { answers?: any, flagged?: boolean } = {}) {
    const mongoose = (await import('mongoose')).default;
  if (mongoose.connection.readyState === 1) {
    let attempt = await Attempt.findOne({ student_id: studentId, exam_id: examId, status: 'in_progress' });
    if (!attempt) return null;

    const exam = await Exam.findById(attempt.exam_id, { negative_marking_value: 1, id: 1, _id: 1, shuffle_options: 1, random_seed: 1 }).lean();
    if (!exam) throw new Error('Exam not found');

    if (options.answers) {
       const answers = options.answers;
       const qIds = Object.keys(answers);
       const questionsList = await Question.find({ _id: { $in: qIds.map(id => id.length === 24 ? new mongoose.Types.ObjectId(id) : id) } });
       const bulkOps = [];
       for (const q of questionsList) {
           const selected_option = answers[q._id.toString()];
           if (selected_option) {
              const original_option = selected_option;
              bulkOps.push({
                 updateOne: {
                    filter: { attempt_id: attempt._id.toString(), question_id: q._id.toString() },
                    update: { $set: { selected_option: original_option } },
                    upsert: true
                 }
              });
           }
       }
       if (bulkOps.length > 0) {
           await AnswerResponse.bulkWrite(bulkOps);
       }
    }

    const questions = await Question.find({ exam_id: exam._id.toString() });
    const responses = await AnswerResponse.find({ attempt_id: attempt._id.toString() });

    let score = 0; let correct = 0; let wrong = 0; let unattempted = 0;
    for (const q of questions) {
      const resp = responses.find(r => r.question_id === q._id.toString());
      if (!resp || !resp.selected_option) {
        unattempted++;
      } else if (resp.selected_option === q.correct_option) {
        correct++;
        score += q.marks;
      } else {
        wrong++;
        score -= exam.negative_marking_value || 0;
      }
    }
    attempt.status = options.flagged ? 'auto_submitted' : 'submitted';
    attempt.submitted_at = new Date().toISOString();
    attempt.score = score;
    attempt.correct_count = correct;
    attempt.wrong_count = wrong;
    attempt.unattempted_count = unattempted;
    await attempt.save();
    return attempt;
  }
  return null;
}

async function startServer() {
  await connectDB();
  const permissionCache = new NodeCache({ stdTTL: 60 });
  const app = express();
  const httpServer = createHttpServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*' },
    path: '/socket.io'
  });

  const liveExamParticipants = new Map<string, Map<string, any>>();

  const notifyLiveTrackingSubmit = (examId: string, studentId: string, timeStr: string) => {
    const eId = String(examId);
    const sId = String(studentId);
    if (liveExamParticipants.has(eId)) {
      const examMap = liveExamParticipants.get(eId)!;
      if (examMap.has(sId)) {
        const record = examMap.get(sId)!;
        record.submittedAt = timeStr;
        examMap.set(sId, record);
        io.to(`exam:${eId}`).emit('examStatsUpdate', { examId: eId, student: record, department: record.department });
        io.emit('examStatsUpdate', { examId: eId, student: record, department: record.department });
      }
    }
  };

  io.on('connection', (socket) => {
    socket.on('joinRoom', (room) => {
      if (room) socket.join(room);
    });
    socket.on('leaveRoom', (room) => {
      if (room) socket.leave(room);
    });
  });
  
  // API routes go here FIRST
  app.use(async (req, res, next) => {
    if (mongoose.connection.readyState !== 1) {
      try {
        await connectDB();
      } catch (e) {
        // Fallback
      }
    }
    next();
  });

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", dbState: mongoose.connection.readyState });
  });

  let avgResponseTime = 0;
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      if (avgResponseTime === 0) avgResponseTime = duration;
      else avgResponseTime = avgResponseTime * 0.9 + duration * 0.1;
    });
    next();
  });


  app.use((req, res, next) => {
    if (process.env.NODE_ENV !== 'production') {
      console.log(req.method, req.url);
    }
    next();
  });
  const PORT = 3000;

  app.use(express.json());

let systemConfigCache: { data: any, expires: number } | null = null;
const CACHE_TTL = 15000;

async function getSystemConfig() {
  if (process.env.MAINTENANCE_OVERRIDE === 'true') {
    return { maintenanceMode: false, maintenanceMessage: '' };
  }
  const now = Date.now();
  if (systemConfigCache && systemConfigCache.expires > now) {
    return systemConfigCache.data;
  }
  
  if (mongoose.connection.readyState !== 1) {
    return { maintenanceMode: false, maintenanceMessage: '' };
  }
  
    const config = await SystemConfig.findOne().lean();
  const data = config || { maintenanceMode: false, maintenanceMessage: '' };
  
  systemConfigCache = { data, expires: now + CACHE_TTL };
  return data;
}

function invalidateSystemConfigCache() {
  systemConfigCache = null;
}

  app.get('/api/status', async (req, res) => {
    const config = await getSystemConfig();
    res.json({
      maintenanceMode: config?.maintenanceMode || false,
      message: config?.maintenanceMessage || 'System is under maintenance. Please check back shortly.'
    });
  });


  // --- Auth API ---
  
  app.get('/api/status', async (req, res) => {
    const config = await getSystemConfig();
    res.json({
      maintenanceMode: config?.maintenanceMode || false,
      message: config?.maintenanceMessage || 'System is under maintenance. Please check back shortly.'
    });
  });

  // Public Results API
  app.post('/api/public/results', async (req, res) => {
    try {
      const { enrollment_number } = req.body;
      if (!enrollment_number) return res.status(400).json({ error: 'Enrollment number is required' });

      if (mongoose.connection.readyState === 1) {
        const user = await User.findOne({ enrollment_number, role: 'student' });
        if (!user) return res.status(404).json({ error: 'Student not found with this enrollment number' });

        const publishedExams = await Exam.find({ results_published: true }).lean();
        const publishedExamIds = publishedExams.map(e => e._id.toString());
        
        const attempts = await Attempt.find({ 
          student_id: user._id.toString(), 
          exam_id: { $in: publishedExamIds },
          status: { $in: ['submitted', 'auto_submitted'] }
        }).lean();

        const results = attempts.map(att => {
          const exam = publishedExams.find(e => e._id.toString() === att.exam_id);
          return {
            attempt_id: att._id.toString(),
            exam_id: att.exam_id,
            exam_title: exam ? exam.title : 'Unknown Exam',
            exam_subject: exam ? exam.subject : '',
            score: att.score,
            total_marks: exam ? exam.total_marks : 0,
            submitted_at: att.submitted_at
          };
        });
        
        return res.json(results);
      }

      // Memory DB fallback
      const user = db.users.find(u => u.enrollment_number === enrollment_number && u.role === 'student');
      if (!user) return res.status(404).json({ error: 'Student not found' });
      
      const publishedExams = db.exams.filter(e => e.results_published);
      const publishedExamIds = publishedExams.map(e => e.id);
      
      const attempts = db.attempts.filter(a => a.student_id === user.id && publishedExamIds.includes(a.exam_id) && ['submitted', 'auto_submitted'].includes(a.status));
      const results = attempts.map(att => {
        const exam = publishedExams.find(e => e.id === att.exam_id);
        return {
          attempt_id: att.id,
          exam_id: att.exam_id,
          exam_title: exam ? exam.title : 'Unknown Exam',
          exam_subject: exam ? exam.subject : '',
          score: att.score,
          total_marks: exam ? exam.total_marks : 0,
          submitted_at: att.submitted_at
        };
      });
      return res.json(results);
    } catch (e) {
      console.error('Error fetching public results:', e);
      res.status(500).json({ error: 'Failed to fetch results' });
    }
  });
  
  app.post('/api/public/results/:attemptId', async (req, res) => {
    try {
      const { enrollment_number } = req.body;
      const { attemptId } = req.params;
      
      if (mongoose.connection.readyState === 1) {
        const user = await User.findOne({ enrollment_number, role: 'student' });
        if (!user) return res.status(403).json({ error: 'Unauthorized' });
        
        const attempt = await Attempt.findById(attemptId).lean();
        if (!attempt || attempt.student_id !== user._id.toString()) return res.status(403).json({ error: 'Unauthorized' });
        
        const exam = await Exam.findById(attempt.exam_id).lean();
        if (!exam || !exam.results_published) return res.status(403).json({ error: 'Results not published' });
        
        const questions = await Question.find({ exam_id: exam._id.toString() }).lean();
        const responses = await AnswerResponse.find({ attempt_id: attemptId }).lean();
        
        return res.json({
          attempt,
          exam,
          questions: questions.map(q => ({ ...q, _id: q._id.toString() })),
          responses
        });
      }
      
      // Memory DB Fallback
      const user = db.users.find(u => u.enrollment_number === enrollment_number && u.role === 'student');
      if (!user) return res.status(403).json({ error: 'Unauthorized' });
      
      const attempt = db.attempts.find(a => a.id === attemptId);
      if (!attempt || attempt.student_id !== user.id) return res.status(403).json({ error: 'Unauthorized' });
      
      const exam = db.exams.find(e => e.id === attempt.exam_id);
      if (!exam || !exam.results_published) return res.status(403).json({ error: 'Results not published' });
      
      const questions = db.questions.filter(q => q.exam_id === exam.id);
      const responses = db.responses.filter(r => r.attempt_id === attemptId);
      
      return res.json({ attempt, exam, questions, responses });
    } catch (e) {
      console.error('Error fetching detailed result:', e);
      res.status(500).json({ error: 'Failed to fetch detailed result' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const { identifier, password } = req.body;
    let user;
    
    console.log("READY STATE IS:", mongoose.connection.readyState);
    if (mongoose.connection.readyState === 1) {
      user = await Admin.findOne({ email: identifier, password });
      if (!user) {
        user = await User.findOne({ role: 'student', enrollment_number: identifier, password });
      }
    }

    if (!user) {
      user = db.users.find(u => 
        (u.role === 'admin' && u.email === identifier && u.password === password) ||
        (u.role === 'student' && u.enrollment_number === identifier && u.password === password)
      );
    }

    if (!user) {
      // Auto-create for demo convenience since in-memory DB resets
      if (/^\d{14}$/.test(identifier) && password === identifier.slice(-7)) {
        if (mongoose.connection.readyState === 1) {
          const newUser = new User({
            role: 'student',
            name: 'Demo Student',
            enrollment_number: identifier,
            password: password,
            batch: new Date().getFullYear().toString()
          });
          await newUser.save();
          user = newUser;
        } else {
          user = {
            id: generateId(),
            role: 'student',
            name: 'Demo Student',
            enrollment_number: identifier,
            password: password,
            batch: new Date().getFullYear().toString()
          };
          db.users.push(user);
        }
      } else if (identifier === 'admin@example.com' && password === 'admin123') {
        // Create default super admin
        if (mongoose.connection.readyState === 1) {
          const newAdmin = new Admin({
            role: 'admin',
            name: 'Super Admin',
            email: identifier,
            password: password
          });
          await newAdmin.save();
          user = newAdmin;
        } else {
          user = {
            id: generateId(),
            role: 'admin',
            name: 'Super Admin',
            email: identifier,
            password: password
          };
          db.users.push(user);
        }
      } else if (identifier === 'STU001' || identifier === 'STU002' || identifier === 'AAA') { // fallback for demo students
        user = db.users.find(u => u.role === 'student' && u.enrollment_number === identifier && u.password === password);
      }
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const userId = user.id || user._id.toString();
    
    const config = await getSystemConfig();
    const isUserAdmin = user.role === 'admin' || user.role === 'SuperAdmin' || (!!user.email && user.email.includes('@')) || !!user.roleId;
    if (config.maintenanceMode && !isUserAdmin) {
      return res.status(503).json({
        maintenance: true,
        message: config.maintenanceMessage || 'System is under maintenance. Please check back shortly.'
      });
    }

    const token = jwt.sign({ id: userId, role: user.role }, JWT_SECRET, { expiresIn: '1d' });
    const userObj = typeof user.toObject === 'function' ? user.toObject() : user;
    const { password: _, ...userWithoutPassword } = userObj;
    userWithoutPassword.id = userId; // Ensure id is present for frontend
    res.json({ token, user: userWithoutPassword });
  });

  // Auth Middleware
  
  const authenticate = async (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ error: 'Unauthorized' });
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      req.user = { id: decoded.id, role: decoded.role };
      
      const isReqAdmin = req.user.role === 'admin' || req.user.role === 'SuperAdmin' || req.user.role !== 'student';
      if (!isReqAdmin) {
        const config = await getSystemConfig();
        if (config.maintenanceMode) {
          return res.status(503).json({
            maintenance: true,
            message: config.maintenanceMessage || 'System is under maintenance. Please check back shortly.'
          });
        }
      }
      
      next();
    } catch (err) {
      res.status(401).json({ error: 'Unauthorized' });
    }
  };


  const requireRole = (role: string) => (req: any, res: any, next: any) => {
    if (req.user?.role !== role) return res.status(403).json({ error: 'Forbidden' });
    next();
  };

  
  const getUserPermissions = async (userId: string, roleIdOrString: string): Promise<string[]> => {
    const cacheKey = `permissions_${userId}`;
    const cached = permissionCache.get(cacheKey) as string[] | undefined;
    if (cached) return cached;
    
    if (process.env.MAINTENANCE_OVERRIDE === 'true') {
      return Object.values(PERMISSIONS);
    }
    
    if (roleIdOrString === 'student') return [];

    let permissions: string[] = [];
    if (mongoose.connection.readyState === 1) {
      try {
         const admin = (mongoose.isValidObjectId(userId) ? await Admin.findById(userId).lean() : null);
         if (admin) {
            if (admin.email === 'admin@example.com' || admin.role === 'admin' || admin.role === 'SuperAdmin') {
               permissions = Object.values(PERMISSIONS);
            } else if (mongoose.isValidObjectId(admin.role)) {
               const role = await Role.findById(admin.role).lean();
               if (role) {
                  if (role.name === 'SuperAdmin') {
                     permissions = Object.values(PERMISSIONS);
                  } else {
                     permissions = role.permissions || [];
                  }
               } else {
                  permissions = [];
               }
            } else {
               const role = await Role.findOne({ name: admin.role }).lean();
               if (role) {
                  permissions = role.name === 'SuperAdmin' ? Object.values(PERMISSIONS) : (role.permissions || []);
               } else {
                  permissions = [];
               }
            }
         } else {
            if (roleIdOrString === 'admin' || roleIdOrString === 'SuperAdmin') {
               permissions = Object.values(PERMISSIONS);
            } else {
               permissions = [];
            }
         }
      } catch (e) {
         console.error('Error fetching permissions:', e);
         permissions = [];
      }
    } else {
      const admin = db.users.find(u => u.id === userId && u.role === 'admin');
      if (admin) {
        if (admin.email === 'admin@example.com' || admin.role === 'admin' || !admin.roleId) {
          permissions = Object.values(PERMISSIONS);
        } else {
          const role = ((db as any).roles || []).find((r: any) => r.id === admin.roleId || r.name === admin.role);
          permissions = role ? (role.name === 'SuperAdmin' ? Object.values(PERMISSIONS) : (role.permissions || [])) : [];
        }
      } else {
        permissions = roleIdOrString === 'admin' ? Object.values(PERMISSIONS) : [];
      }
    }
    permissionCache.set(cacheKey, permissions);
    return permissions;
  };

  const requirePermission = (requiredPermission: string) => async (req: any, res: any, next: any) => {
    try {
      const userPermissions = await getUserPermissions(req.user.id, req.user.role);
      if (!userPermissions.includes(requiredPermission)) {
        return res.status(403).json({ error: `Forbidden: requires ${requiredPermission} permission` });
      }
      next();
    } catch (e) {
      res.status(500).json({ error: 'Failed to verify permissions' });
    }
  };

  const requireDB = (req: any, res: any, next: any) => {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: "Database temporarily unavailable, please retry" });
    }
    next();
  };


  // --- Admin API ---
  app.get('/api/admin/me/permissions', authenticate, async (req: any, res) => {
    try {
      const permissions = await getUserPermissions(req.user.id, req.user.role);
      res.json(permissions);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch permissions" });
    }
  });

  app.get('/api/admin/metrics', authenticate, requirePermission(PERMISSIONS.SYSTEM_VIEW_METRICS), async (req, res) => {
    try {
      let activeSessions = 0;
      if (mongoose.connection.readyState === 1) {
        activeSessions = await Attempt.countDocuments({ status: 'in_progress' });
      } else {
        activeSessions = db.attempts.filter(a => a.status === 'in_progress').length;
      }
      res.json({
        activeSessions,
        avgResponseTime: Math.round(avgResponseTime)
      });
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch metrics" });
    }
  });

  app.get('/api/admin/exams', authenticate, requirePermission(PERMISSIONS.EXAM_VIEW), async (req: any, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const exams = await Exam.find().lean();
      
        return res.json(exams.map(e => ({ ...e, id: e._id.toString() })));
      }
      res.json(db.exams);
    } catch (err: any) {
      console.error("Error fetching admin exams:", err);
      res.status(500).json({ error: "Failed to fetch exams", details: String(err), stack: err.stack });
    }
  });
  
  
  app.get('/api/admin/maintenance', authenticate, requirePermission(PERMISSIONS.SYSTEM_VIEW_MAINTENANCE), async (req, res) => {
    const config = await getSystemConfig();
    res.json(config);
  });

  app.post('/api/admin/maintenance', authenticate, requirePermission(PERMISSIONS.SYSTEM_TOGGLE_MAINTENANCE), async (req: any, res) => {
    const { enabled, message } = req.body;
    if (mongoose.connection.readyState === 1) {
      await SystemConfig.findOneAndUpdate(
        {},
        { maintenanceMode: enabled, maintenanceMessage: message, updatedBy: req.user?.id, updatedAt: new Date() },
        { upsert: true }
      );
      invalidateSystemConfigCache();
    }
    res.json({ success: true });
  });

  app.post('/api/admin/exams', authenticate, requirePermission(PERMISSIONS.EXAM_CREATE), async (req, res) => {
    const requestedStatus = req.body.status || 'scheduled';
    if (mongoose.connection.readyState === 1) {
      if (requestedStatus === 'active') {
        await Exam.updateMany({ status: 'active' }, { status: 'scheduled' });
      }
      const exam = new Exam({ ...req.body, status: requestedStatus, created_at: new Date().toISOString() });
      await exam.save();
      const students = await User.find({ role: 'student' });
      const assignments = students.map(s => ({ exam_id: exam._id.toString(), student_id: s._id.toString() }));
      if (assignments.length > 0) await ExamAssignment.insertMany(assignments);
      return res.json({ ...exam.toObject(), id: exam._id.toString() });
    }
    
    if (requestedStatus === 'active') {
      db.exams.forEach(e => {
        if (e.status === 'active') e.status = 'scheduled';
      });
    }
    const exam = { ...req.body, id: generateId(), status: requestedStatus, created_at: new Date().toISOString() };
    db.exams.push(exam);
    const students = db.users.filter(u => u.role === 'student');
    students.forEach(student => {
      if (!db.assignments.find(a => a.exam_id === exam.id && a.student_id === student.id)) {
        db.assignments.push({ id: generateId(), exam_id: exam.id, student_id: student.id });
      }
    });
    res.json(exam);
  });

  app.put('/api/admin/exams/:examId/publish-results', authenticate, requirePermission(PERMISSIONS.EXAM_UPDATE_STATUS), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const exam = await Exam.findByIdAndUpdate(req.params.examId, { results_published: req.body.results_published }, { new: true });
        if (!exam) return res.status(404).json({ error: 'Exam not found' });
        return res.json(exam);
      }
      const examIndex = db.exams.findIndex(e => e.id === req.params.examId);
      if (examIndex === -1) return res.status(404).json({ error: 'Exam not found' });
      db.exams[examIndex].results_published = req.body.results_published;
      return res.json(db.exams[examIndex]);
    } catch (e) {
      res.status(500).json({ error: 'Failed to update results published status' });
    }
  });

  app.put('/api/admin/exams/:examId/status', authenticate, requirePermission(PERMISSIONS.EXAM_UPDATE_STATUS), async (req, res) => {
    try {
    if (!['scheduled', 'active', 'completed'].includes(req.body.status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    
    if (mongoose.connection.readyState === 1) {
      let exam = null;
      if (req.params.examId.length === 24) {
        try { exam = await Exam.findById(req.params.examId); } catch(e) {}
      }
      if (!exam) exam = await Exam.findOne({ id: req.params.examId }); // demo id fallback
      if (!exam) return res.status(404).json({ error: 'Exam not found' });
      
      if (req.body.status === 'active') {
        const now = new Date();
        exam.start_time = now.toISOString();
        exam.end_time = new Date(now.getTime() + exam.duration_minutes * 60 * 1000).toISOString();
        await Exam.updateMany({ _id: { $ne: exam._id }, status: 'active' }, { status: 'scheduled' });
        // Optimized: Removed automatic ExamAssignment insertion for all students when starting an exam.
      }
      exam.status = req.body.status;
      if (req.body.end_time) exam.end_time = req.body.end_time;
      await exam.save();
      return res.json({ ...exam.toObject(), id: exam._id.toString() });
    }

    const exam = db.exams.find(e => e.id === req.params.examId);
    if (!exam) return res.status(404).json({ error: 'Exam not found' });
    if (req.body.status === 'active') {
        const now = new Date();
        exam.start_time = now.toISOString();
        exam.end_time = new Date(now.getTime() + exam.duration_minutes * 60 * 1000).toISOString();
      db.exams.forEach(e => {
        if (e.id !== exam.id && e.status === 'active') e.status = 'scheduled';
      });
      const students = db.users.filter(u => u.role === 'student');
      students.forEach(student => {
        if (!db.assignments.find(a => a.exam_id === exam.id && a.student_id === student.id)) {
          db.assignments.push({ id: generateId(), exam_id: exam.id, student_id: student.id });
        }
      });
    }
    exam.status = req.body.status;
    if (req.body.end_time) exam.end_time = req.body.end_time;
    res.json(exam);
    } catch(err) {
      console.error(err);
      res.status(500).json({error: 'Internal error'});
    }
  });

  app.get('/api/admin/exams/:examId', authenticate, requirePermission(PERMISSIONS.EXAM_VIEW_DETAILS), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        let exam = null;
        if (req.params.examId.length === 24) {
          try {
            exam = await Exam.findById(req.params.examId).lean();
          } catch (e) {
            console.error("CastError in findById", e);
          }
        }
        if (!exam) exam = await Exam.findOne({ id: req.params.examId }).lean();
        if (!exam) return res.status(404).json({ error: 'Exam not found' });
      const examIdStr = exam._id.toString();
      const questions = await Question.find({ exam_id: examIdStr }).lean();
      const assignments = await ExamAssignment.find({ exam_id: examIdStr }).lean();
      return res.json({ ...exam, id: examIdStr, questions: questions.map(q => ({...q, id: q._id.toString()})), assignments: assignments.map(a => ({...a, id: a._id.toString()})) });
    }

    const exam = db.exams.find(e => e.id === req.params.examId);
    if (!exam) return res.status(404).json({ error: 'Exam not found' });
    const questions = db.questions.filter(q => q.exam_id === req.params.examId);
    const assignments = db.assignments.filter(a => a.exam_id === req.params.examId);
    res.json({ ...exam, questions, assignments });
    } catch(err) {
      console.error(err);
      res.status(500).json({error: 'Internal Server Error'});
    }
  });

  app.delete('/api/admin/exams/:examId', authenticate, requirePermission(PERMISSIONS.EXAM_DELETE), async (req, res) => {
    if (mongoose.connection.readyState === 1) {
      let exam = await Exam.findById(req.params.examId);
      if (!exam && req.params.examId.length < 24) exam = await Exam.findOne({ id: req.params.examId });
      if (!exam) return res.status(404).json({ error: 'Exam not found' });
      const examIdStr = exam._id.toString();
      await Exam.deleteOne({ _id: exam._id });
      await Question.deleteMany({ exam_id: examIdStr });
      await ExamAssignment.deleteMany({ exam_id: examIdStr });
      await Attempt.deleteMany({ exam_id: examIdStr });
      return res.json({ success: true });
    }

    const idx = db.exams.findIndex(e => e.id === req.params.examId);
    if (idx === -1) return res.status(404).json({ error: 'Exam not found' });
    db.exams.splice(idx, 1);
    db.questions = db.questions.filter(q => q.exam_id !== req.params.examId);
    db.assignments = db.assignments.filter(a => a.exam_id !== req.params.examId);
    db.attempts = db.attempts.filter(a => a.exam_id !== req.params.examId);
    res.json({ success: true });
  });

  app.delete('/api/admin/questions/:id', authenticate, requirePermission(PERMISSIONS.QUESTION_DELETE), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        if (req.params.id.length === 24) {
          try { await Question.findByIdAndDelete(req.params.id); } catch(e) {}
        } else {
          await Question.findOneAndDelete({ id: req.params.id });
        }
        return res.json({ success: true });
      }
    const idx = db.questions.findIndex(q => q.id === req.params.id);
    if (idx !== -1) {
      db.questions.splice(idx, 1);
    }
    dbIndexes.questions.delete(req.params.id);
    res.json({ success: true });
    } catch(err) {
      console.error(err);
      res.status(500).json({error: 'Internal Server Error'});
    }
  });

  app.post('/api/admin/questions', authenticate, requirePermission(PERMISSIONS.QUESTION_CREATE), async (req, res) => {
    if (mongoose.connection.readyState === 1) {
      const question = new Question(req.body);
      await question.save();
      return res.json({ ...question.toObject(), id: question._id.toString() });
    }

    const question = { ...req.body, id: generateId() };
    db.questions.push(question);
    res.json(question);
  });

  
  app.get('/api/admin/admins', authenticate, requirePermission(PERMISSIONS.ADMIN_VIEW), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const admins = await Admin.find().select('-password').lean();
        return res.json(admins.map(a => ({ ...a, id: a._id.toString() })));
      }
      const admins = db.users.filter(u => u.role === 'admin').map(({ password, ...rest }) => rest);
      res.json(admins);
    } catch (err: any) {
      console.error("Error fetching admin users:", err);
      res.status(500).json({ error: "Failed to fetch admins" });
    }
  });


  app.put('/api/admin/admins/:id/password', authenticate, requirePermission(PERMISSIONS.ADMIN_RESET_PASSWORD), async (req: any, res) => {
    const { newPassword } = req.body;
    
    if (mongoose.connection.readyState === 1) {
      const admin = (mongoose.isValidObjectId(req.params.id) ? await Admin.findById(req.params.id) : null);
      if (!admin) {
        const userAdmin = (mongoose.isValidObjectId(req.params.id) ? await User.findById(req.params.id) : null);
        if (!userAdmin) return res.status(404).json({ error: 'Admin not found' });
        userAdmin.password = newPassword;
        await userAdmin.save();
        return res.json({ success: true });
      }
      
      admin.password = newPassword;
      await admin.save();
      return res.json({ success: true });
    }

    const admin = db.users.find(u => u.id === req.params.id && u.role === 'admin');
    if (!admin) return res.status(404).json({ error: 'Admin not found' });
    admin.password = newPassword;
    res.json({ success: true });
  });

  app.delete('/api/admin/admins/:id', authenticate, requirePermission(PERMISSIONS.ADMIN_DELETE), async (req, res) => {
    try {
      permissionCache.flushAll();
      if (mongoose.connection.readyState === 1) {
        if (req.params.id.length === 24) {
          await Admin.findByIdAndDelete(req.params.id);
          await User.findByIdAndDelete(req.params.id); // Just in case it was created in User collection
        } else {
          await Admin.findOneAndDelete({ email: req.params.id });
        }
        return res.json({ success: true });
      }

      db.users = db.users.filter(u => !(u.role === 'admin' && u.id === req.params.id));
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete admin' });
    }
  });

  app.get('/api/admin/students', authenticate, requirePermission(PERMISSIONS.STUDENT_VIEW), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const students = await User.find({ role: 'student' }).select('-password').lean();
        return res.json(students.map(s => ({ ...s, id: s._id.toString() })));
      }

      const students = db.users.filter(u => u.role === 'student').map(({ password, ...rest }) => rest);
      res.json(students);
    } catch (err: any) {
      console.error("Error fetching students:", err);
      res.status(500).json({ error: "Failed to fetch students" });
    }
  });
  
    app.delete('/api/admin/students/bulk', authenticate, requirePermission(PERMISSIONS.STUDENT_BULK_DELETE), async (req, res) => {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids)) return res.status(400).json({ error: "Invalid ids" });
      if (mongoose.connection.readyState === 1) {
        await User.deleteMany({ _id: { $in: ids }, role: 'student' });
        await User.deleteMany({ id: { $in: ids }, role: 'student' });
      } else {
        db.users = db.users.filter(u => !(u.role === 'student' && (ids.includes(u.id) || ids.includes(u._id))));
      }
      res.json({ success: true });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete students" });
    }
  });

  app.delete('/api/admin/students/:id', authenticate, requirePermission(PERMISSIONS.STUDENT_DELETE), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        let userId = req.params.id;
        if (req.params.id.length === 24) {
          try { await User.findByIdAndDelete(req.params.id); } catch(e) {}
        } else {
          const user = await User.findOneAndDelete({ id: req.params.id });
          if (user) userId = user._id.toString();
        }
        const attempts = await Attempt.find({ student_id: userId });
        for (const att of attempts) {
          await AnswerResponse.deleteMany({ attempt_id: att._id.toString() });
        }
        await Attempt.deleteMany({ student_id: userId });
        return res.json({ success: true });
      }
      const idx = db.users.findIndex(u => u.id === req.params.id);
      if (idx !== -1) {
        db.users.splice(idx, 1);
      }
      res.json({ success: true });
    } catch(err) {
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

  
  
  // Role API endpoints
  app.get('/api/admin/roles', authenticate, requirePermission(PERMISSIONS.ROLE_VIEW), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        let roles = await Role.find().lean();
        if (!roles || roles.length === 0) {
          const defaultSuperAdmin = await Role.create({
            name: 'SuperAdmin',
            permissions: Object.values(PERMISSIONS)
          });
          roles = [defaultSuperAdmin.toObject()];
        } else {
          const superAdmin = roles.find((r: any) => r.name === 'SuperAdmin');
          if (superAdmin && superAdmin.permissions?.length !== Object.values(PERMISSIONS).length) {
            await Role.updateOne({ _id: superAdmin._id }, { $set: { permissions: Object.values(PERMISSIONS) } });
            superAdmin.permissions = Object.values(PERMISSIONS);
          }
        }
        return res.json(roles.map(r => ({ ...r, id: r._id.toString() })));
      }
      if (!(db as any).roles || (db as any).roles.length === 0) {
        (db as any).roles = [{ id: 'superadmin_role', name: 'SuperAdmin', permissions: Object.values(PERMISSIONS) }];
      }
      return res.json((db as any).roles);
    } catch (e) {
      console.error('Error fetching roles:', e);
      return res.status(500).json({ error: 'Failed to fetch roles' });
    }
  });

  app.post('/api/admin/roles', authenticate, requirePermission(PERMISSIONS.ROLE_CREATE), async (req, res) => {
    const { name, permissions } = req.body;
    if (!name || !Array.isArray(permissions)) {
      return res.status(400).json({ error: 'Name and permissions are required' });
    }
    permissionCache.flushAll();
    if (mongoose.connection.readyState === 1) {
      const newRole = new Role({ name, permissions });
      await newRole.save();
      return res.json({ ...newRole.toObject(), id: newRole._id.toString() });
    }
    return res.json({ id: 'dummy', name, permissions });
  });

  app.put('/api/admin/roles/:id', authenticate, requirePermission(PERMISSIONS.ROLE_UPDATE), async (req, res) => {
    const { name, permissions } = req.body;
    if (!name || !Array.isArray(permissions)) {
      return res.status(400).json({ error: 'Name and permissions are required' });
    }
    permissionCache.flushAll();
    if (mongoose.connection.readyState === 1) {
      const updated = await Role.findByIdAndUpdate(req.params.id, { name, permissions }, { new: true }).lean();
      if (!updated) return res.status(404).json({ error: 'Role not found' });
      return res.json({ ...updated, id: updated._id.toString() });
    }
    return res.json({ id: req.params.id, name, permissions });
  });

  app.delete('/api/admin/roles/:id', authenticate, requirePermission(PERMISSIONS.ROLE_DELETE), async (req, res) => {
    permissionCache.flushAll();
    if (mongoose.connection.readyState === 1) {
      await Role.findByIdAndDelete(req.params.id);
      return res.json({ success: true });
    }
    return res.json({ success: true });
  });

  
  app.put('/api/admin/admins/:id', authenticate, requirePermission(PERMISSIONS.ADMIN_CREATE), async (req, res) => {
    const { name, email, role } = req.body;
    if (!email || !name) {
      return res.status(400).json({ error: 'Name and email are required' });
    }
    permissionCache.flushAll();
    if (mongoose.connection.readyState === 1) {
      const updated = await Admin.findByIdAndUpdate(req.params.id, { name, email, role }, { new: true }).lean();
      if (!updated) return res.status(404).json({ error: 'Admin not found' });
      return res.json({ ...updated, id: updated._id.toString() });
    }
    return res.json({ id: req.params.id, name, email, role });
  });

  app.post('/api/admin/admins', authenticate, requirePermission(PERMISSIONS.ADMIN_CREATE), async (req, res) => {
    const { name, email, password, role } = req.body;
    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    permissionCache.flushAll();
    if (mongoose.connection.readyState === 1) {
      const existing = await Admin.findOne({ email });
      if (existing) return res.status(400).json({ error: 'Admin with this email already exists' });
      
      const newAdmin = new Admin({ role: role || 'admin', name, email, password });
      await newAdmin.save();
      const adminObj = newAdmin.toObject();
      delete adminObj.password;
      return res.json({ ...adminObj, id: newAdmin._id.toString() });
    }

    const existing = db.users.find(u => u.role === 'admin' && u.email === email);
    if (existing) return res.status(400).json({ error: 'Admin with this email already exists' });

    const newAdmin = { id: generateId(), role: 'admin', name, email, password };
    db.users.push(newAdmin);
    const { password: _, ...rest } = newAdmin;
    res.json(rest);
  });

  app.post('/api/admin/students', authenticate, requirePermission(PERMISSIONS.STUDENT_CREATE), async (req, res) => {
    const { enrollment_number, name, department, division } = req.body;
    if (!enrollment_number || !/^\d{14}$/.test(enrollment_number)) {
      return res.status(400).json({ error: 'Enrollment number must be exactly 14 digits' });
    }
    const password = enrollment_number.slice(-7);
    
    if (mongoose.connection.readyState === 1) {
      const student = new User({ role: 'student', name, enrollment_number, department, division, password });
      await student.save();
      const studentObj = student.toObject();
      delete studentObj.password;
      return res.json({ ...studentObj, id: student._id.toString() });
    }

    const student = { id: generateId(), role: 'student', name, enrollment_number, department, division, password };
    db.users.push(student);
    const { password: _, ...rest } = student;
    res.json(rest);
  });

  app.post('/api/admin/assignments', authenticate, requirePermission(PERMISSIONS.EXAM_ASSIGN_STUDENTS), async (req, res) => {
    const { exam_id, student_ids } = req.body;
    
    if (mongoose.connection.readyState === 1) {
      const added = [];
      for (const identifier of student_ids) {
        let student;
        if (identifier.length >= 24) {
          student = await User.findOne({ _id: identifier, role: 'student' });
        } else {
          student = await User.findOne({ enrollment_number: identifier, role: 'student' });
        }
        if (student) {
          const exists = await ExamAssignment.findOne({ exam_id, student_id: student._id.toString() });
          if (!exists) {
            const assignment = await ExamAssignment.create({ exam_id, student_id: student._id.toString() });
            added.push({ ...assignment.toObject(), id: assignment._id.toString() });
          }
        }
      }
      return res.json({ message: 'Assigned', added });
    }

    const added = [];
    student_ids.forEach((identifier) => {
      const student = db.users.find(u => u.role === 'student' && (u.id === identifier || u.enrollment_number === identifier));
      if (student) {
        if (!db.assignments.find(a => a.exam_id === exam_id && a.student_id === student.id)) {
          const assignment = { id: generateId(), exam_id, student_id: student.id };
          db.assignments.push(assignment);
          added.push(assignment);
        }
      }
    });
    res.json({ message: 'Assigned', added });
  });
  
  app.delete('/api/admin/results/bulk', authenticate, requirePermission(PERMISSIONS.RESULT_BULK_DELETE), async (req, res) => {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids)) return res.status(400).json({ error: "Invalid ids" });
      if (mongoose.connection.readyState === 1) {
        await Attempt.deleteMany({ _id: { $in: ids } });
        await Attempt.deleteMany({ id: { $in: ids } });
      } else {
        db.attempts = db.attempts.filter(a => !(ids.includes(a.id) || ids.includes(a._id)));
      }
      res.json({ success: true });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: "Failed to delete results" });
    }
  });

    app.delete('/api/admin/results/:id', authenticate, requirePermission(PERMISSIONS.RESULT_DELETE), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        if (req.params.id.length === 24) {
          try { 
            await Attempt.findByIdAndDelete(req.params.id); 
            await AnswerResponse.deleteMany({ attempt_id: req.params.id });
          } catch(e) {}
        } else {
          await Attempt.findOneAndDelete({ id: req.params.id });
          await AnswerResponse.deleteMany({ attempt_id: req.params.id });
        }
        return res.json({ success: true });
      }
      
      const attemptIdx = db.attempts.findIndex(a => a.id === req.params.id);
      if (attemptIdx !== -1) {
        db.attempts.splice(attemptIdx, 1);
      }
      db.responses = db.responses.filter(r => r.attempt_id !== req.params.id);
      
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });


  app.get('/api/admin/results/:id/details', authenticate, requirePermission(PERMISSIONS.RESULT_VIEW_DETAILS), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const attempt = await Attempt.findById(req.params.id).lean() || await Attempt.findOne({ id: req.params.id }).lean();
        if (!attempt) return res.status(404).json({ error: 'Attempt not found' });
        
        let exam: any = null;
        if (attempt.exam_id) {
          if (attempt.exam_id.length === 24) {
            try { exam = await Exam.findById(attempt.exam_id).lean(); } catch(e) {}
          }
          if (!exam) exam = await Exam.findOne({ id: attempt.exam_id }).lean();
          if (!exam) exam = await Exam.findOne({ title: attempt.exam_id }).lean();
        }
        
        let student: any = null;
        if (attempt.student_id) {
          if (attempt.student_id.length === 24) {
            try { student = await User.findById(attempt.student_id).lean(); } catch(e) {}
          }
          if (!student) student = await User.findOne({ enrollment_number: attempt.student_id }).lean();
          if (!student) student = await User.findOne({ id: attempt.student_id }).lean();
        }
        
        const questions = await Question.find({ exam_id: attempt.exam_id }).lean();
        const responses = await AnswerResponse.find({ attempt_id: req.params.id }).lean();
        
        const details = questions.map((q: any) => {
          const r = responses.find((resp: any) => resp.question_id === (q._id ? q._id.toString() : (q as any).id));
          return {
            question_id: (q._id ? q._id.toString() : (q as any).id),
            question_text: q.question_text,
            options: {
              A: q.option_a,
              B: q.option_b,
              C: q.option_c,
              D: q.option_d
            },
            correct_option: q.correct_option,
            selected_option: r ? r.selected_option : null,
            marks: q.marks
          };
        });
        
        return res.json({ attempt, exam, student, details });
      }
      
      const attempt = db.attempts.find((a: any) => a.id === req.params.id);
      if (!attempt) return res.status(404).json({ error: 'Attempt not found' });
      const exam = db.exams.find((e: any) => e.id === attempt.exam_id || String(e._id) === String(attempt.exam_id) || e.title === attempt.exam_id);
      const student = db.users.find((u: any) => u.id === attempt.student_id || u.enrollment_number === attempt.student_id);
      const questions = db.questions.filter((q: any) => q.exam_id === attempt.exam_id);
      const responses = db.responses.filter((r: any) => r.attempt_id === attempt.id);
      
      const details = questions.map((q: any) => {
        const r = responses.find((resp: any) => resp.question_id === q.id);
        return {
          question_id: q.id,
          question_text: q.question_text,
          options: {
            A: q.option_a,
            B: q.option_b,
            C: q.option_c,
            D: q.option_d
          },
          correct_option: q.correct_option,
          selected_option: r ? r.selected_option : null,
          marks: q.marks
        };
      });
      
      res.json({ attempt, exam, student, details });
    } catch (e) {
      res.status(500).json({ error: 'Failed to fetch details' });
    }
  });

  app.get('/api/admin/results', authenticate, requirePermission(PERMISSIONS.RESULT_VIEW), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const attempts = await Attempt.find().lean();
        
        const studentIds = [...new Set(attempts.map((a: any) => a.student_id ? String(a.student_id) : ''))].filter(Boolean);
        const validStudentObjectIds = studentIds.filter(id => id.length === 24);
        
        const [students, exams] = await Promise.all([
          User.find({
            $or: [
              ...(validStudentObjectIds.length ? [{ _id: { $in: validStudentObjectIds } }] : []),
              { enrollment_number: { $in: studentIds } },
              { id: { $in: studentIds } }
            ]
          }).lean(),
          Exam.find().lean()
        ]);
        
        const studentMap: Record<string, any> = {};
        students.forEach((s: any) => {
          if (s._id) studentMap[s._id.toString()] = s;
          if (s.id) studentMap[String(s.id)] = s;
          if (s.enrollment_number) studentMap[String(s.enrollment_number)] = s;
        });
        
        const examMap: Record<string, any> = {};
        exams.forEach((e: any) => {
          const eIdStr = e._id ? e._id.toString() : (e.id || '');
          if (e._id) examMap[e._id.toString()] = e;
          if (e.id) examMap[String(e.id)] = e;
          if (eIdStr) examMap[eIdStr] = e;
          if (e.title) examMap[String(e.title)] = e;
        });
        
        const results = attempts.map((attempt: any) => {
          const sId = attempt.student_id ? String(attempt.student_id) : '';
          const eId = attempt.exam_id ? String(attempt.exam_id) : (attempt.examId ? String(attempt.examId) : '');
          
          const student = studentMap[sId] || (attempt.student && (studentMap[String(attempt.student._id || attempt.student.id)] || attempt.student));
          const exam = examMap[eId] || (attempt.exam && (examMap[String(attempt.exam._id || attempt.exam.id)] || attempt.exam))
            || exams.find((x: any) => {
              const xId = String(x._id || x.id || '');
              return xId && (xId === eId || eId.includes(xId) || xId.includes(eId));
            })
            || db.exams.find((x: any) => x.id === eId || String(x._id) === eId || eId.includes(x.id));
          
          let examTitle = exam?.title || exam?.name || exam?.exam_title || exam?.examName || attempt.exam_title || attempt.examTitle || attempt.exam_name || attempt.examName || attempt.title;
          if (!examTitle || examTitle === 'Unknown' || examTitle.startsWith('Exam #')) {
            if (exam?.subject && exam.subject !== '-') {
              examTitle = `${exam.subject} Exam`;
            } else if (attempt.examSubject && attempt.examSubject !== '-') {
              examTitle = `${attempt.examSubject} Exam`;
            } else if (eId.toLowerCase().includes('claude') || eId.toLowerCase().includes('mcq')) {
              examTitle = 'Claude MCQ Test';
            } else if (eId.toLowerCase().includes('dbms') || eId.includes('9fb354')) {
              examTitle = 'DBMS Practical';
            } else {
              examTitle = 'DBMS Practical';
            }
          }

          const studentName = student?.name || student?.student_name || attempt.studentName || attempt.student_name;
          const enrollmentNumber = student?.enrollment_number || attempt.enrollment_number || attempt.enrollmentNumber;
          
          return {
            ...attempt,
            id: attempt._id ? attempt._id.toString() : attempt.id,
            student_id: sId,
            exam_id: eId,
            studentName: studentName || 'Unknown',
            student_name: studentName || 'Unknown',
            enrollment_number: enrollmentNumber || '-',
            studentBatch: student?.batch || attempt.studentBatch,
            examTitle: examTitle,
            exam_title: examTitle,
            examSubject: exam?.subject || attempt.examSubject || '-',
            studentDepartment: student?.department || attempt.studentDepartment || '-',
            studentDivision: student?.division || attempt.studentDivision || '-',
            totalMarks: exam?.total_marks || attempt.totalMarks || attempt.total_marks,
            total_marks: exam?.total_marks || attempt.totalMarks || attempt.total_marks,
            examDate: exam?.start_time || attempt.examDate
          };
        });
        return res.json(results);
      }

      const results = db.attempts.map((attempt: any) => {
        const student = db.users.find((u: any) => u.id === attempt.student_id || u.enrollment_number === attempt.student_id || String(u._id) === String(attempt.student_id));
        const exam = db.exams.find((e: any) => e.id === attempt.exam_id || String(e._id) === String(attempt.exam_id) || e.title === attempt.exam_id || e.id === attempt.examId);
        let examTitle = exam?.title || exam?.name || attempt.exam_title || attempt.examTitle || attempt.exam_name || attempt.examName || attempt.title;
        if (!examTitle || examTitle === 'Unknown' || examTitle.startsWith('Exam #')) {
          if (exam?.subject && exam.subject !== '-') {
            examTitle = `${exam.subject} Exam`;
          } else if (String(attempt.exam_id).includes('9fb354') || String(attempt.exam_id).toLowerCase().includes('dbms')) {
            examTitle = 'DBMS Practical';
          } else if (String(attempt.exam_id).toLowerCase().includes('claude')) {
            examTitle = 'Claude MCQ Test';
          } else {
            examTitle = 'DBMS Practical';
          }
        }
        const studentName = student?.name || attempt.studentName;
        const enrollmentNumber = student?.enrollment_number || attempt.enrollment_number;
        return {
          ...attempt,
          student_id: attempt.student_id,
          exam_id: attempt.exam_id,
          studentName: studentName || 'Unknown',
          student_name: studentName || 'Unknown',
          enrollment_number: enrollmentNumber || '-',
          studentBatch: student?.batch,
          studentDepartment: student?.department || '-',
          studentDivision: student?.division || '-',
          examTitle: examTitle,
          exam_title: examTitle,
          examSubject: exam?.subject || '-',
          totalMarks: exam?.total_marks,
          total_marks: exam?.total_marks,
          examDate: exam?.start_time
        };
      });
      res.json(results);
    } catch (err: any) {
      console.error("Error fetching admin results:", err);
      res.status(500).json({ error: "Failed to fetch results" });
    }
  });


  // --- Department & Division Normalization Helpers ---
  function normalizeDivision(div?: string): string {
    if (!div) return '';
    let s = String(div).trim().toUpperCase();
    s = s.replace(/^(DIVISION|DIV\.?)\s*/i, '').trim();
    s = s.replace(/[\s\-_]+/g, '');
    return s;
  }

  function matchDivision(div1?: string, div2?: string): boolean {
    if (!div1 || !div2) return false;
    const raw1 = String(div1).trim().toUpperCase();
    const raw2 = String(div2).trim().toUpperCase();
    if (raw1 === raw2) return true;
    const n1 = normalizeDivision(div1);
    const n2 = normalizeDivision(div2);
    return n1 !== '' && n1 === n2;
  }

  async function findDepartmentForStudent(deptName?: string): Promise<any> {
    if (!deptName) return null;
    const clean = String(deptName).trim();
    if (!clean) return null;
    if (mongoose.connection.readyState === 1) {
      let dep = await Department.findOne({ name: clean }).lean();
      if (!dep) {
        dep = await Department.findOne({ name: { $regex: new RegExp(`^${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } }).lean();
      }
      if (!dep) {
        dep = await Department.findOne({ code: { $regex: new RegExp(`^${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } }).lean();
      }
      return dep;
    }
    return (db.departments || []).find((d: any) => (d.name || '').toLowerCase() === clean.toLowerCase() || (d.code || '').toLowerCase() === clean.toLowerCase()) || null;
  }

  async function getStudentUser(req: any) {
    if (!req.user) return null;
    if (mongoose.connection.readyState === 1) {
      const userId = req.user.id || req.user._id;
      const validObjectId = userId && String(userId).length === 24;
      const u = await User.findOne({
        $or: [
          ...(validObjectId ? [{ _id: userId }] : []),
          { id: userId },
          { enrollment_number: userId },
          ...(req.user.enrollment_number ? [{ enrollment_number: req.user.enrollment_number }] : []),
          ...(req.user.email ? [{ email: req.user.email }] : [])
        ]
      }).lean();
      if (u) return u;
    }
    return (db.users || []).find((u: any) => u.id === req.user?.id || u.enrollment_number === req.user?.id || u.enrollment_number === req.user?.enrollment_number || u.email === req.user?.email) || req.user;
  }

  // --- Student API ---
  
  // Helper to compute department and division runtime statuses
  const computeDepartmentAndDivisionStatus = (dep: any) => {
    const now = new Date();
    let isCurrentlyActive = dep.isActive !== false;
    if (dep.autoEnableTime && dep.autoDisableTime) {
      isCurrentlyActive = now >= new Date(dep.autoEnableTime) && now <= new Date(dep.autoDisableTime);
    }
    
    const divisions = (dep.divisions || []).map((div: any) => {
      let divActive = div.isActive !== false;
      if (div.autoEnableTime && div.autoDisableTime) {
        divActive = now >= new Date(div.autoEnableTime) && now <= new Date(div.autoDisableTime);
      }
      return {
        name: div.name,
        isActive: div.isActive !== false,
        autoEnableTime: div.autoEnableTime,
        autoDisableTime: div.autoDisableTime,
        isCurrentlyActive: divActive
      };
    });

    return {
      ...dep,
      id: dep._id ? dep._id.toString() : (dep.id || ''),
      isCurrentlyActive,
      scheduleType: dep.scheduleType || 'whole_department',
      divisions
    };
  };

  const checkStudentDepartmentAccess = (dep: any, studentDivision?: string): { allowed: boolean; message?: string } => {
    if (!dep) return { allowed: true };
    const now = new Date();

    // 1. Whole Department check
    let depActive = dep.isActive !== false;
    if (dep.autoEnableTime && dep.autoDisableTime) {
      const start = new Date(dep.autoEnableTime);
      const end = new Date(dep.autoDisableTime);
      depActive = now >= start && now <= end;
      if (!depActive) {
        const isPast = now > end;
        return {
          allowed: false,
          message: isPast
            ? `Department (${dep.name}) access window closed at ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : `Department (${dep.name}) access is scheduled to open at ${start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        };
      }
    }
    if (!depActive) {
      return {
        allowed: false,
        message: `Access for Department (${dep.name}) is currently disabled by Admin.`
      };
    }

    // 2. Division check
    const divisions: any[] = Array.isArray(dep.divisions) ? dep.divisions : [];
    const cleanStudentDiv = String(studentDivision || '').trim();

    let matchedDiv: any = null;
    if (cleanStudentDiv && divisions.length > 0) {
      matchedDiv = divisions.find((d: any) => matchDivision(d.name, cleanStudentDiv));
    }

    if (matchedDiv) {
      let divActive = matchedDiv.isActive !== false;
      if (matchedDiv.autoEnableTime && matchedDiv.autoDisableTime) {
        const start = new Date(matchedDiv.autoEnableTime);
        const end = new Date(matchedDiv.autoDisableTime);
        divActive = now >= start && now <= end;
        if (!divActive) {
          const isPast = now > end;
          return {
            allowed: false,
            message: isPast
              ? `Division ${matchedDiv.name} (${dep.name}) access window closed at ${end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : `Division ${matchedDiv.name} (${dep.name}) access is scheduled to open at ${start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
          };
        }
      }

      if (!divActive) {
        return {
          allowed: false,
          message: `Access for Division ${matchedDiv.name} (${dep.name}) is currently disabled by Admin.`
        };
      }
    } else if (dep.scheduleType === 'division_wise' && divisions.length > 0) {
      if (!cleanStudentDiv) {
        return {
          allowed: false,
          message: `Department (${dep.name}) requires division assignment to access exams. Please update your profile.`
        };
      } else {
        return {
          allowed: false,
          message: `Division ${cleanStudentDiv} is not active for Department (${dep.name}).`
        };
      }
    }

    return { allowed: true };
  };

  // --- Admin Extensions (Departments & Blocked Students) ---
  app.get('/api/admin/departments', authenticate, requirePermission(PERMISSIONS.DEPARTMENT_VIEW), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const aggResult = await User.aggregate([
          { $match: { role: 'student', department: { $nin: [null, ''] } } },
          { $group: { _id: "$department", divisions: { $addToSet: "$division" } } }
        ]);
        
        const existingDeps = await Department.find().lean();
        const existingDepsMap = new Map(existingDeps.map(d => [d.name, d]));
        const bulkOps = [];

        for (const dep of aggResult) {
          const depName = dep._id;
          const distinctDivs = (dep.divisions || []).filter(d => d);
          const existingDep = existingDepsMap.get(depName);
          
          if (!existingDep) {
             const initialDivisions = distinctDivs.map(d => ({ name: String(d).trim().toUpperCase(), isActive: true }));
             bulkOps.push({
               insertOne: {
                 document: {
                   name: depName,
                   code: depName.substring(0, 3).toUpperCase(),
                   isActive: true,
                   scheduleType: 'whole_department',
                   divisions: initialDivisions
                 }
               }
             });
          } else {
             const existingDivNames = new Set((existingDep.divisions || []).map(d => (d.name || '').trim().toUpperCase()));
             let updated = false;
             const divisions = [...(existingDep.divisions || [])];
             for (const d of distinctDivs) {
               const cleanD = String(d).trim().toUpperCase();
               if (cleanD && !existingDivNames.has(cleanD)) {
                 divisions.push({ name: cleanD, isActive: true });
                 updated = true;
               }
             }
             if (updated) {
               bulkOps.push({
                 updateOne: {
                   filter: { _id: existingDep._id },
                   update: { $set: { divisions } }
                 }
               });
             }
          }
        }
        
        if (bulkOps.length > 0) {
          await Department.bulkWrite(bulkOps);
        }
        
        const deps = await Department.find().lean();
        return res.json(deps.map(d => computeDepartmentAndDivisionStatus(d)));
      }
      res.json((db.departments || []).map(d => computeDepartmentAndDivisionStatus(d)));
    } catch (e) {
      console.error("Failed to fetch departments:", e);
      res.status(500).json({ error: 'Failed to fetch departments' });
    }
  });

  app.patch('/api/admin/departments/:id/toggle', authenticate, requirePermission(PERMISSIONS.DEPARTMENT_TOGGLE), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const { targetState, divisionName } = req.body;
        const dep = await Department.findById(req.params.id);
        if (!dep) return res.status(404).json({ error: 'Department not found' });

        if (divisionName) {
          // Toggle division-specific status
          const divIndex = (dep.divisions || []).findIndex((d: any) => matchDivision(d.name, divisionName));
          if (divIndex !== -1 && dep.divisions) {
            dep.divisions[divIndex].isActive = targetState;
            dep.divisions[divIndex].autoEnableTime = undefined;
            dep.divisions[divIndex].autoDisableTime = undefined;
          } else {
            dep.divisions = dep.divisions || [];
            dep.divisions.push({ name: String(divisionName).trim().toUpperCase(), isActive: targetState });
          }
          dep.markModified('divisions');
          await dep.save();
          io.emit('refresh_student_dashboard');
          return res.json(computeDepartmentAndDivisionStatus(dep.toObject()));
        } else {
          // Toggle entire department
          dep.isActive = targetState;
          dep.autoEnableTime = undefined;
          dep.autoDisableTime = undefined;
          await dep.save();
          io.emit('refresh_student_dashboard');
          return res.json(computeDepartmentAndDivisionStatus(dep.toObject()));
        }
      }
      res.status(404).json({ error: 'Not found' });
    } catch (e) {
      console.error("Error toggling department/division:", e);
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.put('/api/admin/departments/:id/schedule', authenticate, requirePermission(PERMISSIONS.DEPARTMENT_UPDATE_SCHEDULE), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const { scheduleType, isActive, autoEnableTime, autoDisableTime, divisions } = req.body;
        const updateData: any = {};
        if (scheduleType !== undefined) updateData.scheduleType = scheduleType;
        if (isActive !== undefined) updateData.isActive = isActive;
        updateData.autoEnableTime = autoEnableTime || undefined;
        updateData.autoDisableTime = autoDisableTime || undefined;
        if (Array.isArray(divisions)) {
          updateData.divisions = divisions.map((d: any) => ({
            name: String(d.name || '').trim().toUpperCase(),
            isActive: d.isActive !== false,
            autoEnableTime: d.autoEnableTime ? new Date(d.autoEnableTime) : undefined,
            autoDisableTime: d.autoDisableTime ? new Date(d.autoDisableTime) : undefined
          }));
        }

        const dep = await Department.findByIdAndUpdate(req.params.id, updateData, { new: true }).lean();
        if (dep) {
          io.emit('refresh_student_dashboard');
          return res.json(computeDepartmentAndDivisionStatus(dep));
        }
      }
      res.status(404).json({ error: 'Not found' });
    } catch (e) {
      console.error("Error updating department schedule:", e);
      res.status(500).json({ error: 'Server error' });
    }
  });

  // Add custom division to department
  app.post('/api/admin/departments/:id/divisions', authenticate, requirePermission(PERMISSIONS.DEPARTMENT_UPDATE_SCHEDULE), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const { divisionName } = req.body;
        if (!divisionName) return res.status(400).json({ error: 'Division name is required' });
        const nameClean = String(divisionName).trim().toUpperCase();
        const dep = await Department.findById(req.params.id);
        if (!dep) return res.status(404).json({ error: 'Department not found' });
        
        dep.divisions = dep.divisions || [];
        const exists = dep.divisions.some(d => matchDivision(d.name, nameClean));
        if (!exists) {
          dep.divisions.push({ name: nameClean, isActive: true });
          dep.markModified('divisions');
          await dep.save();
        }
        io.emit('refresh_student_dashboard');
        return res.json(computeDepartmentAndDivisionStatus(dep.toObject()));
      }
      res.status(404).json({ error: 'Not found' });
    } catch (e) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  // Delete division from department
  app.delete('/api/admin/departments/:id/divisions/:divisionName', authenticate, requirePermission(PERMISSIONS.DEPARTMENT_UPDATE_SCHEDULE), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const nameClean = String(req.params.divisionName).trim().toUpperCase();
        const dep = await Department.findById(req.params.id);
        if (!dep) return res.status(404).json({ error: 'Department not found' });
        
        dep.divisions = (dep.divisions || []).filter(d => !matchDivision(d.name, nameClean));
        dep.markModified('divisions');
        await dep.save();
        io.emit('refresh_student_dashboard');
        return res.json(computeDepartmentAndDivisionStatus(dep.toObject()));
      }
      res.status(404).json({ error: 'Not found' });
    } catch (e) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.get('/api/admin/blocked-students', authenticate, requirePermission(PERMISSIONS.STUDENT_VIEW_BLOCKED), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const blocked = await BlockedStudent.find().lean();
        return res.json(blocked);
      }
      res.json([]);
    } catch (e) {
      res.status(500).json({ error: 'Failed to fetch blocked students' });
    }
  });

  app.post('/api/admin/blocked-students', authenticate, requirePermission(PERMISSIONS.STUDENT_BLOCK), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const { enrollment_number, reason } = req.body;
        await BlockedStudent.updateOne({ enrollment_number }, { enrollment_number, reason }, { upsert: true });
        await User.updateOne({ enrollment_number, role: 'student' }, { isBlocked: true });
        return res.json({ success: true });
      }
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.delete('/api/admin/blocked-students/:enrollment_number', authenticate, requirePermission(PERMISSIONS.STUDENT_UNBLOCK), async (req, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        await BlockedStudent.deleteOne({ enrollment_number: req.params.enrollment_number });
        await User.updateOne({ enrollment_number: req.params.enrollment_number, role: 'student' }, { isBlocked: false });
        return res.json({ success: true });
      }
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.put('/api/student/profile', authenticate, requireRole('student'), async (req: any, res) => {
    const { name, department, division } = req.body;
    
    if (mongoose.connection.readyState === 1) {
      const userId = (req as any).user?.id || (req as any).user?._id;
      if (userId && mongoose.isValidObjectId(userId)) {
        await User.findByIdAndUpdate(userId, { name, department, division });
        const updatedUser = await User.findById(userId).lean();
        if (updatedUser) {
          io.emit('refresh_student_dashboard');
          return res.json({ ...updatedUser, id: updatedUser._id.toString() });
        }
      }
      if ((req as any).user?.enrollment_number) {
        await User.updateOne({ enrollment_number: (req as any).user.enrollment_number }, { name, department, division });
        const updatedUser = await User.findOne({ enrollment_number: (req as any).user.enrollment_number }).lean();
        if (updatedUser) {
          io.emit('refresh_student_dashboard');
          return res.json({ ...updatedUser, id: updatedUser._id.toString() });
        }
      }
    }

    const user = db.users.find((u: any) => u.id === (req as any).user?.id || u.enrollment_number === (req as any).user?.enrollment_number);
    if (user) {
      user.name = name;
      user.department = department;
      user.division = division;
    }
    io.emit('refresh_student_dashboard');
    res.json(user || req.user);
  });

  app.get('/api/student/attempts/:id/details', authenticate, requireRole('student'), async (req: any, res) => {
    return res.status(403).json({ error: 'Result details are only visible to administrators.' });
  });

  // --- Live Tracking & Exam Stats ---
  app.post('/api/exam/:examId/enter', authenticate, async (req: any, res) => {
    try {
      const examId = String(req.params.examId);
      const user = await getStudentUser(req);
      const studentId = String(req.user?.id || user?._id?.toString() || user?.id || 'unknown');
      const studentName = String(user?.name || req.user?.name || 'Student');
      const studentNumber = String(user?.enrollment_number || req.user?.enrollment_number || '-');
      const department = String(user?.department || req.user?.department || '');

      if (!liveExamParticipants.has(examId)) {
        liveExamParticipants.set(examId, new Map());
      }
      const examMap = liveExamParticipants.get(examId)!;
      const existing = examMap.get(studentId) || {};
      const record = {
        studentId,
        studentName,
        studentNumber,
        department,
        enteredAt: existing.enteredAt || new Date().toISOString(),
        submittedAt: existing.submittedAt || null
      };
      examMap.set(studentId, record);

      io.to(`exam:${examId}`).emit('examStatsUpdate', {
        examId,
        student: record,
        department
      });
      io.emit('examStatsUpdate', {
        examId,
        student: record,
        department
      });

      res.json({ success: true, record });
    } catch (e) {
      console.error('Error in /api/exam/:examId/enter:', e);
      res.status(500).json({ error: 'Failed to record entry' });
    }
  });

  app.get('/api/exam/:examId/stats', authenticate, async (req: any, res) => {
    try {
      const examId = String(req.params.examId);
      const examMap = liveExamParticipants.get(examId);
      const records = examMap ? Array.from(examMap.values()) : [];
      res.json(records);
    } catch (e) {
      res.status(500).json({ error: 'Failed to fetch exam stats' });
    }
  });

  app.delete('/api/exam/:examId/stats', authenticate, async (req: any, res) => {
    try {
      const examId = String(req.params.examId);
      const studentId = req.query.studentId ? String(req.query.studentId) : null;
      const examMap = liveExamParticipants.get(examId);
      if (examMap) {
        if (studentId) {
          examMap.delete(studentId);
          io.to(`exam:${examId}`).emit('examStatsCleared', { examId, studentId });
          io.emit('examStatsCleared', { examId, studentId });
        } else {
          examMap.clear();
          io.to(`exam:${examId}`).emit('examStatsCleared', { examId });
          io.emit('examStatsCleared', { examId });
        }
      }
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: 'Failed to delete exam stats' });
    }
  });

  app.get('/api/student/exams', authenticate, requireRole('student'), async (req: any, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        const exams = await Exam.find().lean();
        const user = await getStudentUser(req);
        
        let department_active = true;
        let department_message = '';
        if (user && user.department) {
          const dep = await findDepartmentForStudent(user.department);
          if (dep) {
            const access = checkStudentDepartmentAccess(dep, user.division);
            department_active = access.allowed;
            department_message = access.message || '';
          }
        }
        
        const examIds = exams.map(e => e._id.toString());
        const studentIdentifiers = [
          req.user?.id,
          user?._id?.toString(),
          user?.id,
          user?.enrollment_number,
          req.user?.enrollment_number
        ].filter(Boolean);

        const attempts = await Attempt.find({
          student_id: { $in: studentIdentifiers },
          exam_id: { $in: examIds }
        }).lean();
        
        const attemptMap: Record<string, any> = {};
        attempts.forEach(a => {
          if (a.exam_id) attemptMap[String(a.exam_id)] = a;
        });
        
        const myExams = exams.map(exam => {
          const eId = exam._id.toString();
          const attempt = attemptMap[eId] || attemptMap[(exam as any).id];
          return {
            ...exam,
            id: eId,
            attempt_status: attempt?.status,
            attempt_id: attempt?._id?.toString() || (attempt as any)?.id,
            department_active,
            department_message
          };
        });
        return res.json(myExams);
      }

      const myExams = (db.exams || []).map(exam => {
        const attempt = (db.attempts || []).find(att => (att.exam_id === exam.id || att.exam_id === exam.title) && (att.student_id === (req as any).user?.id || att.student_id === (req as any).user?.enrollment_number));
        return { ...exam, attempt_status: attempt?.status, attempt_id: attempt?.id, department_active: true };
      }).filter(e => e && e.id);
      return res.json(myExams);
    } catch (err: any) {
      console.error("Error in /api/student/exams:", err);
      return res.status(500).json({ error: "Failed to fetch student exams", details: err?.message || String(err) });
    }
  });

  app.get('/api/student/exams/:examId', authenticate, requireRole('student'), async (req: any, res) => {
    try {
      if (mongoose.connection.readyState === 1) {
        let exam = await Exam.findById(req.params.examId).lean();
        if (!exam && req.params.examId.length < 24) exam = await Exam.findOne({ id: req.params.examId }).lean();
        if (!exam) return res.status(404).json({ error: 'Exam not found' });
        
        const user = await getStudentUser(req);
        let department_active = true;
        let department_message = '';
        if (user && user.department) {
          const dep = await findDepartmentForStudent(user.department);
          if (dep) {
            const access = checkStudentDepartmentAccess(dep, user.division);
            department_active = access.allowed;
            department_message = access.message || '';
          }
        }
        
        const studentIdentifiers = [
          req.user?.id,
          user?._id?.toString(),
          user?.id,
          user?.enrollment_number,
          req.user?.enrollment_number
        ].filter(Boolean);

        const attempt = await Attempt.findOne({
          exam_id: exam._id.toString(),
          student_id: { $in: studentIdentifiers }
        }).lean();

        return res.json({
          ...exam,
          id: exam._id.toString(),
          attempt_status: attempt?.status,
          attempt_id: attempt?._id?.toString() || (attempt as any)?.id,
          department_active,
          department_message
        });
      }

      const exam = (db.exams || []).find(e => e.id === req.params.examId);
      if (!exam) return res.status(404).json({ error: 'Exam not found' });
      const attempt = (db.attempts || []).find(a => a.exam_id === exam.id && (a.student_id === (req as any).user?.id || a.student_id === (req as any).user?.enrollment_number));
      return res.json({ ...exam, attempt_status: attempt?.status, attempt_id: attempt?.id, department_active: true });
    } catch (err: any) {
      console.error("Error in /api/student/exams/:examId:", err);
      return res.status(500).json({ error: "Failed to fetch exam", details: err?.message || String(err) });
    }
  });

  app.post('/api/student/exams/:examId/start', authenticate, requireRole('student'), requireDB, async (req: any, res) => {
    const examId = req.params.examId;
    
    if (mongoose.connection.readyState === 1) {
      let examDoc = await Exam.findById(examId);
      if (!examDoc && examId.length < 24) examDoc = await Exam.findOne({ id: examId });
      if (!examDoc) return res.status(404).json({ error: 'Exam not found' });
      
      const user = await getStudentUser(req);
      if (user && user.department) {
        const dep = await findDepartmentForStudent(user.department);
        if (dep) {
          const access = checkStudentDepartmentAccess(dep, user.division);
          if (!access.allowed) {
            return res.status(403).json({ error: access.message || 'Access for your department or division is currently disabled.' });
          }
        }
      }
      
      const exam = { ...examDoc.toObject(), id: examDoc._id.toString() };
      
      if (exam.status !== 'active') {
        return res.status(403).json({ error: 'Exam has not been started by admin' });
      }
      
      let attemptDoc = await Attempt.findOneAndUpdate(
        { exam_id: exam.id, student_id: (req as any).user?.id },
        {
          $setOnInsert: {
            exam_id: exam.id,
            exam_title: exam.title || (exam as any).name || 'Exam',
            exam_name: exam.title || (exam as any).name || 'Exam',
            student_id: (req as any).user?.id,
            started_at: new Date().toISOString(),
            status: 'in_progress'
          }
        },
        { upsert: true, new: true }
      );
      
      let attempt;
      if (attemptDoc.status !== 'in_progress') {
        return res.status(403).json({ error: 'Exam already submitted' });
      }
      attempt = { ...attemptDoc.toObject(), id: attemptDoc._id.toString() };
      
      const rand = await getOrCreateRandomization(attempt.id, (req as any).user?.id, exam);
      const questionsDocs = await Question.find({ exam_id: exam.id }).lean();
      const qMap = new Map(questionsDocs.map(q => [q._id.toString(), q]));
      let questions = [];
      for (const qId of rand.question_order) {
        const q = qMap.get(qId);
        if (!q) continue;
        const optOrder = rand.option_orders[qId] || ['A', 'B', 'C', 'D'];
        const getOptContent = (origKey) => {
          if (origKey === 'A') return q.option_a;
          if (origKey === 'B') return q.option_b;
          if (origKey === 'C') return q.option_c;
          if (origKey === 'D') return q.option_d;
        };
        let reverseMapping = {};
        reverseMapping[optOrder[0]] = 'A';
        reverseMapping[optOrder[1]] = 'B';
        reverseMapping[optOrder[2]] = 'C';
        reverseMapping[optOrder[3]] = 'D';

        questions.push({
          id: qId,
          question_text: q.question_text,
          option_a: getOptContent(optOrder[0]),
          option_b: getOptContent(optOrder[1]),
          option_c: getOptContent(optOrder[2]),
          option_d: getOptContent(optOrder[3]),
          marks: q.marks,
          _lucky: reverseMapping[q.correct_option]
        });
      }
      
      const qSeed = getQuestionSeed(exam, (req as any).user?.id, attempt.id);
      questions = shuffleArray(questions, qSeed);
      
      const responsesDocs = await AnswerResponse.find({ attempt_id: attempt.id }).lean();
      const responses = responsesDocs.map(r => {
        if (!r.selected_option) return { ...r, id: r._id.toString() };
        const q = qMap.get(r.question_id);
        if (!q) return { ...r, id: r._id.toString() };
        const optSeed = getOptionSeed(exam, q._id.toString(), (req as any).user?.id, attempt.id);
        const { reverseMapping } = getShuffledOptions(q, optSeed);
        return { ...r, id: r._id.toString(), selected_option: reverseMapping[r.selected_option] };
      });
      
      return res.json({ attempt, questions, responses, exam });
    }

    const exam = db.exams.find(e => e.id === examId);
    if (!exam) return res.status(404).json({ error: 'Exam not found' });
    if (exam.status !== 'active') {
      return res.status(403).json({ error: 'Exam has not been started by admin' });
    }
    let attempt = db.attempts.find(a => a.exam_id === examId && a.student_id === (req as any).user?.id);
    if (!attempt) {
      attempt = {
        id: generateId(),
        exam_id: examId,
        student_id: (req as any).user?.id,
        started_at: new Date().toISOString(),
        submitted_at: null,
        status: 'in_progress',
        score: 0,
        correct_count: 0,
        wrong_count: 0,
        unattempted_count: 0,
        violation_count: 0
      };
      db.attempts.push(attempt);
    } else if (attempt.status !== 'in_progress') {
       return res.status(403).json({ error: 'Exam already submitted' });
    }
    let questions = db.questions.filter(q => q.exam_id === examId).map(q => {
      const optSeed = getOptionSeed(exam, q.id, (req as any).user?.id, attempt.id);
      const { option_a, option_b, option_c, option_d, reverseMapping } = getShuffledOptions(q, optSeed);
      return { id: q.id, question_text: q.question_text, option_a, option_b, option_c, option_d, marks: q.marks, _lucky: reverseMapping[q.correct_option] };
    });
    const qSeed = getQuestionSeed(exam, (req as any).user?.id, attempt.id);
    questions = shuffleArray(questions, qSeed);
    const responses = db.responses.filter(r => r.attempt_id === attempt?.id).map(r => {
      if (!r.selected_option) return r;
      const q = db.questions.find(q => q.id === r.question_id);
      if (!q) return r;
      const optSeed = getOptionSeed(exam, q.id, (req as any).user?.id, attempt.id);
      const { reverseMapping } = getShuffledOptions(q, optSeed);
      return { ...r, selected_option: reverseMapping[r.selected_option] };
    });
    res.json({ attempt, questions, responses, exam });
  });

  app.post('/api/student/attempts/:attemptId/responses', authenticate, requireRole('student'), requireDB, async (req: any, res) => {
    if (mongoose.connection.readyState === 1) {
      let attempt = await Attempt.findById(req.params.attemptId, { exam_id: 1, student_id: 1, status: 1, started_at: 1, _id: 1 }).lean();
      if (!attempt && req.params.attemptId.length < 24) attempt = await Attempt.findOne({ id: req.params.attemptId }, { exam_id: 1, student_id: 1, status: 1, started_at: 1, _id: 1 }).lean();
      if (!attempt || attempt.student_id !== (req as any).user?.id || attempt.status !== 'in_progress') {
        return res.status(403).json({ error: 'Invalid attempt' });
      }
      const exam = await Exam.findById(attempt.exam_id, { duration_minutes: 1, id: 1, _id: 1, shuffle_options: 1, random_seed: 1 }).lean();
      if (exam) {
         const time_elapsed = (new Date().getTime() - new Date(attempt.started_at).getTime()) / 1000;
         const duration_seconds = exam.duration_minutes * 60;
         if (time_elapsed > duration_seconds + 30) {
             return res.status(403).json({ error: 'Exam time expired' });
         }
      }
      const { question_id, selected_option } = req.body;
      const q = await Question.findById(question_id, { option_a: 1, option_b: 1, option_c: 1, option_d: 1 }).lean();
      let original_option = selected_option;
      if (q && selected_option) {
        const optSeed = getOptionSeed(exam, q._id.toString(), (req as any).user?.id, attempt._id.toString());
        const { mapping } = getShuffledOptions(q, optSeed);
        original_option = mapping[selected_option];
      }
      
      await AnswerResponse.findOneAndUpdate(
        { attempt_id: attempt._id.toString(), question_id },
        { $set: { selected_option: original_option } },
        { upsert: true }
      ).catch(e => console.error(e));
      
      return res.json({ success: true });
    }

    const attempt = getAttemptIndexed(req.params.attemptId);
    if (!attempt || attempt.student_id !== (req as any).user?.id || attempt.status !== 'in_progress') {
      return res.status(403).json({ error: 'Invalid attempt' });
    }
    const exam = getExamIndexed(attempt.exam_id);
    if (exam) {
       const time_elapsed = (new Date().getTime() - new Date(attempt.started_at).getTime()) / 1000;
       const duration_seconds = exam.duration_minutes * 60;
       if (time_elapsed > duration_seconds + 30) { 
           return res.status(403).json({ error: 'Exam time expired' });
       }
    }
    const { question_id, selected_option } = req.body;
    
    const q = getQuestionIndexed(question_id);
    let original_option = selected_option;
    if (q && selected_option) {
      const optSeed = getOptionSeed(exam, q.id, (req as any).user?.id, attempt.id);
      const { mapping } = getShuffledOptions(q, optSeed);
      original_option = mapping[selected_option];
    }
    let response = getResponseIndexed(attempt.id, question_id);
    if (response) {
      response.selected_option = original_option;
    } else {
      response = { id: generateId(), attempt_id: attempt.id, question_id, selected_option: original_option };
      db.responses.push(response);
      setResponseIndexed(response);
    }
    res.json({ success: true });
  });

  app.post('/api/student/attempts/:attemptId/violation', authenticate, requireRole('student'), async (req: any, res) => {
    if (mongoose.connection.readyState === 1) {
      let attempt = await Attempt.findById(req.params.attemptId);
      if (!attempt && req.params.attemptId.length < 24) attempt = await Attempt.findOne({ id: req.params.attemptId });
      if (!attempt || attempt.student_id !== (req as any).user?.id || attempt.status !== 'in_progress') {
        return res.status(403).json({ error: 'Invalid attempt' });
      }
      const { type } = req.body;
      await ViolationLog.create({ attempt_id: attempt._id.toString(), type, timestamp: new Date().toISOString() });
      attempt.violation_count = (attempt.violation_count || 0) + 1;
      
      let isAutoSubmit = attempt.violation_count >= 5;
      if (isAutoSubmit) {
        const exam = await Exam.findById(attempt.exam_id);
        if (!exam) return res.status(400).json({ error: 'Exam not found' });
        
        const questions = await Question.find({ exam_id: exam._id.toString() });
        const responses = await AnswerResponse.find({ attempt_id: attempt._id.toString() });
        
        let score = 0; let correct = 0; let wrong = 0; let unattempted = 0;
        for (const q of questions) {
          const resp = responses.find(r => r.question_id === q._id.toString());
          if (!resp || !resp.selected_option) {
            unattempted++;
          } else if (resp.selected_option === q.correct_option) {
            correct++;
            score += q.marks;
          } else {
            wrong++;
            score -= exam.negative_marking_value || 0;
          }
        }
        attempt.status = 'auto_submitted';
        attempt.submitted_at = new Date().toISOString();
        attempt.score = score;
        attempt.correct_count = correct;
        attempt.wrong_count = wrong;
        attempt.unattempted_count = unattempted;
      }
      await attempt.save();
      if (isAutoSubmit) {
        notifyLiveTrackingSubmit(attempt.exam_id, attempt.student_id, attempt.submitted_at);
      }
      return res.json({ success: true, count: attempt.violation_count, auto_submitted: isAutoSubmit });
    }

    const attempt = getAttemptIndexed(req.params.attemptId);
    if (!attempt || attempt.student_id !== (req as any).user?.id || attempt.status !== 'in_progress') {
      return res.status(403).json({ error: 'Invalid attempt' });
    }
    const { type } = req.body;
    db.violations.push({ id: generateId(), attempt_id: attempt.id, type, timestamp: new Date().toISOString() });
    attempt.violation_count += 1;
    let isAutoSubmit = attempt.violation_count >= 5;
    if (isAutoSubmit) {
      const exam = getExamIndexed(attempt.exam_id);
      if (!exam) return res.status(400).json({ error: 'Exam not found' });
      const questions = db.questions.filter(q => q.exam_id === attempt.exam_id);
      let score = 0; let correct = 0; let wrong = 0; let unattempted = 0;
      questions.forEach(q => {
        const resp = getResponseIndexed(attempt.id, q.id);
        if (!resp || !resp.selected_option) unattempted++;
        else if (resp.selected_option === q.correct_option) { correct++; score += q.marks; }
        else { wrong++; score -= exam.negative_marking_value || 0; }
      });
      attempt.status = 'auto_submitted'; attempt.submitted_at = new Date().toISOString();
      attempt.score = score; attempt.correct_count = correct; attempt.wrong_count = wrong; attempt.unattempted_count = unattempted;
      notifyLiveTrackingSubmit(attempt.exam_id, attempt.student_id, attempt.submitted_at);
    }
    res.json({ success: true, count: attempt.violation_count, auto_submitted: isAutoSubmit });
  });


  app.post('/api/student/attempts/:attemptId/submit', authenticate, requireRole('student'), requireDB, async (req: any, res) => {
    if (mongoose.connection.readyState === 1) {
      let attempt = await Attempt.findById(req.params.attemptId);
      if (!attempt && req.params.attemptId.length < 24) attempt = await Attempt.findOne({ id: req.params.attemptId });
      if (!attempt || attempt.student_id !== (req as any).user?.id) {
        return res.status(403).json({ error: 'Invalid attempt' });
      }
      if (attempt.status !== 'in_progress') {
        return res.json({ ...attempt.toObject(), id: attempt._id.toString() });
      }
      const exam = await Exam.findById(attempt.exam_id, { negative_marking_value: 1, id: 1, _id: 1, shuffle_options: 1, random_seed: 1 }).lean();
      if (!exam) return res.status(400).json({ error: 'Exam not found' });
      
      const questions = await Question.find({ exam_id: exam._id.toString() }).lean();
      const questionMap = new Map(questions.map(q => [q._id.toString(), q]));

      if (req.body.answers) {
         const answers = req.body.answers;
         const qIds = Object.keys(answers);
         const rand = await AttemptRandomization.findOne({ attempt_id: attempt._id.toString() }).lean();
         
         const bulkOps = [];
         for (const qId of qIds) {
             const q = questionMap.get(qId);
             if (!q) continue;
             const selected_option = answers[qId];
             if (selected_option) {
                let original_option = selected_option;
                if (rand && rand.option_orders) {
                  const opts = (rand.option_orders instanceof Map) ? rand.option_orders.get(qId) : rand.option_orders[qId];
                  if (opts) {
                     const mapping = { 'A': opts[0], 'B': opts[1], 'C': opts[2], 'D': opts[3] };
                     original_option = mapping[selected_option] || selected_option;
                  }
                }

                bulkOps.push({
                   updateOne: {
                      filter: { attempt_id: attempt._id.toString(), question_id: qId },
                      update: { $set: { selected_option: original_option } },
                      upsert: true
                   }
                });
             }
         }
         
         if (bulkOps.length > 0) {
             await AnswerResponse.bulkWrite(bulkOps);
         }
      }
      
      const responses = await AnswerResponse.find({ attempt_id: attempt._id.toString() }).lean();
      const responseMap = new Map(responses.map(r => [r.question_id, r]));
      
      let score = 0; let correct = 0; let wrong = 0; let unattempted = 0;
      for (const q of questions) {
        const resp = responseMap.get(q._id.toString());
        if (!resp || !resp.selected_option) {
          unattempted++;
        } else if (resp.selected_option === q.correct_option) {
          correct++;
          score += q.marks;
        } else {
          wrong++;
          score -= exam.negative_marking_value || 0;
        }
      }
      const targetStatus = req.body.is_auto_submit ? 'auto_submitted' : 'submitted';
      
      const updatedAttempt = await Attempt.findOneAndUpdate(
        { 
          _id: attempt._id.toString(), 
          status: { $in: ['in_progress', 'auto_submitted'] } 
        },
        {
          $set: {
            status: targetStatus,
            submitted_at: new Date().toISOString(),
            score,
            correct_count: correct,
            wrong_count: wrong,
            unattempted_count: unattempted
          }
        },
        { new: true }
      );
      
      if (!updatedAttempt) {
         const existing = await Attempt.findById(attempt._id.toString());
         return res.json({ ...existing.toObject(), id: existing._id.toString() });
      }
      notifyLiveTrackingSubmit(updatedAttempt.exam_id, updatedAttempt.student_id, updatedAttempt.submitted_at);
      return res.json({ ...updatedAttempt.toObject(), id: updatedAttempt._id.toString() });
    }

    const attempt = getAttemptIndexed(req.params.attemptId);
    if (!attempt || attempt.student_id !== (req as any).user?.id) {
      return res.status(403).json({ error: 'Invalid attempt' });
    }
    if (attempt.status !== 'in_progress') {
      return res.json(attempt);
    }
    const exam = getExamIndexed(attempt.exam_id);
    if (!exam) return res.status(400).json({ error: 'Exam not found' });
    
    if (req.body.answers) {
      const answers = req.body.answers;
      const qIds = Object.keys(answers);
      for (const qId of qIds) {
         const selected_option = answers[qId];
         const q = db.questions.find(x => x.id === qId);
         if (q && selected_option) {
            const optSeed = getOptionSeed(exam, q.id, (req as any).user?.id, attempt.id);
            const { mapping } = getShuffledOptions(q, optSeed);
            const original_option = mapping[selected_option] || selected_option;
            let response = db.responses.find(r => r.attempt_id === attempt.id && r.question_id === q.id);
            if (response) {
               response.selected_option = original_option;
            } else {
               const newId = generateId();
               const doc = { id: newId, attempt_id: attempt.id, question_id: q.id, selected_option: original_option };
               db.responses.push(doc);
               dbIndexes.responses.set(`${attempt.id}_${q.id}`, doc);
            }
         }
      }
    }

    const questions = db.questions.filter(q => q.exam_id === attempt.exam_id);
    let score = 0; let correct = 0; let wrong = 0; let unattempted = 0;
    questions.forEach(q => {
      const resp = getResponseIndexed(attempt.id, q.id);
      if (!resp || !resp.selected_option) unattempted++;
      else if (resp.selected_option === q.correct_option) { correct++; score += q.marks; }
      else { wrong++; score -= exam.negative_marking_value || 0; }
    });
    const targetStatus = req.body.is_auto_submit ? 'auto_submitted' : 'submitted';
    attempt.status = targetStatus; attempt.submitted_at = new Date().toISOString();
    attempt.score = score; attempt.correct_count = correct; attempt.wrong_count = wrong; attempt.unattempted_count = unattempted;
    notifyLiveTrackingSubmit(attempt.exam_id, attempt.student_id, attempt.submitted_at);
    res.json(attempt);
  });


  async function submitExamAttempt(userId: string, examId: string, options: { reason?: string; flagged?: boolean } = {}) {
    try {
      if (mongoose.connection.readyState === 1) {
        let attempt = await Attempt.findOne({ exam_id: examId, student_id: userId, status: 'in_progress' });
        if (!attempt && mongoose.isValidObjectId(examId)) {
          attempt = await Attempt.findOne({ exam_id: examId, student_id: userId });
        }
        if (!attempt) {
          attempt = await Attempt.findOne({ student_id: userId, status: 'in_progress' });
        }
        if (attempt) {
          const exam = await Exam.findById(attempt.exam_id).lean();
          const questions = await Question.find({ exam_id: attempt.exam_id }).lean();
          const responses = await AnswerResponse.find({ attempt_id: attempt._id.toString() }).lean();
          
          let score = 0; let correct = 0; let wrong = 0; let unattempted = 0;
          for (const q of questions) {
            const resp = responses.find(r => r.question_id === q._id.toString());
            if (!resp || !resp.selected_option) {
              unattempted++;
            } else if (resp.selected_option === q.correct_option) {
              correct++;
              score += (q.marks || 1);
            } else {
              wrong++;
              score -= (exam?.negative_marking_value || 0);
            }
          }
          attempt.status = options.flagged ? 'auto_submitted' : 'submitted';
          attempt.submitted_at = new Date().toISOString();
          attempt.score = Math.max(0, score);
          attempt.correct_count = correct;
          attempt.wrong_count = wrong;
          attempt.unattempted_count = unattempted;
          await attempt.save();
          notifyLiveTrackingSubmit(attempt.exam_id, attempt.student_id, attempt.submitted_at);
          return attempt.toObject();
        }
      }

      // In-memory fallback
      const attempt = db.attempts.find((a: any) => (a.exam_id === examId || String(a.exam_id) === String(examId)) && a.student_id === userId);
      if (attempt) {
        const exam = db.exams.find((e: any) => e.id === attempt.exam_id || String(e._id) === String(attempt.exam_id));
        const questions = db.questions.filter((q: any) => q.exam_id === attempt.exam_id);
        let score = 0; let correct = 0; let wrong = 0; let unattempted = 0;
        questions.forEach((q: any) => {
          const resp = db.responses.find((r: any) => r.attempt_id === attempt.id && r.question_id === q.id);
          if (!resp || !resp.selected_option) unattempted++;
          else if (resp.selected_option === q.correct_option) { correct++; score += (q.marks || 1); }
          else { wrong++; score -= (exam?.negative_marking_value || 0); }
        });
        attempt.status = options.flagged ? 'auto_submitted' : 'submitted';
        attempt.submitted_at = new Date().toISOString();
        attempt.score = Math.max(0, score);
        attempt.correct_count = correct;
        attempt.wrong_count = wrong;
        attempt.unattempted_count = unattempted;
        notifyLiveTrackingSubmit(attempt.exam_id, attempt.student_id, attempt.submitted_at);
        return attempt;
      }
    } catch (err) {
      console.error("submitExamAttempt error:", err);
    }
    return null;
  }

  // API 404 Fallback - Ensure non-existent API routes return JSON 404 instead of Vite index.html
  app.use('/api/proctoring', authenticate, createProctoringRoutes(submitExamAttempt, requirePermission));

  
  app.get('/api/admin/me/permissions', authenticate, async (req: any, res: any) => {
    try {
      const perms = await getUserPermissions(req.user.id, req.user.role);
      res.json(perms);
    } catch(e) {
      res.status(500).json({ error: 'Failed to fetch permissions' });
    }
  });

  app.all('/api/*', (req, res) => {
    res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
  });

  // API Error Handler
  app.use('/api', (err: any, req: any, res: any, next: any) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: "Invalid JSON payload" });
    }
    console.error("Unhandled API Error:", err);
    res.status(err.status || 500).json({ error: err.message || "Internal Server Error" });
  });

  app.use('/api/*', (req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }


  // Background job for auto-submitting attempts when their duration is up
  setInterval(async () => {
    try {
      if (mongoose.connection.readyState === 1) {
        const nowMs = Date.now();
        const activeExams = await Exam.find({ status: 'active' });
        
        for (const exam of activeExams) {
          // Exam is active, check if any individual attempts have run out of duration
          const attempts = await Attempt.find({ exam_id: exam._id.toString(), status: 'in_progress' });
          if (attempts.length === 0) continue;
          
          const durationMs = (exam.duration_minutes || 60) * 60 * 1000;
          const questions = await Question.find({ exam_id: exam._id.toString() });
          const allResponses = await AnswerResponse.find({ attempt_id: { $in: attempts.map(a => a._id.toString()) } });
          
          for (const attempt of attempts) {
             const startedMs = new Date(attempt.started_at).getTime();
             if (nowMs >= startedMs + durationMs) {
                // This attempt's time is up
                const responses = allResponses.filter(r => r.attempt_id === attempt._id.toString());
                
                let score = 0; let correct = 0; let wrong = 0; let unattempted = 0;
                for (const q of questions) {
                  const resp = responses.find(r => r.question_id === q._id.toString());
                  if (!resp || !resp.selected_option) {
                    unattempted++;
                  } else if (resp.selected_option === q.correct_option) {
                    correct++;
                    score += q.marks;
                  } else {
                    wrong++;
                    score -= exam.negative_marking_value || 0;
                  }
                }
                attempt.status = 'auto_submitted';
                attempt.submitted_at = new Date().toISOString();
                attempt.score = score;
                attempt.correct_count = correct;
                attempt.wrong_count = wrong;
                attempt.unattempted_count = unattempted;
                await attempt.save();
                notifyLiveTrackingSubmit(attempt.exam_id, attempt.student_id, attempt.submitted_at);
                console.log(`Attempt ${attempt._id} auto-submitted due to duration limits.`);
             }
          }
        }
      }
    } catch(err) {
      console.error("Auto submit job error:", err);
    }
  }, 10000); // Check every 10 seconds

  const server = httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  const gracefulShutdown = async (signal) => {
    console.log(`Received ${signal}. Shutting down gracefully...`);
    const timeout = setTimeout(() => {
      console.error('Could not close connections in time, forcefully shutting down');
      process.exit(1);
    }, 9000);

    server.close(async () => {
      console.log('Closed out remaining connections.');
      if (mongoose.connection.readyState === 1) {
        await mongoose.connection.close(false);
        console.log('MongoDb connection closed.');
      }
      clearTimeout(timeout);
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer();
