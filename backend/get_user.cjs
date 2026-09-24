const mongoose = require('mongoose');
const uri = process.env.MONGODB_URI;
mongoose.connect(uri).then(async () => {
  const users = await mongoose.connection.collection('users').find({role: 'student'}).limit(1).toArray();
  console.log(JSON.stringify(users[0], null, 2));
  process.exit(0);
});
