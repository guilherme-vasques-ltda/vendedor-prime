const IS_PROD = process.env.NODE_ENV === 'production';

function safeErr(err) {
  return IS_PROD ? 'Erro interno do servidor' : err.message;
}

export { safeErr };
