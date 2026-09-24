const fs = require('fs');
let code = fs.readFileSync('src/routes/proctoring.ts', 'utf8');
code = code.replace("export const proctoringRoutes = express.Router();", "export function createProctoringRoutes(submitExamAttempt: any) {\nconst proctoringRoutes = express.Router();");
code = code.replace("export default proctoringRoutes;", "return proctoringRoutes;\n}\nexport default createProctoringRoutes;");
fs.writeFileSync('src/routes/proctoring.ts', code);
