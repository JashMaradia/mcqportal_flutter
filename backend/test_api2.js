(async () => {
  try {
    const { Department } = await import('./dist/server.cjs'); 
  } catch(e) {
    console.error(e);
  }
})();
