function getIntegrationProviderStatus({ ready, accountCount }) {
  if (!ready) {
    return { label: 'Config pendente', tone: 'warning' };
  }
  if (accountCount > 0) {
    return {
      label: `${accountCount} ${accountCount === 1 ? 'conta vinculada' : 'contas vinculadas'}`,
      tone: 'success',
    };
  }
  return { label: 'Pronto para vincular', tone: 'info' };
}

function maskIdentifier(value) {
  if (!value) return '-';
  if (value.length <= 12) return value;
  return `${value.slice(0, 7)}...${value.slice(-6)}`;
}

export { getIntegrationProviderStatus, maskIdentifier };
