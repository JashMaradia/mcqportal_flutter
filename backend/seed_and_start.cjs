const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection;
  const Exam = db.collection('exams');
  const examDoc = {
    title: "Load Test Exam",
    subject: "Performance",
    description: "Load Testing",
    duration_minutes: 60,
    total_marks: 100,
    negative_marking_value: 0,
    start_time: new Date(Date.now() - 3600000).toISOString(),
    end_time: new Date(Date.now() + 3600000).toISOString(),
    status: "active",
    created_at: new Date().toISOString(),
    shuffle_questions: false,
    shuffle_options: false,
    randomize_per_user: false
  };
  const res = await Exam.insertOne(examDoc);
  const examId = res.insertedId.toString();

  const user = await db.collection('users').findOne({role: 'student'});
  
  const tokenRes = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: user.enrollment_number, password: user.password })
  });
  const tokenData = await tokenRes.json();

  const startRes = await fetch(`http://localhost:3000/api/student/exams/${examId}/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${tokenData.token}` },
    body: JSON.stringify({})
  });
  const startData = await startRes.json();
  
  console.log("START EXAM RESPONSE:", JSON.stringify(startData, null, 2));
  
  await mongoose.disconnect();
}
run();
