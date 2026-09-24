# Emergency Proctoring Removal Guide

If the proctoring integration causes any breaking issues during a live exam, you have two options to disable it instantly.

## Option 1: Soft Disable (Zero-Code Rollback)
This is the recommended first step. It requires no code changes and instantly stops all proctoring checks.
1. Open the \`.env\` file.
2. Set \`PROCTORING_ENABLED=false\`
3. Restart the server.
   * All subsequent API calls to \`/api/proctoring/status\` will instantly return \`proctored: false\`.
   * The camera UI will not mount for any student.

## Option 2: Hard Disable (Code Rollback)
If the soft disable is not enough (e.g., if there's a compilation error in a new file), you can safely remove the hooks from the main Exam page.

1. Open \`src/pages/ExamRoom.tsx\`
2. Delete these lines near the top:
   \`\`\`tsx
   import ProctoringLayer from '../components/proctoring/ProctoringLayer';
   import FreezeOverlay from '../components/proctoring/FreezeOverlay';
   \`\`\`
3. Locate this line in the \`useEffect\` timer block (around line 300):
   \`\`\`tsx
   if (loading || timeLeft <= 0 || isFrozen || !isProctorReady) {
   \`\`\`
   Change it back to:
   \`\`\`tsx
   if (loading || timeLeft <= 0) {
   \`\`\`
4. Locate the UI render block in the return statement:
   \`\`\`tsx
      {id && (
        <ProctoringLayer 
          examId={id} 
          onReady={() => setIsProctorReady(true)} 
          onFreeze={setIsFrozen} 
        />
      )}
      <FreezeOverlay visible={isFrozen} />
      {!isProctorReady ? null : (
   \`\`\`
   Delete all of it, and don't forget to delete the matching closing \`)}\` near the bottom of the file just before the last \`</div>\`.

5. Restart the server. The exam portal will return to its original v1 state.
