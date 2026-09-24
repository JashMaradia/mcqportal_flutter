const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const uri = process.env.MONGODB_URI;

mongoose.connect(uri).then(async () => {
  const attempts = await mongoose.connection.collection('attempts').find({}).toArray();
  const map = {};
  for (const a of attempts) {
    const key = a.exam_id + '-' + a.student_id;
    if (!map[key]) map[key] = [];
    map[key].push(a);
  }
  for (const k in map) {
    if (map[k].length > 1) {
      console.log('Duplicate found for', k, map[k].length);
      console.log(map[k].map(x => x.status));
    }
  }
  process.exit(0);
});
