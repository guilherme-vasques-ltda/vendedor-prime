// Também pré-carregado no contêiner para receber sinais enquanto o Node importa a aplicação.
const controller = new AbortController();
process.on('SIGTERM', () => controller.abort());
process.on('SIGINT', () => controller.abort());

export const stopSignal = controller.signal;
