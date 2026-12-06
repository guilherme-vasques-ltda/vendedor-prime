# Contribuindo com o Vendedor Prime

Obrigado pelo interesse em contribuir com o **Vendedor Prime — Finanças para Marketplaces**!

## Como Contribuir

1. Faça um fork deste repositório e crie uma branch a partir de `main`:
   ```bash
   git checkout -b feat/minha-melhoria
   ```
2. Configure o ambiente local conforme o [README.md](README.md).
3. Antes de abrir um Pull Request, execute as verificações locais:
   ```bash
   npm run lint
   npm test
   npm run build
   ```
4. Utilize [Conventional Commits](https://www.conventionalcommits.org/) nas mensagens de commit:
   - `feat:` nova funcionalidade
   - `fix:` correção de bug
   - `docs:` documentação
   - `refactor:` refatoração sem mudança de comportamento
   - `test:` adição ou ajuste de testes
   - `chore:` manutenção/infra

## Diretrizes Importantes

- **Isolamento multi-empresa (`empresa_id`)**: Toda consulta e mutação no backend deve ser obrigatoriamente filtrada por `empresa_id`.
- **Segurança**: Nunca faça commit de arquivos `.env`, chaves de API, CNPJs reais ou arquivos XML/CSV de produção.
- **Testes**: Sempre adicione testes unitários (`node:test`) para novos serviços e rotas em `server/`.
