const jwt = require('jsonwebtoken');
require('dotenv').config();
console.log('JWT_SECRET IS:', process.env.JWT_SECRET || 'secret');
