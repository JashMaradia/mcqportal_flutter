const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const target = "res.status(500).json({ error: 'Failed to fetch exam stats' });\n    }\n  });";

const replacement = `res.status(500).json({ error: 'Failed to fetch exam stats' });
    }
  });

  app.delete('/api/exam/:examId/stats', authenticate, requireRole('admin'), async (req: any, res: any) => {
    try {
      const { examId } = req.params;
      const { studentId } = req.query;
      if (mongoose.connection.readyState === 1) {
        const { ExamTracking } = await import('./src/db/trackingModel.js');
        if (studentId) {
          await ExamTracking.deleteMany({ examId, studentId });
        } else {
          await ExamTracking.deleteMany({ examId });
        }
      } else {
        if (studentId) {
          db.examTracking = db.examTracking.filter((t: any) => !(t.examId === examId && t.studentId === studentId));
        } else {
          db.examTracking = db.examTracking.filter((t: any) => t.examId !== examId);
        }
      }
      io.to(\`exam:\${examId}\`).emit('examStatsCleared', { studentId });
      res.json({ success: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'Failed to delete tracking stats' });
    }
  });`;

if (code.includes(target)) {
  code = code.replace(target, replacement);
  fs.writeFileSync('server.ts', code);
  console.log('Added DELETE /api/exam/:examId/stats route successfully');
} else {
  console.error('Target string not found in server.ts');
}
