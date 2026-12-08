import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User, Admin, Department, Exam, Question, Attempt } from './models';

dotenv.config();

const DEFAULT_MONGODB_URI = "mongodb+srv://25004406110003m_db_user:Qc64PqXFHzOX5716@examportal.oyfavyw.mongodb.net/?appName=ExamPortal";

let isConnected = false;
let connectionFailed = false;

export const connectDB = async () => {
  if (isConnected && mongoose.connection.readyState === 1) {
    return;
  }
  if (connectionFailed) {
    return;
  }

  const uri = process.env.MONGODB_URI || DEFAULT_MONGODB_URI;

  try {
    const db = await mongoose.connect(uri, {
      maxPoolSize: 75,
      autoIndex: false,
      serverSelectionTimeoutMS: 2000,
      socketTimeoutMS: 45000,
    });
    isConnected = db.connections[0].readyState === 1;
    console.log("MongoDB Atlas connected successfully.");

    // Seed SuperAdmin Role
    const { PERMISSIONS } = await import('../constants/permissions.js');
    const Role = mongoose.model('Role');
    const superAdminRole = await Role.findOne({ name: 'SuperAdmin' }) as any;
    if (!superAdminRole) {
      await Role.create({
        name: 'SuperAdmin',
        permissions: Object.values(PERMISSIONS)
      });
      console.log('Seeded SuperAdmin role in MongoDB');
    } else {
      const allPerms = Object.values(PERMISSIONS);
      if (superAdminRole.permissions?.length !== allPerms.length) {
        await Role.updateOne({ _id: superAdminRole._id }, { $set: { permissions: allPerms } });
        console.log('Synchronized SuperAdmin role permissions in MongoDB');
      }
    }

  } catch (error: any) {
    console.warn("MongoDB connection error, falling back to in-memory store:", error?.message || error);
    isConnected = false;
    connectionFailed = true;
  }
};
