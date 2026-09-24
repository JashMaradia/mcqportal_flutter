import mongoose from 'mongoose';
import { Admin, Role } from '../src/db/models.js';
import { PERMISSIONS } from '../src/constants/permissions.js';
import dotenv from 'dotenv';
dotenv.config();

async function migrate() {
  await mongoose.connect(process.env.MONGODB_URI || '');
  console.log("Connected to DB");

  const superAdminRole = await Role.findOneAndUpdate(
    { name: 'SuperAdmin' },
    { name: 'SuperAdmin', permissions: Object.values(PERMISSIONS) },
    { upsert: true, new: true }
  );

  const result = await Admin.updateMany(
    { role: 'admin' }, 
    { $set: { role: superAdminRole._id } }
  );

  console.log(`Migrated ${result.modifiedCount} existing admins to SuperAdmin role.`);
  process.exit(0);
}

migrate().catch(console.error);
