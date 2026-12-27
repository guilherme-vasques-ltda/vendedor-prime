// O pool precisa permanecer disponível até a última resposta e a última tarefa.
export function createShutdown(server, pool, migrationsReady, startWorker) {
  let worker;
  let closing;
  // No Node 20, close() só recolhe as conexões ociosas no início do encerramento.
  server.on('request', (_req, res) => {
    res.once('finish', () => {
      if (closing) server.closeIdleConnections();
    });
  });
  migrationsReady.then(ok => {
    if (ok && !closing) worker = startWorker();
  });

  return function shutdown() {
    if (!closing) {
      const drained = new Promise(resolve => server.close(resolve));
      closing = Promise.all([drained, migrationsReady, worker?.stop()])
        .then(() => pool.end())
        .catch(error => {
          console.error('Erro ao encerrar o servidor:', error);
          process.exitCode = 1;
        });
    }
    return closing;
  };
}
