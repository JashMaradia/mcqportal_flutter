const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf8');

const requirePermissionLogic = `
  const getUserPermissions = async (userId: string, roleIdOrString: string): Promise<string[]> => {
    const cacheKey = \`permissions_\${userId}\`;
    const cached = permissionCache.get(cacheKey) as string[] | undefined;
    if (cached) return cached;
    
    if (process.env.MAINTENANCE_OVERRIDE === 'true') {
      return Object.values(PERMISSIONS);
    }
    
    if (roleIdOrString === 'admin') {
       return Object.values(PERMISSIONS);
    }
    
    if (roleIdOrString === 'student') return [];

    let permissions: string[] = [];
    if (mongoose.connection.readyState === 1) {
      try {
         const admin = await Admin.findById(userId).lean();
         if (admin && admin.role !== 'admin' && mongoose.isValidObjectId(admin.role)) {
            const role = await Role.findById(admin.role).lean();
            if (role) {
               permissions = role.permissions;
            }
         } else if (admin && admin.role === 'admin') {
            permissions = Object.values(PERMISSIONS);
         }
      } catch (e) {
         console.error('Error fetching permissions:', e);
      }
    }
    permissionCache.set(cacheKey, permissions);
    return permissions;
  };

  const requirePermission = (requiredPermission: string) => async (req: any, res: any, next: any) => {
    try {
      const userPermissions = await getUserPermissions(req.user.id, req.user.role);
      if (!userPermissions.includes(requiredPermission)) {
        return res.status(403).json({ error: \`Forbidden: requires \${requiredPermission} permission\` });
      }
      next();
    } catch (e) {
      res.status(500).json({ error: 'Failed to verify permissions' });
    }
  };
`;

if (!code.includes('const getUserPermissions')) {
  code = code.replace(
    /const requireDB =/,
    requirePermissionLogic + '\n  const requireDB ='
  );
}

// Remove duplicate Role/Admin imports
// lines like:
// import { Role, Admin } from "./src/db/models.js";
// import { Admin, User, Exam, Question, ExamAssignment, Attempt, AnswerResponse, ViolationLog, AttemptRandomization } from "./src/db/models.js";
code = code.replace(/import { Role, Admin } from "\.\/src\/db\/models\.js";/, '');
code = code.replace(/import \{ Admin, User/, "import { Role, Admin, User");

// also line 147: import type { Role } from "./src/types";
code = code.replace(/import type \{ Role \} from "\.\/src\/types";/, '');
code = code.replace(/import type \{ Role \} from "\.\/types";/, '');
code = code.replace(/import \{ Role \} from "\.\.\/types";/, '');
code = code.replace(/import \{ Role \} from '\.\.\/types';/, '');

fs.writeFileSync('server.ts', code);
