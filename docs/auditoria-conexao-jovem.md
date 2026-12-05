# Auditoria inicial do Conexão Jovem

## Arquitetura identificada
- Aplicação original em um único HTML com CSS e JavaScript embutidos.
- Supabase JS v2 carregado por ESM no navegador.
- Autenticação administrativa via Supabase Auth e verificação de autorização na tabela `admin_users`.
- Área jovem e área administrativa separadas por navegação interna.
- PWA com manifest e Service Worker registrados no escopo relativo da aplicação.

## Funcionalidades identificadas no código
- Participantes e grupos.
- Código de acesso individual de quatro dígitos.
- Agenda/sessões de estudo e séries recorrentes.
- Avisos direcionados, equipes e funções de destinatários.
- Conteúdo espiritual, estudos, vídeos, devocionais e versículos.
- Contatos da liderança.
- Upload e armazenamento de imagens/anexos de avisos.
- Notificações push via Service Worker e funções Edge.

## Integrações antigas que exigem migração
O HTML legado aponta para um projeto Supabase antigo e invoca funções Edge, incluindo:
- `manage-announcements`
- `participant-announcements`
- `generate_recurring_study_sessions`
- `stop_recurring_study_session`
- Outras funções para conteúdo espiritual, fontes, autenticação/códigos e push.

Essas funções e o banco antigo não são automaticamente transferidos ao novo projeto. É necessário recuperar e auditar suas definições antes de adaptar chamadas ou criar tabelas.

## Regras para a migração
1. Não reutilizar URL, chaves, tabelas, buckets ou funções do projeto antigo no IPR.
2. Não criar tabelas com base apenas em nomes inferidos do frontend.
3. Recuperar o schema SQL, políticas RLS, funções RPC, Edge Functions, buckets e configuração de push do projeto antigo.
4. Mapear dependências e preservar os fluxos úteis antes de reescrever.
5. Configurar o novo projeto com permissões mínimas e testes de isolamento entre jovem, liderança e administrador.
6. Corrigir manifest, caminhos relativos e escopo do Service Worker para o novo app.

## Prioridade de implementação
1. Login e permissões.
2. Avisos direcionados e notificações.
3. Agenda e sessões.
4. Estudos e devocionais.
5. Chamada/presença e histórico privado.
6. Mural, galeria e recursos adicionais.

## Limitação atual
O arquivo HTML contém somente o cliente e as chamadas ao Supabase. Ele não contém as definições do banco nem o código das Edge Functions. O novo projeto Supabase está ativo, mas sem tabelas. A migração real depende da recuperação desses artefatos do projeto antigo.
